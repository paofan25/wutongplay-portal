// Admin Console ES Module
import { renderPromoKitSection, bindPromoKitEvents } from "./promo_kit.js";

export async function renderAdminPage({ state, api, toast, esc, navigate }) {
  const main = document.getElementById("main-content");
  if (!state.user || state.user.role !== "admin") {
    main.innerHTML = `
      <div class="container section-block">
        <div class="white-card" style="text-align:center;padding:40px;">
          <h2>🔒 仅管理员可访问后台</h2>
          <p style="color:#64748b;">请使用管理员账号登录后访问。</p>
          <button class="btn btn-gold" id="go-login-admin">前往登录</button>
        </div>
      </div>
    `;
    document.getElementById("go-login-admin").onclick = () => navigate("/login");
    return;
  }

  let activeTab = "users";
  let userSearch = "";
  let userStatus = "";

  const tabs = [
    { id: "overview", label: "数据总览" },
    { id: "users", label: "账号管理" },
    { id: "content", label: "论坛与评论审核" },
    { id: "tickets", label: "客服工单" },
    { id: "games", label: "游戏与支付链接" },
    { id: "vrc", label: "VRChat 地图管理" },
    { id: "economy", label: "点数订单与卡密" },
    { id: "site", label: "站点与域名设置" },
  ];

  async function renderTab() {
    main.innerHTML = `
      <div class="container section-block admin-layout">
        <div class="white-card" style="align-self:start;">
          <h3 style="margin-top:0;">管理员后台</h3>
          ${tabs
            .map(
              (t) => `<div class="board-item ${activeTab === t.id ? "active" : ""}" data-admtab="${t.id}"><span>${t.label}</span></div>`
            )
            .join("")}
        </div>
        <div class="white-card" id="admin-body">正在加载...</div>
      </div>
    `;

    document.querySelectorAll("[data-admtab]").forEach((el) => {
      el.onclick = () => {
        activeTab = el.dataset.admtab;
        renderTab();
      };
    });

    const bodyEl = document.getElementById("admin-body");

    if (activeTab === "overview") {
      const data = await api("/api/admin/overview");
      const s = data.stats;
      const ret = data.retention || {};
      bodyEl.innerHTML = `
        <h2 style="margin-top:0;">平台数据总览与留存看板</h2>
        <div class="grid-4" style="margin-bottom:18px;">
          <div style="background:var(--paper);padding:14px;border-radius:8px;border:1px solid var(--border);"><div>总用户</div><strong style="font-size:24px;color:var(--accent);">${s.usersTotal}</strong></div>
          <div style="background:var(--paper);padding:14px;border-radius:8px;border:1px solid var(--border);"><div>今日 UV / DAU</div><strong style="font-size:22px;color:#0284c7;">${ret.todayUv || 0} / ${ret.todayDau || 0}</strong></div>
          <div style="background:var(--paper);padding:14px;border-radius:8px;border:1px solid var(--border);"><div>次日留存率</div><strong style="font-size:24px;color:#10b981;">${ret.d1RetentionPct || 0}%</strong></div>
          <div style="background:var(--paper);padding:14px;border-radius:8px;border:1px solid var(--border);"><div>今日签到 / 待处理工单</div><strong style="font-size:20px;">${ret.todayCheckins || 0} / <span style="color:var(--danger);">${s.ticketsOpen}</span></strong></div>
        </div>
        ${(ret.days7 || []).length ? `
          <h3>近 7 天活跃与留存趋势</h3>
          <table class="admin-table" style="margin-bottom:18px;">
            <thead><tr><th>日期</th><th>总访客(UV)</th><th>登录活跃(DAU)</th><th>新注册</th><th>签到数</th><th>投票数</th></tr></thead>
            <tbody>
              ${ret.days7.map((d) => `<tr><td>${esc(d.date)}</td><td>${d.uv}</td><td>${d.dau}</td><td>${d.newUsers}</td><td>${d.checkins}</td><td>${d.pollVotes}</td></tr>`).join("")}
            </tbody>
          </table>
        ` : ""}
        ${(ret.topPaths || []).length ? `
          <h3>近 7 天热门页面 Top 8</h3>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px;">
            ${ret.topPaths.map((p) => `<span class="board-tag">${esc(p.last_path || "/")} · ${p.hits} 次</span>`).join("")}
          </div>
        ` : ""}
        <h3>最近注册用户</h3>
        <table class="admin-table">
          <thead><tr><th>ID</th><th>用户名</th><th>昵称</th><th>身份</th><th>状态</th><th>积分</th></tr></thead>
          <tbody>
            ${data.recentUsers
              .map(
                (u) => `<tr><td>${u.id}</td><td>@${esc(u.username)}</td><td>${esc(u.nickname)}</td><td>${esc(u.role)}</td><td><span class="status-badge status-${u.status}">${u.status}</span></td><td>${u.points}</td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      `;
      return;
    }

    if (activeTab === "users") {
      const qs = new URLSearchParams();
      if (userSearch) qs.set("q", userSearch);
      if (userStatus) qs.set("status", userStatus);
      const data = await api(`/api/admin/users?${qs.toString()}`);

      bodyEl.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:14px;">
          <h2 style="margin:0;">账号管理系统 (${data.users.length})</h2>
          <button class="btn btn-primary btn-sm" id="adm-create-user">新建账号</button>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <input class="input-field" id="adm-u-search" value="${esc(userSearch)}" placeholder="搜索用户名、昵称、邮箱..." style="max-width:260px;" />
          <select class="input-field" id="adm-u-status" style="max-width:150px;">
            <option value="">全部状态</option>
            <option value="active" ${userStatus === "active" ? "selected" : ""}>正常 (active)</option>
            <option value="muted" ${userStatus === "muted" ? "selected" : ""}>禁言 (muted)</option>
            <option value="banned" ${userStatus === "banned" ? "selected" : ""}>封禁 (banned)</option>
          </select>
          <button class="btn btn-blue btn-sm" id="adm-u-filter">筛选</button>
        </div>
        <div style="overflow-x:auto;">
          <table class="admin-table">
            <thead>
              <tr><th>账号</th><th>昵称 / 称号</th><th>角色</th><th>状态</th><th>积分</th><th>操作</th></tr>
            </thead>
            <tbody>
              ${data.users
                .map(
                  (u) => `
                <tr>
                  <td><strong>@${esc(u.username)}</strong><br><small style="color:#64748b;">${esc(u.email)}</small></td>
                  <td>${esc(u.nickname)}<br><span class="title-chip">${esc(u.equipped_title || "见习小侦探")}</span></td>
                  <td>${u.role === "admin" ? "👑 管理员" : "普通玩家"}</td>
                  <td><span class="status-badge status-${u.status}">${u.status}</span></td>
                  <td>${u.points}</td>
                  <td>
                    <div style="display:flex;gap:4px;flex-wrap:wrap;">
                      <button class="btn btn-sm btn-blue" data-edit-u='${JSON.stringify({ id: u.id, nickname: u.nickname, email: u.email, role: u.role, status: u.status, points: u.points, equipped_title: u.equipped_title, bio: u.bio })}'>编辑</button>
                      <button class="btn btn-sm btn-outline" data-reset-pw="${u.id}">改密</button>
                      <button class="btn btn-sm btn-outline" data-toggle-mute="${u.id}" data-cur="${u.status}">${u.status === "muted" ? "解禁" : "禁言"}</button>
                      <button class="btn btn-sm btn-danger" data-del-u="${u.id}">删除</button>
                    </div>
                  </td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      `;

      document.getElementById("adm-u-filter").onclick = () => {
        userSearch = document.getElementById("adm-u-search").value.trim();
        userStatus = document.getElementById("adm-u-status").value;
        renderTab();
      };

      document.getElementById("adm-create-user").onclick = () => {
        const root = document.getElementById("modal-root");
        root.innerHTML = `
          <div class="modal-backdrop"><div class="modal-box">
            <h3 style="margin-top:0;">➕ 新建用户账号</h3>
            <form id="adm-new-u-form" style="display:flex;flex-direction:column;gap:10px;">
              <input class="input-field" name="username" placeholder="用户名 (3-24位)" required />
              <input class="input-field" name="nickname" placeholder="昵称" required />
              <input class="input-field" name="email" type="email" placeholder="邮箱" required />
              <input class="input-field" name="password" type="password" placeholder="初始密码 (至少6位)" required />
              <select class="input-field" name="role"><option value="member">普通玩家</option><option value="admin">管理员</option></select>
              <div style="display:flex;gap:8px;"><button class="btn btn-gold" type="submit">创建</button><button class="btn btn-outline" type="button" id="adm-close-m">取消</button></div>
            </form>
          </div></div>
        `;
        document.getElementById("adm-close-m").onclick = () => (root.innerHTML = "");
        document.getElementById("adm-new-u-form").onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api("/api/admin/users", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
            root.innerHTML = "";
            toast("账号创建成功");
            renderTab();
          } catch (err) {
            toast(err.message);
          }
        };
      };

      bodyEl.querySelectorAll("[data-edit-u]").forEach((btn) => {
        btn.onclick = () => {
          const u = JSON.parse(btn.dataset.editU);
          const root = document.getElementById("modal-root");
          root.innerHTML = `
            <div class="modal-backdrop"><div class="modal-box">
              <h3 style="margin-top:0;">✏️ 编辑账号 #${u.id}</h3>
              <form id="adm-edit-u-form" style="display:flex;flex-direction:column;gap:10px;">
                <input class="input-field" name="nickname" value="${esc(u.nickname)}" placeholder="昵称" />
                <input class="input-field" name="email" value="${esc(u.email)}" placeholder="邮箱" />
                <input class="input-field" name="equipped_title" value="${esc(u.equipped_title || "")}" placeholder="佩戴称号" />
                <input class="input-field" name="points" type="number" value="${u.points}" placeholder="积分" />
                <select class="input-field" name="role">
                  <option value="member" ${u.role === "member" ? "selected" : ""}>普通玩家</option>
                  <option value="admin" ${u.role === "admin" ? "selected" : ""}>管理员</option>
                </select>
                <select class="input-field" name="status">
                  <option value="active" ${u.status === "active" ? "selected" : ""}>正常 (active)</option>
                  <option value="muted" ${u.status === "muted" ? "selected" : ""}>禁言 (muted)</option>
                  <option value="banned" ${u.status === "banned" ? "selected" : ""}>封禁 (banned)</option>
                </select>
                <textarea class="input-field" name="bio" rows="2">${esc(u.bio || "")}</textarea>
                <div style="display:flex;gap:8px;"><button class="btn btn-blue" type="submit">保存</button><button class="btn btn-outline" type="button" id="adm-close-m">取消</button></div>
              </form>
            </div></div>
          `;
          document.getElementById("adm-close-m").onclick = () => (root.innerHTML = "");
          document.getElementById("adm-edit-u-form").onsubmit = async (e) => {
            e.preventDefault();
            try {
              await api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
              root.innerHTML = "";
              toast("账号已更新");
              renderTab();
            } catch (err) {
              toast(err.message);
            }
          };
        };
      });

      bodyEl.querySelectorAll("[data-reset-pw]").forEach((btn) => {
        btn.onclick = async () => {
          const pw = prompt("请输入新密码（至少6位）：");
          if (!pw) return;
          try {
            await api(`/api/admin/users/${btn.dataset.resetPw}/reset-password`, { method: "POST", body: JSON.stringify({ password: pw }) });
            toast("密码已重置并强制下线");
          } catch (err) {
            toast(err.message);
          }
        };
      });

      bodyEl.querySelectorAll("[data-toggle-mute]").forEach((btn) => {
        btn.onclick = async () => {
          const next = btn.dataset.cur === "muted" ? "active" : "muted";
          try {
            await api(`/api/admin/users/${btn.dataset.toggleMute}`, { method: "PATCH", body: JSON.stringify({ status: next }) });
            toast(next === "muted" ? "已禁言" : "已解除禁言");
            renderTab();
          } catch (err) {
            toast(err.message);
          }
        };
      });

      bodyEl.querySelectorAll("[data-del-u]").forEach((btn) => {
        btn.onclick = async () => {
          if (!confirm("确定永久删除该账号及其全部帖子？")) return;
          try {
            await api(`/api/admin/users/${btn.dataset.delU}`, { method: "DELETE" });
            toast("账号已删除");
            renderTab();
          } catch (err) {
            toast(err.message);
          }
        };
      });
      return;
    }

    if (activeTab === "content") {
      const [pRes, rRes] = await Promise.all([api("/api/admin/posts"), api("/api/admin/reviews")]);
      bodyEl.innerHTML = `
        <h2 style="margin-top:0;">💬 论坛帖子与游戏评论审核</h2>
        <h3>帖子列表 (${pRes.posts.length})</h3>
        <table class="admin-table" style="margin-bottom:20px;">
          <thead><tr><th>标题</th><th>作者</th><th>版块</th><th>操作</th></tr></thead>
          <tbody>
            ${pRes.posts
              .slice(0, 15)
              .map(
                (p) => `
              <tr>
                <td>${p.is_pinned ? "📌 " : ""}${esc(p.title)}</td>
                <td>${esc(p.author_name)}</td>
                <td>${esc(p.board_name)}</td>
                <td>
                  <button class="btn btn-sm btn-outline" data-pin-p="${p.id}" data-cur="${p.is_pinned}">${p.is_pinned ? "取消置顶" : "置顶"}</button>
                  <button class="btn btn-sm btn-danger" data-del-p="${p.id}">删除</button>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
        <h3>游戏评论 (${rRes.reviews.length})</h3>
        <table class="admin-table">
          <thead><tr><th>游戏</th><th>用户</th><th>评分</th><th>内容</th><th>操作</th></tr></thead>
          <tbody>
            ${rRes.reviews
              .slice(0, 15)
              .map(
                (r) => `<tr><td>${esc(r.game_slug)}</td><td>${esc(r.nickname)}</td><td>⭐${r.rating}</td><td>${esc(r.content)}</td><td><button class="btn btn-sm btn-danger" data-del-r="${r.id}">删除</button></td></tr>`
              )
              .join("")}
          </tbody>
        </table>
      `;
      bodyEl.querySelectorAll("[data-pin-p]").forEach((btn) => {
        btn.onclick = async () => {
          await api(`/api/admin/posts/${btn.dataset.pinP}`, { method: "PATCH", body: JSON.stringify({ is_pinned: btn.dataset.cur === "0" }) });
          toast("已更新置顶状态");
          renderTab();
        };
      });
      bodyEl.querySelectorAll("[data-del-p]").forEach((btn) => {
        btn.onclick = async () => {
          await api(`/api/forum/posts/${btn.dataset.delP}`, { method: "DELETE" });
          toast("帖子已删除");
          renderTab();
        };
      });
      bodyEl.querySelectorAll("[data-del-r]").forEach((btn) => {
        btn.onclick = async () => {
          await api(`/api/admin/reviews/${btn.dataset.delR}`, { method: "DELETE" });
          toast("评论已删除");
          renderTab();
        };
      });
      return;
    }

    if (activeTab === "tickets") {
      const data = await api("/api/admin/tickets");
      bodyEl.innerHTML = `
        <h2 style="margin-top:0;">📮 客服工单 (${data.tickets.length})</h2>
        <table class="admin-table">
          <thead><tr><th>提交人</th><th>分类</th><th>内容</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            ${data.tickets
              .map(
                (t) => `
              <tr>
                <td>${esc(t.name)}<br><small>${esc(t.email)}</small></td>
                <td>${esc(t.category)}</td>
                <td>${esc(t.message)}</td>
                <td><span class="status-badge ${t.status === "resolved" ? "status-active" : "status-muted"}">${t.status}</span></td>
                <td><button class="btn btn-sm btn-blue" data-res-t="${t.id}">${t.status === "resolved" ? "重开" : "标记已处理"}</button></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      `;
      bodyEl.querySelectorAll("[data-res-t]").forEach((btn) => {
        btn.onclick = async () => {
          const next = btn.textContent.includes("重开") ? "open" : "resolved";
          await api(`/api/admin/tickets/${btn.dataset.resT}`, { method: "PATCH", body: JSON.stringify({ status: next }) });
          toast("工单状态已更新");
          renderTab();
        };
      });
      return;
    }

    if (activeTab === "games") {
      const data = await api("/api/admin/games");
      bodyEl.innerHTML = `
        <h2 style="margin-top:0;">🎮 游戏定价与支付直链配置</h2>
        <table class="admin-table">
          <thead><tr><th>游戏</th><th>CNY / USD</th><th>外部下载直链 / 支付链接</th><th>操作</th></tr></thead>
          <tbody>
            ${data.games
              .slice(0, 20)
              .map(
                (g) => `
              <tr>
                <td><strong>${esc(g.title_zh)}</strong><br><small>${esc(g.slug)}</small></td>
                <td>¥${g.price_cny} / $${g.price_usd}</td>
                <td><small>${esc(g.checkout_url || "未设置支付链接")}</small></td>
                <td><button class="btn btn-sm btn-blue" data-cfg-g="${esc(g.slug)}" data-cny="${g.price_cny}" data-usd="${g.price_usd}" data-co="${esc(g.checkout_url || "")}">配置</button></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      `;
      bodyEl.querySelectorAll("[data-cfg-g]").forEach((btn) => {
        btn.onclick = async () => {
          const co = prompt(`输入 ${btn.dataset.cfgG} 的支付链接 (Creem / Stripe URL)：`, btn.dataset.co);
          if (co === null) return;
          await api(`/api/admin/games/${btn.dataset.cfgG}`, { method: "PATCH", body: JSON.stringify({ checkout_url: co }) });
          toast("游戏支付链接已保存");
          renderTab();
        };
      });
      return;
    }

    if (activeTab === "vrc") {
      const data = await api("/api/vrc");
      bodyEl.innerHTML = `
        <div style="padding:12px;background:var(--paper);border:1px solid var(--border);border-radius:8px;margin-bottom:16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
            <strong>VRChat 真实在线状态同步</strong>
            <span class="status-badge" id="adm-vrc-auth-badge">检测中...</span>
          </div>
          <p style="margin:0 0 8px;font-size:12px;color:var(--ink-soft);">绑定一个 VRChat 账号（或粘贴 <code>auth=authcookie_...</code>）后，即可自动同步所有填了 VRChat 主页链接社员的真实游戏在线/不在线状态与所在世界。</p>
          <form id="adm-vrc-cookie-form" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <input class="input-field" name="cookie" placeholder="粘贴 VRChat auth=authcookie_..." style="flex:1;min-width:200px;" />
            <button class="btn btn-sm btn-primary" type="submit">验证并保存 Cookie</button>
            <button type="button" class="btn btn-sm btn-outline" id="adm-vrc-disconn" style="display:none;">断开</button>
          </form>
          <form id="adm-vrc-login-form" style="display:flex;gap:8px;flex-wrap:wrap;">
            <input class="input-field" name="username" placeholder="VRChat 账号" style="flex:1;min-width:140px;" required />
            <input class="input-field" name="password" type="password" placeholder="密码" style="flex:1;min-width:140px;" required />
            <input class="input-field" id="adm-vrc-2fa" name="twoFactorCode" placeholder="两步验证码 (如有)" style="width:140px;display:none;" />
            <button class="btn btn-sm btn-outline" type="submit">登录并开启同步</button>
          </form>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <h2 style="margin:0;">🌐 VRChat 地图管理 (${data.worlds.length})</h2>
          <button class="btn btn-gold btn-sm" id="adm-add-vrc">➕ 添加 VRC 地图</button>
        </div>
        <table class="admin-table">
          <thead><tr><th>地图名称</th><th>分类</th><th>VRChat 链接</th><th>访问</th><th>操作</th></tr></thead>
          <tbody>
            ${data.worlds.map((w) => `
              <tr>
                <td><strong>${esc(w.title)}</strong><br><small>${esc(w.subtitle)}</small></td>
                <td>${esc(w.category)}</td>
                <td><small>${esc(w.world_url)}</small></td>
                <td>${w.visits_count}</td>
                <td>
                  <button class="btn btn-sm btn-blue" data-edit-vrc="${w.id}" data-url="${esc(w.world_url)}">改链接</button>
                  <button class="btn btn-sm btn-danger" data-del-vrc="${w.id}">删除</button>
                </td>
              </tr>`).join("")}
          </tbody>
        </table>
      `;
      api("/api/admin/vrc/auth-status").then((st) => {
        const b = document.getElementById("adm-vrc-auth-badge");
        const d = document.getElementById("adm-vrc-disconn");
        if (b) {
          b.className = `status-badge ${st.connected ? "status-active" : "status-muted"}`;
          b.textContent = st.connected ? "已连接 VRChat 官方 API" : "未连接 · 离线显示不在线";
        }
        if (d && st.connected) d.style.display = "inline-block";
      }).catch(() => {});
      let vrcTempCookie = "";
      let vrcTwoFactorType = "";
      document.getElementById("adm-vrc-cookie-form").onsubmit = async (e) => {
        e.preventDefault();
        try {
          const r = await api("/api/admin/vrc/auth", { method: "POST", body: JSON.stringify({ cookie: new FormData(e.target).get("cookie") }) });
          toast(`已连接 VRChat：${r.displayName}`);
          renderTab();
        } catch (err) { toast(err.message); }
      };
      document.getElementById("adm-vrc-disconn").onclick = async () => {
        await api("/api/admin/vrc/auth", { method: "DELETE" });
        toast("已断开 VRChat 同步");
        renderTab();
      };
      document.getElementById("adm-vrc-login-form").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const r = await api("/api/admin/vrc/auth", {
            method: "POST",
            body: JSON.stringify({
              username: fd.get("username"),
              password: fd.get("password"),
              twoFactorCode: fd.get("twoFactorCode"),
              twoFactorType: vrcTwoFactorType,
              tempCookie: vrcTempCookie,
            }),
          });
          if (r.needs2fa) {
            vrcTempCookie = r.tempCookie || "";
            vrcTwoFactorType = (r.twoFactorTypes || [])[0] || "totp";
            const box = document.getElementById("adm-vrc-2fa");
            box.style.display = "inline-block";
            box.focus();
            toast(`请输入 VRChat 两步验证码 (${vrcTwoFactorType})`);
            return;
          }
          toast(`已连接 VRChat：${r.displayName}`);
          renderTab();
        } catch (err) { toast(err.message); }
      };
      document.getElementById("adm-add-vrc").onclick = async () => {
        const title = prompt("地图名称：");
        if (!title) return;
        const world_url = prompt("VRChat 地图链接 (https://vrchat.com/home/world/wrld_...)：", "https://vrchat.com/home/worlds");
        if (!world_url) return;
        await api("/api/admin/vrc", { method: "POST", body: JSON.stringify({ title, world_url }) });
        toast("VRC 地图已添加");
        renderTab();
      };
      bodyEl.querySelectorAll("[data-edit-vrc]").forEach((btn) => {
        btn.onclick = async () => {
          const url = prompt("输入新的 VRChat 地图链接：", btn.dataset.url);
          if (!url) return;
          await api(`/api/admin/vrc/${btn.dataset.editVrc}`, { method: "PATCH", body: JSON.stringify({ world_url: url }) });
          toast("链接已更新");
          renderTab();
        };
      });
      bodyEl.querySelectorAll("[data-del-vrc]").forEach((btn) => {
        btn.onclick = async () => {
          await api(`/api/admin/vrc/${btn.dataset.delVrc}`, { method: "DELETE" });
          toast("已删除");
          renderTab();
        };
      });
      return;
    }

    if (activeTab === "economy") {
      const data = await api("/api/admin/economy");
      const af = data.afdian || {};
      bodyEl.innerHTML = `
        <h2 style="margin-top:0;">点数订单与卡密管理</h2>
        <div style="padding:12px;background:var(--paper);border:1px solid var(--border);border-radius:8px;margin-bottom:16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
            <strong>爱发电自动回调与查单配置</strong>
            <span class="status-badge ${af.configured ? "status-active" : "status-muted"}">${af.configured ? "已配置 API 密钥 · 自动回调生效中" : "待在 Render 环境变量填入 AFDIAN_USER_ID 与 AFDIAN_TOKEN"}</span>
          </div>
          <div style="font-size:12.5px;color:var(--ink-soft);margin-bottom:8px;">
            Webhook 地址：<code>${esc(af.webhookUrl || "https://wutongplay.top/api/webhooks/afdian")}</code>
            <button type="button" class="btn btn-sm btn-outline" id="adm-copy-af-wh" style="margin-left:6px;">复制</button>
            <button type="button" class="btn btn-sm btn-primary" id="adm-sync-af" style="margin-left:6px;">立即同步爱发电订单</button>
          </div>
          <form id="adm-af-cfg-form" style="display:flex;gap:8px;flex-wrap:wrap;">
            <input class="input-field" name="creatorSlug" value="${esc(af.creatorSlug || "")}" placeholder="爱发电主页标识 (afdian.com/a/xxx)" style="flex:1;min-width:180px;" />
            <input class="input-field" name="planId" value="${esc(af.planId || "")}" placeholder="默认方案 plan_id (选填)" style="flex:1;min-width:180px;" />
            <button class="btn btn-sm btn-outline" type="submit">保存爱发电链接</button>
          </form>
        </div>
        <form id="adm-new-code-form" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;padding:12px;background:var(--paper);border:1px solid var(--border);border-radius:8px;">
          <input class="input-field" name="code" placeholder="卡密（留空自动生成）" style="width:170px;" />
          <input class="input-field" name="points_amount" type="number" value="200" placeholder="点数" style="width:100px;" />
          <input class="input-field" name="vip_days" type="number" value="0" placeholder="VIP天数" style="width:100px;" />
          <input class="input-field" name="max_uses" type="number" value="10" placeholder="可用次数" style="width:100px;" />
          <button class="btn btn-sm btn-primary" type="submit">生成卡密</button>
        </form>
        <h3>充值与 VIP 订单 (${data.orders.length})</h3>
        <table class="admin-table" style="margin-bottom:18px;">
          <thead><tr><th>订单号</th><th>用户</th><th>商品</th><th>金额</th><th>状态</th><th>操作</th></tr></thead>
          <tbody>
            ${data.orders.map((o) => `
              <tr>
                <td style="font-family:var(--font-mono);font-size:12px;">${esc(o.order_no)}</td>
                <td>${esc(o.nickname)} (@${esc(o.username)})</td>
                <td>${esc(o.title)}</td>
                <td>¥${o.amount_cny}</td>
                <td><span class="status-badge ${o.status === "paid" ? "status-active" : "status-muted"}">${o.status === "paid" ? "已到账" : "待确认"}</span></td>
                <td>${o.status === "pending" ? `<button class="btn btn-sm btn-primary" data-app-ord="${o.id}">确认到账并充值</button>` : "—"}</td>
              </tr>`).join("")}
          </tbody>
        </table>
        <h3>卡密列表 (${data.codes.length})</h3>
        <table class="admin-table">
          <thead><tr><th>卡密</th><th>点数</th><th>VIP天数</th><th>已用 / 上限</th></tr></thead>
          <tbody>
            ${data.codes.map((c) => `<tr><td style="font-family:var(--font-mono);font-weight:700;">${esc(c.code)}</td><td>${c.points_amount}</td><td>${c.vip_days}</td><td>${c.used_count} / ${c.max_uses}</td></tr>`).join("")}
          </tbody>
        </table>
      `;
      document.getElementById("adm-copy-af-wh").onclick = () => {
        navigator.clipboard?.writeText(af.webhookUrl || "https://wutongplay.top/api/webhooks/afdian");
        toast("Webhook 地址已复制");
      };
      document.getElementById("adm-sync-af").onclick = async () => {
        try {
          const res = await api("/api/admin/afdian/sync", { method: "POST" });
          toast(`同步完成：扫描 ${res.scanned} 笔，自动核销 ${res.fulfilledCount} 笔`);
          renderTab();
        } catch (err) { toast(err.message); }
      };
      document.getElementById("adm-af-cfg-form").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await api("/api/admin/site-config", {
          method: "PATCH",
          body: JSON.stringify({ afdian: { creatorSlug: fd.get("creatorSlug"), planId: fd.get("planId") } }),
        });
        toast("爱发电主页配置已保存");
        renderTab();
      };
      document.getElementById("adm-new-code-form").onsubmit = async (e) => {
        e.preventDefault();
        const res = await api("/api/admin/redeem-codes", { method: "POST", body: JSON.stringify(Object.fromEntries(new FormData(e.target))) });
        toast(`已生成卡密：${res.code}`);
        renderTab();
      };
      bodyEl.querySelectorAll("[data-app-ord]").forEach((b) => {
        b.onclick = async () => {
          await api(`/api/admin/orders/${b.dataset.appOrd}/approve`, { method: "POST" });
          toast("已确认到账并充值！");
          renderTab();
        };
      });
      return;
    }

    if (activeTab === "site") {
      const { siteConfig: cfg } = await api("/api/admin/site-config");
      bodyEl.innerHTML = `
        <h2 style="margin-top:0;">⚙️ 站点域名与支付渠道配置 (config/site.json)</h2>
        <form id="adm-site-form" style="display:flex;flex-direction:column;gap:10px;max-width:560px;">
          <label>站点名称 <input class="input-field" name="siteName" value="${esc(cfg.siteName)}" /></label>
          <label>绑定域名 <input class="input-field" name="domain" value="${esc(cfg.domain)}" /></label>
          <label>客服邮箱 <input class="input-field" name="supportEmail" value="${esc(cfg.supportEmail)}" /></label>
          <label>ICP 备案号 <input class="input-field" name="icpNumber" value="${esc(cfg.icpNumber)}" /></label>
          <label>全站通行证支付链接 <input class="input-field" name="passUrl" value="${esc(cfg.checkoutUrls?.pass || "")}" /></label>
          <label>新用户注册自动发送的站长私信（留空则关闭） <textarea class="input-field" name="welcomeDmText" rows="3">${esc(cfg.welcomeDmText || "")}</textarea></label>
          <button class="btn btn-gold" type="submit">保存站点配置</button>
        </form>

        <hr style="border:none;border-top:1px solid var(--border);margin:20px 0;" />
        <h2 style="margin-top:0;">🔍 Bing & 百度搜索引擎收录中心</h2>
        <p style="font-size:13px;color:var(--ink-soft);">
          站点地图：<a href="/sitemap.xml" target="_blank" style="color:var(--accent);font-weight:700;">/sitemap.xml</a> ·
          <a href="https://www.bing.com/webmasters" target="_blank" rel="noopener" style="color:var(--accent);">Bing 站长平台 ↗</a> ·
          <a href="https://ziyuan.baidu.com/site/index" target="_blank" rel="noopener" style="color:var(--accent);">百度搜索资源平台 ↗</a>
        </p>
        <form id="adm-seo-form" style="display:flex;flex-direction:column;gap:10px;max-width:560px;margin-bottom:14px;">
          <label>Bing 验证码 (msvalidate.01 / BingSiteAuth.xml) <input class="input-field" name="bing" value="${esc(cfg.seoVerification?.bing || "")}" placeholder="如：A1B2C3D4E5F6..." /></label>
          <label>百度 HTML 标签验证码 (baidu-site-verification) <input class="input-field" name="baidu" value="${esc(cfg.seoVerification?.baidu || "")}" placeholder="如：codeva-xxxxxxxxxx" /></label>
          <div class="grid-2" style="gap:10px;">
            <label>百度验证文件名 (可选) <input class="input-field" name="baiduVerifyFile" value="${esc(cfg.seoVerification?.baiduVerifyFile || "")}" placeholder="baidu_verify_codeva-xxx.html" /></label>
            <label>百度验证文件内容 (可选) <input class="input-field" name="baiduVerifyContent" value="${esc(cfg.seoVerification?.baiduVerifyContent || "")}" placeholder="codeva-xxx" /></label>
          </div>
          <label>百度主动推送 Token (data.zz.baidu.com) <input class="input-field" name="baiduPushToken" value="${esc(cfg.seoVerification?.baiduPushToken || "")}" placeholder="在百度搜索资源平台 -> 普通收录 -> API 提交获取" /></label>
          <label>Google 验证码 (google-site-verification) <input class="input-field" name="google" value="${esc(cfg.seoVerification?.google || "")}" placeholder="可选" /></label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" type="submit">保存搜索引擎配置</button>
            <button class="btn btn-outline" type="button" id="adm-push-bing">🚀 一键推送全站到 Bing (IndexNow)</button>
            <button class="btn btn-outline" type="button" id="adm-push-baidu">🚀 一键推送全站到百度</button>
          </div>
        </form>
        ${renderPromoKitSection({ inviteCode: state.user?.invite_code || "", nickname: state.user?.nickname || "站长", esc })}
      `;
      bindPromoKitEvents({ container: bodyEl, inviteCode: state.user?.invite_code || "", nickname: state.user?.nickname || "站长", toast });
      document.getElementById("adm-seo-form").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        await api("/api/admin/site-config", {
          method: "PATCH",
          body: JSON.stringify({
            seoVerification: {
              bing: fd.get("bing"),
              baidu: fd.get("baidu"),
              baiduVerifyFile: fd.get("baiduVerifyFile"),
              baiduVerifyContent: fd.get("baiduVerifyContent"),
              baiduPushToken: fd.get("baiduPushToken"),
              google: fd.get("google"),
            },
          }),
        });
        toast("搜索引擎配置已保存！");
        renderTab();
      };
      document.getElementById("adm-push-bing").onclick = async () => {
        try {
          const r = await api("/api/admin/seo/push-bing", { method: "POST" });
          toast(r.ok ? `已成功推送 ${r.pushedCount} 个页面到 Bing IndexNow (HTTP ${r.status})` : `Bing 推送返回 HTTP ${r.status}`);
        } catch (err) { toast(err?.message || "Bing 推送失败"); }
      };
      document.getElementById("adm-push-baidu").onclick = async () => {
        try {
          const r = await api("/api/admin/seo/push-baidu", { method: "POST" });
          toast(r.ok ? `百度推送成功：成功 ${r.result?.success ?? r.pushedCount} 条，今日剩余配额 ${r.result?.remain ?? "-"}` : `百度提示：${r.message || r.result?.message || r.error || r.status}`);
        } catch (err) { toast(err?.message || "百度推送失败"); }
      };
      document.getElementById("adm-site-form").onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const res = await api("/api/admin/site-config", {
          method: "PATCH",
          body: JSON.stringify({
            siteName: fd.get("siteName"),
            domain: fd.get("domain"),
            supportEmail: fd.get("supportEmail"),
            icpNumber: fd.get("icpNumber"),
            checkoutUrls: { pass: fd.get("passUrl") },
            welcomeDmText: fd.get("welcomeDmText"),
          }),
        });
        state.siteConfig = res.siteConfig;
        toast("站点配置已更新");
      };
    }
  }

  await renderTab();
}
