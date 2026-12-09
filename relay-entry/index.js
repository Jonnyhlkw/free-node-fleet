// VLESS over WebSocket relay entry (TCP only), pure Node + ws.
// Fetches line config (uuid/path/upstream https proxy) from CONFIG_URL
// (a JSON document) at boot and every 5 minutes, so upstream rotation
// needs no redeploy. Dial: TLS to upstream proxy + HTTP CONNECT.
const http = require('http');
const https = require('https');
const tls = require('tls');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const CONFIG_URL = process.env.CONFIG_URL || '';

let LINES = {}; // path -> {uuidBuf, ur_host, ur_port}

function uuidBytes(u) {
  const hex = String(u).replace(/-/g, '');
  if (!/^[0-9a-f]{32}$/i.test(hex)) return null;
  return Buffer.from(hex, 'hex');
}

function fetchConfig() {
  if (!CONFIG_URL) return;
  https.get(CONFIG_URL, { headers: { 'User-Agent': 'relay-entry' } }, (res) => {
    let body = '';
    res.on('data', (d) => { body += d; });
    res.on('end', () => {
      try {
        const cfg = JSON.parse(body);
        const next = {};
        for (const [id, l] of Object.entries(cfg.lines || {})) {
          const ub = uuidBytes(l.uuid);
          if (ub && l.path && l.ur_host && l.ur_port) {
            next[l.path] = { uuidBuf: ub, ur_host: l.ur_host, ur_port: l.ur_port, id };
          }
        }
        if (Object.keys(next).length) { LINES = next; console.log('config loaded:', Object.keys(next).join(',')); }
      } catch (e) { console.error('config parse failed'); }
    });
  }).on('error', () => console.error('config fetch failed'));
}
fetchConfig();
setInterval(fetchConfig, 5 * 60 * 1000);

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<!doctype html><title>Notes</title><h1>Notes</h1><p>Personal notes service. Nothing to see here.</p>');
});

const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  let pathname;
  try { pathname = new URL(req.url, 'http://x').pathname; } catch { socket.destroy(); return; }
  if (!LINES[pathname]) { socket.destroy(); return; }
  req._line = LINES[pathname];
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

function dialViaProxy(line, host, port, cb) {
  const sock = tls.connect({ host: line.ur_host, port: line.ur_port, servername: line.ur_host }, () => {
    sock.write(`CONNECT ${host}:${port} HTTP/1.1\r\nHost: ${host}:${port}\r\nProxy-Connection: keep-alive\r\n\r\n`);
  });
  let resp = Buffer.alloc(0);
  let done = false;
  sock.on('data', (d) => {
    if (done) return;
    resp = Buffer.concat([resp, d]);
    const idx = resp.indexOf('\r\n\r\n');
    if (idx === -1) { if (resp.length > 8192) { done = true; sock.destroy(); cb(new Error('bad proxy resp')); } return; }
    done = true;
    const head = resp.subarray(0, idx).toString('latin1');
    if (!/^HTTP\/1\.[01] 200/.test(head)) { sock.destroy(); console.log('proxy refused:', head.split('\r\n')[0]); cb(new Error('proxy refused')); return; }
    const rest = resp.subarray(idx + 4);
    sock.removeAllListeners('data');
    cb(null, sock, rest);
  });
  sock.on('error', (e) => { if (!done) { done = true; console.log('dial error:', e.message); cb(e); } });
  sock.setTimeout(15000, () => { if (!done) { done = true; sock.destroy(); console.log('dial timeout to', line.ur_host); cb(new Error('proxy timeout')); } });
}

wss.on('connection', (ws, req) => {
  const line = req._line;
  let buf = Buffer.alloc(0);
  let remote = null;
  let headerDone = false;

  function fail() { try { ws.close(); } catch {} if (remote) remote.destroy(); }

  ws.on('message', (data) => {
    const chunk = Buffer.isBuffer(data) ? data : Buffer.from(data);
    if (headerDone) { if (remote && remote.writable) remote.write(chunk); return; }
    buf = Buffer.concat([buf, chunk]);
    if (buf.length < 18) return;
    if (buf[0] !== 0) return fail();
    if (!buf.subarray(1, 17).equals(line.uuidBuf)) return fail();
    const addonLen = buf[17];
    const base = 18 + addonLen;
    if (buf.length < base + 4) return;
    const cmd = buf[base];
    if (cmd !== 1) return fail(); // TCP only
    const port = buf.readUInt16BE(base + 1);
    const addrType = buf[base + 3];
    let host, headerEnd;
    if (addrType === 1) {
      if (buf.length < base + 8) return;
      host = [...buf.subarray(base + 4, base + 8)].join('.');
      headerEnd = base + 8;
    } else if (addrType === 2) {
      if (buf.length < base + 5) return;
      const len = buf[base + 4];
      if (buf.length < base + 5 + len) return;
      host = buf.subarray(base + 5, base + 5 + len).toString('utf8');
      headerEnd = base + 5 + len;
    } else if (addrType === 3) {
      if (buf.length < base + 20) return;
      const parts = [];
      for (let i = 0; i < 8; i++) parts.push(buf.readUInt16BE(base + 4 + i * 2).toString(16));
      host = parts.join(':');
      headerEnd = base + 20;
    } else return fail();

    headerDone = true;
    const rest = buf.subarray(headerEnd);
    console.log('vless conn', line.id, '->', host + ':' + port);
    dialViaProxy(line, host, port, (err, sock, proxyRest) => {
      if (err) return fail();
      console.log('dial ok', line.id);
      remote = sock;
      remote.setTimeout(0);
      ws.send(Buffer.from([0, 0]));
      if (proxyRest && proxyRest.length && ws.readyState === ws.OPEN) ws.send(proxyRest);
      if (rest.length) remote.write(rest);
      remote.on('data', (d) => { if (ws.readyState === ws.OPEN) ws.send(d); });
      remote.on('error', fail);
      remote.on('close', () => { try { ws.close(); } catch {} });
    });
  });

  ws.on('close', () => { if (remote) remote.destroy(); });
  ws.on('error', fail);
});

server.listen(PORT, '0.0.0.0', () => console.log('listening on', PORT));
