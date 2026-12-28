export async function renderDiscoverPage({ state, api, toast, esc, avatarHtml, navigate, mountStickerPopover }) {
  const reqTab = new URLSearchParams(window.location.search).get("tab");
  let activeTab = reqTab === "random" ? "random" : "swipe";
  let cards = [];
  let rcState = { status: "idle", waitingCount: 0, room: null };
  let selectedTopic = "随便聊聊";
  const topics = ["随便聊聊", "VRC 跑图", "独立游戏", "象棋切磋"];

  document.getElementById("main-content").innerHTML = `
    <div class="container section-block" id="discover-page-root">
      <div class="white-card" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <h1 style="margin:0;font-size:20px;">偶遇广场 · 划卡交友 &amp; 随机对话</h1>
          <div style="font-size:12.5px;color:var(--ink-muted);margin-top:2px;">右滑喜欢即刻关注，双方互滑直接成为好友；或开启匿名随机对话</div>
        </div>
        <div class="tab-pills">
          <button type="button" class="tab-pill ${activeTab === "swipe" ? "active" : ""}" data-dtab="swipe">划卡交友</button>
          <button type="button" class="tab-pill ${activeTab === "random" ? "active" : ""}" data-dtab="random">随机对话</button>
        </div>
      </div>
      <div id="discover-body"></div>
    </div>
  `;

  document.querySelectorAll("[data-dtab]").forEach((b) => {
    b.onclick = () => {
      activeTab = b.dataset.dtab;
      document.querySelectorAll("[data-dtab]").forEach((x) => x.classList.toggle("active", x === b));
      drawBody();
    };
  });

  async function loadSwipeCards(reset = false) {
    const res = await api(`/api/discover/cards${reset ? "?reset=1" : ""}`);
    cards = res.cards || [];
  }

  async function loadRandomState() {
    rcState = await api("/api/random-chat/state");
  }

  function showMatchModal(partner) {
    const root = document.getElementById("modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" id="swipe-match-bg">
        <div class="modal-box" style="max-width:400px;text-align:center;padding:28px 24px;">
          <div style="font-size:12px;font-weight:800;color:var(--accent);letter-spacing:0.12em;margin-bottom:6px;">IT'S A MATCH!</div>
          <h3 style="margin:0 0 14px;font-size:20px;">配对成功！已成为互关好友</h3>
          <div style="display:flex;justify-content:center;align-items:center;gap:14px;margin-bottom:16px;">
            ${avatarHtml(state.user, 58)}
            <span style="font-size:22px;color:var(--accent);">♥</span>
            ${avatarHtml(partner, 58)}
          </div>
          <p style="font-size:13px;color:var(--ink-soft);margin:0 0 18px;">你和 <strong>${esc(partner.nickname)}</strong> 互相喜欢了对方，现在可以随时私信开黑~</p>
          <div style="display:flex;gap:8px;justify-content:center;">
            <button type="button" class="btn btn-sm btn-outline" id="sm-close">继续划卡</button>
            <a href="/messages/${esc(partner.username)}" data-nav class="btn btn-sm btn-primary" onclick="document.getElementById('modal-root').innerHTML=''">立即私信</a>
          </div>
        </div>
      </div>
    `;
    document.getElementById("sm-close").onclick = () => (root.innerHTML = "");
    document.getElementById("swipe-match-bg").onclick = (e) => { if (e.target.id === "swipe-match-bg") root.innerHTML = ""; };
  }

  async function doSwipe(action) {
    const top = cards[0];
    if (!top) return;
    if (!state.user) return navigate("/login");
    cards.shift();
    drawSwipe();
    try {
      const res = await api("/api/discover/swipe", {
        method: "POST",
        body: JSON.stringify({ target_username: top.username, action }),
      });
      if (res.matched && res.partner) showMatchModal(res.partner);
      else if (action === "like") toast(`已关注 ${top.nickname}，对方回关即可成为好友~`);
    } catch (err) { toast(err.message); }
  }

  function drawSwipe() {
    const body = document.getElementById("discover-body");
    if (!body) return;
    const top = cards[0];
    const next = cards[1];
    if (!top) {
      body.innerHTML = `
        <div class="white-card" style="max-width:460px;margin:0 auto;text-align:center;padding:36px 24px;">
          <div style="font-size:32px;margin-bottom:8px;">✨</div>
          <h3 style="margin:0 0 8px;">今天的可划社员都看完啦</h3>
          <p style="font-size:13px;color:var(--ink-muted);margin:0 0 16px;">你可以重新浏览之前跳过的社员，或者去「随机对话」即时匹配聊天~</p>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="btn-swipe-reset">重看跳过的社员</button>
            <button type="button" class="btn btn-outline" id="btn-go-random">试试随机对话</button>
          </div>
        </div>
      `;
      document.getElementById("btn-swipe-reset").onclick = async () => { await loadSwipeCards(true); drawSwipe(); };
      document.getElementById("btn-go-random").onclick = () => document.querySelector('[data-dtab="random"]')?.click();
      return;
    }

    const tags = String(top.favorite_tags || "").split(/[,，]/).map((x) => x.trim()).filter(Boolean).slice(0, 4);
    body.innerHTML = `
      <div class="swipe-stage">
        <div class="swipe-deck">
          ${next ? `<div class="swipe-card swipe-card-back"></div>` : ""}
          <div class="swipe-card" id="swipe-top-card">
            <div class="swipe-stamp swipe-stamp-like" id="swipe-lbl-like">LIKE</div>
            <div class="swipe-stamp swipe-stamp-pass" id="swipe-lbl-pass">PASS</div>
            <div class="swipe-card-banner" style="${top.banner_url ? `background-image:url('${esc(top.banner_url)}');` : ""}">
              <div class="swipe-card-avatar">${avatarHtml(top, 76)}</div>
            </div>
            <div class="swipe-card-info">
              <div style="display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;">
                <strong style="font-size:18px;">${esc(top.nickname)}</strong>
                ${top.is_online ? `<span class="online-pill" style="padding:1px 7px;font-size:11px;"><span class="online-dot"></span>在线</span>` : ""}
                <span class="title-chip">${esc(top.equipped_title || "社员")}</span>
              </div>
              <div style="font-size:12px;color:var(--ink-muted);margin-top:3px;">@${esc(top.username)}${top.vrc_name ? ` · VRC: ${esc(top.vrc_name)}` : ""} · 粉丝 ${top.followers_count || 0}</div>
              <p style="font-size:13.5px;color:var(--ink-soft);margin:10px 0;line-height:1.6;">${esc(top.signature || top.bio || "这个人很神秘，还没写简介~")}</p>
              <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
                ${tags.map((t) => `<span class="board-tag">${esc(t)}</span>`).join("")}
              </div>
            </div>
          </div>
        </div>
        <div class="swipe-controls">
          <button type="button" class="swipe-btn swipe-btn-pass" id="btn-swipe-pass" title="跳过">✕</button>
          <button type="button" class="swipe-btn swipe-btn-profile" id="btn-swipe-profile" title="查看主页">主页</button>
          <button type="button" class="swipe-btn swipe-btn-like" id="btn-swipe-like" title="喜欢并关注">♥</button>
        </div>
        <div style="font-size:12px;color:var(--ink-muted);text-align:center;">支持左右拖拽卡片 · 剩余 ${cards.length} 位社员</div>
      </div>
    `;

    document.getElementById("btn-swipe-pass").onclick = () => doSwipe("pass");
    document.getElementById("btn-swipe-like").onclick = () => doSwipe("like");
    document.getElementById("btn-swipe-profile").onclick = () => navigate(`/user/${top.username}`);

    const cardEl = document.getElementById("swipe-top-card");
    const likeLbl = document.getElementById("swipe-lbl-like");
    const passLbl = document.getElementById("swipe-lbl-pass");
    let startX = 0, dx = 0, dragging = false;
    cardEl.onpointerdown = (e) => {
      if (e.target.closest("button, a")) return;
      dragging = true;
      startX = e.clientX;
      dx = 0;
      cardEl.setPointerCapture(e.pointerId);
      cardEl.style.transition = "none";
    };
    cardEl.onpointermove = (e) => {
      if (!dragging) return;
      dx = e.clientX - startX;
      cardEl.style.transform = `translateX(${dx}px) rotate(${dx * 0.045}deg)`;
      likeLbl.style.opacity = dx > 20 ? String(Math.min(1, dx / 95)) : "0";
      passLbl.style.opacity = dx < -20 ? String(Math.min(1, -dx / 95)) : "0";
    };
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      cardEl.style.transition = "transform 0.22s ease";
      if (dx > 85) { doSwipe("like"); return; }
      if (dx < -85) { doSwipe("pass"); return; }
      cardEl.style.transform = "";
      likeLbl.style.opacity = "0";
      passLbl.style.opacity = "0";
    };
    cardEl.onpointerup = endDrag;
    cardEl.onpointercancel = endDrag;
  }

  function drawRandom() {
    const body = document.getElementById("discover-body");
    if (!body) return;
    if (!state.user) {
      body.innerHTML = `<div class="white-card" style="max-width:480px;margin:0 auto;text-align:center;padding:32px;"><p>登录后即可开启匿名随机对话，随时交换名片成为好友~</p><a href="/login" data-nav class="btn btn-primary">立即登录</a></div>`;
      return;
    }

    if (rcState.status === "idle") {
      body.innerHTML = `
        <div class="white-card rc-lobby-card">
          <div style="font-size:32px;margin-bottom:6px;">💬</div>
          <h2 style="margin:0 0 6px;font-size:19px;">匿名随机对话</h2>
          <p style="font-size:13px;color:var(--ink-muted);margin:0 0 16px;">先以「神秘社员」身份匿名畅聊，聊得来随时点击「交换名片」，双方同意后自动互关成好友！</p>
          <div class="bk-mood-pills" style="justify-content:center;margin-bottom:18px;">
            ${topics.map((t) => `<button type="button" class="bk-mood-pill ${selectedTopic === t ? "active" : ""}" data-rctopic="${esc(t)}">${esc(t)}</button>`).join("")}
          </div>
          <button type="button" class="btn btn-primary" id="btn-rc-join" style="min-width:180px;">开始随机匹配</button>
          <div style="font-size:12px;color:var(--ink-muted);margin-top:10px;">当前队列等待人数：${rcState.waitingCount || 0} 人</div>
        </div>
      `;
      body.querySelectorAll("[data-rctopic]").forEach((b) => {
        b.onclick = () => { selectedTopic = b.dataset.rctopic; drawRandom(); };
      });
      document.getElementById("btn-rc-join").onclick = async () => {
        const res = await api("/api/random-chat/join", { method: "POST", body: JSON.stringify({ topic: selectedTopic }) });
        rcState = res;
        drawRandom();
      };
      return;
    }

    if (rcState.status === "waiting") {
      body.innerHTML = `
        <div class="white-card rc-lobby-card">
          <div class="rc-pulse"></div>
          <h3 style="margin:12px 0 6px;">正在为你寻找同好对话对象...</h3>
          <p style="font-size:13px;color:var(--ink-muted);margin:0 0 16px;">话题：${esc(selectedTopic)} · 匹配成功后将自动进入聊天室</p>
          <button type="button" class="btn btn-outline" id="btn-rc-cancel">取消匹配</button>
        </div>
      `;
      document.getElementById("btn-rc-cancel").onclick = async () => {
        await api("/api/random-chat/leave", { method: "POST" });
        rcState = { status: "idle", waitingCount: 0, room: null };
        drawRandom();
      };
      return;
    }

    const room = rcState.room;
    if (!room) { rcState.status = "idle"; return drawRandom(); }
    body.innerHTML = `
      <div class="white-card rc-chat-shell">
        <div class="rc-chat-head">
          <div style="display:flex;align-items:center;gap:10px;">
            ${avatarHtml(room.partner, 36)}
            <div>
              <div style="font-weight:700;font-size:14.5px;">${esc(room.partner.nickname)}</div>
              <div style="font-size:11.5px;color:var(--ink-muted);">话题：${esc(room.topic)}${room.bothRevealed ? ` · 已互关` : ""}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${room.bothRevealed
              ? `<a href="/user/${esc(room.partner.username)}" data-nav class="btn btn-sm btn-primary">查看主页</a>`
              : `<button type="button" class="btn btn-sm btn-primary" id="btn-rc-reveal" ${room.iRevealed ? "disabled" : ""}>${room.iRevealed ? "已请求交换名片" : "交换名片 / 互关"}</button>`}
            <button type="button" class="btn btn-sm btn-outline" id="btn-rc-next">换下一个</button>
            <button type="button" class="btn btn-sm btn-outline" id="btn-rc-leave">结束</button>
          </div>
        </div>
        <div class="rc-chat-log" id="rc-chat-log">
          ${(room.messages || []).length ? room.messages.map((m) => `
            <div class="rc-msg ${m.isMe ? "me" : "them"}">
              <div class="rc-msg-bubble">${esc(m.content)}</div>
              <span class="rc-msg-ts">${esc(m.createdAt || "")}</span>
            </div>
          `).join("") : `<div style="text-align:center;color:var(--ink-muted);font-size:12.5px;margin:auto 0;">已连接！打个招呼吧~</div>`}
        </div>
        <form id="rc-msg-form" style="display:flex;gap:8px;padding-top:10px;border-top:1px solid var(--border);align-items:center;">
          <button type="button" class="btn btn-sm btn-outline" id="btn-rc-stk">${svgIcon("smile", 14)}</button>
          <input class="input-field" id="rc-msg-in" placeholder="输入消息，按回车发送..." autocomplete="off" style="flex:1;" />
          <button type="submit" class="btn btn-sm btn-primary">发送</button>
        </form>
      </div>
    `;
    const logEl = document.getElementById("rc-chat-log");
    if (logEl) logEl.scrollTop = logEl.scrollHeight;
    mountStickerPopover(document.getElementById("btn-rc-stk"), document.getElementById("rc-msg-in"));

    document.getElementById("rc-msg-form").onsubmit = async (e) => {
      e.preventDefault();
      const inp = document.getElementById("rc-msg-in");
      const content = inp.value.trim();
      if (!content) return;
      inp.value = "";
      await api("/api/random-chat/message", { method: "POST", body: JSON.stringify({ content }) });
    };
    const revBtn = document.getElementById("btn-rc-reveal");
    if (revBtn) {
      revBtn.onclick = async () => {
        const res = await api("/api/random-chat/reveal", { method: "POST" });
        rcState.room = res.room;
        toast(res.room?.bothRevealed ? "双方已交换名片并互关成好友！" : "已发送交换名片请求，等待对方同意~");
        drawRandom();
      };
    }
    document.getElementById("btn-rc-leave").onclick = async () => {
      await api("/api/random-chat/leave", { method: "POST" });
      rcState = { status: "idle", waitingCount: 0, room: null };
      drawRandom();
    };
    document.getElementById("btn-rc-next").onclick = async () => {
      await api("/api/random-chat/leave", { method: "POST" });
      rcState = await api("/api/random-chat/join", { method: "POST", body: JSON.stringify({ topic: selectedTopic }) });
      drawRandom();
    };
  }

  async function drawBody() {
    if (activeTab === "swipe") {
      await loadSwipeCards(false);
      drawSwipe();
    } else {
      await loadRandomState();
      drawRandom();
    }
  }

  if (window.__wtRcListeners) {
    window.__wtRcListeners.forEach(([ev, fn]) => window.removeEventListener(ev, fn));
  }
  const onMatched = (e) => {
    if (!document.getElementById("discover-page-root")) return;
    rcState = { status: "matched", waitingCount: 0, room: e.detail.room };
    if (activeTab === "random") drawRandom();
  };
  const onMsg = (e) => {
    if (!document.getElementById("discover-page-root") || !rcState.room) return;
    if (rcState.room.id !== e.detail.roomId) return;
    rcState.room.messages.push(e.detail.message);
    if (activeTab === "random") drawRandom();
  };
  const onEnded = () => {
    if (!document.getElementById("discover-page-root")) return;
    toast("对方已结束本次随机对话");
    rcState = { status: "idle", waitingCount: 0, room: null };
    if (activeTab === "random") drawRandom();
  };
  const onRevealed = (e) => {
    if (!document.getElementById("discover-page-root")) return;
    rcState.room = e.detail.room;
    if (e.detail.room?.bothRevealed) toast("双方已交换名片并互关成好友！");
    if (activeTab === "random") drawRandom();
  };
  window.__wtRcListeners = [
    ["wt:random_chat_matched", onMatched],
    ["wt:random_chat_message", onMsg],
    ["wt:random_chat_ended", onEnded],
    ["wt:random_chat_revealed", onRevealed],
  ];
  window.__wtRcListeners.forEach(([ev, fn]) => window.addEventListener(ev, fn));

  await drawBody();
}
