# free-node-fleet · 全球免费节点舰队

> 原作者：[@Jonnyhlkw](https://x.com/Jonnyhlkw)（X）

一套给 AI Agent 用的技能：用 **0 预算**运营一支跨洲节点舰队——住宅出口（真家宽）做核心，免费云平台机房节点做外围，中转入口层把两者接成手机上能直接用的订阅。

三套实证系统合并而成：

1. **住宅出口筛选**：URnetwork 免费档抽真家宽出口，四门洁净判定（ip-api / IP2Location / Scamalytics / IPPure）交叉剔除，钉死、测速、巡逻保活。
2. **免费云舰队方法**：情报五源 → 筛选四尺 → 标准化部署 → 验收四件套 → 哨兵保活 → 轮换制 → 中转层（方法论源自 404jsh 公开文章，见文末致谢）。
3. **中转入口层**：免费 PaaS 上跑一个 Node+ws 的 VLESS-over-WS 入口 app，拨号住宅出口的 HTTPS 代理；配置走远程 JSON 热更新，出口轮换不用重新部署；自有域名 + Cloudflare Tunnel 做固定入口。

## 架构

```
                        ┌─────────────────────────────────────────┐
   手机/电脑客户端        │              中转入口层                  │
  (FlClash / sing-box)  │  免费 PaaS 入口 app (VLESS+WS+TLS)      │
        │               │  Render / Vexlo / Komuta ...            │
        │  订阅刷新      │  自有域名 + Cloudflare Tunnel 固定入口   │
        ├──────────────▶│                                         │
        │               └──────────────┬──────────────────────────┘
        │                              │ HTTPS CONNECT 拨号
        │               ┌──────────────▼──────────────────────────┐
        │               │              住宅出口层（核心）            │
        │               │  URnetwork 免费档 · 一账号一条活出口      │
        │               │  四门洁净判定 · 钉死对端 · 30 分钟巡逻    │
        │               └──────────────┬──────────────────────────┘
        │                              │
        │               ┌──────────────▼──────────────────────────┐
        └──────────────▶│              机房舰队层（外围）           │
           直连/备用     │  免费云平台节点 · 备用出口 · 轮换储备     │
                        │  验收四件套 · 哨兵保活 · 台账判死封存     │
                        └─────────────────────────────────────────┘
```

## 快速开始

0. 跑 `./setup.sh`：检查 Python/curl，缺 sing-box 时自动下载官方版到 `bin/`，并提示下一步。Muse 用户把本目录放进 `~/workspace/custom-skills/free_node_fleet/` 即可被技能系统发现。
1. 把 `SKILL.md` 装进你的 Agent（技能目录），或直接当操作手册读。
2. 住宅层：复制 `scripts/creds-template.json` 为 `scripts/creds.json`（每账号一份，`chmod 600`），填自己的 URnetwork 账号，然后按 SKILL.md 的筛选流程跑 `scripts/screen.py`。
3. 入口层：把 `relay-entry/` 推到你的 GitHub 仓库，部署到任意免费 PaaS（Node 运行时或 Dockerfile），设环境变量 `CONFIG_URL` 指向你的线路配置 JSON。
4. 机房层：按 `references/platform-ledger-template.md` 建台账，用筛选四尺逐家试打，验收过 `references/acceptance-checklist.md` 才算交付。

## 诚实边界（先看这段再上车）

- **机房出口 ≠ 住宅出口**。舰队层的免费云节点全是机房 IP，风控库一眼认出，只能做备用和中转入口；注册、过验证这类活只有住宅层能干。
- **免费档会睡**。多数 PaaS 免费档闲置休眠，首连要等唤醒；额度按容器小时计的平台，常开一个月需要 744 小时，免费档给的往往只有 250–450 小时——要么靠休眠唤醒撑，要么多平台轮换。
- **志愿者出口会死**。住宅对端是真人共享的宽带，对方关机你就掉线。承诺只能是「快速发现、快速恢复」，没有任何免费方案能保证永不断线。
- **实际消费必须为 0**。绑卡可以谈，验卡扣款不行；要证件 KYC 的平台直接放弃；被平台人工点名执法，整条线封存，绝不换号绕行。
- 本项目不提供任何账号、节点或订阅，只提供方法与工具。用你自己的账号、自己的设备、自己的网络。
- **托管型 AI 助手可能拒绝执行**。部分平台的 AI 助手会把代理/节点搭建类任务直接拒掉——那是平台规则，本项目不绕过、也不提供绕过话术。本技能面向你自己运营的 Agent（自托管或允许此类任务的助手）与手动操作者；方法论部分（筛选标准、验收清单、台账纪律）对纯手动玩家同样适用。

## 目录

```
SKILL.md                        技能本体（Agent 操作手册）
scripts/                        住宅出口筛选/巡逻/配置生成脚本
relay-entry/                    中转入口 app（Node + ws，VLESS-over-WS）
references/
  platform-ledger-template.md   舰队台账模板（在役/试打/判死）
  acceptance-checklist.md       验收四件套清单
```

## English summary

free-node-fleet is an agent skill for running a zero-budget global node fleet: residential exits (URnetwork free tier, screened by four independent IP-reputation gates) as the core, free-cloud datacenter nodes as the outer fleet, and a PaaS-hosted VLESS-over-WebSocket relay-entry layer with hot-reloadable remote config. It merges a field-tested residential-exit screening/patrol system, the free-cloud fleet methodology publicly documented by 404jsh, and a live-proven relay-entry architecture. Honest limits: datacenter exits are not residential, free tiers sleep, volunteer exits die — the guarantee is fast detection and recovery, never permanence.

## 致谢

舰队方法论（情报五源、筛选四尺、验收四件套、哨兵体系、轮换制、纸面禁令与真执法的区分、12 个坑）源自 [@404jsh](https://x.com/404jsh) 的公开文章《一个月，0 美元，全球20+节点》，在此致谢。本仓库在其方法上合并了住宅出口筛选与中转入口层的实测经验。

## License

MIT
