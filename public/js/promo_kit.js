// One-Click Acquisition Promo Kit (QR Poster PNG + 5 Channel Copy Templates)
const POSTER_THEMES = {
  vrc: {
    badge: "VRChat 同好社区",
    title: "梧桐VRC · WutongPlay",
    headline: "VRChat 跑图扩列 · 领专属名片卡",
    bullets: [
      "贴 VRC 主页链接自动识别名片与在线状态",
      "偶遇划卡 / 随机对话，找跑图与改模搭子",
      "免费生成流光粉丝名片图 PNG 一键分享",
    ],
    accent: "#D95B7A",
  },
  games: {
    badge: "免费网页独立游戏",
    title: "梧桐VRC · 免费游戏库",
    headline: "免下载点开即玩 · 玩家自研作品",
    bullets: [
      "《数阵对决》等玩家投稿作品网页直接试玩",
      "15+ 款 2D/3D 网页小游戏免费畅玩",
      "TapTap 风格图文视频评价与攻略讨论区",
    ],
    accent: "#0284C7",
  },
  xiangqi: {
    badge: "相弈在线象棋",
    title: "梧桐VRC · 在线象棋",
    headline: "免费无广告 · 天梯排位与复盘",
    bullets: [
      "实时在线匹配 + 好友约战 + 5 档人机",
      "天天象棋式胜负弹窗与步步复盘分析",
      "切换页面不断局，匹配成功实时提醒",
    ],
    accent: "#B45309",
  },
};

export function getChannelTemplates({ shareUrl, inviteCode, nickname = "社员" }) {
  return [
    {
      id: "bili",
      label: "B站简介 / 动态",
      text: `平时一起跑 VRChat 地图、玩独立小游戏和下象棋的自留地：梧桐VRC (${shareUrl})\n免下载点开就能玩《数阵对决》和 15+ 款网页小游戏，还能自动识别 VRC 名片、保存个人名片图～${inviteCode ? `\n用我的邀请码【${inviteCode}】注册双方都能领积分：` : "\n直达链接："}${shareUrl}`,
    },
    {
      id: "xhs",
      label: "小红书笔记",
      text: `发现一个超好玩的 VRC + 独立小游戏同好小站！🌸\n✅ 贴 VRChat 链接自动生成专属名片卡（还能导出高清图）\n✅ 偶遇划卡找跑图搭子、免费在线中国象棋排位\n✅ 玩家自研网页游戏免下载点开直接玩\n地址：${shareUrl}${inviteCode ? `（填邀请码 ${inviteCode} 送积分）` : ""}\n#VRChat #VRC跑图 #独立游戏 #网页小游戏 #扩列`,
    },
    {
      id: "tieba",
      label: "贴吧分享帖",
      text: `做了个不商业化的 VRC 同好 & 免费网页小游戏小站「梧桐VRC」，欢迎来逛逛：\n1. 支持 VRC 名片自动解析、实时在线状态、偶遇划卡找搭子\n2. 收录了《数阵对决》等玩家自研网页游戏 + 15 款免费小游戏，点开即玩\n3. 自带免费无广告在线中国象棋（5档人机+天梯+复盘）\n传送门：${shareUrl}${inviteCode ? `（邀请码 ${inviteCode}）` : ""}`,
    },
    {
      id: "qq",
      label: "QQ群 / 频道扩列",
      text: `来梧桐VRC领个专属 VRC 名片卡吧~ 支持网页直接玩《数阵对决》、下象棋、划卡找跑图搭子，还能发印迹和楼中楼吐槽！\n点这里直接进：${shareUrl}${inviteCode ? `（邀请码 ${inviteCode}，注册送 +80 点）` : ""}`,
    },
    {
      id: "vrcbio",
      label: "VRChat Bio / 世界公告",
      text: `WutongVRC (${nickname}) | ${shareUrl}${inviteCode ? ` | Invite: ${inviteCode}` : ""}\nVRC Friends, Free Web Games & Xiangqi`,
    },
  ];
}

export async function exportPromoPosterPng(themeKey, shareUrl, inviteCode, toast) {
  const th = POSTER_THEMES[themeKey] || POSTER_THEMES.vrc;
  const c = document.createElement("canvas");
  c.width = 750;
  c.height = 1080;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "#FAF7F2";
  ctx.fillRect(0, 0, 750, 1080);
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(32, 32, 686, 1016);
  ctx.strokeStyle = "#E8E0D7";
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 32, 686, 1016);

  const grad = ctx.createLinearGradient(32, 32, 718, 250);
  grad.addColorStop(0, th.accent);
  grad.addColorStop(1, "#F3B6C6");
  ctx.fillStyle = grad;
  ctx.fillRect(32, 32, 686, 220);

  ctx.fillStyle = "rgba(255,255,255,0.24)";
  ctx.fillRect(68, 68, 210, 34);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "bold 18px sans-serif";
  ctx.fillText(th.badge, 84, 91);

  ctx.font = "bold 40px sans-serif";
  ctx.fillText(th.title, 68, 154);
  ctx.font = "22px sans-serif";
  ctx.fillText(th.headline, 68, 202);

  let y = 325;
  ctx.fillStyle = "#2C272B";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText("为什么来这里玩？", 68, y);
  y += 46;
  ctx.font = "21px sans-serif";
  ctx.fillStyle = "#4A4348";
  for (const line of th.bullets) {
    ctx.fillStyle = th.accent;
    ctx.fillText("✦", 68, y);
    ctx.fillStyle = "#4A4348";
    ctx.fillText(line, 102, y);
    y += 48;
  }

  ctx.fillStyle = "#FAF7F2";
  ctx.fillRect(68, 535, 614, 380);
  ctx.strokeStyle = "#E8E0D7";
  ctx.lineWidth = 2;
  ctx.strokeRect(68, 535, 614, 380);

  try {
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(shareUrl)}`;
    const qrImg = await new Promise((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = "anonymous";
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = qrUrl;
    });
    ctx.drawImage(qrImg, 255, 565, 240, 240);
  } catch {
    ctx.fillStyle = "#7D7278";
    ctx.font = "18px monospace";
    ctx.textAlign = "center";
    ctx.fillText(shareUrl, 375, 690);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#2C272B";
  ctx.font = "bold 22px sans-serif";
  ctx.fillText("扫码或浏览器打开直达", 375, 845);
  ctx.fillStyle = th.accent;
  ctx.font = "bold 20px monospace";
  ctx.fillText(inviteCode ? `专属邀请码：${inviteCode}（注册送积分）` : shareUrl, 375, 882);

  ctx.fillStyle = "#9C9096";
  ctx.font = "18px monospace";
  ctx.fillText("wutongplay.top · 梧桐VRC (WutongPlay)", 375, 990);

  const a = document.createElement("a");
  a.download = `wutongvrc_promo_${themeKey}.png`;
  a.href = c.toDataURL("image/png");
  a.click();
  if (toast) toast("宣传海报已保存！");
}

export function renderPromoKitSection({ inviteCode = "", nickname = "社员", esc }) {
  const shareUrl = inviteCode ? `https://wutongplay.top/?invite=${inviteCode}` : "https://wutongplay.top/";
  const templates = getChannelTemplates({ shareUrl, inviteCode, nickname });
  return `
    <div class="panel" style="margin-top:16px;" id="promo-kit-box">
      <div class="panel-head" style="margin-bottom:8px;">
        <h3 class="panel-title">📣 一键获客宣传包（海报 + 5 渠道文案）</h3>
        <span style="font-size:12px;color:var(--accent);font-weight:700;">自动带入你的专属邀请链接</span>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <button type="button" class="btn btn-sm btn-primary" data-promo-poster="vrc">🖼 生成 VRC 扩列海报</button>
        <button type="button" class="btn btn-sm btn-outline" data-promo-poster="games">🎮 生成免费游戏海报</button>
        <button type="button" class="btn btn-sm btn-outline" data-promo-poster="xiangqi">♟ 生成在线象棋海报</button>
      </div>
      <div class="tab-pills" style="margin-bottom:10px;">
        ${templates.map((t, idx) => `<button type="button" class="tab-pill ${idx === 0 ? "active" : ""}" data-promo-tpl="${t.id}">${esc(t.label)}</button>`).join("")}
      </div>
      <textarea class="input-field" id="promo-tpl-ta" rows="5" style="font-size:13px;line-height:1.6;">${esc(templates[0].text)}</textarea>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:8px;flex-wrap:wrap;">
        <span style="font-size:12px;color:var(--ink-muted);">可直接修改文案后复制到对应平台发布</span>
        <button type="button" class="btn btn-sm btn-primary" id="promo-copy-btn">📋 一键复制这段文案</button>
      </div>
    </div>
  `;
}

export function bindPromoKitEvents({ container = document, inviteCode = "", nickname = "社员", toast }) {
  const box = container.querySelector("#promo-kit-box");
  if (!box) return;
  const shareUrl = inviteCode ? `https://wutongplay.top/?invite=${inviteCode}` : "https://wutongplay.top/";
  const templates = getChannelTemplates({ shareUrl, inviteCode, nickname });

  box.querySelectorAll("[data-promo-poster]").forEach((btn) => {
    btn.onclick = () => exportPromoPosterPng(btn.dataset.promoPoster, shareUrl, inviteCode, toast);
  });
  box.querySelectorAll("[data-promo-tpl]").forEach((btn) => {
    btn.onclick = () => {
      box.querySelectorAll("[data-promo-tpl]").forEach((x) => x.classList.toggle("active", x === btn));
      const tpl = templates.find((t) => t.id === btn.dataset.promoTpl);
      const ta = box.querySelector("#promo-tpl-ta");
      if (tpl && ta) ta.value = tpl.text;
    };
  });
  const copyBtn = box.querySelector("#promo-copy-btn");
  if (copyBtn) {
    copyBtn.onclick = () => {
      const ta = box.querySelector("#promo-tpl-ta");
      if (!ta) return;
      navigator.clipboard?.writeText(ta.value);
      if (toast) toast("推广文案已复制到剪贴板！");
    };
  }
}
