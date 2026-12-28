const PIECE_LABEL = {
  R: "俥", N: "傌", B: "相", A: "仕", K: "帅", C: "炮", P: "兵",
  r: "車", n: "馬", b: "象", a: "士", k: "将", c: "砲", p: "卒",
};
const PIECE_VAL = { k: 10000, r: 900, c: 450, n: 400, b: 200, a: 200, p: 100 };

export function createInitialBoard() {
  return [
    ["r", "n", "b", "a", "k", "a", "b", "n", "r"],
    ["", "", "", "", "", "", "", "", ""],
    ["", "c", "", "", "", "", "", "c", ""],
    ["p", "", "p", "", "p", "", "p", "", "p"],
    ["", "", "", "", "", "", "", "", ""],
    ["", "", "", "", "", "", "", "", ""],
    ["P", "", "P", "", "P", "", "P", "", "P"],
    ["", "C", "", "", "", "", "", "C", ""],
    ["", "", "", "", "", "", "", "", ""],
    ["R", "N", "B", "A", "K", "A", "B", "N", "R"],
  ];
}

function pieceSide(p) {
  if (!p) return "";
  return p === p.toUpperCase() ? "red" : "black";
}

function cloneBoard(b) {
  return b.map((row) => [...row]);
}

function getPseudoMoves(board, r, c) {
  const p = board[r][c];
  if (!p) return [];
  const side = pieceSide(p);
  const type = p.toLowerCase();
  const res = [];
  const inBounds = (nr, nc) => nr >= 0 && nr < 10 && nc >= 0 && nc < 9;
  const pushIf = (nr, nc) => {
    if (!inBounds(nr, nc)) return false;
    const t = board[nr][nc];
    if (!t) { res.push([nr, nc]); return true; }
    if (pieceSide(t) !== side) res.push([nr, nc]);
    return false;
  };

  if (type === "r") {
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let nr = r + dr, nc = c + dc;
      while (inBounds(nr, nc)) {
        if (!pushIf(nr, nc)) break;
        nr += dr; nc += dc;
      }
    }
  } else if (type === "c") {
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let nr = r + dr, nc = c + dc, jumped = false;
      while (inBounds(nr, nc)) {
        const t = board[nr][nc];
        if (!jumped) {
          if (!t) res.push([nr, nc]);
          else jumped = true;
        } else if (t) {
          if (pieceSide(t) !== side) res.push([nr, nc]);
          break;
        }
        nr += dr; nc += dc;
      }
    }
  } else if (type === "n") {
    const steps = [[-2, -1, -1, 0], [-2, 1, -1, 0], [2, -1, 1, 0], [2, 1, 1, 0], [-1, -2, 0, -1], [1, -2, 0, -1], [-1, 2, 0, 1], [1, 2, 0, 1]];
    for (const [dr, dc, lr, lc] of steps) {
      if (inBounds(r + lr, c + lc) && !board[r + lr][c + lc]) pushIf(r + dr, c + dc);
    }
  } else if (type === "b") {
    for (const [dr, dc] of [[-2, -2], [-2, 2], [2, -2], [2, 2]]) {
      const nr = r + dr, nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      if (side === "red" && nr < 5) continue;
      if (side === "black" && nr > 4) continue;
      if (!board[r + dr / 2][c + dc / 2]) pushIf(nr, nc);
    }
  } else if (type === "a") {
    for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const nr = r + dr, nc = c + dc;
      if (nc < 3 || nc > 5) continue;
      if (side === "red" && (nr < 7 || nr > 9)) continue;
      if (side === "black" && (nr < 0 || nr > 2)) continue;
      pushIf(nr, nc);
    }
  } else if (type === "k") {
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr, nc = c + dc;
      if (nc < 3 || nc > 5) continue;
      if (side === "red" && (nr < 7 || nr > 9)) continue;
      if (side === "black" && (nr < 0 || nr > 2)) continue;
      pushIf(nr, nc);
    }
  } else if (type === "p") {
    const fwd = side === "red" ? -1 : 1;
    pushIf(r + fwd, c);
    const crossed = side === "red" ? r <= 4 : r >= 5;
    if (crossed) { pushIf(r, c - 1); pushIf(r, c + 1); }
  }
  return res;
}

export function isInCheck(board, side) {
  let kr = -1, kc = -1, okr = -1, okc = -1;
  const myK = side === "red" ? "K" : "k";
  const opK = side === "red" ? "k" : "K";
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === myK) { kr = r; kc = c; }
      else if (board[r][c] === opK) { okr = r; okc = c; }
    }
  }
  if (kr < 0) return true;
  if (kc === okc && okr >= 0) {
    let blocked = false;
    for (let r = Math.min(kr, okr) + 1; r < Math.max(kr, okr); r++) {
      if (board[r][kc]) { blocked = true; break; }
    }
    if (!blocked) return true;
  }
  const opp = side === "red" ? "black" : "red";
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      if (pieceSide(board[r][c]) === opp) {
        if (getPseudoMoves(board, r, c).some(([nr, nc]) => nr === kr && nc === kc)) return true;
      }
    }
  }
  return false;
}

export function getLegalMoves(board, r, c) {
  const p = board[r][c];
  if (!p) return [];
  const side = pieceSide(p);
  return getPseudoMoves(board, r, c).filter(([nr, nc]) => {
    const nb = cloneBoard(board);
    nb[nr][nc] = p;
    nb[r][c] = "";
    return !isInCheck(nb, side);
  });
}

export function hasAnyLegalMove(board, side) {
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      if (pieceSide(board[r][c]) === side && getLegalMoves(board, r, c).length > 0) return true;
    }
  }
  return false;
}

function formatNotation(board, fromR, fromC, toR, toC) {
  const p = board[fromR][fromC];
  const side = pieceSide(p);
  const name = PIECE_LABEL[p] || p;
  const colFrom = side === "red" ? (9 - fromC) : (fromC + 1);
  const colTo = side === "red" ? (9 - toC) : (toC + 1);
  if (fromR === toR) return `${name}${colFrom}平${colTo}`;
  const fwd = side === "red" ? toR < fromR : toR > fromR;
  const dir = fwd ? "进" : "退";
  const isLinear = ["r", "c", "k", "p"].includes(p.toLowerCase());
  const delta = Math.abs(toR - fromR);
  return `${name}${colFrom}${dir}${isLinear ? delta : colTo}`;
}

function evalBoard(board, aiSide) {
  let score = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (!p) continue;
      const s = pieceSide(p);
      let v = PIECE_VAL[p.toLowerCase()] || 0;
      if (p.toLowerCase() === "p") {
        const crossed = s === "red" ? r <= 4 : r >= 5;
        if (crossed) v += 60;
      }
      score += s === aiSide ? v : -v;
    }
  }
  return score;
}

function pickAiMove(board, aiSide, depth = 2) {
  const opp = aiSide === "red" ? "black" : "red";
  function allMoves(b, side) {
    const list = [];
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        if (pieceSide(b[r][c]) === side) {
          for (const [nr, nc] of getLegalMoves(b, r, c)) {
            list.push({ fromR: r, fromC: c, toR: nr, toC: nc, cap: Boolean(b[nr][nc]) });
          }
        }
      }
    }
    list.sort((a, b2) => Number(b2.cap) - Number(a.cap));
    return list;
  }

  function alphabeta(b, d, alpha, beta, maximizing) {
    const side = maximizing ? aiSide : opp;
    if (d === 0) return evalBoard(b, aiSide);
    const moves = allMoves(b, side);
    if (!moves.length) return maximizing ? -50000 : 50000;
    if (maximizing) {
      let best = -Infinity;
      for (const m of moves) {
        const nb = cloneBoard(b);
        nb[m.toR][m.toC] = nb[m.fromR][m.fromC];
        nb[m.fromR][m.fromC] = "";
        best = Math.max(best, alphabeta(nb, d - 1, alpha, beta, false));
        alpha = Math.max(alpha, best);
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of moves) {
        const nb = cloneBoard(b);
        nb[m.toR][m.toC] = nb[m.fromR][m.fromC];
        nb[m.fromR][m.fromC] = "";
        best = Math.min(best, alphabeta(nb, d - 1, alpha, beta, true));
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
      }
      return best;
    }
  }

  const rootMoves = allMoves(board, aiSide);
  if (!rootMoves.length) return null;
  let bestMove = rootMoves[0];
  let bestVal = -Infinity;
  for (const m of rootMoves) {
    const nb = cloneBoard(board);
    nb[m.toR][m.toC] = nb[m.fromR][m.fromC];
    nb[m.fromR][m.fromC] = "";
    const val = alphabeta(nb, Math.max(0, depth - 1), -Infinity, Infinity, false) + (Math.random() * 4);
    if (val > bestVal) { bestVal = val; bestMove = m; }
  }
  return bestMove;
}

function fmtClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function getXiangqiTier(elo = 1200) {
  const e = Number(elo || 1200);
  if (e >= 1800) return { name: "特级大师", badge: "王者", color: "#B91C1C" };
  if (e >= 1600) return { name: "地方大师", badge: "钻石", color: "#1D4ED8" };
  if (e >= 1400) return { name: "业余六段", badge: "铂金", color: "#0F766E" };
  if (e >= 1250) return { name: "业余三段", badge: "黄金", color: "#B45309" };
  if (e >= 1100) return { name: "业余一级", badge: "白银", color: "#475569" };
  return { name: "初学九级", badge: "青铜", color: "#92400E" };
}

export function renderXiangqiHomeCard({ state, api, esc, navigate }) {
  const el = document.getElementById("home-xiangqi-widget");
  if (!el) return;
  const myElo = state.user?.xiangqi_elo || 1200;
  const myTier = getXiangqiTier(myElo);
  el.innerHTML = `
    <div class="xq-home-card">
      <div class="xq-home-left">
        <div class="xq-home-kicker">XIANGQI ARENA · 相弈象棋排位</div>
        <h3 class="xq-home-title">中国象棋 · 在线匹配对弈 <span class="board-tag" style="color:${myTier.color};font-size:11px;vertical-align:middle;">${myTier.badge} · ${myTier.name}</span></h3>
        <p class="xq-home-sub">排位赛赢 +25段位/+20积分 · 输也加 +8积分 · 游客也能直接玩</p>
        <div class="xq-tc-row" id="home-xq-tcs">
          <button type="button" class="xq-tc-btn" data-hxq="blitz_5"><strong>5+0</strong><span>闪电战</span></button>
          <button type="button" class="xq-tc-btn active" data-hxq="rapid_10"><strong>10+5</strong><span>快棋</span></button>
          <button type="button" class="xq-tc-btn" data-hxq="classic_20"><strong>20+0</strong><span>慢棋</span></button>
        </div>
      </div>
      <div class="xq-home-right">
        <button type="button" class="btn btn-primary" id="btn-home-xq-match" style="width:100%;">开始在线匹配</button>
        <div style="display:flex;gap:8px;width:100%;">
          <a href="/xiangqi?mode=ai" data-nav class="btn btn-sm btn-outline" style="flex:1;text-align:center;">人机对弈</a>
          <a href="/xiangqi?mode=invite" data-nav class="btn btn-sm btn-outline" style="flex:1;text-align:center;">邀请在线棋友</a>
        </div>
        <div id="home-xq-queue-info" style="font-size:11.5px;color:var(--ink-muted);text-align:center;">正在同步棋室队列...</div>
      </div>
    </div>
  `;
  let tc = "rapid_10";
  el.querySelectorAll("[data-hxq]").forEach((b) => {
    b.onclick = () => {
      tc = b.dataset.hxq;
      el.querySelectorAll("[data-hxq]").forEach((x) => x.classList.toggle("active", x === b));
    };
  });
  document.getElementById("btn-home-xq-match").onclick = () => {
    navigate(`/xiangqi?autoMatch=${tc}`);
  };
  api("/api/xiangqi/lobby").then((res) => {
    const info = document.getElementById("home-xq-queue-info");
    if (!info || !res?.ok) return;
    const qTotal = (res.queues?.blitz_5 || 0) + (res.queues?.rapid_10 || 0) + (res.queues?.classic_20 || 0);
    info.textContent = `当前对局 ${res.activeGamesCount || 0} 桌 · 排队 ${qTotal} 人`;
  }).catch(() => {});
}

export async function renderXiangqiPage({ state, api, toast, esc, avatarHtml, navigate }) {
  const params = new URLSearchParams(window.location.search);
  const reqRoom = params.get("room") || "";
  const autoMatch = params.get("autoMatch") || "";
  const reqMode = params.get("mode") || "";

  let mode = reqMode === "ai" ? "ai" : reqMode === "invite" ? "invite" : "pvp";
  let selectedTc = autoMatch || "rapid_10";
  let lobby = { queues: { blitz_5: 0, rapid_10: 0, classic_20: 0 }, activeGamesCount: 0, myGameId: "", myQueue: "", topPlayers: [] };
  let pvpGame = null;
  let aiBoard = createInitialBoard();
  let aiTurn = "red";
  let aiMoves = [];
  let aiHistory = [];
  let aiDepth = 2;
  let aiStatus = "playing";
  let aiWinner = "";
  let selectedCell = null;
  let legalTargets = [];
  let flipped = false;

  if (window.__wtXqClock) clearInterval(window.__wtXqClock);

  const getCid = () => localStorage.getItem("wt_cid") || "";
  const myActorKey = () => (state.user ? `u:${state.user.id}` : `g:${getCid()}`);

  async function refreshLobby() {
    try { lobby = await api(`/api/xiangqi/lobby?cid=${encodeURIComponent(getCid())}`); } catch {}
    if (lobby.myGameId && !pvpGame) {
      try {
        const gRes = await api(`/api/xiangqi/game/${lobby.myGameId}`);
        pvpGame = gRes.game;
      } catch {}
    }
  }

  if (reqRoom) {
    try {
      const jr = await api(`/api/xiangqi/room/${reqRoom}/join`, { method: "POST", body: JSON.stringify({ cid: getCid() }) });
      pvpGame = jr.game;
      mode = "pvp";
    } catch (err) { toast(err.message); }
  }
  await refreshLobby();

  if (autoMatch && !pvpGame) {
    try {
      const mr = await api("/api/xiangqi/match/join", { method: "POST", body: JSON.stringify({ timeControl: autoMatch, cid: getCid() }) });
      if (mr.status === "matched") pvpGame = mr.game;
      else lobby.myQueue = autoMatch;
    } catch (err) { toast(err.message); }
  }

  function currentBoard() {
    return mode === "ai" ? aiBoard : (pvpGame ? pvpGame.board : createInitialBoard());
  }

  function currentTurn() {
    return mode === "ai" ? aiTurn : (pvpGame ? pvpGame.turn : "red");
  }

  function mySideInPvp() {
    if (!pvpGame) return "";
    const ak = myActorKey();
    if (pvpGame.red?.actorKey === ak) return "red";
    if (pvpGame.black?.actorKey === ak) return "black";
    return "";
  }

  function renderBoardHtml() {
    const board = currentBoard();
    const isFlipped = mode === "pvp" && mySideInPvp() === "black" ? !flipped : flipped;
    const moves = mode === "ai" ? aiMoves : (pvpGame?.moves || []);
    const lastMove = moves[moves.length - 1] || null;
    const targetSet = new Set(legalTargets.map(([r, c]) => `${r},${c}`));

    const rows = isFlipped ? [9, 8, 7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const cols = isFlipped ? [8, 7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7, 8];

    return `
      <div class="xq-board-wrap">
        <div class="xq-board-grid">
          <div class="xq-river">${isFlipped ? "汉 界 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 楚 河" : "楚 河 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 汉 界"}</div>
          ${rows.map((r) => cols.map((c) => {
            const p = board[r][c];
            const isSel = selectedCell && selectedCell[0] === r && selectedCell[1] === c;
            const isTarget = targetSet.has(`${r},${c}`);
            const isLast = lastMove && ((lastMove.fromR === r && lastMove.fromC === c) || (lastMove.toR === r && lastMove.toC === c));
            const s = pieceSide(p);
            return `
              <div class="xq-cell ${isSel ? "sel" : ""} ${isLast ? "last" : ""}" data-xr="${r}" data-xc="${c}">
                ${p ? `<div class="xq-piece ${s}">${PIECE_LABEL[p] || p}</div>` : ""}
                ${isTarget ? `<span class="xq-dot ${p ? "capture" : ""}"></span>` : ""}
              </div>
            `;
          }).join("")).join("")}
        </div>
      </div>
    `;
  }

  function draw() {
    const rootEl = document.getElementById("main-content");
    if (!rootEl) return;
    const moves = mode === "ai" ? aiMoves : (pvpGame?.moves || []);
    const movePairs = [];
    for (let i = 0; i < moves.length; i += 2) {
      movePairs.push({ idx: Math.floor(i / 2) + 1, red: moves[i]?.notation || "", black: moves[i + 1]?.notation || "" });
    }
    const mySide = mode === "ai" ? "red" : mySideInPvp();
    const topPlayer = mode === "ai"
      ? { nickname: `AI 棋手 (${aiDepth === 1 ? "入门" : aiDepth === 2 ? "进阶" : "高手"})`, elo: 1200 + aiDepth * 150, ms: 0 }
      : (mySide === "black" ? pvpGame?.red : pvpGame?.black);
    const botPlayer = mode === "ai"
      ? { nickname: state.user?.nickname || "我方 (红先)", elo: state.user?.xiangqi_elo || 1200, ms: 0 }
      : (mySide === "black" ? pvpGame?.black : pvpGame?.red);

    rootEl.innerHTML = `
      <div class="container section-block" id="xiangqi-page-root">
        <div class="white-card" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <h1 style="margin:0;font-size:20px;">相弈象棋 · 排位与在线对弈</h1>
            <div style="font-size:12.5px;color:var(--ink-muted);">我的段位：<strong style="color:${getXiangqiTier(state.user?.xiangqi_elo || 1200).color};">${getXiangqiTier(state.user?.xiangqi_elo || 1200).badge} · ${getXiangqiTier(state.user?.xiangqi_elo || 1200).name}</strong> (${state.user?.xiangqi_elo || 1200}) · 在线棋桌 ${lobby.activeGamesCount || 0} 桌</div>
          </div>
          <div class="tab-pills">
            <button type="button" class="tab-pill ${mode === "pvp" ? "active" : ""}" data-xqmode="pvp">在线匹配</button>
            <button type="button" class="tab-pill ${mode === "ai" ? "active" : ""}" data-xqmode="ai">人机对弈</button>
            <button type="button" class="tab-pill ${mode === "invite" ? "active" : ""}" data-xqmode="invite">好友邀战</button>
          </div>
        </div>

        <div class="xq-arena-grid">
          <div class="xq-board-col">
            <div class="xq-player-bar">
              <span><strong>${esc(topPlayer?.nickname || "等待对手...")}</strong> ${topPlayer?.elo ? `<small style="color:var(--ink-muted);">(${topPlayer.elo})</small>` : ""}</span>
              ${mode === "pvp" && pvpGame ? `<span class="xq-clock">${fmtClock(mySide === "black" ? pvpGame.redMs : pvpGame.blackMs)}</span>` : ""}
            </div>
            ${renderBoardHtml()}
            <div class="xq-player-bar">
              <span><strong>${esc(botPlayer?.nickname || state.user?.nickname || "红方")}</strong> ${botPlayer?.elo ? `<small style="color:var(--ink-muted);">(${botPlayer.elo})</small>` : ""}</span>
              ${mode === "pvp" && pvpGame ? `<span class="xq-clock">${fmtClock(mySide === "black" ? pvpGame.blackMs : pvpGame.redMs)}</span>` : ""}
            </div>
          </div>

          <div class="xq-side-col">
            ${mode === "pvp" && !pvpGame ? `
              <div class="panel" style="margin-bottom:14px;">
                <h3 style="margin:0 0 10px;font-size:15.5px;">选择时限 · 在线天梯匹配</h3>
                <div class="xq-tc-row" style="margin-bottom:12px;">
                  <button type="button" class="xq-tc-btn ${selectedTc === "blitz_5" ? "active" : ""}" data-xqtc="blitz_5"><strong>5+0</strong><span>闪电战 (${lobby.queues?.blitz_5 || 0})</span></button>
                  <button type="button" class="xq-tc-btn ${selectedTc === "rapid_10" ? "active" : ""}" data-xqtc="rapid_10"><strong>10+5</strong><span>快棋 (${lobby.queues?.rapid_10 || 0})</span></button>
                  <button type="button" class="xq-tc-btn ${selectedTc === "classic_20" ? "active" : ""}" data-xqtc="classic_20"><strong>20+0</strong><span>慢棋 (${lobby.queues?.classic_20 || 0})</span></button>
                </div>
                ${lobby.myQueue
                  ? `<button type="button" class="btn btn-outline" id="btn-xq-cancel" style="width:100%;">匹配中 (${esc(lobby.myQueue)}) · 点击取消</button>`
                  : `<button type="button" class="btn btn-primary" id="btn-xq-match" style="width:100%;">开始在线匹配</button>`}
                <button type="button" class="btn btn-sm btn-outline" id="btn-xq-open-online-inv" style="width:100%;margin-top:8px;">邀请在线人员对弈 (${(lobby.onlineActors || []).length} 人在线)</button>
              </div>
            ` : ""}

            ${mode === "invite" && (!pvpGame || pvpGame.status === "waiting_friend") ? `
              <div class="panel" style="margin-bottom:14px;">
                <h3 style="margin:0 0 8px;font-size:15.5px;">邀请在线棋友 / 好友房</h3>
                ${pvpGame && pvpGame.status === "waiting_friend"
                  ? `<p style="font-size:12.5px;color:var(--ink-soft);margin:0 0 10px;">房间已创建！复制下方链接发给好友，或直接弹窗邀请在线人员：</p>
                     <button type="button" class="btn btn-primary" id="btn-xq-copy-inv" style="width:100%;margin-bottom:8px;">复制邀战链接</button>`
                  : `<button type="button" class="btn btn-primary" id="btn-xq-create-inv" style="width:100%;margin-bottom:8px;">创建邀战房</button>`}
                <button type="button" class="btn btn-sm btn-outline" id="btn-xq-open-online-inv" style="width:100%;">弹窗邀请在线人员 (${(lobby.onlineActors || []).length} 人在线)</button>
              </div>
            ` : ""}

            <div class="panel" style="margin-bottom:14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <strong style="font-size:14px;">${mode === "ai" ? (aiStatus === "finished" ? `对局结束：${aiWinner === "red" ? "红胜" : "黑胜"}` : `当前回合：${aiTurn === "red" ? "红方" : "黑方"}`) : pvpGame ? (pvpGame.status === "finished" ? `对局结束：${pvpGame.winner === "red" ? "红胜" : "黑胜"} (${esc(pvpGame.reason)})` : `当前回合：${pvpGame.turn === "red" ? "红方" : "黑方"}`) : "棋谱记录"}</strong>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn btn-sm btn-outline" id="btn-xq-flip">翻转</button>
                  ${mode === "ai" ? `<button type="button" class="btn btn-sm btn-outline" id="btn-xq-undo">悔棋</button><button type="button" class="btn btn-sm btn-outline" id="btn-xq-reset">重开</button>` : ""}
                  ${mode === "pvp" && pvpGame?.status === "playing" ? `<button type="button" class="btn btn-sm btn-danger" id="btn-xq-resign">认输</button>` : ""}
                </div>
              </div>
              ${mode === "ai" ? `
                <div style="display:flex;gap:6px;margin-bottom:8px;">
                  ${[[1, "入门"], [2, "进阶"], [3, "高手"]].map(([d, lbl]) => `<button type="button" class="btn btn-sm ${aiDepth === d ? "btn-primary" : "btn-outline"}" data-xqd="${d}">${lbl}</button>`).join("")}
                </div>
              ` : ""}
              ${mode === "pvp" && pvpGame?.status === "finished" && pvpGame?.settlement ? `
                <div style="padding:8px 10px;border-radius:8px;background:var(--mint-soft);border:1px solid var(--mint);font-size:12px;margin-bottom:8px;color:#1D6E55;">
                  <strong>排位结算：</strong>胜方排位分 +${pvpGame.settlement.winEloDelta} / 社员积分 +${pvpGame.settlement.winPoints} · 败方排位分 ${pvpGame.settlement.loseEloDelta} / 社员积分 +${pvpGame.settlement.losePoints}
                </div>
              ` : ""}
              <div class="xq-moves-box">
                ${movePairs.length ? movePairs.map((m) => `<div class="xq-move-row"><span>${m.idx}.</span><span>${esc(m.red)}</span><span>${esc(m.black)}</span></div>`).join("") : `<div style="color:var(--ink-muted);font-size:12px;text-align:center;padding:12px;">暂无着法记录</div>`}
              </div>
            </div>

            ${mode === "pvp" && pvpGame ? `
              <div class="panel" style="margin-bottom:14px;">
                <h3 style="margin:0 0 8px;font-size:14px;">对局交流</h3>
                <div style="max-height:110px;overflow-y:auto;font-size:12px;margin-bottom:8px;">
                  ${(pvpGame.chat || []).map((c) => `<div><strong>${esc(c.sender)}：</strong>${esc(c.text)}</div>`).join("") || `<span style="color:var(--ink-muted);">文明对弈，友谊第一~</span>`}
                </div>
                <form id="xq-chat-form" style="display:flex;gap:6px;">
                  <input class="input-field" id="xq-chat-in" placeholder="发送短消息..." style="flex:1;padding:5px 8px;font-size:12px;" />
                  <button type="submit" class="btn btn-sm btn-primary">发送</button>
                </form>
              </div>
            ` : ""}

            <div class="panel">
              <h3 style="margin:0 0 8px;font-size:14px;">象棋排位天梯榜</h3>
              ${(lobby.topPlayers || []).slice(0, 6).map((u, i) => {
                const t = u.tier || getXiangqiTier(u.xiangqi_elo);
                return `
                <div class="mini-rank-row" style="padding:4px 0;">
                  <div style="display:flex;align-items:center;gap:6px;min-width:0;">
                    <span class="rank-num ${i < 3 ? `top${i + 1}` : ""}" style="width:18px;">${i + 1}</span>
                    ${avatarHtml(u, 22)}
                    <span style="font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(u.nickname)}</span>
                    <span class="board-tag" style="font-size:10px;color:${t.color};">${esc(t.badge)}</span>
                  </div>
                  <span style="font-family:var(--font-mono);font-size:12px;">${u.xiangqi_elo}</span>
                </div>`;
              }).join("")}
            </div>
          </div>
        </div>
      </div>
    `;

    rootEl.querySelectorAll("[data-xqmode]").forEach((b) => {
      b.onclick = () => { mode = b.dataset.xqmode; selectedCell = null; legalTargets = []; draw(); };
    });
    rootEl.querySelectorAll("[data-xqtc]").forEach((b) => {
      b.onclick = () => { selectedTc = b.dataset.xqtc; draw(); };
    });
    rootEl.querySelectorAll("[data-xqd]").forEach((b) => {
      b.onclick = () => { aiDepth = Number(b.dataset.xqd); draw(); };
    });
    document.getElementById("btn-xq-flip").onclick = () => { flipped = !flipped; draw(); };

    const matchBtn = document.getElementById("btn-xq-match");
    if (matchBtn) {
      matchBtn.onclick = async () => {
        const res = await api("/api/xiangqi/match/join", { method: "POST", body: JSON.stringify({ timeControl: selectedTc, cid: getCid() }) });
        if (res.status === "matched") pvpGame = res.game;
        else lobby.myQueue = selectedTc;
        draw();
      };
    }
    const cancelBtn = document.getElementById("btn-xq-cancel");
    if (cancelBtn) {
      cancelBtn.onclick = async () => {
        await api("/api/xiangqi/match/cancel", { method: "POST", body: JSON.stringify({ cid: getCid() }) });
        lobby.myQueue = "";
        draw();
      };
    }
    const crInv = document.getElementById("btn-xq-create-inv");
    if (crInv) {
      crInv.onclick = async () => {
        const res = await api("/api/xiangqi/room/create", { method: "POST", body: JSON.stringify({ cid: getCid() }) });
        pvpGame = res.game;
        draw();
      };
    }
    const onlineInvBtn = document.getElementById("btn-xq-open-online-inv");
    if (onlineInvBtn) {
      onlineInvBtn.onclick = async () => {
        await refreshLobby();
        const actors = lobby.onlineActors || [];
        const modalRoot = document.getElementById("modal-root");
        modalRoot.innerHTML = `
          <div class="modal-backdrop" id="xq-inv-bg">
            <div class="modal-box" style="max-width:440px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
                <h3 style="margin:0;font-size:16px;">邀请在线人员下象棋 (${actors.length} 人在线)</h3>
                <button type="button" class="btn btn-sm btn-outline" id="xq-inv-close">✕</button>
              </div>
              <div style="max-height:320px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
                ${actors.length ? actors.map((a) => `
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--paper);">
                    <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                      ${avatarHtml(a, 32)}
                      <div style="min-width:0;">
                        <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(a.nickname)}</div>
                        <div style="font-size:11px;color:var(--ink-muted);">${a.isGuest ? "未注册访客 · 可直接对战" : `@${esc(a.username)}`}</div>
                      </div>
                    </div>
                    <button type="button" class="btn btn-sm btn-primary" data-send-xqinv="${esc(a.actorKey)}">发起邀战</button>
                  </div>
                `).join("") : `<div style="padding:24px;text-align:center;color:var(--ink-muted);font-size:13px;">当前暂无其他在线人员，可复制邀战链接发给好友~</div>`}
              </div>
            </div>
          </div>
        `;
        document.getElementById("xq-inv-close").onclick = () => (modalRoot.innerHTML = "");
        document.getElementById("xq-inv-bg").onclick = (e) => { if (e.target.id === "xq-inv-bg") modalRoot.innerHTML = ""; };
        modalRoot.querySelectorAll("[data-send-xqinv]").forEach((b) => {
          b.onclick = async () => {
            try {
              const res = await api("/api/xiangqi/invite", { method: "POST", body: JSON.stringify({ targetActorKey: b.dataset.sendXqinv, cid: getCid() }) });
              pvpGame = res.game;
              mode = "invite";
              modalRoot.innerHTML = "";
              toast("已向对方发送弹窗邀战，等待对方接受...");
              draw();
            } catch (err) { toast(err.message); }
          };
        });
      };
    }
    const cpInv = document.getElementById("btn-xq-copy-inv");
    if (cpInv) {
      cpInv.onclick = () => {
        navigator.clipboard?.writeText(`${window.location.origin}/xiangqi?room=${pvpGame.id}`);
        toast("已复制邀战链接，快发给好友吧~");
      };
    }
    const undoBtn = document.getElementById("btn-xq-undo");
    if (undoBtn) {
      undoBtn.onclick = () => {
        if (aiHistory.length < 2) return;
        aiHistory.pop();
        const prev = aiHistory.pop();
        aiBoard = prev;
        aiMoves.splice(-2, 2);
        aiTurn = "red";
        aiStatus = "playing";
        draw();
      };
    }
    const resetBtn = document.getElementById("btn-xq-reset");
    if (resetBtn) {
      resetBtn.onclick = () => {
        aiBoard = createInitialBoard();
        aiTurn = "red";
        aiMoves = [];
        aiHistory = [];
        aiStatus = "playing";
        aiWinner = "";
        selectedCell = null;
        legalTargets = [];
        draw();
      };
    }
    const resignBtn = document.getElementById("btn-xq-resign");
    if (resignBtn) {
      resignBtn.onclick = async () => {
        if (!confirm("确定认输吗？")) return;
        const res = await api(`/api/xiangqi/game/${pvpGame.id}/resign`, { method: "POST", body: JSON.stringify({ cid: getCid() }) });
        pvpGame = res.game;
        draw();
      };
    }
    const chatForm = document.getElementById("xq-chat-form");
    if (chatForm) {
      chatForm.onsubmit = async (e) => {
        e.preventDefault();
        const inp = document.getElementById("xq-chat-in");
        const text = inp.value.trim();
        if (!text) return;
        inp.value = "";
        const res = await api(`/api/xiangqi/game/${pvpGame.id}/chat`, { method: "POST", body: JSON.stringify({ text, cid: getCid() }) });
        pvpGame = res.game;
        draw();
      };
    }

    rootEl.querySelectorAll(".xq-cell").forEach((cell) => {
      cell.onclick = async () => {
        const r = Number(cell.dataset.xr);
        const c = Number(cell.dataset.xc);
        const board = currentBoard();
        const turn = currentTurn();
        if (mode === "ai" && (aiStatus !== "playing" || aiTurn !== "red")) return;
        if (mode === "pvp") {
          if (!pvpGame || pvpGame.status !== "playing") return;
          if (mySideInPvp() !== turn) return;
        }

        if (selectedCell && legalTargets.some(([tr, tc]) => tr === r && tc === c)) {
          const [fr, fc] = selectedCell;
          const notation = formatNotation(board, fr, fc, r, c);
          const nb = cloneBoard(board);
          nb[r][c] = nb[fr][fc];
          nb[fr][fc] = "";
          const opp = turn === "red" ? "black" : "red";
          const inCheck = isInCheck(nb, opp);
          const checkmate = !hasAnyLegalMove(nb, opp);
          selectedCell = null;
          legalTargets = [];

          if (mode === "ai") {
            aiHistory.push(cloneBoard(board));
            aiBoard = nb;
            aiMoves.push({ side: "red", fromR: fr, fromC: fc, toR: r, toC: c, notation });
            if (checkmate) {
              aiStatus = "finished";
              aiWinner = "red";
              api("/api/xiangqi/ai-finish", { method: "POST", body: JSON.stringify({ result: "win", depth: aiDepth }) }).then((r) => {
                if (r?.ok && !r.isGuest && state.user) {
                  state.user.points = r.newPoints;
                  state.user.xiangqi_elo = r.newElo;
                  toast(`胜利！社员积分 +${r.pointsDelta}，排位分 +${r.eloDelta}`);
                }
              }).catch(() => {});
              draw();
              return;
            }
            aiTurn = "black";
            draw();
            setTimeout(() => {
              const aiM = pickAiMove(aiBoard, "black", aiDepth);
              if (!aiM) {
                aiStatus = "finished";
                aiWinner = "red";
                api("/api/xiangqi/ai-finish", { method: "POST", body: JSON.stringify({ result: "win", depth: aiDepth }) }).catch(() => {});
                draw();
                return;
              }
              const aiNot = formatNotation(aiBoard, aiM.fromR, aiM.fromC, aiM.toR, aiM.toC);
              aiHistory.push(cloneBoard(aiBoard));
              const nb2 = cloneBoard(aiBoard);
              nb2[aiM.toR][aiM.toC] = nb2[aiM.fromR][aiM.fromC];
              nb2[aiM.fromR][aiM.fromC] = "";
              aiBoard = nb2;
              aiMoves.push({ side: "black", fromR: aiM.fromR, fromC: aiM.fromC, toR: aiM.toR, toC: aiM.toC, notation: aiNot });
              if (!hasAnyLegalMove(aiBoard, "red")) {
                aiStatus = "finished";
                aiWinner = "black";
                api("/api/xiangqi/ai-finish", { method: "POST", body: JSON.stringify({ result: "lose", depth: aiDepth }) }).then((r) => {
                  if (r?.ok && !r.isGuest && state.user) {
                    state.user.points = r.newPoints;
                    state.user.xiangqi_elo = r.newElo;
                    toast(`虽败犹荣！社员积分 +${r.pointsDelta}`);
                  }
                }).catch(() => {});
              } else aiTurn = "red";
              draw();
            }, 220);
          } else {
            const res = await api(`/api/xiangqi/game/${pvpGame.id}/move`, {
              method: "POST",
              body: JSON.stringify({ fromR: fr, fromC: fc, toR: r, toC: c, notation, nextBoard: nb, inCheck, checkmate, cid: getCid() }),
            });
            pvpGame = res.game;
            draw();
          }
          return;
        }

        const p = board[r][c];
        if (p && pieceSide(p) === turn) {
          selectedCell = [r, c];
          legalTargets = getLegalMoves(board, r, c);
        } else {
          selectedCell = null;
          legalTargets = [];
        }
        draw();
      };
    });
  }

  if (window.__wtXqListeners) {
    window.__wtXqListeners.forEach(([ev, fn]) => window.removeEventListener(ev, fn));
  }
  const onMatched = (e) => {
    if (!document.getElementById("xiangqi-page-root")) return;
    pvpGame = e.detail.game;
    lobby.myQueue = "";
    mode = "pvp";
    toast("匹配成功！对局开始~");
    draw();
  };
  const onUpdate = (e) => {
    if (!document.getElementById("xiangqi-page-root")) return;
    pvpGame = e.detail.game;
    draw();
  };
  window.__wtXqListeners = [["wt:xiangqi_matched", onMatched], ["wt:xiangqi_update", onUpdate]];
  window.__wtXqListeners.forEach(([ev, fn]) => window.addEventListener(ev, fn));

  window.__wtXqClock = setInterval(() => {
    if (!document.getElementById("xiangqi-page-root")) { clearInterval(window.__wtXqClock); return; }
    if (mode === "pvp" && pvpGame?.status === "playing") {
      if (pvpGame.turn === "red") pvpGame.redMs = Math.max(0, pvpGame.redMs - 1000);
      else pvpGame.blackMs = Math.max(0, pvpGame.blackMs - 1000);
      draw();
    }
  }, 1000);

  draw();
}
