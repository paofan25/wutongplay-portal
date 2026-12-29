(function () {
  var cfg = window.__WUTONG_MOBILE_CFG__ || { genre: "touch_native", story: false };
  var isTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0) || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  var touchEnabled = isTouch && cfg.genre !== "touch_native";
  var unlockedAudio = false;

  function unlockAudio() {
    if (unlockedAudio) return;
    unlockedAudio = true;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        if (!window.__wtAudioCtx) window.__wtAudioCtx = new Ctx();
        if (window.__wtAudioCtx.state === "suspended") window.__wtAudioCtx.resume();
      }
    } catch (e) {}
  }
  window.addEventListener("pointerdown", unlockAudio, { passive: true });
  window.addEventListener("touchstart", unlockAudio, { passive: true });

  function updateViewport() {
    var vh = (window.visualViewport ? window.visualViewport.height : window.innerHeight) || window.innerHeight;
    var vw = (window.visualViewport ? window.visualViewport.width : window.innerWidth) || window.innerWidth;
    var container = document.getElementById("matrix-container") || document.getElementById("unity-container") || document.body;
    if (container && container.style) {
      container.style.width = vw + "px";
      container.style.height = vh + "px";
    }
    var toast = document.getElementById("wt-orient-toast");
    if (toast) {
      toast.style.display = (isTouch && vh > vw * 1.05 && !window.__wtOrientDismissed) ? "flex" : "none";
    }
  }
  window.addEventListener("resize", updateViewport);
  window.addEventListener("orientationchange", function () { setTimeout(updateViewport, 120); });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", updateViewport);

  var keyCodes = {
    KeyW: 87, KeyA: 65, KeyS: 83, KeyD: 68,
    ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39,
    Space: 32, ShiftLeft: 16, KeyE: 69, KeyF: 70, KeyC: 67,
    KeyR: 82, KeyJ: 74, KeyK: 75, KeyX: 88, Tab: 9, Escape: 27
  };
  var keyNames = {
    KeyW: "w", KeyA: "a", KeyS: "s", KeyD: "d",
    ArrowUp: "ArrowUp", ArrowDown: "ArrowDown", ArrowLeft: "ArrowLeft", ArrowRight: "ArrowRight",
    Space: " ", ShiftLeft: "Shift", KeyE: "e", KeyF: "f", KeyC: "c",
    KeyR: "r", KeyJ: "j", KeyK: "k", KeyX: "x", Tab: "Tab", Escape: "Escape"
  };

  var activeKeys = {};
  function sendKey(code, down) {
    if (!!activeKeys[code] === down) return;
    activeKeys[code] = down;
    var kc = keyCodes[code] || 0;
    var k = keyNames[code] || code;
    var evInit = { key: k, code: code, keyCode: kc, which: kc, bubbles: true, cancelable: true };
    var type = down ? "keydown" : "keyup";
    try {
      var canvas = document.getElementById("unity-canvas");
      if (canvas) canvas.dispatchEvent(new KeyboardEvent(type, evInit));
      window.dispatchEvent(new KeyboardEvent(type, evInit));
      document.dispatchEvent(new KeyboardEvent(type, evInit));
    } catch (e) {}
  }

  function tapKey(code) {
    sendKey(code, true);
    setTimeout(function () { sendKey(code, false); }, 70);
  }

  function bindHoldBtn(el, codes) {
    var pid = null;
    el.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      e.stopPropagation();
      pid = e.pointerId;
      try { el.setPointerCapture(pid); } catch (err) {}
      el.classList.add("active");
      codes.forEach(function (c) { sendKey(c, true); });
    });
    function release(e) {
      if (pid === null || (e && e.pointerId !== undefined && e.pointerId !== pid)) return;
      pid = null;
      el.classList.remove("active");
      codes.forEach(function (c) { sendKey(c, false); });
    }
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("lostpointercapture", release);
  }

  function createBtn(label, codes, cls) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "wt-btn " + (cls || "");
    b.textContent = label;
    bindHoldBtn(b, codes);
    return b;
  }

  function buildJoystick(parent, withArrows) {
    var zone = document.createElement("div");
    zone.className = "wt-joy-zone";
    var base = document.createElement("div");
    base.className = "wt-joy-base";
    var knob = document.createElement("div");
    knob.className = "wt-joy-knob";
    base.appendChild(knob);
    zone.appendChild(base);
    parent.appendChild(zone);

    var pid = null, cx = 0, cy = 0, maxR = 44;
    function setDir(dx, dy) {
      var thr = 14;
      sendKey("KeyA", dx < -thr);
      sendKey("KeyD", dx > thr);
      sendKey("KeyW", dy < -thr);
      sendKey("KeyS", dy > thr);
      if (withArrows) {
        sendKey("ArrowLeft", dx < -thr);
        sendKey("ArrowRight", dx > thr);
        sendKey("ArrowUp", dy < -thr);
        sendKey("ArrowDown", dy > thr);
      }
    }
    zone.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      e.stopPropagation();
      pid = e.pointerId;
      try { zone.setPointerCapture(pid); } catch (err) {}
      var r = base.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      updateMove(e);
    });
    function updateMove(e) {
      var dx = e.clientX - cx;
      var dy = e.clientY - cy;
      var dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      knob.style.transform = "translate(" + dx + "px," + dy + "px)";
      setDir(dx, dy);
    }
    zone.addEventListener("pointermove", function (e) {
      if (e.pointerId === pid) { e.preventDefault(); updateMove(e); }
    });
    function endMove(e) {
      if (e.pointerId !== pid) return;
      pid = null;
      knob.style.transform = "translate(0px,0px)";
      setDir(0, 0);
    }
    zone.addEventListener("pointerup", endMove);
    zone.addEventListener("pointercancel", endMove);
  }

  function initUI() {
    updateViewport();

    var style = document.createElement("style");
    style.textContent = [
      "html,body,#unity-canvas,#matrix-container{touch-action:none!important;user-select:none!important;-webkit-user-select:none!important;-webkit-touch-callout:none!important;overscroll-behavior:none!important;}",
      "#wt-toolbar{position:fixed;top:max(8px,env(safe-area-inset-top));right:max(8px,env(safe-area-inset-right));z-index:9999;display:flex;gap:6px;align-items:center;}",
      ".wt-pill{background:rgba(15,20,34,0.72);color:#f2e2bf;border:1px solid rgba(232,178,76,0.45);border-radius:999px;padding:5px 10px;font-size:12px;font-family:sans-serif;cursor:pointer;backdrop-filter:blur(4px);}",
      ".wt-pill:active{transform:scale(0.95);}",
      "#wt-touch-layer{position:fixed;inset:0;z-index:9990;pointer-events:none;display:none;}",
      "#wt-touch-layer.show{display:block;}",
      ".wt-joy-zone{position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(18px,env(safe-area-inset-bottom));width:130px;height:130px;pointer-events:auto;display:flex;align-items:center;justify-content:center;}",
      ".wt-joy-base{width:104px;height:104px;border-radius:50%;background:rgba(255,255,255,0.08);border:2px solid rgba(232,178,76,0.45);position:relative;display:flex;align-items:center;justify-content:center;}",
      ".wt-joy-knob{width:44px;height:44px;border-radius:50%;background:rgba(232,178,76,0.78);box-shadow:0 2px 10px rgba(0,0,0,0.4);transition:transform 0.04s linear;}",
      ".wt-dpad{position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(24px,env(safe-area-inset-bottom));display:flex;gap:12px;pointer-events:auto;}",
      ".wt-actions{position:absolute;right:max(18px,env(safe-area-inset-right));bottom:max(20px,env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(2,62px);gap:10px;pointer-events:auto;}",
      ".wt-btn{width:62px;height:62px;border-radius:50%;background:rgba(15,20,34,0.68);color:#f5dfb0;border:2px solid rgba(76,224,210,0.6);font-size:13px;font-weight:700;font-family:sans-serif;pointer-events:auto;backdrop-filter:blur(3px);}",
      ".wt-btn.primary{width:70px;height:70px;border-color:rgba(232,178,76,0.85);background:rgba(36,28,16,0.78);}",
      ".wt-btn.active{transform:scale(0.92);background:rgba(232,178,76,0.85);color:#10131d;}",
      "#wt-orient-toast{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:9998;background:rgba(15,20,34,0.88);color:#f5dfb0;border:1px solid rgba(232,178,76,0.5);border-radius:999px;padding:6px 14px;font-size:12px;display:none;gap:10px;align-items:center;}"
    ].join("");
    document.head.appendChild(style);

    var toolbar = document.createElement("div");
    toolbar.id = "wt-toolbar";

    if (cfg.story) {
      var nextBtn = document.createElement("button");
      nextBtn.type = "button";
      nextBtn.className = "wt-pill";
      nextBtn.textContent = "下一句";
      nextBtn.onclick = function () { tapKey("Space"); };
      toolbar.appendChild(nextBtn);
    }

    if (cfg.genre !== "touch_native") {
      var toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "wt-pill";
      toggleBtn.textContent = "🎮 触控";
      toggleBtn.onclick = function () {
        touchEnabled = !touchEnabled;
        layer.classList.toggle("show", touchEnabled);
      };
      toolbar.appendChild(toggleBtn);
    }

    var pauseBtn = document.createElement("button");
    pauseBtn.type = "button";
    pauseBtn.className = "wt-pill";
    pauseBtn.textContent = "⏸ 暂停";
    pauseBtn.onclick = function () { tapKey("Escape"); };
    toolbar.appendChild(pauseBtn);

    var fsBtn = document.createElement("button");
    fsBtn.type = "button";
    fsBtn.className = "wt-pill";
    fsBtn.textContent = "⛶ 全屏";
    fsBtn.onclick = function () {
      var el = document.documentElement;
      if (!document.fullscreenElement) {
        (el.requestFullscreen || el.webkitRequestFullscreen || function () {}).call(el);
      } else {
        (document.exitFullscreen || document.webkitExitFullscreen || function () {}).call(document);
      }
    };
    toolbar.appendChild(fsBtn);
    document.body.appendChild(toolbar);

    var toast = document.createElement("div");
    toast.id = "wt-orient-toast";
    toast.innerHTML = "<span>📱 建议横屏游玩体验更佳</span><button type='button' class='wt-pill' style='padding:2px 8px;'>知道了</button>";
    toast.querySelector("button").onclick = function () { window.__wtOrientDismissed = true; toast.style.display = "none"; };
    document.body.appendChild(toast);

    var layer = document.createElement("div");
    layer.id = "wt-touch-layer";
    if (touchEnabled) layer.classList.add("show");

    if (cfg.genre === "dash3d") {
      buildJoystick(layer, true);
      var act = document.createElement("div");
      act.className = "wt-actions";
      act.appendChild(createBtn("冲刺", ["ShiftLeft", "KeyJ"]));
      act.appendChild(createBtn("跳跃", ["Space"], "primary"));
      act.appendChild(createBtn("重开", ["KeyR"]));
      act.appendChild(createBtn("下砸", ["KeyK"]));
      layer.appendChild(act);
    } else if (cfg.genre === "platformer") {
      var dpad = document.createElement("div");
      dpad.className = "wt-dpad";
      dpad.appendChild(createBtn("◀", ["KeyA", "ArrowLeft"]));
      dpad.appendChild(createBtn("▶", ["KeyD", "ArrowRight"]));
      layer.appendChild(dpad);
      var pact = document.createElement("div");
      pact.className = "wt-actions";
      pact.appendChild(createBtn("技能", ["ShiftLeft", "KeyJ", "KeyX"]));
      pact.appendChild(createBtn("跳跃", ["Space", "KeyW"], "primary"));
      pact.appendChild(createBtn("重开", ["KeyR"]));
      layer.appendChild(pact);
    } else if (cfg.genre === "escape3d") {
      buildJoystick(layer, false);
      var eact = document.createElement("div");
      eact.className = "wt-actions";
      eact.appendChild(createBtn("手电", ["KeyF"]));
      eact.appendChild(createBtn("互动", ["KeyE"], "primary"));
      eact.appendChild(createBtn("蹲伏", ["KeyC"]));
      eact.appendChild(createBtn("冲刺", ["ShiftLeft"]));
      layer.appendChild(eact);
    } else if (cfg.genre === "survivor") {
      var sact = document.createElement("div");
      sact.className = "wt-actions";
      sact.appendChild(createBtn("互动", ["KeyE"]));
      sact.appendChild(createBtn("冲刺", ["Space", "ShiftLeft"], "primary"));
      layer.appendChild(sact);
    }

    document.body.appendChild(layer);
    updateViewport();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initUI);
  } else {
    initUI();
  }
})();
