// 4 Built-in Playable HTML5 Games with Web Audio SFX & Score Submission

class SoundFX {
  constructor() {
    this.muted = false;
    this.ctx = null;
  }
  play(freq = 520, dur = 0.08, type = "sine") {
    if (this.muted) return;
    try {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start();
      osc.stop(this.ctx.currentTime + dur);
    } catch {}
  }
}

export const sfx = new SoundFX();

export const BUILTIN_GAMES = [
  {
    id: "nightfall-deduction",
    title: "午夜庄园：谁是卧底",
    tag: "剧情解谜 · 庄园探案",
    desc: "3桩庄园谜案，6位嫌疑人各有不在场证明。排查线索矛盾，指认真凶！",
  },
  {
    id: "ember-clock-arcade",
    title: "余烬钟表：60秒极速幸存",
    tag: "动作肉鸽 · WASD走位",
    desc: "操控余烬钟表匠在发条哨兵包围中坚持 60 秒，拾取经验宝石升级武器！",
  },
  {
    id: "tidelantern-duel",
    title: "潮灯牌律：深海速局",
    tag: "策略卡牌 · 回合对战",
    desc: "合理分配 3 点潮汐能量，打出攻击、护盾与抽牌连携，击败 3 位深海守卫。",
  },
  {
    id: "cipher-breaker",
    title: "密码终端：密匙破译",
    tag: "逻辑密码 · 脑力挑战",
    desc: "根据每轮的精确位置与数字提示，在 8 步内破译 4 位加密金库密码。",
  },
];

// 1. Nightfall Deduction
export function mountNightfall(container, onScore) {
  const cases = [
    {
      title: "第一案：钟楼失窃的怀表",
      summary: "23:15 钟楼展柜的金怀表不翼而飞，现场只留下一枚湿脚印与半截雪茄灰。",
      suspects: [
        { name: "管家·霍华德", role: "管家", emoji: "🎩", alibi: "23:10-23:25 我一直在地下酒窖盘点红酒，根本没上过二楼。", clue: "鞋底沾着新鲜的雨后泥巴，但酒窖是全封闭干燥石室。", guilty: true },
        { name: "女仆·安娜", role: "女仆", emoji: "🧹", alibi: "我在一楼厨房准备明早的甜点，厨师可以作证。", clue: "围裙上有面粉，手指干净，没有烟草味。", guilty: false },
        { name: "侦探·林", role: "宾客", emoji: "🕵️", alibi: "我在客厅壁炉旁看报，壁炉的火一直没灭。", clue: "袖口有轻微壁炉灰，与客厅环境一致。", guilty: false },
        { name: "医生·白", role: "家庭医生", emoji: "🩺", alibi: "23:00 我就回客房休息了，门是从里面反锁的。", clue: "客房门锁完好，窗外也没有攀爬痕迹。", guilty: false },
      ],
    },
    {
      title: "第二案：书房停摆的座钟",
      summary: "书房座钟停在 11:40，保险箱被打开。门锁无撬痕，凶手拥有备用钥匙。",
      suspects: [
        { name: "大小姐·薇薇安", role: "继承人", emoji: "👒", alibi: "11:35 我在走廊听到高跟鞋声，当时我正回房间。", clue: "她当晚穿的是高跟鞋，但走廊地毯吸音极强，且她手里拿着书房备用钥匙串。", guilty: true },
        { name: "园丁·老杰克", role: "园丁", emoji: "🌿", alibi: "下大雨后我在花房修剪枝叶，没进主楼。", clue: "花房监控显示他 11:20 到 11:55 都在花房。", guilty: false },
        { name: "会计·陈", role: "财务", emoji: "👓", alibi: "我在一楼核对账目，11:45 才去睡觉。", clue: "账本墨迹未干，时间线吻合。", guilty: false },
        { name: "厨师·罗伯特", role: "主厨", emoji: "👨‍🍳", alibi: "我在冷库整理食材，冷库门外有签到记录。", clue: "冷库记录显示 11:30 进入，11:50 离开。", guilty: false },
      ],
    },
  ];

  let caseIdx = 0;
  let score = 0;
  let inspected = new Set();

  function render() {
    const c = cases[caseIdx];
    container.innerHTML = `
      <div class="arcade-stage">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <div>
            <h3 style="margin:0;color:#7dd3fc;">${c.title}</h3>
            <p style="margin:4px 0 0;font-size:13px;color:#cbd5e1;">${c.summary}</p>
          </div>
          <div style="font-weight:800;color:#ffd43b;">当前积分: ${score}</div>
        </div>
        <div class="grid-2" style="gap:12px;">
          ${c.suspects
            .map(
              (s, i) => `
            <div style="background:#1e293b;border:1px solid #334155;border-radius:10px;padding:12px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong>${s.emoji} ${s.name} <small style="color:#94a3b8;">(${s.role})</small></strong>
                <button class="btn btn-sm btn-blue" data-inspect="${i}">调查线索</button>
              </div>
              <p style="font-size:13px;color:#e2e8f0;margin:8px 0;">口供：“${s.alibi}”</p>
              ${
                inspected.has(i)
                  ? `<div style="background:#0f172a;padding:8px;border-radius:6px;font-size:12.5px;color:#fde047;margin-bottom:8px;">🔍 物证：${s.clue}</div>`
                  : ""
              }
              <button class="btn btn-sm btn-gold" data-accuse="${i}" style="width:100%;">指认 ${s.name} 为真凶</button>
            </div>
          `
            )
            .join("")}
        </div>
      </div>
    `;

    container.querySelectorAll("[data-inspect]").forEach((btn) => {
      btn.onclick = () => {
        sfx.play(660, 0.07);
        inspected.add(Number(btn.dataset.inspect));
        render();
      };
    });

    container.querySelectorAll("[data-accuse]").forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.accuse);
        const target = c.suspects[idx];
        if (target.guilty) {
          sfx.play(880, 0.15);
          score += inspected.size <= 2 ? 500 : 350;
          if (caseIdx < cases.length - 1) {
            caseIdx++;
            inspected = new Set();
            alert(`指认正确！真凶正是 ${target.name}。进入下一案！`);
            render();
          } else {
            onScore("nightfall-deduction", score, `全案破获 · 最终积分 ${score}`);
            container.innerHTML = `
              <div class="arcade-stage" style="text-align:center;padding:36px;">
                <h2 style="color:#ffd43b;">🏆 全案告破！</h2>
                <p>你成功识破所有谎言，最终积分：<strong>${score}</strong></p>
                <button class="btn btn-blue" id="nf-restart">再来一局</button>
              </div>
            `;
            container.querySelector("#nf-restart").onclick = () => {
              caseIdx = 0;
              score = 0;
              inspected = new Set();
              render();
            };
          }
        } else {
          sfx.play(200, 0.2, "sawtooth");
          score = Math.max(0, score - 100);
          alert(`指认错误！${target.name} 拥有不在场证明，积分 -100。请仔细核对物证！`);
          render();
        }
      };
    });
  }
  render();
}

// 2. Ember Clock Survivor (Canvas)
export function mountEmberSurvivor(container, onScore) {
  container.innerHTML = `
    <div class="arcade-stage">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;flex-wrap:wrap;gap:8px;">
        <div><strong>操作：</strong>WASD/方向键 或 触屏拖拽移动，自动发射发条飞刃，坚持 60 秒！</div>
        <div id="es-hud" style="font-weight:800;color:#ffd43b;">HP: 100 | 时间: 60s | 分数: 0</div>
      </div>
      <canvas class="arcade-canvas" id="es-canvas" width="720" height="420" style="width:100%;max-width:720px;height:auto;touch-action:none;user-select:none;"></canvas>
      <div style="text-align:center;margin-top:10px;">
        <button class="btn btn-gold btn-sm" id="es-start">开始 / 重新挑战</button>
      </div>
    </div>
  `;

  const canvas = container.querySelector("#es-canvas");
  const ctx = canvas.getContext("2d");
  const hud = container.querySelector("#es-hud");
  let animId = null;

  function start() {
    if (animId) cancelAnimationFrame(animId);
    const keys = {};
    const onKeyDown = (e) => { keys[e.key.toLowerCase()] = true; };
    const onKeyUp = (e) => { keys[e.key.toLowerCase()] = false; };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    let touchDrag = { active: false, x: 0, y: 0, dx: 0, dy: 0 };
    canvas.onpointerdown = (e) => {
      touchDrag.active = true;
      touchDrag.x = e.clientX;
      touchDrag.y = e.clientY;
      touchDrag.dx = 0;
      touchDrag.dy = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch {}
    };
    canvas.onpointermove = (e) => {
      if (!touchDrag.active) return;
      const vx = e.clientX - touchDrag.x;
      const vy = e.clientY - touchDrag.y;
      const len = Math.hypot(vx, vy);
      if (len > 8) {
        touchDrag.dx = vx / len;
        touchDrag.dy = vy / len;
      } else {
        touchDrag.dx = 0;
        touchDrag.dy = 0;
      }
    };
    const endTouch = () => { touchDrag.active = false; touchDrag.dx = 0; touchDrag.dy = 0; };
    canvas.onpointerup = endTouch;
    canvas.onpointercancel = endTouch;

    const player = { x: 360, y: 210, r: 12, hp: 100, speed: 3.4, fireCd: 0 };
    const enemies = [];
    const bullets = [];
    let score = 0;
    let frames = 0;
    const totalFrames = 60 * 60;

    function loop() {
      frames++;
      if (!document.body.contains(canvas)) {
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        return;
      }

      let dx = touchDrag.dx, dy = touchDrag.dy;
      if (keys["w"] || keys["arrowup"]) dy -= 1;
      if (keys["s"] || keys["arrowdown"]) dy += 1;
      if (keys["a"] || keys["arrowleft"]) dx -= 1;
      if (keys["d"] || keys["arrowright"]) dx += 1;
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        player.x = Math.max(16, Math.min(704, player.x + (dx / len) * player.speed));
        player.y = Math.max(16, Math.min(404, player.y + (dy / len) * player.speed));
      }

      if (frames % 36 === 0) {
        const side = Math.floor(Math.random() * 4);
        let ex = 0, ey = 0;
        if (side === 0) { ex = Math.random() * 720; ey = -10; }
        else if (side === 1) { ex = 730; ey = Math.random() * 420; }
        else if (side === 2) { ex = Math.random() * 720; ey = 430; }
        else { ex = -10; ey = Math.random() * 420; }
        enemies.push({ x: ex, y: ey, r: 10, hp: 2, speed: 1.3 + frames / 2400 });
      }

      player.fireCd--;
      if (player.fireCd <= 0 && enemies.length > 0) {
        player.fireCd = 22;
        let nearest = enemies[0];
        let minD = Infinity;
        for (const e of enemies) {
          const d = Math.hypot(e.x - player.x, e.y - player.y);
          if (d < minD) { minD = d; nearest = e; }
        }
        const ang = Math.atan2(nearest.y - player.y, nearest.x - player.x);
        bullets.push({ x: player.x, y: player.y, vx: Math.cos(ang) * 6.5, vy: Math.sin(ang) * 6.5, life: 70 });
        sfx.play(740, 0.04);
      }

      ctx.fillStyle = "#090d16";
      ctx.fillRect(0, 0, 720, 420);

      for (let i = bullets.length - 1; i >= 0; i--) {
        const b = bullets[i];
        b.x += b.vx;
        b.y += b.vy;
        b.life--;
        ctx.fillStyle = "#ffd43b";
        ctx.beginPath();
        ctx.arc(b.x, b.y, 4, 0, Math.PI * 2);
        ctx.fill();
        if (b.life <= 0) bullets.splice(i, 1);
      }

      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        const ang = Math.atan2(player.y - e.y, player.x - e.x);
        e.x += Math.cos(ang) * e.speed;
        e.y += Math.sin(ang) * e.speed;

        ctx.fillStyle = "#f43f5e";
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
        ctx.fill();

        if (Math.hypot(e.x - player.x, e.y - player.y) < e.r + player.r) {
          player.hp -= 0.7;
        }

        for (let j = bullets.length - 1; j >= 0; j--) {
          const b = bullets[j];
          if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 5) {
            e.hp--;
            bullets.splice(j, 1);
            if (e.hp <= 0) {
              enemies.splice(i, 1);
              score += 25;
              sfx.play(440, 0.05);
            }
            break;
          }
        }
      }

      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
      ctx.fill();

      const secLeft = Math.max(0, Math.ceil((totalFrames - frames) / 60));
      hud.textContent = `HP: ${Math.max(0, Math.round(player.hp))} | 时间: ${secLeft}s | 分数: ${score}`;

      if (player.hp <= 0 || frames >= totalFrames) {
        const won = player.hp > 0;
        const finalScore = score + (won ? 500 : 0);
        onScore("ember-clock-arcade", finalScore, `${won ? "通关" : "阵亡"} · 得分 ${finalScore}`);
        ctx.fillStyle = "rgba(15,23,42,0.82)";
        ctx.fillRect(0, 0, 720, 420);
        ctx.fillStyle = "#ffd43b";
        ctx.font = "bold 28px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(won ? "🎉 60秒幸存成功！" : "💥 钟表停摆", 360, 190);
        ctx.fillStyle = "#fff";
        ctx.font = "18px sans-serif";
        ctx.fillText(`最终得分: ${finalScore}（已上传排行榜）`, 360, 230);
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("keyup", onKeyUp);
        return;
      }
      animId = requestAnimationFrame(loop);
    }
    loop();
  }

  container.querySelector("#es-start").onclick = start;
  start();
}

// 3. Tidelantern Duel
export function mountTidelanternDuel(container, onScore) {
  let hp = 40, block = 0, energy = 3, wave = 1, score = 0;
  let enemy = { name: "深海哨兵", hp: 24, intent: 6 };

  function nextEnemy() {
    wave++;
    if (wave > 3) {
      const finalScore = score + hp * 20;
      onScore("tidelantern-duel", finalScore, `3连胜通关 · 剩余HP ${hp}`);
      container.innerHTML = `<div class="arcade-stage" style="text-align:center;padding:36px;">
        <h2 style="color:#34d399;">🏆 潮灯牌律：三关全胜！</h2>
        <p>最终积分：<strong>${finalScore}</strong></p>
        <button class="btn btn-blue" id="td-reset">再来一局</button>
      </div>`;
      container.querySelector("#td-reset").onclick = () => mountTidelanternDuel(container, onScore);
      return;
    }
    enemy = { name: wave === 2 ? "珊瑚巨蟹" : "潮汐领主", hp: 22 + wave * 8, intent: 6 + wave * 2 };
    energy = 3;
    block = 0;
    render();
  }

  function render() {
    container.innerHTML = `
      <div class="arcade-stage">
        <div style="display:flex;justify-content:space-between;margin-bottom:14px;">
          <div><strong>玩家 HP:</strong> <span style="color:#34d399;">${hp}/40</span> | <strong>护盾:</strong> ${block} | <strong>能量:</strong> ⚡${energy}/3</div>
          <div><strong>第 ${wave}/3 关 · ${enemy.name}</strong> HP: <span style="color:#fb7185;">${enemy.hp}</span> (下回合攻击 ${enemy.intent})</div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;margin:18px 0;">
          <button class="btn btn-blue" data-card="strike">⚔️ 潮汐斩 (1费 · 造成7伤害)</button>
          <button class="btn btn-dark" data-card="guard">🛡️ 铜灯壁垒 (1费 · 获得7护盾)</button>
          <button class="btn btn-gold" data-card="surge">✨ 浪涌重击 (2费 · 造成15伤害)</button>
          <button class="btn btn-outline" style="color:#fff;border-color:#64748b;" id="td-end">结束回合</button>
        </div>
      </div>
    `;
    container.querySelectorAll("[data-card]").forEach((btn) => {
      btn.onclick = () => {
        const type = btn.dataset.card;
        const cost = type === "surge" ? 2 : 1;
        if (energy < cost) return alert("能量不足，请结束回合！");
        energy -= cost;
        sfx.play(type === "guard" ? 400 : 700, 0.08);
        if (type === "strike") { enemy.hp -= 7; score += 30; }
        if (type === "guard") { block += 7; }
        if (type === "surge") { enemy.hp -= 15; score += 60; }
        if (enemy.hp <= 0) return nextEnemy();
        render();
      };
    });
    container.querySelector("#td-end").onclick = () => {
      const dmg = Math.max(0, enemy.intent - block);
      hp -= dmg;
      block = 0;
      energy = 3;
      if (hp <= 0) {
        onScore("tidelantern-duel", score, `止步第${wave}关`);
        container.innerHTML = `<div class="arcade-stage" style="text-align:center;padding:36px;">
          <h2 style="color:#fb7185;">💀 惜败深海</h2>
          <p>得分：${score}</p>
          <button class="btn btn-blue" id="td-retry">重新挑战</button>
        </div>`;
        container.querySelector("#td-retry").onclick = () => mountTidelanternDuel(container, onScore);
        return;
      }
      render();
    };
  }
  render();
}

// 4. Cipher Breaker
export function mountCipherBreaker(container, onScore) {
  const secret = Array.from({ length: 4 }, () => Math.floor(Math.random() * 6) + 1);
  const history = [];

  function render() {
    container.innerHTML = `
      <div class="arcade-stage">
        <h3 style="margin-top:0;color:#7dd3fc;">🔐 破译 4 位密匙（数字 1-6，可重复，共 8 次机会）</h3>
        <div style="display:flex;gap:8px;margin-bottom:12px;">
          <input class="input-field" id="cb-input" maxlength="4" placeholder="输入4位数字如 1234" style="max-width:220px;" />
          <button class="btn btn-gold" id="cb-guess">提交破译</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${history.map((h, i) => `<div style="background:#1e293b;padding:8px 12px;border-radius:8px;font-size:13px;">第 ${i + 1} 次：<strong>${h.guess}</strong> → 🟢 位置数字全对 ${h.exact} 个 | 🟡 数字对位置错 ${h.partial} 个</div>`).join("")}
        </div>
      </div>
    `;
    container.querySelector("#cb-guess").onclick = () => {
      const val = container.querySelector("#cb-input").value.trim();
      if (!/^[1-6]{4}$/.test(val)) return alert("请输入 4 位 1-6 的数字");
      const g = val.split("").map(Number);
      let exact = 0;
      const sLeft = [], gLeft = [];
      for (let i = 0; i < 4; i++) {
        if (g[i] === secret[i]) exact++;
        else { sLeft.push(secret[i]); gLeft.push(g[i]); }
      }
      let partial = 0;
      for (const n of gLeft) {
        const idx = sLeft.indexOf(n);
        if (idx >= 0) { partial++; sLeft.splice(idx, 1); }
      }
      history.push({ guess: val, exact, partial });
      if (exact === 4) {
        const score = Math.max(200, 1000 - history.length * 100);
        sfx.play(880, 0.15);
        onScore("cipher-breaker", score, `${history.length} 步破译成功`);
        container.innerHTML = `<div class="arcade-stage" style="text-align:center;padding:36px;">
          <h2 style="color:#ffd43b;">🔓 破译成功！密码是 ${secret.join("")}</h2>
          <p>用时 ${history.length} 步，得分：<strong>${score}</strong></p>
          <button class="btn btn-blue" id="cb-again">再玩一局</button>
        </div>`;
        container.querySelector("#cb-again").onclick = () => mountCipherBreaker(container, onScore);
        return;
      }
      if (history.length >= 8) {
        container.innerHTML = `<div class="arcade-stage" style="text-align:center;padding:36px;">
          <h2 style="color:#fb7185;">🔒 破译失败！正确密码是 ${secret.join("")}</h2>
          <button class="btn btn-blue" id="cb-again">重新挑战</button>
        </div>`;
        container.querySelector("#cb-again").onclick = () => mountCipherBreaker(container, onScore);
        return;
      }
      sfx.play(520, 0.06);
      render();
    };
  }
  render();
}
