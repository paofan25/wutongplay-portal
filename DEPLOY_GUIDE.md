# 梧桐推理游研社 — 免费 / 低价服务器部署与支付渠道审核指南

## 一、 0元免费免备案方案（推荐用于 Creem / Stripe / 海外收款）
1. **托管主站**：使用 **Render** 或 **Koyeb**（免费层支持 Docker 部署本项目 `Dockerfile`，自动分配 HTTPS）。
2. **域名与 CDN**：将您在**聚名网**购买的域名（推荐 `.com`）NS 解析接入 **Cloudflare**（免费无限流量 CDN + SSL 证书）。
3. **大体积游戏包分发**：将 `Win64.zip` 上传至 **Cloudflare R2（10GB 免费额度）** 或 **GitHub Releases（免费不限流量）**，随后把直链填入 `data/games.json` 对应游戏的 `external_download_url` 字段即可。

## 二、 国内低价服务器方案（¥38–99/年，适合国内高速访问与 ICP 备案）
- **阿里云轻量应用服务器**（新用户常年 ¥38–99/年）或 **腾讯云轻量应用服务器**（¥38–99/年）或 **雨云（RainYun）**（香港免备案 / 国内低价 VPS）。
- **Linux 一键启动**：
  ```bash
  # 安装 Node.js 22 后
  HOST=0.0.0.0 PORT=3080 node server.mjs
  ```
  配合 Nginx 反向代理到 `127.0.0.1:3080` 并申请免费 Let's Encrypt HTTPS 证书，在聚名网后台添加一条 `A` 记录指向服务器公网 IP 即可。

## 三、 支付渠道审核核对清单
购买域名后，只需修改 `config/site.json`：
- `domain`：改为您的新域名
- `supportEmail`：改为您的真实客服邮箱
- `icpNumber`：若使用国内服务器并接入微信/支付宝官方商户，填写工信部 ICP 备案号
- `checkoutUrls`：填入您的 Creem / Stripe / 支付宝收款链接

本站已内置 `/store`（清晰定价）、`/support`（客服工单）、`/legal/terms`、`/legal/privacy`、`/legal/refund` 页面，满足主流支付渠道审核要求。
