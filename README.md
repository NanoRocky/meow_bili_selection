# 猫猫 B 站抽奖助手 (`meow_bili_selection`)

**100% 纯静态、零后端服务器**的哔哩哔哩三合一抽奖工具（支持 **动态抽选 / 视频抽选 / 全局抽选**，Vue 3 + Vite 8 + UnoCSS + TypeScript），生产绑定域 `https://biliselection.nanorocky.top`。

## 安全与隐私架构

- **严格域绑定**：配套油猴脚本 [public/meow-bili-bridge.user.js](./public/meow-bili-bridge.user.js)（版本号以脚本头部 `@version` 为准，前端构建时自动读取）仅匹配 `https://biliselection.nanorocky.top/*`（本地开发允许 `localhost` / `127.0.0.1`），并禁止 `iframe` 嵌套调用。
- **非对称验签 + 1 秒混淆时间戳 + 一次性 Nonce 防重放**：
  - 前端模块私密闭包内以 `extractable=false` 载入 ECDSA P-256 签名密钥，每次调用动态生成 `salt` + `nonce` + 掩码混淆时间戳并对完整载荷摘要签名；
  - 油猴插件侧仅内嵌对应 **SPKI 公钥**，隐藏全部内部接口仅暴露唯一 `invoke(signedEnvelope)` 入口，严格校验域、1 秒时效窗口、一次性 Nonce 与数字签名后才放行。
- **Cookie 永不离境**：支持一键开关「无感调用浏览器已登录 B 站 Cookie」（`anonymous: false`）或手动临时填写 Cookie（仅存内存），无任何后端服务器。

## 支持的三大抽选模式

1. **动态抽选**：输入 Opus ID 或完整动态 URL，支持关注 / 转发 / 评论 / 点赞 / 舰长 / 粉丝团（可选等级 ≥ 正整数）。
2. **视频抽选**：输入 BV 号 / av 号或完整视频链接，支持评论 / 弹幕（UP 本人明文 UID）/ 转发（视频关联动态）/ 点赞（UP 本人收到的赞 + 动态赞）/ 关注 / 舰长 / 粉丝团。
3. **全局抽选**：无需填写 UID，直接面向当前本机已登录的 B 站账号，对大航海舰长 / 粉丝团（无论灯牌是否熄灭均算，可选等级 ≥ 正整数）/ 关注粉丝开抽。

全部三种模式均通用：固定或按过滤后人数动态计算名额、本机过滤（近 5 条动态不全为转发抽奖 / LV 等级 / 关注数 / 粉丝数）、**过滤免去条件（勾选大航海舰长自动置灰粉丝团；粉丝团灯牌无论是否熄灭均算且支持等级 ≥ 正整数）**、1 小时本地 IndexedDB 增量缓存 + 一键「重新载入」、审核弹窗与趣味筛人/密码学抽奖动画。

## 脚本安装

站点不再提供本地直装入口，请通过以下渠道安装配套油猴脚本：

- [GreasyFork](https://greasyfork.org/zh-CN/scripts/611761)（推荐，支持自动更新）
- [GitHub Raw](https://github.com/NanoRocky/meow_bili_selection/raw/main/public/meow-bili-bridge.user.js)

## 开发与构建

```bash
pnpm install
pnpm dev
pnpm check
```

## 开源许可证

本项目（含前端站点与配套油猴脚本）采用 **[GNU Affero General Public License v3.0 only（AGPL-3.0-only）](./LICENSE)** 开源，版权声明见 [NOTICE](./NOTICE)。

- 你可以自由使用、学习、修改与分发，但任何修改版本**无论是分发还是通过网络对外提供服务**，都必须以同样的 AGPL-3.0 协议向所有用户公开**完整对应源码**（AGPL 第 13 条网络条款）；
- 衍生作品必须保留版权声明与许可证全文，并明确标注修改内容；
- 站点页脚已附带指向源码仓库的链接，以满足网络使用者获取源码的要求。

Copyright (C) 2026 NanoRocky
