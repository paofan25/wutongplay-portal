import { renderRichContent, mountStickerPopover, formatPreviewText, hydrateVrcCards } from "./stickers.js";
import { svgIcon } from "./icons.js";

export async function renderChatCenter({ state, api, toast, esc, avatarHtml, uploadImageFile, navigate, targetType = "dm", targetId = null }) {
  if (!state.user) return navigate("/login");
  const myRouteSeq = window.__wtRouteSeq || 0;
  if (window.__wtChatPoll) {
    clearInterval(window.__wtChatPoll);
    window.__wtChatPoll = null;
  }

  let activeSideTab = targetType === "group" ? "groups" : targetType === "friends" ? "friends" : "dm";
  let replyTo = null;
  let draftText = "";
  let isSending = false;

  const [convData, grpData, frData] = await Promise.all([
    api("/api/messages/conversations"),
    api("/api/groups"),
    api("/api/friends"),
  ]);

  state.unreadMessages = convData.total_unread || 0;
  state.pendingFriendRequests = (frData.incoming || []).length;

  let curType = targetType === "group" ? "group" : "dm";
  let curId = targetId;
  if (curType === "dm" && !curId) {
    curId = convData.conversations[0]?.username || convData.suggestedUsers[0]?.username || "";
  }
  if (curType === "group" && !curId) {
    curId = grpData.groups[0]?.id || "";
  }

  let threadData = null;
  if (curType === "dm" && curId) {
    threadData = await api(`/api/messages/${curId}`).catch(() => null);
    if (threadData && Array.isArray(convData.conversations)) {
      const activeConv = convData.conversations.find((c) => c.username === curId);
      if (activeConv && activeConv.unread_count > 0) {
        convData.total_unread = Math.max(0, (convData.total_unread || 0) - activeConv.unread_count);
        activeConv.unread_count = 0;
        state.unreadMessages = convData.total_unread;
      }
    }
  } else if (curType === "group" && curId) {
    threadData = await api(`/api/groups/${curId}/messages`).catch(() => null);
  }

  // Sync top/bottom nav unread badges immediately
  const msgTot = (state.unreadMessages || 0) + (state.pendingFriendRequests || 0);
  document.querySelectorAll("#site-header .unread-dot, #mobile-bottom-nav .mbn-badge").forEach((el) => {
    if (msgTot > 0) {
      el.textContent = msgTot > 99 ? "99+" : String(msgTot);
      el.style.display = "";
    } else {
      el.style.display = "none";
    }
  });

  if (myRouteSeq !== (window.__wtRouteSeq || 0)) return;
  let lastMsgSig = (threadData?.messages || []).map((m) => m.id).join(",");

  function renderMessagesList(messages) {
    if (!messages || !messages.length) {
      return `<p style="color:var(--ink-muted);font-size:13px;margin:auto;">打个招呼或戳一戳吧~</p>`;
    }
    return messages
      .map((m) => {
        if (m.msg_type === "nudge") {
          return `<div class="dm-nudge">${renderRichContent(m.content, "text")}</div>`;
        }
        const isMine = m.sender_id === state.user.id;
        const senderName = m.nickname || (isMine ? state.user.nickname : threadData?.partner?.nickname || "社员");
        return `
          <div class="dm-bubble ${isMine ? "mine" : ""}">
            ${curType === "group" && !isMine ? `<div style="font-size:11.5px;font-weight:700;color:var(--accent);margin-bottom:3px;">${esc(senderName)}</div>` : ""}
            ${m.reply_preview ? `<div class="dm-quote">${esc(m.reply_preview)}</div>` : ""}
            <div>${renderRichContent(m.content, "text")}</div>
            ${m.image_url ? `<img src="${esc(m.image_url)}" data-lightbox="${esc(m.image_url)}" style="max-height:170px;border-radius:6px;margin-top:6px;cursor:pointer;" />` : ""}
            <div class="bubble-actions" style="justify-content:space-between;">
              <span>${esc(m.created_at)}</span>
              <span style="display:flex;gap:8px;">
                <button type="button" data-quote-id="${m.id}" data-quote-name="${esc(senderName)}" data-quote-text="${esc(formatPreviewText(m.content || (m.image_url ? "[图片]" : "")))}">引用</button>
                ${!isMine ? `<button type="button" data-nudge-nick="${esc(senderName)}">戳一戳</button>` : ""}
              </span>
            </div>
          </div>`;
      })
      .join("");
  }

  function openCreateGroupModal() {
    const root = document.getElementById("modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" id="cg-bg">
        <div class="modal-box" style="max-width:460px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h3 style="margin:0;">新建群组</h3>
            <button class="btn btn-sm btn-outline" id="cg-close">${svgIcon("close", 14)}</button>
          </div>
          <form id="cg-form" style="display:flex;flex-direction:column;gap:10px;">
            <input class="input-field" name="name" minlength="2" maxlength="24" placeholder="群名称（如：周末跑图小分队）" required />
            <input class="input-field" name="description" maxlength="120" placeholder="群简介（可选）" />
            <div style="font-size:12.5px;color:var(--ink-soft);">邀请社员加入（可选）：</div>
            <div style="max-height:140px;overflow-y:auto;border:1px solid var(--border);border-radius:6px;padding:8px;display:flex;flex-direction:column;gap:6px;">
              ${(convData.suggestedUsers || []).map((u) => `
                <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
                  <input type="checkbox" name="invites" value="${esc(u.username)}" />
                  ${avatarHtml(u, 22)} <span>${esc(u.nickname)} (@${esc(u.username)})</span>
                </label>`).join("")}
            </div>
            <button class="btn btn-primary" type="submit">创建群组</button>
          </form>
        </div>
      </div>
    `;
    document.getElementById("cg-close").onclick = () => (root.innerHTML = "");
    document.getElementById("cg-form").onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const invite_usernames = fd.getAll("invites");
      try {
        const res = await api("/api/groups", {
          method: "POST",
          body: JSON.stringify({ name: fd.get("name"), description: fd.get("description"), invite_usernames }),
        });
        root.innerHTML = "";
        toast(`群组「${res.group.name}」已创建！`);
        navigate(`/messages/group/${res.group.id}`);
      } catch (err) { toast(err.message); }
    };
  }

  function draw() {
    if (myRouteSeq !== (window.__wtRouteSeq || 0)) return;
    const prevInput = document.getElementById("chat-input");
    if (prevInput) draftText = prevInput.value;
    if (window.__wtChatPoll) {
      clearInterval(window.__wtChatPoll);
      window.__wtChatPoll = null;
    }
    document.getElementById("main-content").innerHTML = `
      <div class="container section-block">
        <div class="panel dm-layout">
          <div style="border-right:1px solid var(--border);padding-right:14px;display:flex;flex-direction:column;">
            <div class="tab-pills" style="margin-bottom:10px;">
              <button class="tab-pill ${activeSideTab === "dm" ? "active" : ""}" data-stab="dm">私聊${convData.total_unread ? ` (${convData.total_unread})` : ""}</button>
              <button class="tab-pill ${activeSideTab === "groups" ? "active" : ""}" data-stab="groups">群聊 (${grpData.groups.length})</button>
              <button class="tab-pill ${activeSideTab === "friends" ? "active" : ""}" data-stab="friends">好友${frData.incoming.length ? ` (${frData.incoming.length})` : ""}</button>
            </div>

            ${activeSideTab === "dm" ? `
              <select class="input-field" id="dm-new-peer" style="margin-bottom:10px;font-size:12.5px;">
                <option value="">+ 选择社员发起私信...</option>
                ${(convData.suggestedUsers || []).map((u) => `<option value="${esc(u.username)}">${esc(u.nickname)} (@${esc(u.username)})</option>`).join("")}
              </select>
              <div style="overflow-y:auto;flex:1;">
                ${(convData.conversations || []).map((c) => `
                  <div class="dm-conv-item ${curType === "dm" && c.username === curId ? "active" : ""}" data-dm-peer="${esc(c.username)}">
                    ${avatarHtml(c, 36)}
                    <div style="flex:1;min-width:0;">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:13.5px;">${esc(c.nickname)}</strong>
                        ${c.unread_count > 0 ? `<span class="unread-dot">${c.unread_count}</span>` : ""}
                      </div>
                      <div style="font-size:12px;color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(formatPreviewText(c.last_content))}</div>
                    </div>
                  </div>`).join("") || `<p style="font-size:12.5px;color:var(--ink-muted);">暂无私信会话</p>`}
              </div>
            ` : activeSideTab === "groups" ? `
              <button class="btn btn-sm btn-primary" id="btn-new-group" style="width:100%;margin-bottom:10px;">${svgIcon("plus", 14)} 新建群组</button>
              <div style="overflow-y:auto;flex:1;">
                ${(grpData.groups || []).map((g) => `
                  <div class="dm-conv-item ${curType === "group" && Number(curId) === g.id ? "active" : ""}" data-grp-id="${g.id}">
                    <span style="width:36px;height:36px;border-radius:8px;background:var(--accent-soft);color:var(--accent);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">${svgIcon("users", 18)}</span>
                    <div style="flex:1;min-width:0;">
                      <div style="display:flex;justify-content:space-between;align-items:center;">
                        <strong style="font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(g.name)}</strong>
                        <span style="font-size:11px;color:var(--ink-muted);">${g.members_count}人</span>
                      </div>
                      <div style="font-size:12px;color:var(--ink-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(formatPreviewText(g.last_message || g.description || "点击进入群聊"))}</div>
                    </div>
                  </div>`).join("")}
              </div>
            ` : `
              <div style="overflow-y:auto;flex:1;">
                ${frData.incoming.length ? `<div style="font-size:12px;font-weight:700;color:var(--accent);margin-bottom:6px;">新的 VRC 好友申请</div>` : ""}
                ${frData.incoming.map((r) => `
                  <div style="padding:8px;border:1px solid var(--border);border-radius:6px;margin-bottom:8px;background:var(--blush);">
                    <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
                      ${avatarHtml(r, 24)} <strong style="font-size:13px;">${esc(r.nickname)}</strong>
                      ${r.vrc_name ? `<span class="board-tag">${esc(r.vrc_name)}</span>` : ""}
                    </div>
                    <div style="font-size:12px;color:var(--ink-soft);margin-bottom:6px;">${esc(r.message)}</div>
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-sm btn-primary" data-fr-acc="${r.id}">同意</button>
                      <button class="btn btn-sm btn-outline" data-fr-rej="${r.id}">拒绝</button>
                    </div>
                  </div>`).join("")}
                <div style="font-size:12px;font-weight:700;color:var(--ink-soft);margin:6px 0;">我的好友 (${frData.friends.length})</div>
                ${frData.friends.map((f) => `
                  <div class="dm-conv-item" data-dm-peer="${esc(f.username)}">
                    ${avatarHtml(f, 32)}
                    <div style="flex:1;min-width:0;">
                      <div style="display:flex;align-items:center;gap:5px;">
                        <strong style="font-size:13px;">${esc(f.nickname)}</strong>
                        ${(f.friend_source === "mutual" || f.is_mutual) ? `<span class="board-tag" style="font-size:10px;padding:0 5px;">互关</span>` : ""}
                        ${f.is_online ? `<span class="online-dot" title="在线"></span>` : ""}
                      </div>
                      <div style="font-size:11.5px;color:var(--ink-muted);">${esc(f.vrc_name || "未填VRC ID")}</div>
                    </div>
                  </div>`).join("") || `<p style="font-size:12px;color:var(--ink-muted);">互相关注，或去社员主页申请加好友即可成为好友~</p>`}
              </div>
            `}
          </div>

          <div style="display:flex;flex-direction:column;min-width:0;">
            ${curType === "dm" && threadData ? `
              <div class="panel-head" style="padding-bottom:10px;border-bottom:1px solid var(--border);">
                <div style="display:flex;align-items:center;gap:8px;">
                  <span id="chat-head-av">${avatarHtml(threadData.partner, 34)}</span>
                  <div>
                    <a href="/user/${esc(threadData.partner.username)}" data-nav style="font-weight:700;">${esc(threadData.partner.nickname)}</a>
                    ${threadData.partner.is_online ? `<span class="online-pill" style="padding:1px 7px;font-size:11px;margin-left:6px;"><span class="online-dot"></span>在线</span>` : `<span style="font-size:11.5px;color:var(--ink-muted);margin-left:6px;">离线</span>`}
                    ${threadData.partner.vrc_name ? `<div style="font-size:11.5px;color:var(--ink-muted);">VRC: ${esc(threadData.partner.vrc_name)}</div>` : ""}
                  </div>
                </div>
                <div style="display:flex;gap:6px;align-items:center;">
                  <button type="button" class="btn btn-sm btn-outline" id="btn-nudge">${svgIcon("hand", 14)} 戳一戳</button>
                  <button type="button" class="btn btn-sm btn-outline" id="btn-nudge-cfg" title="自定义戳一戳表情与动作">自定义</button>
                </div>
              </div>
              <div class="dm-thread" id="dm-thread">${renderMessagesList(threadData.messages)}</div>
              <div id="quote-bar-wrap"></div>
              <form id="chat-send-form" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <input class="input-field" id="chat-input" name="content" placeholder="发消息给 ${esc(threadData.partner.nickname)}..." style="flex:1;min-width:180px;" />
                <button type="button" class="btn btn-sm btn-outline" id="btn-chat-stk">${svgIcon("smile", 14)}</button>
                <label class="upload-chip">${svgIcon("image", 14)} <input type="file" id="chat-img-in" accept="image/*" style="display:none;" /></label>
                <button class="btn btn-sm btn-primary" type="submit">${svgIcon("send", 14)} 发送</button>
              </form>
            ` : curType === "group" && threadData ? `
              <div class="panel-head" style="padding-bottom:10px;border-bottom:1px solid var(--border);">
                <div>
                  <strong style="font-size:15.5px;">${esc(threadData.group.name)}</strong>
                  <span style="font-size:12px;color:var(--ink-muted);margin-left:6px;">${threadData.members.length} 名成员</span>
                  <div style="font-size:12px;color:var(--ink-soft);">${esc(threadData.group.description)}</div>
                </div>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${threadData.is_member ? `
                    <div style="display:flex;gap:6px;align-items:center;">
                  <button type="button" class="btn btn-sm btn-outline" id="btn-nudge">${svgIcon("hand", 14)} 戳一戳</button>
                  <button type="button" class="btn btn-sm btn-outline" id="btn-nudge-cfg" title="自定义戳一戳表情与动作">自定义</button>
                </div>
                    <button type="button" class="btn btn-sm btn-outline" id="btn-grp-invite">邀请进群</button>
                    ${threadData.group.owner_id === state.user.id ? `<button type="button" class="btn btn-sm btn-outline" id="btn-grp-rename">改群名</button>` : ""}
                  ` : `<button type="button" class="btn btn-sm btn-primary" id="btn-grp-join">加入群聊</button>`}
                </div>
              </div>
              ${threadData.is_member ? `
                <div class="dm-thread" id="dm-thread">${renderMessagesList(threadData.messages)}</div>
                <div id="quote-bar-wrap"></div>
                <form id="chat-send-form" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                  <input class="input-field" id="chat-input" name="content" placeholder="在「${esc(threadData.group.name)}」发言..." style="flex:1;min-width:180px;" />
                  <button type="button" class="btn btn-sm btn-outline" id="btn-chat-stk">${svgIcon("smile", 14)}</button>
                  <label class="upload-chip">${svgIcon("image", 14)} <input type="file" id="chat-img-in" accept="image/*" style="display:none;" /></label>
                  <button class="btn btn-sm btn-primary" type="submit">${svgIcon("send", 14)} 发送</button>
                </form>
              ` : `<p style="color:var(--ink-muted);margin:auto;">加入群聊后即可查看群消息与发言~</p>`}
            ` : `<p style="color:var(--ink-muted);margin:auto;">请在左侧选择私聊、群聊或好友</p>`}
          </div>
        </div>
      </div>
    `;

    async function switchThread(nextType, nextId) {
      if (!nextId) return;
      curType = nextType;
      curId = nextId;
      draftText = "";
      replyTo = null;
      const nextPath = nextType === "group" ? `/messages/group/${nextId}` : `/messages/${nextId}`;
      if (window.location.pathname !== nextPath) history.replaceState({}, "", nextPath);
      threadData = nextType === "group"
        ? await api(`/api/groups/${nextId}/messages`).catch(() => null)
        : await api(`/api/messages/${nextId}`).catch(() => null);
      if (myRouteSeq !== (window.__wtRouteSeq || 0)) return;
      lastMsgSig = (threadData?.messages || []).map((m) => m.id).join(",");
      draw();
    }

    document.querySelectorAll("[data-stab]").forEach((b) => (b.onclick = () => { activeSideTab = b.dataset.stab; draw(); }));
    const newPeer = document.getElementById("dm-new-peer");
    if (newPeer) newPeer.onchange = (e) => { if (e.target.value) switchThread("dm", e.target.value); };
    document.querySelectorAll("[data-dm-peer]").forEach((el) => (el.onclick = () => switchThread("dm", el.dataset.dmPeer)));
    document.querySelectorAll("[data-grp-id]").forEach((el) => (el.onclick = () => switchThread("group", el.dataset.grpId)));
    const newGrpBtn = document.getElementById("btn-new-group");
    if (newGrpBtn) newGrpBtn.onclick = openCreateGroupModal;

    document.querySelectorAll("[data-fr-acc]").forEach((b) => (b.onclick = async () => {
      await api(`/api/friends/requests/${b.dataset.frAcc}/respond`, { method: "POST", body: JSON.stringify({ action: "accept" }) });
      toast("已同意好友申请！");
      renderChatCenter({ state, api, toast, esc, avatarHtml, uploadImageFile, navigate, targetType: "friends" });
    }));
    document.querySelectorAll("[data-fr-rej]").forEach((b) => (b.onclick = async () => {
      await api(`/api/friends/requests/${b.dataset.frRej}/respond`, { method: "POST", body: JSON.stringify({ action: "reject" }) });
      toast("已拒绝");
      renderChatCenter({ state, api, toast, esc, avatarHtml, uploadImageFile, navigate, targetType: "friends" });
    }));

    const threadEl = document.getElementById("dm-thread");
    if (threadEl) threadEl.scrollTop = threadEl.scrollHeight;

    function bindMessageActions() {
      document.querySelectorAll("[data-quote-id]").forEach((b) => {
        b.onclick = () => {
          replyTo = { id: Number(b.dataset.quoteId), name: b.dataset.quoteName, text: b.dataset.quoteText };
          document.getElementById("quote-bar-wrap").innerHTML = `
            <div class="quote-bar">
              <span>引用 <strong>${esc(replyTo.name)}</strong>：${esc(replyTo.text)}</span>
              <button type="button" class="btn btn-sm btn-outline" id="btn-cancel-quote" style="padding:1px 6px;">×</button>
            </div>`;
          document.getElementById("btn-cancel-quote").onclick = () => {
            replyTo = null;
            document.getElementById("quote-bar-wrap").innerHTML = "";
          };
          document.getElementById("chat-input")?.focus();
        };
      });
      document.querySelectorAll("[data-nudge-nick]").forEach((b) => {
        b.onclick = () => sendNudge(b.dataset.nudgeNick);
      });
    }

    function appendMessageInstant(msg) {
      if (!msg || !msg.id || !threadData) return;
      if (!Array.isArray(threadData.messages)) threadData.messages = [];
      if (threadData.messages.some((m) => m.id === msg.id)) return;
      threadData.messages.push(msg);
      lastMsgSig = threadData.messages.map((m) => m.id).join(",");
      const el = document.getElementById("dm-thread");
      if (el) {
        el.innerHTML = renderMessagesList(threadData.messages);
        el.scrollTop = el.scrollHeight;
        bindMessageActions();
        hydrateVrcCards(el);
      }
    }

    async function sendNudge(targetNick = "", customOpts = null) {
      try {
        const url = curType === "group" ? `/api/groups/${curId}/messages` : `/api/messages/${curId}`;
        const res = await api(url, {
          method: "POST",
          body: JSON.stringify({
            msg_type: "nudge",
            target_nickname: targetNick || undefined,
            ...(customOpts || {}),
          }),
        });
        document.getElementById("chat-head-av")?.classList.add("nudge-anim");
        if (res?.message) appendMessageInstant(res.message);
        else await refreshThread(true);
      } catch (err) { toast(err.message); }
    }

    function openNudgeCustomModal() {
      const root = document.getElementById("modal-root");
      const emojis = ["🐾", "👉", "🐱", "💢", "💐", "🧋", "✨", "❄️", "⚡", "💖"];
      const verbs = ["戳了戳", "拍了拍", "揉了揉猫耳", "递了杯奶茶", "敲了敲脑袋"];
      let pickedEmoji = state.user?.nudge_emoji || "🐾";
      let pickedAction = state.user?.nudge_action || "戳了戳";
      root.innerHTML = `
        <div class="modal-backdrop" id="nc-bg">
          <div class="modal-box" style="max-width:440px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <h3 style="margin:0;">自定义戳一戳表情与动作</h3>
              <button class="btn btn-sm btn-outline" id="nc-close">${svgIcon("close", 14)}</button>
            </div>
            <div style="font-size:12.5px;color:var(--ink-soft);margin-bottom:6px;">选择表情（或输入任意 Emoji）：</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
              ${emojis.map((em) => `<button type="button" class="btn btn-sm ${pickedEmoji === em ? "btn-primary" : "btn-outline"}" data-nc-em="${em}">${em}</button>`).join("")}
            </div>
            <input class="input-field" id="nc-emoji-in" value="${esc(pickedEmoji)}" placeholder="也可输入任意 Emoji 或 [sticker:id]" style="margin-bottom:10px;" />
            <div style="font-size:12.5px;color:var(--ink-soft);margin-bottom:6px;">选择动作（或自定义）：</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
              ${verbs.map((v) => `<button type="button" class="btn btn-sm ${pickedAction === v ? "btn-primary" : "btn-outline"}" data-nc-act="${esc(v)}">${esc(v)}</button>`).join("")}
            </div>
            <input class="input-field" id="nc-act-in" value="${esc(pickedAction)}" placeholder="如：揉了揉猫耳" style="margin-bottom:12px;" />
            <button type="button" class="btn btn-primary" id="nc-send-save" style="width:100%;">立即戳一下并设为默认</button>
          </div>
        </div>
      `;
      document.getElementById("nc-close").onclick = () => (root.innerHTML = "");
      root.querySelectorAll("[data-nc-em]").forEach((b) => {
        b.onclick = () => { document.getElementById("nc-emoji-in").value = b.dataset.ncEm; };
      });
      root.querySelectorAll("[data-nc-act]").forEach((b) => {
        b.onclick = () => { document.getElementById("nc-act-in").value = b.dataset.ncAct; };
      });
      document.getElementById("nc-send-save").onclick = async () => {
        const nudge_emoji = document.getElementById("nc-emoji-in").value.trim() || "🐾";
        const nudge_action = document.getElementById("nc-act-in").value.trim() || "戳了戳";
        if (state.user) {
          state.user.nudge_emoji = nudge_emoji;
          state.user.nudge_action = nudge_action;
        }
        root.innerHTML = "";
        await sendNudge("", { nudge_emoji, nudge_action, save_default: true });
      };
    }

    async function refreshThread(forceScroll = false) {
      if (myRouteSeq !== (window.__wtRouteSeq || 0)) return;
      if (curType === "dm" && curId) {
        threadData = await api(`/api/messages/${curId}`);
      } else if (curType === "group" && curId) {
        threadData = await api(`/api/groups/${curId}/messages`);
      }
      if (myRouteSeq !== (window.__wtRouteSeq || 0)) return;
      const el = document.getElementById("dm-thread");
      if (el && threadData) {
        const nextSig = (threadData.messages || []).map((m) => m.id).join(",");
        if (!forceScroll && nextSig === lastMsgSig) return;
        lastMsgSig = nextSig;
        el.innerHTML = renderMessagesList(threadData.messages);
        el.scrollTop = el.scrollHeight;
        bindMessageActions();
        hydrateVrcCards(el);
      }
    }

    bindMessageActions();
    if (threadEl) hydrateVrcCards(threadEl);
    const nudgeBtn = document.getElementById("btn-nudge");
    if (nudgeBtn) nudgeBtn.onclick = () => sendNudge("");
    const nudgeCfgBtn = document.getElementById("btn-nudge-cfg");
    if (nudgeCfgBtn) nudgeCfgBtn.onclick = openNudgeCustomModal;

    const joinBtn = document.getElementById("btn-grp-join");
    if (joinBtn) joinBtn.onclick = async () => {
      await api(`/api/groups/${curId}/join`, { method: "POST" });
      toast("已加入群聊！");
      navigate(`/messages/group/${curId}`);
    };
    const invBtn = document.getElementById("btn-grp-invite");
    if (invBtn) invBtn.onclick = async () => {
      const uname = prompt("输入要邀请的社员用户名（如 arcade_momo）：");
      if (!uname) return;
      try {
        const r = await api(`/api/groups/${curId}/invite`, { method: "POST", body: JSON.stringify({ username: uname }) });
        toast(`已邀请 ${r.nickname} 加入群聊`);
      } catch (err) { toast(err.message); }
    };
    const renBtn = document.getElementById("btn-grp-rename");
    if (renBtn) renBtn.onclick = async () => {
      const name = prompt("输入新的群名称：", threadData.group.name);
      if (!name) return;
      await api(`/api/groups/${curId}`, { method: "PATCH", body: JSON.stringify({ name }) });
      toast("群名称已更新");
      navigate(`/messages/group/${curId}`);
    };

    const form = document.getElementById("chat-send-form");
    if (form) {
      const inp = document.getElementById("chat-input");
      if (draftText) inp.value = draftText;
      mountStickerPopover(document.getElementById("btn-chat-stk"), inp);
      form.onsubmit = async (e) => {
        e.preventDefault();
        if (isSending) return;
        const file = document.getElementById("chat-img-in").files[0];
        const content = inp.value.trim();
        if (!content && !file) return toast("请输入消息或选择图片");
        isSending = true;
        try {
          const image_url = file ? await uploadImageFile(file) : "";
          const url = curType === "group" ? `/api/groups/${curId}/messages` : `/api/messages/${curId}`;
          const res = await api(url, {
            method: "POST",
            body: JSON.stringify({ content: inp.value, image_url, reply_to_id: replyTo?.id || 0 }),
          });
          inp.value = "";
          draftText = "";
          document.getElementById("chat-img-in").value = "";
          replyTo = null;
          document.getElementById("quote-bar-wrap").innerHTML = "";
          if (res?.message) appendMessageInstant(res.message);
          else await refreshThread(true);
        } catch (err) {
          toast(err?.message || "发送失败，请重试");
        } finally {
          isSending = false;
        }
      };
    }

    if (window.__wtChatDmListener) window.removeEventListener("wt:dm_message", window.__wtChatDmListener);
    if (window.__wtChatGrpListener) window.removeEventListener("wt:group_message", window.__wtChatGrpListener);
    window.__wtChatDmListener = (ev) => {
      const { usernames, message } = ev.detail || {};
      if (curType === "dm" && Array.isArray(usernames) && usernames.includes(curId)) {
        appendMessageInstant(message);
      }
    };
    window.__wtChatGrpListener = (ev) => {
      const { group_id, message } = ev.detail || {};
      if (curType === "group" && Number(group_id) === Number(curId)) {
        appendMessageInstant(message);
      }
    };
    window.addEventListener("wt:dm_message", window.__wtChatDmListener);
    window.addEventListener("wt:group_message", window.__wtChatGrpListener);

    window.__wtChatPoll = setInterval(() => {
      if (myRouteSeq !== (window.__wtRouteSeq || 0)) {
        clearInterval(window.__wtChatPoll);
        window.__wtChatPoll = null;
        return;
      }
      if (!document.hidden && document.getElementById("dm-thread")) {
        refreshThread(false).catch(() => {});
      }
    }, 15000);
  }

  draw();
}
