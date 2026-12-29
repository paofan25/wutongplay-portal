// Visitor Retention Engine (P0 + P1 + P2)
export function openQuickAuthModal({ state, api, toast, esc, onSuccess, reasonText = "10秒极简入社，立即领 +100 社员积分！" }) {
  const root = document.getElementById("modal-root");
  if (!root) return;
  let mode = "register";

  function draw() {
    root.innerHTML = `
      <div class="modal-backdrop" id="qa-bg">
        <div class="modal-box" style="max-width:440px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <div>
              <strong style="font-size:17px;color:var(--ink);">🌸 ${mode === "register" ? "10秒极简入社" : "社员登录"}</strong>
              <div style="font-size:12px;color:var(--accent);font-weight:600;margin-top:2px;">${esc(reasonText)}</div>
            </div>
            <button type="button" class="btn btn-sm btn-outline" id="qa-close">×</button>
          </div>
          <div class="tab-pills" style="margin-bottom:12px;">
            <button type="button" class="tab-pill ${mode === "register" ? "active" : ""}" data-qamode="register">快速注册 (+100点)</button>
            <button type="button" class="tab-pill ${mode === "login" ? "active" : ""}" data-qamode="login">已有账号登录</button>
          </div>
          <form id="qa-form" style="display:flex;flex-direction:column;gap:9px;">
            ${mode === "register" ? `
              <input class="input-field" name="username" minlength="2" maxlength="20" placeholder="用户名（字母/数字/下划线）" required />
              <input class="input-field" name="password" type="password" minlength="6" placeholder="设置密码（至少6位）" required />
              <input class="input-field" name="nickname" maxlength="24" placeholder="昵称（选填，默认同用户名）" />
              <input class="input-field" name="vrc_input" placeholder="VRChat 主页链接或昵称（选填，自动识别）" />
              <input class="input-field" name="invite_code" value="${esc(localStorage.getItem("wt_pending_invite") || "")}" placeholder="好友邀请码（选填，双方各得点数）" style="text-transform:uppercase;" />
            ` : `
              <input class="input-field" name="account" placeholder="用户名或邮箱" required />
              <input class="input-field" name="password" type="password" placeholder="密码" required />
            `}
            <button type="submit" class="btn btn-primary" style="margin-top:4px;">${mode === "register" ? "立即入社并领取奖励" : "登录并继续"}</button>
          </form>
        </div>
      </div>
    `;
    document.getElementById("qa-bg").onclick = (e) => { if (e.target.id === "qa-bg") root.innerHTML = ""; };
    document.getElementById("qa-close").onclick = () => (root.innerHTML = "");
    root.querySelectorAll("[data-qamode]").forEach((b) => (b.onclick = () => { mode = b.dataset.qamode; draw(); }));
    document.getElementById("qa-form").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = Object.fromEntries(fd.entries());
      try {
        const res = await api(mode === "register" ? "/api/auth/register" : "/api/auth/login", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        state.user = res.user;
        if (mode === "register") localStorage.removeItem("wt_pending_invite");
        root.innerHTML = "";
        toast(mode === "register" ? "欢迎入社！+100 积分已到账~" : `欢迎回来，${res.user.nickname}！`);
        if (onSuccess) onSuccess(res.user);
      } catch (err) {
        toast(err?.message || "操作失败");
      }
    };
  }
  draw();
}

export function mountGuestRewardBar({ state, api, toast, esc, onAuthed }) {
  if (state.user || sessionStorage.getItem("wt_guest_bar_closed") === "1") return;
  if (document.getElementById("wt-guest-reward-bar")) return;
  const bar = document.createElement("div");
  bar.id = "wt-guest-reward-bar";
  bar.className = "ret-guest-bar";
  bar.innerHTML = `
    <div class="ret-guest-bar-copy">
      <span>🎁</span>
      <div><strong>游客体验中</strong> · 10秒入社立即领 <strong>+100 积分</strong>、同步战绩与划卡交友</div>
    </div>
    <div style="display:flex;gap:6px;align-items:center;flex-shrink:0;">
      <button type="button" class="btn btn-sm btn-primary" id="ret-guest-reg-btn">立即领取</button>
      <button type="button" class="btn btn-sm btn-outline" id="ret-guest-close-btn" style="padding:4px 8px;">×</button>
    </div>
  `;
  document.body.appendChild(bar);
  document.getElementById("ret-guest-reg-btn").onclick = () => {
    openQuickAuthModal({
      state,
      api,
      toast,
      esc,
      onSuccess: (u) => {
        bar.remove();
        if (onAuthed) onAuthed(u);
      },
    });
  };
  document.getElementById("ret-guest-close-btn").onclick = () => {
    sessionStorage.setItem("wt_guest_bar_closed", "1");
    bar.remove();
  };
}

export function renderCheckinStreakCard({ checkinState, user, esc }) {
  if (!user) return "";
  const cs = checkinState || { streak: 0, checkedInToday: false, canMakeupYesterday: false, todayDrawn: null, calendar7Days: [] };
  const days = cs.calendar7Days || [];
  return `
    <div class="panel ret-streak-panel">
      <div class="panel-head" style="margin-bottom:6px;">
        <h3 class="panel-title">📅 7天连签 · 已连签 <span style="color:var(--accent);">${cs.streak || 0}</span> 天</h3>
        ${cs.canMakeupYesterday ? `<button type="button" class="btn btn-sm btn-outline" id="btn-checkin-makeup" style="padding:2px 8px;font-size:11px;">补签昨日 (-30点)</button>` : ""}
      </div>
      <div class="ret-streak-grid">
        ${days.map((d) => `
          <div class="ret-streak-day ${d.done ? "done" : ""} ${d.isToday ? "today" : ""}">
            <div class="ret-s-d">D${d.day}</div>
            <div class="ret-s-p">+${d.reward}${d.vip ? "👑" : ""}</div>
          </div>
        `).join("")}
      </div>
      <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm ${cs.checkedInToday ? "btn-outline" : "btn-primary"}" id="btn-checkin" style="flex:1;">
          ${cs.checkedInToday ? "今日已签到 ✓" : "立即签到领积分"}
        </button>
        <button type="button" class="btn btn-sm ${cs.todayDrawn ? "btn-outline" : "btn-secondary"}" id="btn-fortune-draw">
          ${cs.todayDrawn ? `🎋 ${esc(cs.todayDrawn.fortune_title.split(" · ")[0])}` : "🎋 每日抽签"}
        </button>
      </div>
    </div>
  `;
}

export function bindCheckinStreakEvents({ state, api, toast, onUpdated }) {
  const checkinBtn = document.getElementById("btn-checkin");
  if (checkinBtn) {
    checkinBtn.onclick = async () => {
      try {
        const res = await api("/api/checkin", { method: "POST" });
        state.checkedInToday = true;
        if (res.checkinState) state.checkinState = res.checkinState;
        if (state.user) state.user.points = res.points;
        toast(res.alreadyCheckedIn ? "今天已经签过到啦" : `连签第 ${res.streak} 天！积分 +${res.added}${res.vipBonusDays ? "，额外赠送 +1 天 VIP！" : ""}`);
        if (onUpdated) onUpdated();
      } catch (err) { toast(err?.message || "签到失败"); }
    };
  }
  const makeupBtn = document.getElementById("btn-checkin-makeup");
  if (makeupBtn) {
    makeupBtn.onclick = async () => {
      try {
        const res = await api("/api/checkin/makeup", { method: "POST" });
        if (res.checkinState) state.checkinState = res.checkinState;
        if (state.user) state.user.points = res.points;
        toast("补签成功！连签已续上~");
        if (onUpdated) onUpdated();
      } catch (err) { toast(err?.message || "补签失败"); }
    };
  }
  const drawBtn = document.getElementById("btn-fortune-draw");
  if (drawBtn) {
    drawBtn.onclick = async () => {
      try {
        const res = await api("/api/fortune/draw", { method: "POST" });
        if (state.checkinState) state.checkinState.todayDrawn = res.draw;
        if (state.user && res.points !== undefined) state.user.points = res.points;
        toast(`${res.draw.fortune_title}：${res.draw.reward_text} (+${res.added}点)`);
        if (onUpdated) onUpdated();
      } catch (err) { toast(err?.message || "今日已抽过签啦"); }
    };
  }
}

export function renderDailyPollCard({ poll, esc }) {
  if (!poll || !poll.question) return "";
  const voted = poll.myVote !== null && poll.myVote !== undefined;
  return `
    <div class="panel ret-poll-card" style="margin-bottom:16px;">
      <div class="panel-head" style="margin-bottom:8px;">
        <h3 class="panel-title">🗳 每日一问 · 一键投票 (+10点)</h3>
        <span style="font-size:12px;color:var(--ink-muted);">${poll.totalVotes || 0} 人已参与</span>
      </div>
      <div style="font-weight:700;font-size:14.5px;margin-bottom:10px;color:var(--ink);">${esc(poll.question)}</div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        ${(poll.options || []).map((opt) => `
          <button type="button" class="ret-poll-opt ${voted && poll.myVote === opt.idx ? "mine" : ""}" data-poll-opt="${opt.idx}">
            ${voted ? `<span class="ret-poll-fill" style="width:${opt.pct || 0}%;"></span>` : ""}
            <span class="ret-poll-txt">${esc(opt.text)}${voted && poll.myVote === opt.idx ? " ✓" : ""}</span>
            ${voted ? `<span class="ret-poll-pct">${opt.pct || 0}% (${opt.votes || 0})</span>` : `<span class="ret-poll-pct">点击投票</span>`}
          </button>
        `).join("")}
      </div>
    </div>
  `;
}

export function bindDailyPollEvents({ state, api, toast, esc, onUpdated }) {
  document.querySelectorAll("[data-poll-opt]").forEach((btn) => {
    btn.onclick = async () => {
      if (!state.user) {
        return openQuickAuthModal({
          state,
          api,
          toast,
          esc,
          reasonText: "10秒入社即可参与每日投票并领 +10 积分！",
          onSuccess: () => { if (onUpdated) onUpdated(); },
        });
      }
      try {
        const res = await api("/api/daily-poll/vote", {
          method: "POST",
          body: JSON.stringify({ option_idx: Number(btn.dataset.pollOpt) }),
        });
        state.dailyPoll = res.poll;
        if (res.points !== undefined) state.user.points = res.points;
        toast(res.added > 0 ? `投票成功！获得 +${res.added} 积分` : "已更新你的今日投票");
        if (onUpdated) onUpdated();
      } catch (err) { toast(err?.message || "投票失败"); }
    };
  });
}

export function renderCommunityPulseBar(events, esc) {
  if (!events || !events.length) return "";
  const first = events[0];
  return `
    <div class="ret-pulse-bar" id="ret-pulse-bar" data-pulse-link="${esc(first.link || "/")}" style="cursor:pointer;">
      <span class="ret-pulse-dot"></span>
      <span class="ret-pulse-tag">实时动态</span>
      <span class="ret-pulse-text" id="ret-pulse-text">${esc(first.text)}</span>
      <span class="ret-pulse-time" id="ret-pulse-time">${esc(first.time || "刚刚")}</span>
    </div>
  `;
}

export function bindPulseBarEvents(events, navigate) {
  const bar = document.getElementById("ret-pulse-bar");
  if (!bar || !events?.length) return;
  let idx = 0;
  if (window.__wtPulseTimer) clearInterval(window.__wtPulseTimer);
  window.__wtPulseTimer = setInterval(() => {
    const txtEl = document.getElementById("ret-pulse-text");
    const timeEl = document.getElementById("ret-pulse-time");
    if (!txtEl || !bar.isConnected) {
      clearInterval(window.__wtPulseTimer);
      return;
    }
    idx = (idx + 1) % events.length;
    const ev = events[idx];
    txtEl.textContent = ev.text;
    if (timeEl) timeEl.textContent = ev.time || "刚刚";
    bar.dataset.pulseLink = ev.link || "/";
  }, 4200);
  bar.onclick = () => navigate(bar.dataset.pulseLink || "/");
}

export function renderNewcomerWelcomeCard({ newcomers, user, esc, avatarHtml }) {
  if (!newcomers || !newcomers.length) return "";
  return `
    <div class="panel">
      <div class="panel-head" style="margin-bottom:8px;">
        <h3 class="panel-title">🌱 新人报到 · 一键欢迎</h3>
        <span style="font-size:11.5px;color:var(--ink-muted);">双方各 +5点</span>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px;">
        ${newcomers.map((n) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <a href="/user/${esc(n.username)}" data-nav style="display:flex;align-items:center;gap:8px;min-width:0;flex:1;">
              ${avatarHtml(n, 30)}
              <div style="min-width:0;">
                <div style="font-size:13px;font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(n.nickname)}</div>
                <div style="font-size:11px;color:var(--ink-muted);">已获 ${n.welcome_count || 0} 次欢迎</div>
              </div>
            </a>
            ${user && user.id === n.id
              ? `<span class="board-tag">我自己</span>`
              : `<button type="button" class="btn btn-sm ${n.welcomedByMe ? "btn-outline" : "btn-primary"}" data-welcome-uid="${n.id}" ${n.welcomedByMe ? "disabled" : ""} style="padding:3px 9px;font-size:11.5px;">${n.welcomedByMe ? "已欢迎 ✓" : "欢迎 +5点"}</button>`}
          </div>
        `).join("")}
      </div>
    </div>
  `;
}

export function bindNewcomerWelcomeEvents({ state, api, toast, esc, onUpdated }) {
  document.querySelectorAll("[data-welcome-uid]").forEach((btn) => {
    btn.onclick = async () => {
      if (!state.user) {
        return openQuickAuthModal({ state, api, toast, esc, reasonText: "登录后即可欢迎新人并获 +5 积分！", onSuccess: () => { if (onUpdated) onUpdated(); } });
      }
      try {
        const res = await api(`/api/newcomers/${btn.dataset.welcomeUid}/welcome`, { method: "POST" });
        if (state.user && res.points !== undefined) state.user.points = res.points;
        const item = (state.newcomers || []).find((x) => x.id === Number(btn.dataset.welcomeUid));
        if (item) { item.welcomedByMe = true; item.welcome_count = (item.welcome_count || 0) + 1; }
        toast("已向新社员送出欢迎！+5 积分");
        if (onUpdated) onUpdated();
      } catch (err) { toast(err?.message || "操作失败"); }
    };
  });
}

export function mountPwaInstallBanner(toast) {
  if (localStorage.getItem("wt_pwa_dismissed") === "1") return;
  const visits = Number(localStorage.getItem("wt_visit_days_cnt") || 0) + 1;
  localStorage.setItem("wt_visit_days_cnt", String(visits));
  if (visits < 2) return;
  const isStandalone = window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone;
  if (isStandalone) return;

  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    showBanner(true);
  });

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  if (isIos) setTimeout(() => showBanner(false), 3500);

  function showBanner(hasPrompt) {
    if (document.getElementById("wt-pwa-banner") || localStorage.getItem("wt_pwa_dismissed") === "1") return;
    const el = document.createElement("div");
    el.id = "wt-pwa-banner";
    el.className = "ret-pwa-banner";
    el.innerHTML = `
      <div style="font-size:12.5px;line-height:1.4;">
        <strong>📱 添加「梧桐VRC」到桌面</strong>
        <div style="color:var(--ink-muted);font-size:11.5px;">${hasPrompt ? "一键安装为桌面 App，下次直达无需记域名" : "点击浏览器底部分享按钮 →「添加到主屏幕」"}</div>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        ${hasPrompt ? `<button type="button" class="btn btn-sm btn-primary" id="wt-pwa-install">安装</button>` : ""}
        <button type="button" class="btn btn-sm btn-outline" id="wt-pwa-close">关闭</button>
      </div>
    `;
    document.body.appendChild(el);
    const inst = document.getElementById("wt-pwa-install");
    if (inst) {
      inst.onclick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice.catch(() => {});
        deferredPrompt = null;
        el.remove();
        toast("感谢安装梧桐VRC！");
      };
    }
    document.getElementById("wt-pwa-close").onclick = () => {
      localStorage.setItem("wt_pwa_dismissed", "1");
      el.remove();
    };
  }
}
