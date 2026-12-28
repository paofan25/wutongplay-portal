export const STICKERS = [
  { id: "qi_ok", pack: "daily", label: "收到 OK~", url: "/assets/stickers/stk_1.png" },
  { id: "xia_think", pack: "daily", label: "细思极恐", url: "/assets/stickers/stk_2.png" },
  { id: "yi_wow", pack: "daily", label: "好厉害！", url: "/assets/stickers/stk_3.png" },
  { id: "ju_tea", pack: "daily", label: "喝茶吃瓜", url: "/assets/stickers/stk_4.png" },
  { id: "si_doubt", pack: "daily", label: "你在说谎", url: "/assets/stickers/stk_5.png" },
  { id: "qing_happy", pack: "daily", label: "贴贴开心", url: "/assets/stickers/stk_6.png" },
  { id: "ma_sleep", pack: "daily", label: "摸鱼中…", url: "/assets/stickers/stk_7.png" },
  { id: "zuo_gg", pack: "daily", label: "破案啦！", url: "/assets/stickers/stk_8.png" },

  { id: "ded_watch", pack: "deduction", label: "暗中观察", url: "/assets/stickers/stk_9.png" },
  { id: "ded_flaw", pack: "deduction", label: "有破绽！", url: "/assets/stickers/stk_10.png" },
  { id: "ded_vote", pack: "deduction", label: "投他出局", url: "/assets/stickers/stk_11.png" },
  { id: "ded_good", pack: "deduction", label: "我真是好人", url: "/assets/stickers/stk_12.png" },
  { id: "ded_time", pack: "deduction", label: "时间线不对", url: "/assets/stickers/stk_13.png" },
  { id: "ded_carry", pack: "deduction", label: "大佬带带", url: "/assets/stickers/stk_14.png" },
  { id: "ded_q", pack: "deduction", label: "问号？？？", url: "/assets/stickers/stk_15.png" },
  { id: "ded_recap", pack: "deduction", label: "复盘一下", url: "/assets/stickers/stk_16.png" },

  { id: "fun_go", pack: "fun", label: "冲鸭！", url: "/assets/stickers/stk_17.png" },
  { id: "fun_awkward", pack: "fun", label: "社死现场", url: "/assets/stickers/stk_18.png" },
  { id: "fun_yummy", pack: "fun", label: "真香！", url: "/assets/stickers/stk_19.png" },
  { id: "fun_lol", pack: "fun", label: "笑死我了", url: "/assets/stickers/stk_20.png" },
  { id: "fun_heart", pack: "fun", label: "比心心", url: "/assets/stickers/stk_21.png" },
  { id: "fun_night", pack: "fun", label: "晚安好梦", url: "/assets/stickers/stk_22.png" },
  { id: "fun_cheers", pack: "fun", label: "干杯！", url: "/assets/stickers/stk_23.png" },
  { id: "fun_checkin", pack: "fun", label: "打卡成功", url: "/assets/stickers/stk_24.png" },
];

export const EMOJIS = [
  "🕵️", "🔍", "🐾", "☕", "🎀", "✨", "🔥", "🎉",
  "😂", "🥹", "😮", "🤔", "👍", "❤️", "🎮", "🌐",
  "🌸", "🍵", "🍰", "💡", "📌", "🏆", "🎵", "🌙",
  "(｡･ω･｡)", "(*/ω＼*)", "(๑•̀ㅂ•́)و✧", "(つ´ω`)つ",
  "(・∀・)", "(ง •_•)ง", "ヾ(≧▽≦*)o", "(｡ì _ í｡)",
  "(っ °Д °;)っ", "(￣▽￣)~*", "(｡•ˇ‸ˇ•｡)", "( ´ ▽ ` )ﾉ",
  "(づ｡◕‿‿◕｡)づ", "ヽ(✿ﾟ▽ﾟ)ノ", "(⊙_⊙)？", "o(*￣︶￣*)o",
  "_(┐「ε:)_", "(╬▔皿▔)╯", "(*/▽＼*)", "✧(≖ ◡ ≖✿)",
  "(๑＞ڡ＜)☆", "(●'◡'●)", "QAQ", "Orz",
];

function escHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function clientSanitizeHtml(raw) {
  let html = String(raw || "");
  html = html.replace(/<\s*(script|object|embed|form|input|meta|link|base|svg)[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "");
  html = html.replace(/<\s*(script|object|embed|form|input|meta|link|base|svg)[^>]*\/?>/gi, "");
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  html = html.replace(/(href|src|style)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1=$2#$2');
  return html;
}

export function formatPreviewText(raw) {
  return String(raw || "")
    .replace(/\[img:[^\]]+\]/gi, "[图片]")
    .replace(/\[video:[^\]]+\]/gi, "[视频]")
    .replace(/\[bili:[^\]]+\]/gi, "[B站视频]")
    .replace(/\[yt:[^\]]+\]/gi, "[视频]")
    .replace(/\[sticker:[^\]]+\]/gi, "[表情]")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function renderRichContent(text, format = "text") {
  let out = format === "html" ? clientSanitizeHtml(text) : escHtml(text).replace(/\n/g, "<br>");
  out = out.replace(/\[img:(\/uploads\/[^\s\]]+|https:\/\/[^\s\]]+)\]/gi, (_, url) => {
    const safe = escHtml(url);
    return `<img class="inline-post-img" src="${safe}" data-lightbox="${safe}" loading="lazy" alt="图片" />`;
  });
  out = out.replace(/\[video:(\/uploads\/[^\s\]]+|https:\/\/[^\s\]]+)\]/gi, (_, url) => {
    const safe = escHtml(url);
    return `<video class="inline-post-video" src="${safe}" controls playsinline preload="metadata"></video>`;
  });
  out = out.replace(/\[bili:(BV[0-9A-Za-z]+)\]/gi, (_, bv) => {
    return `<iframe class="inline-video-embed" src="https://player.bilibili.com/player.html?bvid=${escHtml(bv)}&autoplay=0" allowfullscreen loading="lazy"></iframe>`;
  });
  out = out.replace(/\[yt:([0-9A-Za-z_-]{6,20})\]/gi, (_, id) => {
    return `<iframe class="inline-video-embed" src="https://www.youtube-nocookie.com/embed/${escHtml(id)}" allowfullscreen loading="lazy"></iframe>`;
  });
  out = out.replace(/\[sticker:([a-z0-9_]+)\]/gi, (_, id) => {
    const stk = STICKERS.find((s) => s.id === id);
    if (!stk) return `[sticker:${escHtml(id)}]`;
    return `<img class="inline-sticker" src="${stk.url}" alt="${escHtml(stk.label)}" title="${escHtml(stk.label)}" />`;
  });
  out = out.replace(/(?:https?:\/\/vrchat\.com\/home\/(?:world|user|avatar|group)\/)?((?:wrld|usr|avtr|grp)_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi, (m, id) => {
    return `<div class="vrc-auto-card" data-vrc-raw="${escHtml(id)}"><span style="font-size:12px;color:var(--ink-muted);">正在解析 VRChat 内容 (${escHtml(id.slice(0, 14))}...)</span></div>`;
  });
  return out;
}

const vrcCardClientCache = new Map();

export async function hydrateVrcCards(rootEl = document) {
  const nodes = [...rootEl.querySelectorAll("[data-vrc-raw]:not([data-vrc-done])")];
  for (const el of nodes) {
    el.setAttribute("data-vrc-done", "1");
    const raw = el.dataset.vrcRaw;
    if (!raw) continue;
    try {
      let data = vrcCardClientCache.get(raw);
      if (!data) {
        const res = await fetch(`/api/vrc/parse?input=${encodeURIComponent(raw)}`);
        data = await res.json();
        if (data.ok) vrcCardClientCache.set(raw, data);
      }
      if (!data || !data.ok) continue;
      const typeLabel = data.type === "world" ? "VRChat 世界" : data.type === "user" ? "VRChat 玩家" : data.type === "avatar" ? "VRChat Avatar" : "VRChat 群组";
      el.innerHTML = `
        ${data.cover_url ? `<img class="vrc-auto-thumb" src="${escHtml(data.cover_url)}" alt="${escHtml(data.title)}" />` : ""}
        <div class="vrc-auto-body">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <span class="board-tag">${typeLabel}</span>
            ${(data.platforms || []).map((p) => `<span class="pin-tag">${escHtml(p)}</span>`).join("")}
            ${data.capacity ? `<span style="font-size:11px;color:var(--ink-muted);">容量 ${data.capacity}</span>` : ""}
          </div>
          <div style="font-weight:700;font-size:14px;margin-top:3px;">${escHtml(data.title)}</div>
          ${data.author ? `<div style="font-size:12px;color:var(--ink-soft);">作者：${escHtml(data.author)}</div>` : ""}
          <div style="display:flex;gap:8px;margin-top:6px;">
            <a href="${escHtml(data.web_url)}" target="_blank" class="btn btn-sm btn-primary" style="padding:3px 10px;font-size:12px;">打开 VRChat</a>
            <button type="button" class="btn btn-sm btn-outline" style="padding:3px 8px;font-size:12px;" onclick="navigator.clipboard?.writeText('${escHtml(data.id)}')">复制 ID</button>
          </div>
        </div>
      `;
    } catch {}
  }
}

export function insertAtCursor(el, snippet) {
  if (!el) return;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, start) + snippet + el.value.slice(end);
  el.focus();
  const pos = start + snippet.length;
  el.setSelectionRange(pos, pos);
}

export function mountStickerPopover(triggerBtn, inputEl) {
  if (!triggerBtn || !inputEl) return;
  triggerBtn.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const existing = document.getElementById("active-sticker-popover");
    if (existing) {
      const same = existing.dataset.owner === triggerBtn.id;
      existing.remove();
      if (same && triggerBtn.id) return;
    }

    let activePack = "daily";
    const pop = document.createElement("div");
    pop.id = "active-sticker-popover";
    pop.className = "sticker-popover";
    pop.dataset.owner = triggerBtn.id || "";

    function drawPop() {
      const packStickers = STICKERS.filter((s) => s.pack === activePack);
      pop.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <strong style="font-size:12.5px;">梧桐表情包 (24款)</strong>
          <button type="button" class="btn btn-sm btn-outline" id="stk-close" style="padding:2px 7px;">×</button>
        </div>
        <div class="stk-tabs">
          <button type="button" class="stk-tab ${activePack === "daily" ? "active" : ""}" data-pack="daily">日常</button>
          <button type="button" class="stk-tab ${activePack === "deduction" ? "active" : ""}" data-pack="deduction">吃瓜</button>
          <button type="button" class="stk-tab ${activePack === "fun" ? "active" : ""}" data-pack="fun">趣味</button>
          <button type="button" class="stk-tab ${activePack === "kaomoji" ? "active" : ""}" data-pack="kaomoji">颜文字</button>
        </div>
        ${
          activePack === "kaomoji"
            ? `<div class="emoji-grid" style="border-top:none;padding-top:0;max-height:190px;overflow-y:auto;">${EMOJIS.map((em) => `<button type="button" class="emj-btn" data-ins="${em}">${em}</button>`).join("")}</div>`
            : `<div class="sticker-grid">${packStickers.map((s) => `<button type="button" class="stk-btn" data-ins="[sticker:${s.id}]" title="${s.label}"><img src="${s.url}" alt="${s.label}" /></button>`).join("")}</div>`
        }
      `;
      pop.querySelector("#stk-close").onclick = () => pop.remove();
      pop.querySelectorAll("[data-pack]").forEach((t) => {
        t.onclick = (ev) => {
          ev.stopPropagation();
          activePack = t.dataset.pack;
          drawPop();
        };
      });
      pop.querySelectorAll("[data-ins]").forEach((b) => {
        b.onclick = () => {
          insertAtCursor(inputEl, b.dataset.ins);
          pop.remove();
        };
      });
    }

    drawPop();
    document.body.appendChild(pop);
    const rect = triggerBtn.getBoundingClientRect();
    pop.style.top = `${Math.min(window.innerHeight - 310, rect.bottom + window.scrollY + 6)}px`;
    pop.style.left = `${Math.min(window.innerWidth - 340, Math.max(10, rect.left + window.scrollX))}px`;

    const onDoc = (ev) => {
      if (!pop.contains(ev.target) && ev.target !== triggerBtn) {
        pop.remove();
        document.removeEventListener("click", onDoc);
      }
    };
    setTimeout(() => document.addEventListener("click", onDoc), 10);
  };
}
