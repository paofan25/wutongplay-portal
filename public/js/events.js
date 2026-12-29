// Community Parties & Meetups Hub (/events)
import { svgIcon } from "./icons.js";

const CAT_BADGE = {
  "VRC跑图": { icon: "🌐", color: "#0284C7", bg: "#E0F2FE" },
  "象棋比赛": { icon: "♟️", color: "#B45309", bg: "#FEF3C7" },
  "游戏派对": { icon: "🎮", color: "#D95B7A", bg: "#FCE7F3" },
  "新人茶话": { icon: "☕", color: "#059669", bg: "#D1FAE5" },
  "其他聚会": { icon: "🎉", color: "#7C3AED", bg: "#EDE9FE" },
};

export async function renderEventsPage({ state, api, toast, esc, avatarHtml, navigate }) {
  const main = document.getElementById("main-content");
  main.innerHTML = `<div class="container section-block"><div class="panel">正在加载聚会活动...</div></div>`;
  const data = await api("/api/events");
  let events = data.events || [];
  let activeCat = "全部";
  let showCreate = false;

  function draw() {
    const cats = ["全部", "VRC跑图", "象棋比赛", "游戏派对", "新人茶话", "其他聚会"];
    const filtered = activeCat === "全部" ? events : events.filter((e) => e.category === activeCat);

    main.innerHTML = `
      <div class="container section-block">
        <div class="panel" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <h1 style="margin:0;font-size:21px;display:flex;align-items:center;gap:8px;">🎉 社团聚会与联机活动广场</h1>
            <p style="margin:4px 0 0;font-size:13px;color:var(--ink-soft);">报名参加 VRC 跑图、象棋水友赛、网页游戏派对，或自己发起一场聚会（发起 +15点，报名 +10点）</p>
          </div>
          <button type="button" class="btn btn-primary" id="btn-toggle-create-event">${showCreate ? "收起表单" : "+ 发起新聚会 (+15点)"}</button>
        </div>

        ${showCreate ? `
          <form id="create-event-form" class="panel" style="margin-bottom:16px;display:flex;flex-direction:column;gap:10px;">
            <strong style="font-size:15px;">发起一场新聚会</strong>
            <div class="grid-2" style="gap:10px;">
              <input class="input-field" name="title" minlength="3" maxlength="50" placeholder="活动标题（如：周五晚 VRC 恐怖图探险）" required />
              <select class="input-field" name="category">
                <option value="VRC跑图">🌐 VRC跑图</option>
                <option value="象棋比赛">♟️ 象棋比赛</option>
                <option value="游戏派对">🎮 游戏派对</option>
                <option value="新人茶话">☕ 新人茶话</option>
                <option value="其他聚会">🎉 其他聚会</option>
              </select>
              <input class="input-field" name="event_time" placeholder="活动时间（如：本周六 21:00）" required />
              <input class="input-field" name="location" placeholder="活动地点 / 房间（如：VRChat 好友房 / 象棋大厅）" required />
            </div>
            <input class="input-field" name="vrc_world_url" placeholder="VRChat 世界链接或站内直达路径（选填，如 /xiangqi 或 https://vrchat.com/...）" />
            <textarea class="input-field" name="description" rows="3" placeholder="活动说明、集合方式、新手须知..." required></textarea>
            <button type="submit" class="btn btn-primary" style="align-self:flex-start;">发布聚会活动 (+15积分)</button>
          </form>
        ` : ""}

        <div class="tab-pills" style="margin-bottom:14px;">
          ${cats.map((c) => `<button type="button" class="tab-pill ${activeCat === c ? "active" : ""}" data-evcat="${esc(c)}">${esc(c)}</button>`).join("")}
        </div>

        <div class="ev-grid">
          ${filtered.map((ev) => {
            const cb = CAT_BADGE[ev.category] || CAT_BADGE["其他聚会"];
            const attendees = ev.attendees || [];
            const comments = ev.comments || [];
            return `
              <article class="ev-card">
                <div class="ev-card-head">
                  <span class="ev-cat-pill" style="color:${cb.color};background:${cb.bg};">${cb.icon} ${esc(ev.category)}</span>
                  <span class="ev-reward-pill">参加 +${ev.reward_points || 10}点</span>
                </div>
                <h3 class="ev-title">${esc(ev.title)}</h3>
                <div class="ev-meta">
                  <div>🕒 <strong>时间：</strong>${esc(ev.event_time)}</div>
                  <div>📍 <strong>地点：</strong>${esc(ev.location)}</div>
                  <div style="display:flex;align-items:center;gap:6px;margin-top:2px;">
                    <span>发起人：</span>
                    <span data-user-card="${esc(ev.host_username)}" style="cursor:pointer;display:inline-flex;align-items:center;gap:4px;font-weight:700;">${avatarHtml({ avatar_url: ev.host_avatar, avatar_frame: ev.host_frame }, 18)} ${esc(ev.host_name)}</span>
                  </div>
                </div>
                <p class="ev-desc">${esc(ev.description)}</p>

                <div class="ev-attendees-bar">
                  <div class="ev-avatar-stack">
                    ${attendees.slice(0, 6).map((a) => `<span data-user-card="${esc(a.username)}" title="${esc(a.nickname)}" style="cursor:pointer;">${avatarHtml(a, 24)}</span>`).join("")}
                  </div>
                  <span style="font-size:12px;color:var(--ink-soft);"><strong>${ev.attendees_count || 0}</strong> 人已报名参加</span>
                </div>

                <div class="ev-actions">
                  <button type="button" class="btn btn-sm ${ev.joinedByMe ? "btn-outline" : "btn-primary"}" data-ev-rsvp="${ev.id}" style="flex:1;">
                    ${ev.joinedByMe ? "✓ 已报名 (点击取消)" : `🙋 我要参加 (+${ev.reward_points || 10}点)`}
                  </button>
                  ${ev.vrc_world_url ? (ev.vrc_world_url.startsWith("/") ? `<a href="${esc(ev.vrc_world_url)}" data-nav class="btn btn-sm btn-outline">直达入口</a>` : `<a href="${esc(ev.vrc_world_url)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline">前往世界</a>`) : ""}
                  ${state.user && (state.user.id === ev.host_id || state.user.role === "admin") ? `<button type="button" class="btn btn-sm btn-outline" data-ev-del="${ev.id}">删</button>` : ""}
                </div>

                <div class="ev-chat-box">
                  <div style="font-size:12px;font-weight:700;color:var(--ink-muted);margin-bottom:6px;">💬 活动现场讨论 (${comments.length})</div>
                  <div class="ev-chat-list">
                    ${comments.slice(-4).map((c) => `
                      <div style="font-size:12.5px;padding:3px 0;">
                        <strong data-user-card="${esc(c.username)}" style="cursor:pointer;color:var(--ink);">${esc(c.nickname)}：</strong>
                        <span style="color:var(--ink-soft);">${esc(c.content)}</span>
                      </div>
                    `).join("") || `<div style="font-size:12px;color:var(--ink-muted);">还没有人留言，报名后打个招呼吧~</div>`}
                  </div>
                  <form class="ev-comment-form" data-ev-cid="${ev.id}" style="display:flex;gap:6px;margin-top:8px;">
                    <input class="input-field" name="content" placeholder="留个 VRC ID 或组队招呼..." required style="font-size:12.5px;padding:5px 8px;" />
                    <button type="submit" class="btn btn-sm btn-secondary">发送</button>
                  </form>
                </div>
              </article>
            `;
          }).join("") || `<div class="empty-box">该分类暂无聚会，点击右上角发起第一场吧！</div>`}
        </div>
      </div>
    `;

    document.getElementById("btn-toggle-create-event").onclick = () => {
      if (!state.user) return navigate("/login");
      showCreate = !showCreate;
      draw();
    };
    const createForm = document.getElementById("create-event-form");
    if (createForm) {
      createForm.onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const res = await api("/api/events", { method: "POST", body: JSON.stringify(Object.fromEntries(fd.entries())) });
          if (res.points !== undefined && state.user) state.user.points = res.points;
          events.unshift(res.event);
          showCreate = false;
          toast("聚会已发布！+15 积分");
          draw();
        } catch (err) { toast(err?.message || "发布失败"); }
      };
    }
    main.querySelectorAll("[data-evcat]").forEach((b) => {
      b.onclick = () => { activeCat = b.dataset.evcat; draw(); };
    });
    main.querySelectorAll("[data-ev-rsvp]").forEach((b) => {
      b.onclick = async () => {
        if (!state.user) return navigate("/login");
        try {
          const res = await api(`/api/events/${b.dataset.evRsvp}/rsvp`, { method: "POST" });
          if (res.points !== undefined && state.user) state.user.points = res.points;
          const fresh = await api("/api/events");
          events = fresh.events || [];
          toast(res.joined ? `报名成功！${res.added > 0 ? `+${res.added} 积分` : ""}` : "已取消报名");
          draw();
        } catch (err) { toast(err?.message || "操作失败"); }
      };
    });
    main.querySelectorAll("[data-ev-del]").forEach((b) => {
      b.onclick = async () => {
        if (!confirm("确定删除这场聚会活动吗？")) return;
        await api(`/api/events/${b.dataset.evDel}`, { method: "DELETE" });
        events = events.filter((x) => x.id !== Number(b.dataset.evDel));
        toast("已删除活动");
        draw();
      };
    });
    main.querySelectorAll(".ev-comment-form").forEach((f) => {
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (!state.user) return navigate("/login");
        const content = new FormData(f).get("content");
        await api(`/api/events/${f.dataset.evCid}/comments`, { method: "POST", body: JSON.stringify({ content }) });
        const fresh = await api("/api/events");
        events = fresh.events || [];
        toast("留言已发送！");
        draw();
      };
    });
  }

  draw();
}
