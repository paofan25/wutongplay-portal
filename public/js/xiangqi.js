const PIECE_LABEL = {
  R: "俥", N: "傌", B: "相", A: "仕", K: "帅", C: "炮", P: "兵",
  r: "車", n: "馬", b: "象", a: "士", k: "将", c: "砲", p: "卒",
};
const PIECE_VAL = { k: 10000, r: 900, c: 450, n: 400, b: 200, a: 200, p: 100 };

const AI_LEVELS = [
  { level: 1, name: "萌新入门", short: "1·入门", elo: 800, depth: 1, noise: 180, usePositional: false, maxNodes: 6000 },
  { level: 2, name: "业余初级", short: "2·初级", elo: 1050, depth: 1, noise: 45, usePositional: false, maxNodes: 8000 },
  { level: 3, name: "业余进阶", short: "3·进阶", elo: 1300, depth: 2, noise: 12, usePositional: false, maxNodes: 14000 },
  { level: 4, name: "棋社高手", short: "4·高手", elo: 1550, depth: 2, noise: 2, usePositional: true, maxNodes: 18000 },
  { level: 5, name: "特级大师", short: "5·大师", elo: 1800, depth: 3, noise: 0, usePositional: true, maxNodes: 24000 },
];

function safeEsc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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

function evalBoard(board, aiSide, usePositional = false) {
  let score = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (!p) continue;
      const s = pieceSide(p);
      const t = p.toLowerCase();
      let v = PIECE_VAL[t] || 0;
      if (t === "p") {
        const crossed = s === "red" ? r <= 4 : r >= 5;
        if (crossed) v += 60;
        if (usePositional && c >= 2 && c <= 6 && ((s === "red" && r <= 3) || (s === "black" && r >= 6))) v += 35;
      } else if (usePositional) {
        if ((t === "c" || t === "n") && c >= 2 && c <= 6) v += 18;
        if (t === "r" && ((s === "red" && r <= 4) || (s === "black" && r >= 5))) v += 24;
      }
      score += s === aiSide ? v : -v;
    }
  }
  return score;
}

function pickAiMove(board, aiSide, levelOrCfg = 3) {
  const cfg = typeof levelOrCfg === "object"
    ? levelOrCfg
    : (AI_LEVELS.find((x) => x.level === Number(levelOrCfg)) || AI_LEVELS[2]);
  const depth = cfg.depth || 2;
  const noise = cfg.noise || 0;
  const usePos = Boolean(cfg.usePositional);
  const maxNodes = cfg.maxNodes || 16000;
  let nodes = 0;
  const opp = aiSide === "red" ? "black" : "red";

  function allMoves(b, side) {
    const list = [];
    for (let r = 0; r < 10; r++) {
      for (let c = 0; c < 9; c++) {
        const p = b[r][c];
        if (pieceSide(p) === side) {
          for (const [nr, nc] of getLegalMoves(b, r, c)) {
            const vic = b[nr][nc];
            const mvv = vic ? ((PIECE_VAL[vic.toLowerCase()] || 0) - (PIECE_VAL[p.toLowerCase()] || 0) * 0.1) : 0;
            list.push({ fromR: r, fromC: c, toR: nr, toC: nc, cap: Boolean(vic), mvv });
          }
        }
      }
    }
    list.sort((a, b2) => b2.mvv - a.mvv);
    return list;
  }

  function alphabeta(b, d, alpha, beta, maximizing) {
    nodes++;
    if (d === 0 || nodes >= maxNodes) return evalBoard(b, aiSide, usePos);
    const side = maximizing ? aiSide : opp;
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
        if (beta <= alpha || nodes >= maxNodes) break;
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
        if (beta <= alpha || nodes >= maxNodes) break;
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
    const val = alphabeta(nb, Math.max(0, depth - 1), -Infinity, Infinity, false) + (noise ? Math.random() * noise : 0);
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

function detectWinPattern(boardAfter, lastMove, winnerSide, fallbackReason = "") {
  if (fallbackReason === "认输") return { title: "认输判负", badge: "不战而胜", desc: "棋局以认输告终。" };
  if (fallbackReason === "超时") return { title: "超时判胜", badge: "时间取胜", desc: "对手用时耗尽，按规则判胜。" };
  const loser = winnerSide === "red" ? "black" : "red";
  if (!isInCheck(boardAfter, loser)) {
    return { title: "困毙取胜", badge: "无子可动", desc: "封锁对手全部合法着法，绝妙困毙！" };
  }
  const opK = loser === "red" ? "K" : "k";
  let kr = -1, kc = -1;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      if (boardAfter[r][c] === opK) { kr = r; kc = c; }
    }
  }
  const attackers = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = boardAfter[r][c];
      if (p && pieceSide(p) === winnerSide && kr >= 0) {
        if (getPseudoMoves(boardAfter, r, c).some(([nr, nc]) => nr === kr && nc === kc)) {
          attackers.push({ type: p.toLowerCase(), r, c });
        }
      }
    }
  }
  const types = new Set(attackers.map((a) => a.type));
  const movedP = lastMove ? boardAfter[lastMove.toR]?.[lastMove.toC] : "";
  const movedType = movedP ? movedP.toLowerCase() : "";
  const cannonCount = attackers.filter((a) => a.type === "c").length;
  const rookCount = attackers.filter((a) => a.type === "r").length;

  if (cannonCount >= 2) return { title: "重炮杀", badge: "经典杀法", desc: "双炮重叠连将，经典重炮绝杀！" };
  if (types.has("n") && types.has("c")) return { title: "马后炮", badge: "经典杀法", desc: "马炮协同配合，一击锁喉绝杀！" };
  if (types.has("r") && types.has("c")) return { title: "铁门栓 · 车炮绝杀", badge: "经典杀法", desc: "车炮联手破防，势不可挡！" };
  if (types.has("r") && types.has("n")) return { title: "车马冷着", badge: "经典杀法", desc: "车马交错封杀，精妙绝伦！" };
  if (rookCount >= 2) return { title: "双车错", badge: "经典杀法", desc: "双车交替照将，绝妙双车错！" };
  if (movedType === "n") {
    const inCorner = (loser === "black" && lastMove.toR <= 2 && (lastMove.toC === 2 || lastMove.toC === 6))
      || (loser === "red" && lastMove.toR >= 7 && (lastMove.toC === 2 || lastMove.toC === 6));
    if (inCorner) return { title: "挂角马", badge: "经典杀法", desc: "马踏九宫挂角，巧取将死！" };
    return { title: "卧槽马", badge: "经典杀法", desc: "跃马卧槽照将，一锤定音！" };
  }
  if (movedType === "p") return { title: "小兵绝杀", badge: "以小博大", desc: "过河小兵直捣黄龙，绝杀收官！" };
  if (movedType === "c") return { title: "闷宫 · 空头炮绝杀", badge: "经典杀法", desc: "重炮隔山打牛，精准绝杀！" };
  if (movedType === "r") return { title: "大车绝杀", badge: "强力收官", desc: "铁车直入九宫，一击制胜！" };
  return { title: "精妙绝杀", badge: "将死取胜", desc: "步步紧逼，一击将死对手！" };
}

function openXiangqiResultModal({ winnerSide, mySide, pattern, settlement, mode, aiReward, onReview, onRematch }) {
  const root = document.getElementById("modal-root");
  if (!root) return;
  const isPlayer = mySide === "red" || mySide === "black";
  const isWin = isPlayer ? winnerSide === mySide : true;
  const headline = isPlayer ? (isWin ? "你赢了！" : "你输了！") : (winnerSide === "red" ? "红方胜！" : "黑方胜！");
  const subline = `${winnerSide === "red" ? "红方" : "黑方"}获胜 · ${pattern.title}`;

  let settleHtml = "";
  if (mode === "pvp" && settlement) {
    settleHtml = `
      <div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:var(--paper);border:1px solid var(--border);font-size:12.5px;color:var(--ink-soft);">
        <div>胜方：排位分 <strong>+${settlement.winEloDelta}</strong> · 社员积分 <strong>+${settlement.winPoints}</strong></div>
        <div style="margin-top:2px;">败方：排位分 <strong>${settlement.loseEloDelta}</strong> · 社员积分 <strong>+${settlement.losePoints}</strong></div>
      </div>
    `;
  } else if (mode === "ai") {
    if (aiReward && !aiReward.isGuest) {
      settleHtml = `
        <div style="margin-top:12px;padding:10px 12px;border-radius:8px;background:var(--paper);border:1px solid var(--border);font-size:12.5px;color:var(--ink-soft);">
          ${isWin
            ? `社员积分 <strong>+${aiReward.pointsDelta}</strong> · 排位分 <strong>+${aiReward.eloDelta}</strong>`
            : `虽败犹荣！社员积分 <strong>+${aiReward.pointsDelta}</strong> · 排位分 ${aiReward.eloDelta}`}
        </div>
      `;
    } else {
      settleHtml = `<div style="margin-top:12px;font-size:12px;color:var(--ink-muted);">登录后对弈可累计排位段位与社员积分~</div>`;
    }
  }

  root.innerHTML = `
    <div class="modal-backdrop" id="xq-res-bg">
      <div class="modal-box xq-win-modal">
        <div class="xq-win-banner ${isPlayer && !isWin ? "lose" : ""}">
          <div style="font-size:11.5px;letter-spacing:0.12em;opacity:0.88;">${mode === "ai" ? "人机对弈结算" : "排位对局结算"}</div>
          <h2 style="margin:4px 0 2px;font-size:26px;">${headline}</h2>
          <div style="font-size:13px;opacity:0.92;">${safeEsc(subline)}</div>
        </div>
        <div style="padding:18px 20px;">
          <div class="xq-pattern-stamp">
            <span class="xq-pattern-badge">${safeEsc(pattern.badge)}</span>
            <div class="xq-pattern-title">${isPlayer && !isWin ? `败因：${safeEsc(pattern.title)}` : safeEsc(pattern.title)}</div>
            <div style="font-size:12.5px;color:var(--ink-soft);">${safeEsc(pattern.desc)}</div>
          </div>
          ${settleHtml}
          <div style="display:flex;gap:10px;margin-top:16px;">
            <button type="button" class="btn btn-outline" id="xq-res-review" style="flex:1;">进入复盘分析</button>
            <button type="button" class="btn btn-primary" id="xq-res-rematch" style="flex:1;">再来一局</button>
          </div>
        </div>
      </div>
    </div>
  `;
  const close = () => (root.innerHTML = "");
  document.getElementById("xq-res-bg").onclick = (e) => { if (e.target.id === "xq-res-bg") close(); };
  document.getElementById("xq-res-review").onclick = () => { close(); if (onReview) onReview(); };
  document.getElementById("xq-res-rematch").onclick = () => { close(); if (onRematch) onRematch(); };
}

function analyzeGameForReview(movesList) {
  const snapshots = [createInitialBoard()];
  let cur = cloneBoard(snapshots[0]);
  for (const m of movesList) {
    const nb = cloneBoard(cur);
    nb[m.toR][m.toC] = nb[m.fromR][m.fromC];
    nb[m.fromR][m.fromC] = "";
    snapshots.push(nb);
    cur = nb;
  }

  const evals = [0];
  const entries = [];
  const counts = {
    red: { good: 0, inaccuracy: 0, mistake: 0, blunder: 0, total: 0 },
    black: { good: 0, inaccuracy: 0, mistake: 0, blunder: 0, total: 0 },
  };
  let turningPointIdx = 1;
  let maxSwing = 0;

  for (let i = 0; i < movesList.length; i++) {
    const m = movesList[i];
    const side = m.side || (i % 2 === 0 ? "red" : "black");
    const beforeBoard = snapshots[i];
    const afterBoard = snapshots[i + 1];
    const playedScoreRed = Math.max(-1200, Math.min(1200, evalBoard(afterBoard, "red")));
    evals.push(playedScoreRed);

    const bestM = pickAiMove(beforeBoard, side, 1);
    let bestScoreRed = playedScoreRed;
    let bestNotation = "";
    if (bestM) {
      const b2 = cloneBoard(beforeBoard);
      b2[bestM.toR][bestM.toC] = b2[bestM.fromR][bestM.fromC];
      b2[bestM.fromR][bestM.fromC] = "";
      bestScoreRed = Math.max(-1200, Math.min(1200, evalBoard(b2, "red")));
      bestNotation = formatNotation(beforeBoard, bestM.fromR, bestM.fromC, bestM.toR, bestM.toC);
    }

    const loss = side === "red" ? (bestScoreRed - playedScoreRed) : (playedScoreRed - bestScoreRed);
    let quality = "good";
    let qLabel = "佳着";
    let qColor = "#2563EB";
    if (i === movesList.length - 1 || loss < -80) {
      quality = "brilliant"; qLabel = "妙手"; qColor = "#10B981";
    } else if (loss > 320) {
      quality = "blunder"; qLabel = "败着"; qColor = "#DC2626";
    } else if (loss > 150) {
      quality = "mistake"; qLabel = "失误"; qColor = "#EA580C";
    } else if (loss > 45) {
      quality = "inaccuracy"; qLabel = "缓手"; qColor = "#D97706";
    }

    counts[side].total++;
    if (quality === "brilliant" || quality === "good") counts[side].good++;
    else counts[side][quality]++;

    const swing = Math.abs(evals[i + 1] - evals[i]);
    if (swing > maxSwing) { maxSwing = swing; turningPointIdx = i + 1; }

    entries.push({
      ply: i + 1,
      side,
      notation: m.notation,
      quality,
      qLabel,
      qColor,
      bestMove: loss > 45 && bestM ? { ...bestM, notation: bestNotation } : null,
      scoreAfter: playedScoreRed,
    });
  }

  const acc = (c) => (c.total ? Math.round((c.good / c.total) * 100) : 100);
  return {
    snapshots,
    evals,
    entries,
    redAcc: acc(counts.red),
    blackAcc: acc(counts.black),
    turningPointIdx,
  };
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
  let aiLevel = 3;
  let aiStatus = "playing";
  let aiWinner = "";
  let selectedCell = null;
  let legalTargets = [];
  let flipped = false;
  let shownFinishedKey = "";
  let reviewState = { active: false, step: 0, timer: null, analysis: null, pattern: null, winnerSide: "" };

  if (window.__wtXqClock) clearInterval(window.__wtXqClock);

  const XQ_STORE_KEY = "wt_xiangqi_state_v1";
  const getCid = () => {
    let cid = localStorage.getItem("wt_cid");
    if (!cid) {
      cid = `c_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
      localStorage.setItem("wt_cid", cid);
    }
    return cid;
  };
  const myActorKey = () => (state.user ? `u:${state.user.id}` : `g:${getCid()}`);

  function loadSavedState() {
    try {
      const raw = localStorage.getItem(XQ_STORE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      if (!s || !Array.isArray(s.aiBoard) || s.aiBoard.length !== 10) return null;
      return s;
    } catch { return null; }
  }

  function saveLocalState() {
    try {
      localStorage.setItem(XQ_STORE_KEY, JSON.stringify({
        mode,
        aiLevel,
        aiBoard,
        aiTurn,
        aiMoves,
        aiHistory: aiHistory.slice(-40),
        aiStatus,
        aiWinner,
        flipped,
        pvpGameId: pvpGame?.id || "",
      }));
    } catch {}
  }

  const saved = loadSavedState();
  if (saved) {
    if (!reqMode && !reqRoom && !autoMatch && ["pvp", "ai", "invite"].includes(saved.mode)) mode = saved.mode;
    if (Number(saved.aiLevel) >= 1 && Number(saved.aiLevel) <= 5) aiLevel = Number(saved.aiLevel);
    aiBoard = saved.aiBoard;
    aiTurn = saved.aiTurn === "black" ? "black" : "red";
    aiMoves = Array.isArray(saved.aiMoves) ? saved.aiMoves : [];
    aiHistory = Array.isArray(saved.aiHistory) ? saved.aiHistory : [];
    aiStatus = saved.aiStatus === "finished" ? "finished" : "playing";
    aiWinner = saved.aiWinner || "";
    flipped = Boolean(saved.flipped);
  }

  async function refreshLobby() {
    try { lobby = await api(`/api/xiangqi/lobby?cid=${encodeURIComponent(getCid())}`); } catch {}
    const targetGid = lobby.myGameId || (saved?.pvpGameId || "");
    if (targetGid && !pvpGame) {
      try {
        const gRes = await api(`/api/xiangqi/game/${targetGid}`);
        if (gRes?.game && gRes.game.status !== "finished") pvpGame = gRes.game;
      } catch {}
    }
  }

  if (reqRoom) {
    try {
      const gRes = await api(`/api/xiangqi/game/${reqRoom}`);
      const g = gRes?.game;
      const ak = myActorKey();
      if (g && (g.red?.actorKey === ak || g.black?.actorKey === ak || g.status === "playing")) {
        pvpGame = g;
        mode = "pvp";
      } else {
        const jr = await api(`/api/xiangqi/room/${reqRoom}/join`, { method: "POST", body: JSON.stringify({ cid: getCid() }) });
        pvpGame = jr.game;
        mode = "pvp";
      }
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
    if (reviewState.active && reviewState.analysis) return reviewState.analysis.snapshots[reviewState.step] || createInitialBoard();
    return mode === "ai" ? aiBoard : (pvpGame ? pvpGame.board : createInitialBoard());
  }

  function enterReviewMode(movesList, winnerSide, pattern) {
    if (!movesList || !movesList.length) { toast("暂无着法可复盘"); return; }
    if (reviewState.timer) { clearInterval(reviewState.timer); reviewState.timer = null; }
    const analysis = analyzeGameForReview(movesList);
    reviewState = { active: true, step: analysis.snapshots.length - 1, timer: null, analysis, pattern, winnerSide };
    selectedCell = null;
    legalTargets = [];
    draw();
  }

  function exitReviewMode() {
    if (reviewState.timer) { clearInterval(reviewState.timer); reviewState.timer = null; }
    reviewState = { active: false, step: 0, timer: null, analysis: null, pattern: null, winnerSide: "" };
    draw();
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
    const lastMove = reviewState.active
      ? (reviewState.step > 0 ? moves[reviewState.step - 1] : null)
      : (moves[moves.length - 1] || null);
    const revEntry = reviewState.active && reviewState.step > 0 ? reviewState.analysis?.entries?.[reviewState.step - 1] : null;
    const bestM = revEntry?.bestMove || null;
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
            const isBest = bestM && ((bestM.fromR === r && bestM.fromC === c) || (bestM.toR === r && bestM.toC === c));
            const s = pieceSide(p);
            return `
              <div class="xq-cell ${isSel ? "sel" : ""} ${isLast ? "last" : ""} ${isBest ? "best" : ""}" data-xr="${r}" data-xc="${c}">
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
    const aiCfg = AI_LEVELS.find((x) => x.level === aiLevel) || AI_LEVELS[2];
    const topPlayer = mode === "ai"
      ? { nickname: `AI 棋手 · ${aiCfg.level}级 ${aiCfg.name}`, elo: aiCfg.elo, ms: 0 }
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
                  ? `<button type="button" class="btn btn-outline" id="btn-xq-cancel" style="width:100%;">匹配中 (${esc(lobby.myQueue)}) · 点击取消</button>
                     <div style="font-size:11.5px;color:var(--ink-muted);margin-top:6px;">等待期间可以随时去逛主页或论坛，匹配成功会弹窗并在右上角提醒你回来下棋~</div>`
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
              ${reviewState.active && reviewState.analysis ? (() => {
                const an = reviewState.analysis;
                const totalSteps = an.snapshots.length - 1;
                const curEntry = reviewState.step > 0 ? an.entries[reviewState.step - 1] : null;
                const w = 320, h = 96, mid = h / 2;
                const pts = an.evals.map((v, idx) => {
                  const x = totalSteps ? (idx / totalSteps) * w : 0;
                  const y = mid - (Math.max(-1000, Math.min(1000, v)) / 1000) * (mid - 8);
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                }).join(" ");
                const curX = totalSteps ? (reviewState.step / totalSteps) * w : 0;
                return `
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <strong style="font-size:14.5px;">天天复盘分析 · ${esc(reviewState.pattern?.title || "终局")}</strong>
                    <button type="button" class="btn btn-sm btn-outline" id="btn-xq-exit-rev">退出复盘</button>
                  </div>
                  <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:8px;color:var(--ink-soft);">
                    <span>红方吻合度 <strong style="color:#B91C1C;">${an.redAcc}%</strong></span>
                    <button type="button" class="btn btn-sm btn-outline" id="btn-xq-turn-pt" style="padding:1px 8px;font-size:11px;">关键转折点 (第${an.turningPointIdx}手)</button>
                    <span>黑方吻合度 <strong style="color:#1F2937;">${an.blackAcc}%</strong></span>
                  </div>
                  <svg class="xq-eval-chart" id="xq-eval-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
                    <line x1="0" y1="${mid}" x2="${w}" y2="${mid}" stroke="#D5C9BC" stroke-dasharray="3 3" />
                    <polyline fill="none" stroke="#B91C1C" stroke-width="2" points="${pts}" />
                    <line x1="${curX.toFixed(1)}" y1="0" x2="${curX.toFixed(1)}" y2="${h}" stroke="#0E88EB" stroke-width="1.5" />
                  </svg>
                  <div style="margin:8px 0;padding:8px 10px;border-radius:8px;background:var(--paper);border:1px solid var(--border);font-size:12.5px;">
                    ${curEntry
                      ? `<div style="display:flex;justify-content:space-between;align-items:center;">
                           <span><strong>第 ${curEntry.ply} 手 (${curEntry.side === "red" ? "红" : "黑"})：</strong>${esc(curEntry.notation)}</span>
                           <span class="xq-q-tag xq-q-${curEntry.quality}">${curEntry.qLabel}</span>
                         </div>
                         ${curEntry.bestMove ? `<div style="font-size:11.5px;color:#1E40AF;margin-top:4px;">AI 推荐变着（蓝框）：<strong>${esc(curEntry.bestMove.notation)}</strong></div>` : ""}`
                      : `<span style="color:var(--ink-muted);">开局初始局面 (0 / ${totalSteps})</span>`}
                  </div>
                  <div class="xq-rev-controls">
                    <button type="button" class="btn btn-sm btn-outline" id="btn-rev-first">|&lt;</button>
                    <button type="button" class="btn btn-sm btn-outline" id="btn-rev-prev">&lt;</button>
                    <button type="button" class="btn btn-sm btn-primary" id="btn-rev-play">${reviewState.timer ? "暂停" : "播放"}</button>
                    <button type="button" class="btn btn-sm btn-outline" id="btn-rev-next">&gt;</button>
                    <button type="button" class="btn btn-sm btn-outline" id="btn-rev-last">&gt;|</button>
                  </div>
                  <div class="xq-moves-box" style="max-height:150px;">
                    ${an.entries.map((en) => `
                      <div class="xq-move-row" data-revstep="${en.ply}" style="cursor:pointer;${reviewState.step === en.ply ? "background:var(--accent-soft);" : ""}">
                        <span>${en.ply}.</span>
                        <span><span class="xq-q-dot" style="background:${en.qColor};"></span>${esc(en.notation)}</span>
                        <span style="text-align:right;font-size:11px;color:${en.qColor};">${en.qLabel}</span>
                      </div>
                    `).join("")}
                  </div>
                `;
              })() : `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong style="font-size:14px;">${mode === "ai" ? (aiStatus === "finished" ? `对局结束：${aiWinner === "red" ? "红胜" : "黑胜"}` : `当前回合：${aiTurn === "red" ? "红方" : "黑方"}`) : pvpGame ? (pvpGame.status === "finished" ? `对局结束：${pvpGame.winner === "red" ? "红胜" : "黑胜"} (${esc(pvpGame.reason)})` : `当前回合：${pvpGame.turn === "red" ? "红方" : "黑方"}`) : "棋谱记录"}</strong>
                  <div style="display:flex;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm btn-outline" id="btn-xq-flip">翻转</button>
                    ${mode === "ai" ? `<button type="button" class="btn btn-sm btn-outline" id="btn-xq-undo">悔棋</button><button type="button" class="btn btn-sm btn-outline" id="btn-xq-ai-resign">认输</button><button type="button" class="btn btn-sm btn-outline" id="btn-xq-reset">重开</button>` : ""}
                    ${mode === "pvp" && pvpGame?.status === "playing" ? `<button type="button" class="btn btn-sm btn-danger" id="btn-xq-resign">认输</button>` : ""}
                    ${(mode === "ai" && aiStatus === "finished") || (mode === "pvp" && pvpGame?.status === "finished") ? `<button type="button" class="btn btn-sm btn-primary" id="btn-xq-open-rev">复盘分析</button>` : ""}
                  </div>
                </div>
                ${mode === "ai" ? `
                  <div style="font-size:11.5px;color:var(--ink-muted);margin-bottom:4px;">选择人机难度（5档）：</div>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px;">
                    ${AI_LEVELS.map((lv) => `<button type="button" class="btn btn-sm ${aiLevel === lv.level ? "btn-primary" : "btn-outline"}" data-xqd="${lv.level}" style="padding:3px 8px;font-size:11.5px;">${lv.short}</button>`).join("")}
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
              `}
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
      b.onclick = () => { mode = b.dataset.xqmode; selectedCell = null; legalTargets = []; saveLocalState(); draw(); };
    });
    rootEl.querySelectorAll("[data-xqtc]").forEach((b) => {
      b.onclick = () => { selectedTc = b.dataset.xqtc; draw(); };
    });
    rootEl.querySelectorAll("[data-xqd]").forEach((b) => {
      b.onclick = () => {
        aiLevel = Number(b.dataset.xqd);
        const lv = AI_LEVELS.find((x) => x.level === aiLevel) || AI_LEVELS[2];
        saveLocalState();
        toast(`已切换人机难度：${lv.level}级 · ${lv.name}`);
        draw();
      };
    });
    const flipBtn = document.getElementById("btn-xq-flip");
    if (flipBtn) flipBtn.onclick = () => { flipped = !flipped; saveLocalState(); draw(); };

    if (reviewState.active && reviewState.analysis) {
      const totalSteps = reviewState.analysis.snapshots.length - 1;
      document.getElementById("btn-xq-exit-rev").onclick = exitReviewMode;
      document.getElementById("btn-xq-turn-pt").onclick = () => { reviewState.step = reviewState.analysis.turningPointIdx; draw(); };
      document.getElementById("btn-rev-first").onclick = () => { reviewState.step = 0; draw(); };
      document.getElementById("btn-rev-prev").onclick = () => { reviewState.step = Math.max(0, reviewState.step - 1); draw(); };
      document.getElementById("btn-rev-next").onclick = () => { reviewState.step = Math.min(totalSteps, reviewState.step + 1); draw(); };
      document.getElementById("btn-rev-last").onclick = () => { reviewState.step = totalSteps; draw(); };
      document.getElementById("btn-rev-play").onclick = () => {
        if (reviewState.timer) { clearInterval(reviewState.timer); reviewState.timer = null; draw(); return; }
        if (reviewState.step >= totalSteps) reviewState.step = 0;
        reviewState.timer = setInterval(() => {
          if (reviewState.step >= totalSteps) { clearInterval(reviewState.timer); reviewState.timer = null; draw(); return; }
          reviewState.step++;
          draw();
        }, 700);
        draw();
      };
      document.getElementById("xq-eval-svg").onclick = (e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        reviewState.step = Math.round(ratio * totalSteps);
        draw();
      };
      rootEl.querySelectorAll("[data-revstep]").forEach((el) => {
        el.onclick = () => { reviewState.step = Number(el.dataset.revstep); draw(); };
      });
      return;
    }

    const openRevBtn = document.getElementById("btn-xq-open-rev");
    if (openRevBtn) {
      openRevBtn.onclick = () => {
        const ms = mode === "ai" ? aiMoves : (pvpGame?.moves || []);
        const wSide = mode === "ai" ? aiWinner : (pvpGame?.winner || "red");
        const pat = detectWinPattern(currentBoard(), ms[ms.length - 1], wSide, mode === "pvp" ? pvpGame?.reason : "");
        enterReviewMode(ms, wSide, pat);
      };
    }

    async function finishAiMatch(winnerSide, pat) {
      aiStatus = "finished";
      aiWinner = winnerSide;
      saveLocalState();
      draw();
      let aiReward = { isGuest: !state.user, pointsDelta: 0, eloDelta: 0 };
      try {
        const resAi = await api("/api/xiangqi/ai-finish", {
          method: "POST",
          body: JSON.stringify({ result: winnerSide === "red" ? "win" : "lose", level: aiLevel }),
        });
        if (resAi) aiReward = resAi;
        if (resAi?.ok && !resAi.isGuest && state.user) {
          state.user.points = resAi.newPoints;
          state.user.xiangqi_elo = resAi.newElo;
        }
      } catch {}
      openXiangqiResultModal({
        winnerSide,
        mySide: "red",
        pattern: pat,
        mode: "ai",
        aiReward,
        onReview: () => enterReviewMode(aiMoves, winnerSide, pat),
        onRematch: () => document.getElementById("btn-xq-reset")?.click(),
      });
    }

    function maybeShowPvpResult() {
      if (!pvpGame || pvpGame.status !== "finished" || shownFinishedKey === pvpGame.id) return;
      shownFinishedKey = pvpGame.id;
      const pat = detectWinPattern(pvpGame.board, pvpGame.moves?.[pvpGame.moves.length - 1], pvpGame.winner, pvpGame.reason);
      openXiangqiResultModal({
        winnerSide: pvpGame.winner,
        mySide: mySideInPvp(),
        pattern: pat,
        settlement: pvpGame.settlement,
        mode: "pvp",
        onReview: () => enterReviewMode(pvpGame.moves || [], pvpGame.winner, pat),
        onRematch: () => { pvpGame = null; draw(); },
      });
    }

    const aiResignBtn = document.getElementById("btn-xq-ai-resign");
    if (aiResignBtn) {
      aiResignBtn.onclick = () => {
        if (aiStatus !== "playing") return;
        finishAiMatch("black", { title: "认输判负", badge: "投子认负", desc: "你选择了认输，总结经验再来一局！" });
      };
    }

    const matchBtn = document.getElementById("btn-xq-match");
    if (matchBtn) {
      matchBtn.onclick = async () => {
        const res = await api("/api/xiangqi/match/join", { method: "POST", body: JSON.stringify({ timeControl: selectedTc, cid: getCid() }) });
        if (res.status === "matched") {
          pvpGame = res.game;
          sessionStorage.removeItem("wt_xq_waiting_label");
        } else {
          lobby.myQueue = selectedTc;
          sessionStorage.setItem("wt_xq_waiting_label", "象棋匹配中 · 可自由逛站");
        }
        if (window.__wtSyncXqWaitPill) window.__wtSyncXqWaitPill(sessionStorage.getItem("wt_xq_waiting_label") || "");
        draw();
      };
    }
    const cancelBtn = document.getElementById("btn-xq-cancel");
    if (cancelBtn) {
      cancelBtn.onclick = async () => {
        await api("/api/xiangqi/match/cancel", { method: "POST", body: JSON.stringify({ cid: getCid() }) });
        lobby.myQueue = "";
        sessionStorage.removeItem("wt_xq_waiting_label");
        if (window.__wtSyncXqWaitPill) window.__wtSyncXqWaitPill("");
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
        window.__wtXqInvCd = window.__wtXqInvCd || {};
        const modalRoot = document.getElementById("modal-root");
        let cdTimer = null;
        const renderInvModal = () => {
          const now = Date.now();
          modalRoot.innerHTML = `
            <div class="modal-backdrop" id="xq-inv-bg">
              <div class="modal-box" style="max-width:440px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                  <h3 style="margin:0;font-size:16px;">邀请在线人员下象棋 (${actors.length} 人在线)</h3>
                  <button type="button" class="btn btn-sm btn-outline" id="xq-inv-close">✕</button>
                </div>
                <div id="xq-inv-status" style="display:none;margin-bottom:10px;padding:7px 10px;border-radius:6px;background:var(--mint-soft);color:#1D6E55;font-size:12px;font-weight:600;"></div>
                <div style="max-height:320px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;">
                  ${actors.length ? actors.map((a) => {
                    const rem = Math.max(0, Math.ceil(((window.__wtXqInvCd[a.actorKey] || 0) - now) / 1000));
                    return `
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:var(--paper);">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                        ${avatarHtml(a, 32)}
                        <div style="min-width:0;">
                          <div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(a.nickname)}</div>
                          <div style="font-size:11px;color:var(--ink-muted);">${a.isGuest ? "未注册访客 · 可直接对战" : `@${esc(a.username)}`}</div>
                        </div>
                      </div>
                      <button type="button" class="btn btn-sm ${rem > 0 ? "btn-outline" : "btn-primary"}" data-send-xqinv="${esc(a.actorKey)}" ${rem > 0 ? "disabled" : ""}>${rem > 0 ? `邀请已发送 (${rem}s)` : "发起邀战"}</button>
                    </div>`;
                  }).join("") : `<div style="padding:24px;text-align:center;color:var(--ink-muted);font-size:13px;">当前暂无其他在线人员，可复制邀战链接发给好友~</div>`}
                </div>
              </div>
            </div>
          `;
          const closeInv = () => { if (cdTimer) clearInterval(cdTimer); modalRoot.innerHTML = ""; };
          document.getElementById("xq-inv-close").onclick = closeInv;
          document.getElementById("xq-inv-bg").onclick = (e) => { if (e.target.id === "xq-inv-bg") closeInv(); };
          modalRoot.querySelectorAll("[data-send-xqinv]").forEach((b) => {
            b.onclick = async () => {
              const targetKey = b.dataset.sendXqinv;
              try {
                const res = await api("/api/xiangqi/invite", { method: "POST", body: JSON.stringify({ targetActorKey: targetKey, cid: getCid() }) });
                pvpGame = res.game;
                mode = "invite";
                sessionStorage.setItem("wt_xq_waiting_label", "等待对方接受象棋邀战");
                if (window.__wtSyncXqWaitPill) window.__wtSyncXqWaitPill("等待对方接受象棋邀战");
                saveLocalState();
                window.__wtXqInvCd[targetKey] = Date.now() + ((res.cooldown_sec || 15) * 1000);
                renderInvModal();
                const stEl = document.getElementById("xq-inv-status");
                if (stEl) { stEl.style.display = "block"; stEl.textContent = "邀请已发送！等待对方接受弹窗邀战..."; }
                toast("邀请已发送！");
                draw();
              } catch (err) { toast(err.message); }
            };
          });
        };
        renderInvModal();
        cdTimer = setInterval(() => {
          if (!document.getElementById("xq-inv-bg")) { clearInterval(cdTimer); return; }
          const now = Date.now();
          modalRoot.querySelectorAll("[data-send-xqinv]").forEach((b) => {
            const rem = Math.max(0, Math.ceil(((window.__wtXqInvCd[b.dataset.sendXqinv] || 0) - now) / 1000));
            b.disabled = rem > 0;
            b.className = `btn btn-sm ${rem > 0 ? "btn-outline" : "btn-primary"}`;
            b.textContent = rem > 0 ? `邀请已发送 (${rem}s)` : "发起邀战";
          });
        }, 1000);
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
        saveLocalState();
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
        saveLocalState();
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
        maybeShowPvpResult();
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
              const pat = detectWinPattern(nb, { fromR: fr, fromC: fc, toR: r, toC: c }, "red");
              finishAiMatch("red", pat);
              return;
            }
            aiTurn = "black";
            saveLocalState();
            draw();
            setTimeout(() => {
              const aiM = pickAiMove(aiBoard, "black", aiLevel);
              if (!aiM) {
                const pat = detectWinPattern(aiBoard, aiMoves[aiMoves.length - 1], "red");
                finishAiMatch("red", pat);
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
                const pat = detectWinPattern(aiBoard, aiMoves[aiMoves.length - 1], "black");
                finishAiMatch("black", pat);
              } else {
                aiTurn = "red";
                saveLocalState();
                draw();
              }
            }, 220);
          } else {
            const winPattern = checkmate ? detectWinPattern(nb, { fromR: fr, fromC: fc, toR: r, toC: c }, turn).title : "";
            const res = await api(`/api/xiangqi/game/${pvpGame.id}/move`, {
              method: "POST",
              body: JSON.stringify({ fromR: fr, fromC: fc, toR: r, toC: c, notation, nextBoard: nb, inCheck, checkmate, winPattern, cid: getCid() }),
            });
            pvpGame = res.game;
            saveLocalState();
            draw();
            maybeShowPvpResult();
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
    sessionStorage.removeItem("wt_xq_waiting_label");
    if (window.__wtSyncXqWaitPill) window.__wtSyncXqWaitPill("");
    saveLocalState();
    toast("匹配成功！对局开始~");
    draw();
  };
  const onUpdate = (e) => {
    if (!document.getElementById("xiangqi-page-root")) return;
    pvpGame = e.detail.game;
    saveLocalState();
    draw();
    if (pvpGame?.status === "finished" && shownFinishedKey !== pvpGame.id) {
      shownFinishedKey = pvpGame.id;
      const pat = detectWinPattern(pvpGame.board, pvpGame.moves?.[pvpGame.moves.length - 1], pvpGame.winner, pvpGame.reason);
      openXiangqiResultModal({
        winnerSide: pvpGame.winner,
        mySide: mySideInPvp(),
        pattern: pat,
        settlement: pvpGame.settlement,
        mode: "pvp",
        onReview: () => enterReviewMode(pvpGame.moves || [], pvpGame.winner, pat),
        onRematch: () => { pvpGame = null; saveLocalState(); draw(); },
      });
    }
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
  saveLocalState();
  if (mode === "ai" && aiStatus === "playing" && aiTurn === "black") {
    setTimeout(() => {
      if (!document.getElementById("xiangqi-page-root") || aiStatus !== "playing" || aiTurn !== "black") return;
      const aiM = pickAiMove(aiBoard, "black", aiLevel);
      if (!aiM) { finishAiMatch("red", detectWinPattern(aiBoard, aiMoves[aiMoves.length - 1], "red")); return; }
      const aiNot = formatNotation(aiBoard, aiM.fromR, aiM.fromC, aiM.toR, aiM.toC);
      aiHistory.push(cloneBoard(aiBoard));
      const nb2 = cloneBoard(aiBoard);
      nb2[aiM.toR][aiM.toC] = nb2[aiM.fromR][aiM.fromC];
      nb2[aiM.fromR][aiM.fromC] = "";
      aiBoard = nb2;
      aiMoves.push({ side: "black", fromR: aiM.fromR, fromC: aiM.fromC, toR: aiM.toR, toC: aiM.toC, notation: aiNot });
      if (!hasAnyLegalMove(aiBoard, "red")) finishAiMatch("black", detectWinPattern(aiBoard, aiMoves[aiMoves.length - 1], "black"));
      else { aiTurn = "red"; saveLocalState(); draw(); }
    }, 250);
  }
}
