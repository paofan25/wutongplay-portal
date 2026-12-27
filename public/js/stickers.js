export const STICKERS = [
  { id: "qi_ok", label: "收到 OK~", url: "/assets/stickers/stk_1.png" },
  { id: "xia_think", label: "细思极恐", url: "/assets/stickers/stk_2.png" },
  { id: "yi_wow", label: "好厉害！", url: "/assets/stickers/stk_3.png" },
  { id: "ju_tea", label: "喝茶吃瓜", url: "/assets/stickers/stk_4.png" },
  { id: "si_doubt", label: "你在说谎", url: "/assets/stickers/stk_5.png" },
  { id: "qing_happy", label: "贴贴开心", url: "/assets/stickers/stk_6.png" },
  { id: "ma_sleep", label: "摸鱼中…", url: "/assets/stickers/stk_7.png" },
  { id: "zuo_gg", label: "破案啦！", url: "/assets/stickers/stk_8.png" },
];

export const EMOJIS = [
  "🕵️", "🔍", "🐾", "☕", "🎀", "✨", "🔥", "🎉",
  "😂", "🥹", "😮", "🤔", "👍", "❤️", "🎮", "🌐",
  "(｡･ω･｡)", "(*/ω＼*)", "(๑•̀ㅂ•́)و✧", "(つ´ω`)つ", "(・∀・)", "(ง •_•)ง", "ヾ(≧▽≦*)o", "(｡ì _ í｡)",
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

export function renderRichContent(text, format = "text") {
  let out = format === "html" ? clientSanitizeHtml(text) : escHtml(text).replace(/\n/g, "<br>");
  out = out.replace(/\[sticker:([a-z0-9_]+)\]/gi, (_, id) => {
    const stk = STICKERS.find((s) => s.id === id);
    if (!stk) return `[sticker:${escHtml(id)}]`;
    return `<img class="inline-sticker" src="${stk.url}" alt="${escHtml(stk.label)}" title="${escHtml(stk.label)}" />`;
  });
  return out;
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

    const pop = document.createElement("div");
    pop.id = "active-sticker-popover";
    pop.className = "sticker-popover";
    pop.dataset.owner = triggerBtn.id || "";
    pop.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <strong style="font-size:12.5px;">梧桐贴纸 &amp; 颜文字</strong>
        <button type="button" class="btn btn-sm btn-outline" id="stk-close" style="padding:2px 7px;">×</button>
      </div>
      <div class="sticker-grid">
        ${STICKERS.map((s) => `<button type="button" class="stk-btn" data-ins="[sticker:${s.id}]" title="${s.label}"><img src="${s.url}" alt="${s.label}" /></button>`).join("")}
      </div>
      <div class="emoji-grid">
        ${EMOJIS.map((em) => `<button type="button" class="emj-btn" data-ins="${em}">${em}</button>`).join("")}
      </div>
    `;
    document.body.appendChild(pop);
    const rect = triggerBtn.getBoundingClientRect();
    pop.style.top = `${Math.min(window.innerHeight - 300, rect.bottom + window.scrollY + 6)}px`;
    pop.style.left = `${Math.min(window.innerWidth - 310, Math.max(10, rect.left + window.scrollX))}px`;

    pop.querySelector("#stk-close").onclick = () => pop.remove();
    pop.querySelectorAll("[data-ins]").forEach((b) => {
      b.onclick = () => {
        insertAtCursor(inputEl, b.dataset.ins);
        pop.remove();
      };
    });
    const onDoc = (ev) => {
      if (!pop.contains(ev.target) && ev.target !== triggerBtn) {
        pop.remove();
        document.removeEventListener("click", onDoc);
      }
    };
    setTimeout(() => document.addEventListener("click", onDoc), 10);
  };
}
