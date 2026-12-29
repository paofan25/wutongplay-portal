import { svgIcon } from "./icons.js";
import { renderPromoKitSection, bindPromoKitEvents } from "./promo_kit.js";

export function openGiftShopModal({ targetUser, state, api, toast, esc, onSent }) {
  const gifts = state.giftCatalog || [];
  let selectedId = gifts[0]?.id || "flower";
  const root = document.getElementById("modal-root");

  function draw() {
    root.innerHTML = `
      <div class="modal-backdrop" id="gift-bg">
        <div class="modal-box" style="max-width:520px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <h3 style="margin:0;">送礼物给 ${esc(targetUser.nickname)}</h3>
            <button class="btn btn-sm btn-outline" id="gift-close">${svgIcon("close", 14)}</button>
          </div>
          <div style="font-size:12.5px;color:var(--ink-soft);margin-bottom:10px;">
            当前可用点数：<strong style="color:var(--accent);font-family:var(--font-mono);">${state.user?.points || 0}</strong> 点
          </div>
          <div class="gift-grid">
            ${gifts.map((g) => `
              <div class="gift-option ${selectedId === g.id ? "active" : ""}" data-pick-gift="${esc(g.id)}">
                <div style="font-weight:700;font-size:13.5px;">${esc(g.name)}</div>
                <div style="font-family:var(--font-mono);font-size:12px;color:var(--accent);margin:2px 0;">${g.cost === 0 ? "免费 (1小时冷却)" : `${g.cost} 点数`}</div>
                <div style="font-size:11.5px;color:var(--ink-muted);">魅力 +${g.charm} · 对方 +${g.backPoints}点</div>
              </div>`).join("")}
          </div>
          <form id="gift-send-form" style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">
            <input class="input-field" name="note" placeholder="附上一句祝福或贴贴留言（可选）" />
            <button class="btn btn-primary" type="submit">${svgIcon("flower", 14)} 确认赠送</button>
          </form>
        </div>
      </div>
    `;
    document.getElementById("gift-close").onclick = () => (root.innerHTML = "");
    root.querySelectorAll("[data-pick-gift]").forEach((el) => {
      el.onclick = () => { selectedId = el.dataset.pickGift; draw(); };
    });
    document.getElementById("gift-send-form").onsubmit = async (e) => {
      e.preventDefault();
      try {
        const note = new FormData(e.target).get("note");
        const res = await api(`/api/users/${targetUser.username}/gift`, {
          method: "POST",
          body: JSON.stringify({ gift_id: selectedId, note }),
        });
        if (state.user && res.sender_points !== undefined) state.user.points = res.sender_points;
        root.innerHTML = "";
        toast("礼物已送达！");
        if (onSent) onSent(res);
      } catch (err) { toast(err.message); }
    };
  }
  draw();
}

export async function renderStoreHub({ state, api, toast, esc, avatarHtml, navigate }) {
  const data = await api("/api/economy/overview");
  const reqTab = new URLSearchParams(window.location.search).get("tab");
  let activeTab = ["games", "invite", "recharge", "vip"].includes(reqTab) ? reqTab : "games";
  const ownedSet = new Set((data.ownedGames || []).map((g) => g.game_slug));

  function draw() {
    const us = data.userStats;
    const capPct = us ? Math.min(100, Math.round((us.points / us.cap) * 100)) : 0;
    const inviteLink = data.invite?.code ? `${window.location.origin}/register?invite=${data.invite.code}` : "";

    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="panel" style="margin-bottom:18px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px;">
            <div>
              <h1 style="margin:0;font-size:21px;display:flex;align-items:center;gap:8px;">
                点数中心 · 兑换 · 邀请有礼
                ${us?.isVip ? `<span class="vip-badge">VIP 会员</span>` : ""}
              </h1>
              ${us ? `
                <div style="font-size:13px;color:var(--ink-soft);margin-top:4px;">
                  当前点数：<strong style="font-family:var(--font-mono);color:var(--accent);font-size:16px;">${us.points}</strong> / ${us.cap}
                  ${us.isVip ? `（VIP 有效期至 ${esc(us.vip_until)} · 双倍签到）` : `（普通上限 5,000，开通 VIP 提至 25,000）`}
                </div>
                <div class="cap-bar-track" style="max-width:360px;"><div class="cap-bar-fill" style="width:${capPct}%;"></div></div>
              ` : `<p style="margin:4px 0 0;font-size:13px;color:var(--ink-soft);">登录后即可用点数兑换自研游戏、送礼物、邀请好友赚点数或兑换卡密~</p>`}
            </div>
            <form id="redeem-code-form" style="display:flex;gap:6px;align-items:center;">
              <input class="input-field" name="code" placeholder="输入点数/VIP卡密（如 WUTONG2026）" style="width:220px;" required />
              <button class="btn btn-sm btn-primary" type="submit">兑换卡密</button>
            </form>
          </div>
          <div class="tab-pills" style="margin-top:14px;">
            <button class="tab-pill ${activeTab === "games" ? "active" : ""}" data-etab="games">点数兑换游戏</button>
            <button class="tab-pill ${activeTab === "invite" ? "active" : ""}" data-etab="invite">邀请有礼</button>
            <button class="tab-pill ${activeTab === "recharge" ? "active" : ""}" data-etab="recharge">点数充值</button>
            <button class="tab-pill ${activeTab === "vip" ? "active" : ""}" data-etab="vip">VIP 会员特权</button>
          </div>
        </div>
        <div id="eco-tab-body"></div>
      </div>
    `;

    document.querySelectorAll("[data-etab]").forEach((b) => (b.onclick = () => { activeTab = b.dataset.etab; draw(); }));
    document.getElementById("redeem-code-form").onsubmit = async (e) => {
      e.preventDefault();
      if (!state.user) return navigate("/login");
      try {
        const res = await api("/api/economy/redeem-code", { method: "POST", body: JSON.stringify({ code: new FormData(e.target).get("code") }) });
        state.user.points = res.points;
        toast(`兑换成功！获得 +${res.added} 点${res.vip_days ? ` + ${res.vip_days}天VIP` : ""}`);
        renderStoreHub({ state, api, toast, esc, avatarHtml, navigate });
      } catch (err) { toast(err.message); }
    };

    const body = document.getElementById("eco-tab-body");

    if (activeTab === "games") {
      body.innerHTML = `
        <div class="grid-4">
          ${state.games.map((g) => {
            const isFree = Number(g.price_cny) === 0;
            const cost = isFree ? 0 : Math.max(120, Math.round((Number(g.price_cny) || 18) * 15));
            const owned = ownedSet.has(g.slug);
            return `
              <div class="game-card">
                <div class="game-cover-wrap" data-game-detail="${esc(g.slug)}" style="cursor:pointer;">
                  <img src="${esc(g.cover_url)}" alt="${esc(g.title_zh)}" loading="lazy" />
                  <span class="game-badge">${isFree ? "免费试玩" : `${cost} 点`}</span>
                  ${owned ? `<span class="game-badge-right">已拥有</span>` : ""}
                </div>
                <div class="game-body">
                  <h3 class="game-title">${esc(g.title_zh)}</h3>
                  <div class="game-actions">
                    ${g.webgl_playable ? `<a href="/arcade?play=${esc(g.slug)}" data-nav class="btn btn-sm btn-primary" style="flex:1;">免费直玩</a>` : ""}
                    ${owned
                      ? `<a href="/api/download/${esc(g.slug)}" class="btn btn-sm btn-secondary" style="flex:1;">下载作品</a>`
                      : `<button class="btn btn-sm btn-outline" data-redeem-game="${esc(g.slug)}" style="flex:1;">${isFree ? "0点入库" : `${cost} 点兑换`}</button>`}
                  </div>
                </div>
              </div>`;
          }).join("")}
        </div>
      `;
      body.querySelectorAll("[data-redeem-game]").forEach((b) => {
        b.onclick = async () => {
          if (!state.user) return navigate("/login");
          try {
            const res = await api("/api/economy/redeem-game", { method: "POST", body: JSON.stringify({ game_slug: b.dataset.redeemGame }) });
            state.user.points = res.points;
            toast("兑换成功！已解锁永久下载");
            renderStoreHub({ state, api, toast, esc, avatarHtml, navigate });
          } catch (err) { toast(err.message); }
        };
      });
    } else if (activeTab === "invite") {
      if (!state.user) {
        body.innerHTML = `<div class="panel"><p>请先<a href="/login" data-nav style="color:var(--accent);font-weight:700;">登录</a>查看你的专属邀请码与里程碑奖励~</p></div>`;
        return;
      }
      const inv = data.invite;
      body.innerHTML = `
        <div class="panel" style="margin-bottom:16px;">
          <h3 style="margin-top:0;">我的专属邀请码</h3>
          <p style="font-size:13px;color:var(--ink-soft);">好友通过你的链接注册：<strong>好友得 +80 点</strong>，<strong>你得 +150 点（VIP 得 +220 点）</strong>！</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <span style="font-family:var(--font-mono);font-size:18px;font-weight:800;padding:6px 14px;background:var(--blush);border:1px solid #F4CED8;border-radius:6px;">${esc(inv.code)}</span>
            <button class="btn btn-sm btn-primary" id="btn-copy-inv-link">${svgIcon("copy", 13)} 复制专属邀请链接</button>
          </div>
        </div>
        <div class="panel" style="margin-bottom:16px;">
          <h3 style="margin-top:0;">补填好友邀请码</h3>
          ${inv.invitedBy
            ? `<p style="margin:0;font-size:13.5px;color:var(--mint);font-weight:700;">已绑定邀请人：${esc(inv.invitedBy.nickname)} (@${esc(inv.invitedBy.username)}) · 邀请码 ${esc(inv.invitedBy.invite_code)} ✓</p>`
            : `
              <p style="font-size:13px;color:var(--ink-soft);margin-top:0;">注册时忘了填邀请码？可在此补填一次：<strong>你得 +80 点</strong>，<strong>好友得 +150 点（VIP +220 点）</strong>。</p>
              <form id="bind-invite-form" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                <input class="input-field" name="invite_code" placeholder="输入好友的邀请码（如 WT12345）" required style="max-width:240px;text-transform:uppercase;" />
                <button type="submit" class="btn btn-sm btn-primary">补填并领 +80 点</button>
              </form>
            `}
        </div>
        <div class="milestone-grid" style="margin-bottom:16px;">
          ${data.inviteMilestones.map((m) => {
            const claimed = inv.claimedMilestones.includes(m.count);
            const ready = inv.count >= m.count && !claimed;
            return `
              <div class="milestone-card">
                <div style="font-weight:700;font-size:14px;">${esc(m.label)}</div>
                <div style="font-family:var(--font-mono);color:var(--accent);font-weight:800;margin:4px 0;">+${m.points} 点${m.vipDays ? ` + ${m.vipDays}天VIP` : ""}</div>
                <div style="font-size:12px;color:var(--ink-muted);margin-bottom:8px;">进度：${Math.min(inv.count, m.count)} / ${m.count}</div>
                ${claimed ? `<span class="board-tag">已领取 ✓</span>` : ready ? `<button class="btn btn-sm btn-primary" data-claim-ms="${m.count}">领取奖励</button>` : `<span class="board-tag">未达成</span>`}
              </div>`;
          }).join("")}
        </div>
        <div class="panel">
          <h3 style="margin-top:0;">已邀请的好友 (${inv.count})</h3>
          ${inv.invitees.map((u) => `<div class="match-row"><div style="display:flex;align-items:center;gap:8px;">${avatarHtml(u, 26)} <a href="/user/${esc(u.username)}" data-nav style="font-weight:700;">${esc(u.nickname)}</a></div><span style="font-family:var(--font-mono);color:var(--accent);">+${u.reward_points} 点</span></div>`).join("") || `<p style="font-size:13px;color:var(--ink-muted);">还没有邀请记录，快把链接发给 VRC 好友吧~</p>`}
        </div>
        ${renderPromoKitSection({ inviteCode: inv.code, nickname: state.user?.nickname || "社员", esc })}
      `;
      bindPromoKitEvents({ container: body, inviteCode: inv.code, nickname: state.user?.nickname || "社员", toast });
      document.getElementById("btn-copy-inv-link").onclick = () => {
        navigator.clipboard?.writeText(inviteLink);
        toast("专属邀请链接已复制！");
      };
      const bindInvForm = document.getElementById("bind-invite-form");
      if (bindInvForm) {
        bindInvForm.onsubmit = async (e) => {
          e.preventDefault();
          const code = new FormData(e.target).get("invite_code");
          try {
            const res = await api("/api/invites/bind", { method: "POST", body: JSON.stringify({ invite_code: code }) });
            state.user.points = res.points;
            state.user.invited_by = res.inviter.id;
            toast(`补填成功！已绑定 ${res.inviter.nickname}，获得 +${res.added} 点！`);
            renderStoreHub({ state, api, toast, esc, avatarHtml, navigate });
          } catch (err) {
            toast(err?.message || "补填失败");
          }
        };
      }
      body.querySelectorAll("[data-claim-ms]").forEach((b) => {
        b.onclick = async () => {
          const res = await api("/api/invites/claim", { method: "POST", body: JSON.stringify({ milestone: Number(b.dataset.claimMs) }) });
          state.user.points = res.points;
          toast(`里程碑奖励已到账！+${res.added} 点`);
          renderStoreHub({ state, api, toast, esc, avatarHtml, navigate });
        };
      });
    } else if (activeTab === "recharge") {
      body.innerHTML = `
        <div class="grid-4" style="margin-bottom:16px;">
          ${data.rechargePacks.map((p) => `
            <div class="panel" style="text-align:center;">
              <div style="font-weight:800;font-size:16px;">${esc(p.title)}</div>
              ${p.bonus ? `<span class="pin-tag">${esc(p.bonus)}</span>` : ""}
              <div style="font-family:var(--font-mono);font-size:22px;font-weight:800;color:var(--accent);margin:10px 0;">¥${p.amount_cny}</div>
              <button class="btn btn-sm btn-primary" data-buy-pack="${esc(p.key)}" style="width:100%;">下单充值</button>
            </div>`).join("")}
        </div>
        ${data.orders.length ? `
          <div class="panel">
            <h3 style="margin-top:0;">我的充值订单</h3>
            ${data.orders.map((o) => `
              <div class="match-row">
                <div><strong>${esc(o.title)}</strong> <small style="color:var(--ink-muted);">(${esc(o.order_no)} · ¥${o.amount_cny})</small></div>
                <div style="display:flex;align-items:center;gap:6px;">
                  <span class="status-badge ${o.status === "paid" ? "status-active" : "status-muted"}">${o.status === "paid" ? "已到账" : "待确认"}</span>
                  ${o.status !== "paid" ? `<button class="btn btn-sm btn-outline" data-verify-ord="${esc(o.order_no)}">核验到账</button>` : ""}
                </div>
              </div>`).join("")}
          </div>` : ""}
      `;
      body.querySelectorAll("[data-buy-pack]").forEach((b) => {
        b.onclick = async () => {
          if (!state.user) return navigate("/login");
          const res = await api("/api/economy/order", { method: "POST", body: JSON.stringify({ item_type: "points", item_key: b.dataset.buyPack }) });
          openAfdianPayModal({
            order: res.order,
            afdianPayUrl: res.afdianPayUrl,
            afdian: res.afdian,
            api,
            toast,
            esc,
            onVerified: () => renderStoreHub({ state, api, toast, esc, avatarHtml, navigate }),
          });
        };
      });
      body.querySelectorAll("[data-verify-ord]").forEach((b) => {
        b.onclick = async () => {
          try {
            const res = await api(`/api/economy/order/${encodeURIComponent(b.dataset.verifyOrd)}/verify-afdian`, { method: "POST" });
            if (res.paid) {
              if (state.user) state.user.points = res.points;
              toast("核验成功！点数已到账");
              renderStoreHub({ state, api, toast, esc, avatarHtml, navigate });
            } else {
              toast("暂未查询到该订单的付款记录，请确认已在爱发电完成支付且备注订单号");
            }
          } catch (err) { toast(err.message); }
        };
      });
    } else if (activeTab === "vip") {
      body.innerHTML = `
        <div class="grid-3">
          ${data.vipPlans.map((v) => `
            <div class="panel">
              <span class="vip-badge">VIP</span>
              <h3 style="margin:8px 0 4px;">${esc(v.title)}</h3>
              <p style="font-size:13px;color:var(--ink-soft);min-height:40px;">${esc(v.desc)}</p>
              <div style="font-family:var(--font-mono);font-size:22px;font-weight:800;color:var(--accent);margin:10px 0;">¥${v.amount_cny} <small style="font-size:12px;color:var(--ink-muted);">赠 ${v.bonus_points} 点</small></div>
              <button class="btn btn-sm btn-primary" data-buy-vip="${esc(v.key)}" style="width:100%;">开通 VIP</button>
            </div>`).join("")}
        </div>
      `;
      body.querySelectorAll("[data-buy-vip]").forEach((b) => {
        b.onclick = async () => {
          if (!state.user) return navigate("/login");
          const res = await api("/api/economy/order", { method: "POST", body: JSON.stringify({ item_type: "vip", item_key: b.dataset.buyVip }) });
          openAfdianPayModal({
            order: res.order,
            afdianPayUrl: res.afdianPayUrl,
            afdian: res.afdian,
            api,
            toast,
            esc,
            onVerified: () => renderStoreHub({ state, api, toast, esc, avatarHtml, navigate }),
          });
        };
      });
    }
  }
  draw();
}

function openAfdianPayModal({ order, afdianPayUrl, afdian, api, toast, esc, onVerified }) {
  const root = document.getElementById("modal-root");
  root.innerHTML = `
    <div class="modal-backdrop" id="af-pay-bg">
      <div class="modal-box" style="max-width:480px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <h3 style="margin:0;">爱发电订单支付</h3>
          <button class="btn btn-sm btn-outline" id="af-pay-close">${svgIcon("close", 14)}</button>
        </div>
        <div style="background:var(--paper);border:1px solid var(--border);border-radius:8px;padding:12px;margin-bottom:12px;">
          <div style="font-size:13px;color:var(--ink-soft);">商品：<strong>${esc(order.title)}</strong></div>
          <div style="font-size:20px;font-weight:800;color:var(--accent);font-family:var(--font-mono);margin:4px 0;">¥${order.amount_cny}</div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;">
            <span style="font-size:12.5px;">订单号：<code style="font-weight:700;">${esc(order.order_no)}</code></span>
            <button type="button" class="btn btn-sm btn-outline" id="af-copy-ord">${svgIcon("copy", 12)} 复制订单号</button>
          </div>
        </div>
        <ol style="margin:0 0 14px;padding-left:18px;font-size:12.5px;color:var(--ink-soft);line-height:1.7;">
          <li>点击下方按钮前往爱发电完成 <strong>¥${order.amount_cny}</strong> 支付（若在主页赞助，请在留言/备注中粘贴订单号 <code>${esc(order.order_no)}</code>）。</li>
          <li>付款后系统将通过爱发电回调自动到账；若未自动刷新，可点击下方「我已付款 · 立即核验」。</li>
        </ol>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${afdianPayUrl ? `<a href="${esc(afdianPayUrl)}" target="_blank" rel="noopener" class="btn btn-primary" style="flex:1;justify-content:center;">前往爱发电支付</a>` : `<span style="font-size:12px;color:var(--ink-muted);">站长暂未配置爱发电主页链接，请联系站长核销订单号。</span>`}
          <button type="button" class="btn btn-outline" id="af-verify-now" style="flex:1;">我已付款 · 立即核验</button>
        </div>
      </div>
    </div>
  `;
  document.getElementById("af-pay-close").onclick = () => (root.innerHTML = "");
  document.getElementById("af-copy-ord").onclick = () => {
    navigator.clipboard?.writeText(order.order_no);
    toast("订单号已复制：" + order.order_no);
  };
  document.getElementById("af-verify-now").onclick = async () => {
    try {
      const res = await api(`/api/economy/order/${encodeURIComponent(order.order_no)}/verify-afdian`, { method: "POST" });
      if (res.paid) {
        root.innerHTML = "";
        toast("核验成功！点数/VIP 已到账");
        if (onVerified) onVerified();
      } else {
        toast("暂未查询到付款记录，请稍等几秒再点核验");
      }
    } catch (err) { toast(err.message); }
  };
}

export async function renderLiveHub({ state, api, toast, esc, avatarHtml, navigate }) {
  const [liveData, postsData] = await Promise.all([api("/api/live"), api("/api/forum/posts")]);
  const videoPosts = (postsData.posts || []).filter((p) => /\[(video|bili|yt):/i.test(p.content || "")).slice(0, 6);
  let showForm = false;

  function draw() {
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="panel" style="margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <h1 style="margin:0;font-size:20px;display:flex;align-items:center;gap:8px;"><span class="live-badge"><span class="online-dot" style="background:#C94040;"></span> LIVE</span> 视频与直播实况中心</h1>
            <p style="margin:4px 0 0;font-size:13px;color:var(--ink-soft);">零成本外链实况方案：支持 B站直播 / Twitch / YouTube Live 与 VRC 跑图房间，也支持在论坛发帖上传视频</p>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-sm btn-primary" id="btn-toggle-live-form">+ 发起直播挂牌</button>
            <a href="/forum" data-nav class="btn btn-sm btn-outline">去论坛发视频</a>
          </div>
        </div>

        ${showForm ? `
          <form id="live-create-form" class="panel" style="margin-bottom:18px;display:flex;flex-direction:column;gap:10px;">
            <h3 style="margin:0;font-size:15.5px;">挂牌你的直播间</h3>
            <div class="grid-2" style="gap:10px;">
              <input class="input-field" name="title" placeholder="直播标题（如：今晚 VRC 跑图听雨）" required />
              <input class="input-field" name="stream_url" placeholder="直播间链接（https://live.bilibili.com/... 或 Twitch/YouTube）" required />
            </div>
            <input class="input-field" name="vrc_world_url" placeholder="当前所在 VRC 世界链接（可选，方便观众一起进图）" />
            <div style="display:flex;gap:8px;">
              <button class="btn btn-sm btn-primary" type="submit">立即开播挂牌</button>
              <button class="btn btn-sm btn-outline" type="button" id="btn-cancel-live">取消</button>
            </div>
          </form>` : ""}

        <div class="grid-3" style="margin-bottom:24px;">
          ${(liveData.streams || []).map((s) => `
            <div class="game-card">
              <div class="game-cover-wrap">
                ${s.embed_url
                  ? `<iframe src="${esc(s.embed_url)}" style="width:100%;height:100%;border:none;" allowfullscreen></iframe>`
                  : `<img src="${esc(s.cover_url || "/assets/vrc/dorm_cover.jpg")}" alt="${esc(s.title)}" />`}
                <span class="game-badge">${esc(s.platform.toUpperCase())}</span>
              </div>
              <div class="game-body">
                <h3 class="game-title">${esc(s.title)}</h3>
                <div style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--ink-soft);">
                  ${avatarHtml(s, 22)} <a href="/user/${esc(s.username)}" data-nav style="font-weight:700;">${esc(s.nickname)}</a>
                </div>
                <div class="game-actions">
                  <a href="${esc(s.stream_url)}" target="_blank" class="btn btn-sm btn-primary" style="flex:1;">前往直播间</a>
                  ${s.vrc_world_url ? `<a href="${esc(s.vrc_world_url)}" target="_blank" class="btn btn-sm btn-outline">进 VRC 房间</a>` : ""}
                  ${state.user && (state.user.id === s.user_id || state.user.role === "admin") ? `<button class="btn btn-sm btn-danger" data-del-live="${s.id}">下播</button>` : ""}
                </div>
              </div>
            </div>`).join("")}
        </div>

        <div class="panel">
          <div class="panel-head"><h3 class="panel-title">站内视频帖精选</h3><a href="/forum" data-nav class="panel-more">全部帖子 →</a></div>
          ${videoPosts.map((p) => `<div class="post-row" data-open-post="${p.id}"><div class="post-row-body"><div class="post-row-title">${esc(p.title)}</div><div class="post-row-meta"><span>${esc(p.author_name)}</span><span>${esc(p.created_at)}</span></div></div></div>`).join("") || `<p style="font-size:13px;color:var(--ink-muted);">暂无视频帖，点击右上角「去论坛发视频」即可上传 MP4 或嵌入 B站视频~</p>`}
        </div>
      </div>
    `;

    document.getElementById("btn-toggle-live-form").onclick = () => {
      if (!state.user) return navigate("/login");
      showForm = !showForm;
      draw();
    };
    const cancelBtn = document.getElementById("btn-cancel-live");
    if (cancelBtn) cancelBtn.onclick = () => { showForm = false; draw(); };
    const form = document.getElementById("live-create-form");
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api("/api/live", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(form))) });
          toast("直播间已挂牌！");
          renderLiveHub({ state, api, toast, esc, avatarHtml, navigate });
        } catch (err) { toast(err.message); }
      };
    }
    document.querySelectorAll("[data-del-live]").forEach((b) => (b.onclick = async () => {
      await api(`/api/live/${b.dataset.delLive}`, { method: "DELETE" });
      toast("已下播");
      renderLiveHub({ state, api, toast, esc, avatarHtml, navigate });
    }));
    document.querySelectorAll("[data-open-post]").forEach((el) => (el.onclick = () => navigate(`/forum/${el.dataset.openPost}`)));
  }
  draw();
}
