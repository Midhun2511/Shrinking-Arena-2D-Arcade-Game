"use strict";

/**
 * Shrinking Arena — Phase 2: Main Menu & Game Navigation
 *
 * Phase 1 foundation preserved:
 *  - 900x600 canvas, dark arcade background, centered arena, player sprite,
 *    requestAnimationFrame loop.
 *
 * Phase 2 additions:
 *  - Professional arcade main menu with animated background
 *  - Start / Levels / Instructions / Settings screens with transitions
 *  - Sound, music and FPS toggles
 *  - Mouse + keyboard menu navigation
 *  - Pause menu wired into the existing game loop
 */

/* ==========================================================================
   PHASE 1 CONFIGURATION (unchanged)
   ========================================================================== */

const GAME_CONFIG = Object.freeze({
  canvas: Object.freeze({
    width: 900,
    height: 600,
  }),
  arena: Object.freeze({
    width: 680,
    height: 440,
    cornerRadius: 8,
    borderWidth: 3,
    gridSize: 40,
  }),
  player: Object.freeze({
    size: 32,
    cornerRadius: 7,
    speed: 230,
  }),
  colors: Object.freeze({
    bgCenter: "#0f172a",
    bgEdge: "#060913",
    bgGrid: "rgba(56, 189, 248, 0.05)",
    arenaFill: "#111b30",
    arenaGrid: "rgba(148, 163, 184, 0.09)",
    arenaCenterMark: "rgba(56, 189, 248, 0.28)",
    arenaBorder: "#38bdf8",
    arenaGlow: "rgba(56, 189, 248, 0.38)",
    arenaBracket: "#7dd3fc",
    playerFillTop: "#60a5fa",
    playerFillBottom: "#2563eb",
    playerBorder: "#bfdbfe",
    playerCore: "#eff6ff",
    playerGlow: "rgba(59, 130, 246, 0.55)",
  }),
});

/* ==========================================================================
   LEVEL DEFINITIONS (Phase 2)
   ========================================================================== */

const LEVELS = Object.freeze([
  { id: 1, name: "Training", shrinkRate: 0, unlocked: true },
  { id: 2, name: "Collapse", shrinkRate: 4, unlocked: true },
  { id: 3, name: "Pressure", shrinkRate: 8, unlocked: true },
  { id: 4, name: "Squeeze", shrinkRate: 13, unlocked: false },
  { id: 5, name: "Gauntlet", shrinkRate: 18, unlocked: false },
  { id: 6, name: "Endgame", shrinkRate: 24, unlocked: false },
]);

/* ==========================================================================
   GAME STATE
   ========================================================================== */

const gameState = {
  initialized: false,
  isRunning: false,
  isPaused: false,
  isPlaying: false,
  animationFrameId: null,
  lastTimestamp: 0,
  elapsedSeconds: 0,
  fps: 60,
  fpsAccumulator: 0,
  fpsFrames: 0,
  currentLevel: 1,
  canvas: null,
  ctx: null,
  statusElement: null,
  arena: null,
  player: null,
  keys: Object.create(null),
};

/* ==========================================================================
   MENU / APP STATE
   ========================================================================== */

const appState = {
  currentScreen: "main",
  screenHistory: [],
  soundEnabled: true,
  musicEnabled: false,
  fpsVisible: false,
  audioContext: null,
};

/* ==========================================================================
   DOM REFERENCES
   ========================================================================== */

const dom = {
  overlay: null,
  screens: {},
  menuBgCanvas: null,
  menuBgCtx: null,
  hud: null,
  hudLevel: null,
  hudTime: null,
  hudFps: null,
  pauseBtn: null,
  levelGrid: null,
  soundToggleMain: null,
  soundToggleSettings: null,
  musicToggleSettings: null,
  fpsToggleSettings: null,
};

/* ==========================================================================
   PHASE 1 — CANVAS HELPERS (unchanged)
   ========================================================================== */

function updateStatus(message, stateClass = "") {
  if (!gameState.statusElement) return;
  gameState.statusElement.textContent = message;
  gameState.statusElement.classList.remove("is-ready", "is-error");
  if (stateClass) gameState.statusElement.classList.add(stateClass);
}

function traceRoundedRect(ctx, x, y, width, height, radius) {
  const safeRadius = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + safeRadius, y);
  ctx.lineTo(x + width - safeRadius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
  ctx.lineTo(x + width, y + height - safeRadius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height);
  ctx.lineTo(x + safeRadius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
  ctx.lineTo(x, y + safeRadius);
  ctx.quadraticCurveTo(x, y, x + safeRadius, y);
  ctx.closePath();
}

function drawGridLines(ctx, bounds, spacing, strokeStyle) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = bounds.x + spacing; gx < bounds.x + bounds.width; gx += spacing) {
    const lineX = Math.floor(gx) + 0.5;
    ctx.moveTo(lineX, bounds.y);
    ctx.lineTo(lineX, bounds.y + bounds.height);
  }
  for (let gy = bounds.y + spacing; gy < bounds.y + bounds.height; gy += spacing) {
    const lineY = Math.floor(gy) + 0.5;
    ctx.moveTo(bounds.x, lineY);
    ctx.lineTo(bounds.x + bounds.width, lineY);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCornerBrackets(ctx, rect, legLength, offset, strokeStyle) {
  const left = rect.x - offset;
  const right = rect.x + rect.width + offset;
  const top = rect.y - offset;
  const bottom = rect.y + rect.height + offset;
  const corners = [
    { cx: left, cy: top, dx: 1, dy: 1 },
    { cx: right, cy: top, dx: -1, dy: 1 },
    { cx: right, cy: bottom, dx: -1, dy: -1 },
    { cx: left, cy: bottom, dx: 1, dy: -1 },
  ];
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (const corner of corners) {
    ctx.moveTo(corner.cx, corner.cy + corner.dy * legLength);
    ctx.lineTo(corner.cx, corner.cy);
    ctx.lineTo(corner.cx + corner.dx * legLength, corner.cy);
  }
  ctx.stroke();
  ctx.restore();
}

function setupCanvas() {
  const canvas = document.getElementById("gameCanvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error("Could not find the #gameCanvas element.");
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D Canvas rendering context is unavailable in this browser.");
  }
  canvas.width = GAME_CONFIG.canvas.width;
  canvas.height = GAME_CONFIG.canvas.height;
  gameState.canvas = canvas;
  gameState.ctx = ctx;
}

function createArenaState() {
  const { width, height, cornerRadius, borderWidth, gridSize } = GAME_CONFIG.arena;
  const x = (GAME_CONFIG.canvas.width - width) / 2;
  const y = (GAME_CONFIG.canvas.height - height) / 2;
  return {
    x, y, width, height,
    centerX: x + width / 2,
    centerY: y + height / 2,
    cornerRadius, borderWidth, gridSize,
    baseWidth: width,
    baseHeight: height,
  };
}

function createPlayerState(arena) {
  const { size, cornerRadius } = GAME_CONFIG.player;
  return {
    width: size,
    height: size,
    x: arena.centerX - size / 2,
    y: arena.centerY - size / 2,
    centerX: arena.centerX,
    centerY: arena.centerY,
    cornerRadius,
  };
}

function initializeGameState() {
  const arena = createArenaState();
  const player = createPlayerState(arena);
  gameState.arena = arena;
  gameState.player = player;
  gameState.lastTimestamp = 0;
  gameState.elapsedSeconds = 0;
  gameState.initialized = true;
}

/* ==========================================================================
   PHASE 1 — RENDER PASS (unchanged, plus pause hint)
   ========================================================================== */

function drawBackground(ctx) {
  const { width, height } = GAME_CONFIG.canvas;
  const { bgCenter, bgEdge, bgGrid } = GAME_CONFIG.colors;
  const gradient = ctx.createRadialGradient(
    width / 2, height / 2, 40,
    width / 2, height / 2, width * 0.65
  );
  gradient.addColorStop(0, bgCenter);
  gradient.addColorStop(1, bgEdge);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  drawGridLines(ctx, { x: 0, y: 0, width, height }, 45, bgGrid);
}

function drawArena(ctx, arena) {
  const { arenaFill, arenaGrid, arenaCenterMark, arenaBorder, arenaGlow, arenaBracket } =
    GAME_CONFIG.colors;
  ctx.save();
  traceRoundedRect(ctx, arena.x, arena.y, arena.width, arena.height, arena.cornerRadius);
  ctx.fillStyle = arenaFill;
  ctx.fill();
  ctx.clip();
  drawGridLines(ctx, arena, arena.gridSize, arenaGrid);
  ctx.strokeStyle = arenaCenterMark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(arena.centerX, arena.centerY, 28, 0, Math.PI * 2);
  ctx.moveTo(arena.centerX - 38, arena.centerY);
  ctx.lineTo(arena.centerX + 38, arena.centerY);
  ctx.moveTo(arena.centerX, arena.centerY - 38);
  ctx.lineTo(arena.centerX, arena.centerY + 38);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  traceRoundedRect(ctx, arena.x, arena.y, arena.width, arena.height, arena.cornerRadius);
  ctx.shadowColor = arenaGlow;
  ctx.shadowBlur = 14;
  ctx.strokeStyle = arenaBorder;
  ctx.lineWidth = arena.borderWidth;
  ctx.stroke();
  ctx.restore();

  drawCornerBrackets(ctx, arena, 14, 8, arenaBracket);
}

function drawPlayer(ctx, player) {
  const { playerFillTop, playerFillBottom, playerBorder, playerCore, playerGlow } =
    GAME_CONFIG.colors;
  const bodyGradient = ctx.createLinearGradient(
    player.x, player.y, player.x, player.y + player.height
  );
  bodyGradient.addColorStop(0, playerFillTop);
  bodyGradient.addColorStop(1, playerFillBottom);

  ctx.save();
  traceRoundedRect(ctx, player.x, player.y, player.width, player.height, player.cornerRadius);
  ctx.shadowColor = playerGlow;
  ctx.shadowBlur = 16;
  ctx.fillStyle = bodyGradient;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = playerBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = playerCore;
  ctx.beginPath();
  ctx.arc(player.centerX, player.centerY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function render() {
  if (!gameState.initialized || !gameState.ctx) return;
  const { ctx, arena, player } = gameState;
  const { width, height } = GAME_CONFIG.canvas;
  ctx.clearRect(0, 0, width, height);
  drawBackground(ctx);
  drawArena(ctx, arena);
  drawPlayer(ctx, player);
}

/* ==========================================================================
   PHASE 2 — PLAYER MOVEMENT & UPDATE
   ========================================================================== */

function update(deltaTimeSeconds) {
  if (!gameState.isPlaying || gameState.isPaused) return;

  gameState.elapsedSeconds += deltaTimeSeconds;

  // --- Player movement (WASD + Arrow keys) ---
  const p = gameState.player;
  const speed = GAME_CONFIG.player.speed;
  let dx = 0;
  let dy = 0;

  if (gameState.keys["w"] || gameState.keys["arrowup"]) dy -= 1;
  if (gameState.keys["s"] || gameState.keys["arrowdown"]) dy += 1;
  if (gameState.keys["a"] || gameState.keys["arrowleft"]) dx -= 1;
  if (gameState.keys["d"] || gameState.keys["arrowright"]) dx += 1;

  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    p.x += dx * speed * deltaTimeSeconds;
    p.y += dy * speed * deltaTimeSeconds;
  }

  // --- Clamp player inside arena ---
  const a = gameState.arena;
  p.x = Math.max(a.x, Math.min(p.x, a.x + a.width - p.width));
  p.y = Math.max(a.y, Math.min(p.y, a.y + a.height - p.height));
  p.centerX = p.x + p.width / 2;
  p.centerY = p.y + p.height / 2;

  // --- Arena shrink logic (level dependent) ---
  const level = LEVELS.find((l) => l.id === gameState.currentLevel);
  if (level && level.shrinkRate > 0) {
    const shrinkAmount = level.shrinkRate * deltaTimeSeconds;
    const minSize = 120;
    if (a.width > minSize && a.height > minSize) {
      a.width = Math.max(minSize, a.width - shrinkAmount);
      a.height = Math.max(minSize, a.height - shrinkAmount);
      // Keep arena centered while shrinking
      a.x = a.centerX - a.width / 2;
      a.y = a.centerY - a.height / 2;
      // Re-clamp player
      p.x = Math.max(a.x, Math.min(p.x, a.x + a.width - p.width));
      p.y = Math.max(a.y, Math.min(p.y, a.y + a.height - p.height));
      p.centerX = p.x + p.width / 2;
      p.centerY = p.y + p.height / 2;
    }
  }

  // --- HUD ---
  updateHud();
}

function updateHud() {
  if (!dom.hudLevel) return;
  dom.hudLevel.textContent = String(gameState.currentLevel);
  dom.hudTime.textContent = gameState.elapsedSeconds.toFixed(1) + "s";
  dom.hudFps.textContent = String(Math.round(gameState.fps));
}

/* ==========================================================================
   PHASE 2 — GAME LOOP
   ========================================================================== */

function gameLoop(timestamp) {
  if (!gameState.isRunning) return;

  if (gameState.lastTimestamp === 0) {
    gameState.lastTimestamp = timestamp;
  }

  const deltaTimeSeconds = Math.min((timestamp - gameState.lastTimestamp) / 1000, 0.1);
  gameState.lastTimestamp = timestamp;

  // FPS tracking
  gameState.fpsAccumulator += deltaTimeSeconds;
  gameState.fpsFrames++;
  if (gameState.fpsAccumulator >= 0.5) {
    gameState.fps = gameState.fpsFrames / gameState.fpsAccumulator;
    gameState.fpsAccumulator = 0;
    gameState.fpsFrames = 0;
  }

  if (gameState.isPlaying && !gameState.isPaused) {
    update(deltaTimeSeconds);
  }
  render();
  gameState.animationFrameId = window.requestAnimationFrame(gameLoop);
}

function startGameLoop() {
  if (gameState.animationFrameId !== null) {
    window.cancelAnimationFrame(gameState.animationFrameId);
    gameState.animationFrameId = null;
  }
  gameState.isRunning = true;
  gameState.lastTimestamp = 0;
  gameState.animationFrameId = window.requestAnimationFrame(gameLoop);
}

/* ==========================================================================
   PHASE 2 — ANIMATED MENU BACKGROUND
   ========================================================================== */

const menuBgState = {
  particles: [],
  animationId: null,
  width: 0,
  height: 0,
  time: 0,
};

function initMenuBackground() {
  const canvas = dom.menuBgCanvas;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  dom.menuBgCtx = ctx;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    menuBgState.width = rect.width;
    menuBgState.height = rect.height;
  }

  resize();
  window.addEventListener("resize", resize);

  // Seed particles
  const count = 42;
  const w = menuBgState.width || 600;
  const h = menuBgState.height || 400;
  menuBgState.particles = [];
  for (let i = 0; i < count; i++) {
    menuBgState.particles.push({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 14,
      vy: (Math.random() - 0.5) * 14,
      r: Math.random() * 1.8 + 0.6,
      a: Math.random() * 0.5 + 0.25,
    });
  }

  let last = 0;
  function tick(now) {
    if (!menuBgState.animationId) {
      menuBgState.animationId = requestAnimationFrame(tick);
      return;
    }
    if (last === 0) last = now;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    menuBgState.time += dt;

    drawMenuBackground(dt);
    menuBgState.animationId = requestAnimationFrame(tick);
  }

  menuBgState.animationId = requestAnimationFrame(tick);
}

function drawMenuBackground(dt) {
  const ctx = dom.menuBgCtx;
  if (!ctx) return;
  const w = menuBgState.width;
  const h = menuBgState.height;
  if (w === 0 || h === 0) return;

  // Base gradient
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.8);
  grad.addColorStop(0, "#0b1224");
  grad.addColorStop(1, "#04060d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Animated arena ring (breathing circle)
  const ringR = Math.min(w, h) * 0.32 + Math.sin(menuBgState.time * 1.1) * 8;
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.10)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, ringR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, ringR * 0.66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, ringR * 1.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Grid
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.035)";
  ctx.lineWidth = 1;
  const spacing = 46;
  ctx.beginPath();
  for (let x = 0; x < w; x += spacing) {
    ctx.moveTo(Math.floor(x) + 0.5, 0);
    ctx.lineTo(Math.floor(x) + 0.5, h);
  }
  for (let y = 0; y < h; y += spacing) {
    ctx.moveTo(0, Math.floor(y) + 0.5);
    ctx.lineTo(w, Math.floor(y) + 0.5);
  }
  ctx.stroke();
  ctx.restore();

  // Particles
  const parts = menuBgState.particles;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.x < -10) p.x = w + 10;
    if (p.x > w + 10) p.x = -10;
    if (p.y < -10) p.y = h + 10;
    if (p.y > h + 10) p.y = -10;

    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(125, 211, 252, " + p.a + ")";
    ctx.fill();
  }

  // Connect nearby particles with faint lines
  ctx.save();
  ctx.lineWidth = 0.6;
  for (let i = 0; i < parts.length; i++) {
    for (let j = i + 1; j < parts.length; j++) {
      const dx = parts[i].x - parts[j].x;
      const dy = parts[i].y - parts[j].y;
      const dist = dx * dx + dy * dy;
      if (dist < 9000) {
        const alpha = (1 - dist / 9000) * 0.14;
        ctx.strokeStyle = "rgba(56, 189, 248, " + alpha + ")";
        ctx.beginPath();
        ctx.moveTo(parts[i].x, parts[i].y);
        ctx.lineTo(parts[j].x, parts[j].y);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Sweeping scan line
  const scanY = (menuBgState.time * 40) % (h + 80) - 40;
  const scanGrad = ctx.createLinearGradient(0, scanY - 30, 0, scanY + 30);
  scanGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
  scanGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.04)");
  scanGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = scanGrad;
  ctx.fillRect(0, scanY - 30, w, 60);
}

/* ==========================================================================
   PHASE 2 — SCREEN NAVIGATION
   ========================================================================== */

const SCREENS = ["main", "levels", "instructions", "settings", "pause"];

function showScreen(name, pushHistory = true) {
  if (!dom.screens[name]) return;

  const current = appState.currentScreen;
  if (pushHistory && current && current !== name) {
    appState.screenHistory.push(current);
  }
  appState.currentScreen = name;

  for (const key of SCREENS) {
    const el = dom.screens[key];
    if (!el) continue;
    if (key === name) {
      el.classList.add("is-active");
    } else {
      el.classList.remove("is-active");
    }
  }

  // Focus the first focusable button on the new screen for keyboard nav
  window.setTimeout(() => {
    const active = dom.screens[name];
    if (!active) return;
    const focusTarget = active.querySelector(".menu-btn, .level-card, .toggle-switch, .sound-toggle");
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  }, 60);

  // Sound feedback
  playUiClick();
}

function goBack() {
  const prev = appState.screenHistory.pop();
  if (prev && dom.screens[prev]) {
    appState.currentScreen = prev;
    for (const key of SCREENS) {
      const el = dom.screens[key];
      if (!el) continue;
      el.classList.toggle("is-active", key === prev);
    }
    playUiClick();
  } else {
    showScreen("main", false);
  }
}

/* ==========================================================================
   PHASE 2 — ACTIONS
   ========================================================================== */

function actionStartGame() {
  hideMenu();
  resetGameSession();
  gameState.isPlaying = true;
  gameState.isPaused = false;
  dom.hud.classList.remove("is-hidden");
  updateStatus("Playing • Level " + gameState.currentLevel, "is-ready");
  playUiClick();
}

function actionOpenLevels() {
  buildLevelGrid();
  showScreen("levels");
}

function actionBackToMain() {
  showScreen("main");
}

function actionResume() {
  if (!gameState.isPlaying) return;
  gameState.isPaused = false;
  hideMenu();
  dom.hud.classList.remove("is-hidden");
  updateStatus("Playing • Level " + gameState.currentLevel, "is-ready");
  playUiClick();
}

function actionRestart() {
  resetGameSession();
  gameState.isPaused = false;
  gameState.isPlaying = true;
  hideMenu();
  dom.hud.classList.remove("is-hidden");
  updateStatus("Playing • Level " + gameState.currentLevel, "is-ready");
  playUiClick();
}

function actionMainMenu() {
  gameState.isPlaying = false;
  gameState.isPaused = false;
  gameState.elapsedSeconds = 0;
  dom.hud.classList.add("is-hidden");
  showMenu();
  showScreen("main", false);
  updateStatus("Phase 2 • Ready", "is-ready");
}

function actionPause() {
  if (!gameState.isPlaying || gameState.isPaused) return;
  gameState.isPaused = true;
  dom.hud.classList.add("is-hidden");
  showMenu();
  showScreen("pause", false);
  playUiClick();
}

function hideMenu() {
  dom.overlay.classList.add("is-hidden");
  if (dom.menuBgCanvas) {
    // Pause background animation to save CPU
    if (menuBgState.animationId) {
      cancelAnimationFrame(menuBgState.animationId);
      menuBgState.animationId = null;
    }
  }
}

function showMenu() {
  dom.overlay.classList.remove("is-hidden");
  if (dom.menuBgCanvas && !menuBgState.animationId) {
    menuBgState.animationId = requestAnimationFrame(function restart(now) {
      if (!dom.overlay.classList.contains("is-hidden")) {
        drawMenuBackground(0.016);
      }
      menuBgState.animationId = requestAnimationFrame(restart);
    });
  }
}

function resetGameSession() {
  gameState.elapsedSeconds = 0;
  const arena = createArenaState();
  const player = createPlayerState(arena);
  gameState.arena = arena;
  gameState.player = player;
  gameState.keys = Object.create(null);
  updateHud();
}

/* ==========================================================================
   PHASE 2 — LEVEL GRID BUILDER
   ========================================================================== */

function buildLevelGrid() {
  if (!dom.levelGrid) return;
  dom.levelGrid.innerHTML = "";

  for (const level of LEVELS) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "level-card" + (level.unlocked ? "" : " is-locked");
    card.dataset.level = String(level.id);
    card.disabled = !level.unlocked;

    card.innerHTML =
      '<span class="level-num">' + level.id + "</span>" +
      '<span class="level-name">' + level.name + "</span>" +
      (!level.unlocked ? '<span class="level-lock">🔒</span>' : "");

    card.addEventListener("click", () => {
      if (!level.unlocked) return;
      gameState.currentLevel = level.id;
      actionStartGame();
    });

    dom.levelGrid.appendChild(card);
  }
}

/* ==========================================================================
   PHASE 2 — SOUND (WebAudio blips, no assets required)
   ========================================================================== */

function ensureAudioContext() {
  if (!appState.soundEnabled) return null;
  if (!appState.audioContext) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      appState.audioContext = new Ctx();
    } catch (e) {
      return null;
    }
  }
  if (appState.audioContext.state === "suspended") {
    appState.audioContext.resume().catch(() => {});
  }
  return appState.audioContext;
}

function playUiClick() {
  if (!appState.soundEnabled) return;
  const ctx = ensureAudioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch (e) {
    /* audio failure is non-fatal */
  }
}

function setSoundEnabled(enabled) {
  appState.soundEnabled = enabled;
  syncSoundUi();
  if (enabled) playUiClick();
}

function syncSoundUi() {
  const on = appState.soundEnabled;
  if (dom.soundToggleMain) {
    dom.soundToggleMain.setAttribute("aria-pressed", String(on));
    const label = dom.soundToggleMain.querySelector(".sound-label");
    if (label) label.textContent = on ? "Sound On" : "Sound Off";
  }
  if (dom.soundToggleSettings) {
    dom.soundToggleSettings.setAttribute("aria-pressed", String(on));
  }
}

function syncMusicUi() {
  if (dom.musicToggleSettings) {
    dom.musicToggleSettings.setAttribute("aria-pressed", String(appState.musicEnabled));
  }
}

function syncFpsUi() {
  if (dom.fpsToggleSettings) {
    dom.fpsToggleSettings.setAttribute("aria-pressed", String(appState.fpsVisible));
  }
  const fpsItem = dom.hudFps ? dom.hudFps.closest(".hud-item") : null;
  if (fpsItem) {
    fpsItem.style.display = appState.fpsVisible ? "" : "none";
  }
}

/* ==========================================================================
   PHASE 2 — MENU EVENT WIRING
   ========================================================================== */

function handleAction(action) {
  switch (action) {
    case "start":
      actionStartGame();
      break;
    case "levels":
      actionOpenLevels();
      break;
    case "instructions":
      showScreen("instructions");
      break;
    case "settings":
      showScreen("settings");
      break;
    case "back":
      goBack();
      break;
    case "sound":
      setSoundEnabled(!appState.soundEnabled);
      break;
    case "music":
      appState.musicEnabled = !appState.musicEnabled;
      syncMusicUi();
      playUiClick();
      break;
    case "fps":
      appState.fpsVisible = !appState.fpsVisible;
      syncFpsUi();
      playUiClick();
      break;
    case "resume":
      actionResume();
      break;
    case "restart":
      actionRestart();
      break;
    case "mainmenu":
      actionMainMenu();
      break;
    default:
      break;
  }
}

function setupMenuEvents() {
  // Delegated clicks for all data-action buttons
  dom.overlay.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    if (action) handleAction(action);
  });

  // Pause button in HUD
  if (dom.pauseBtn) {
    dom.pauseBtn.addEventListener("click", actionPause);
  }

  // Keyboard navigation
  document.addEventListener("keydown", (e) => {
    const overlayVisible = !dom.overlay.classList.contains("is-hidden");

    if (e.key === "Escape") {
      e.preventDefault();
      if (gameState.isPlaying && !gameState.isPaused) {
        actionPause();
      } else if (overlayVisible) {
        if (appState.currentScreen === "pause") {
          actionResume();
        } else if (appState.currentScreen !== "main") {
          goBack();
        }
      }
      return;
    }

    if (!overlayVisible) return;

    // Arrow / Tab focus navigation within the active screen
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Tab") {
      const screen = dom.screens[appState.currentScreen];
      if (!screen) return;
      const focusables = Array.from(
        screen.querySelectorAll(
          ".menu-btn:not([disabled]), .level-card:not([disabled]), .toggle-switch, .sound-toggle"
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;

      if (e.key === "Tab") {
        // Let the browser handle tab order naturally, but keep it inside overlay
        return;
      }

      e.preventDefault();
      const idx = focusables.indexOf(document.activeElement);
      let nextIdx;
      if (e.key === "ArrowDown") {
        nextIdx = idx < 0 ? 0 : (idx + 1) % focusables.length;
      } else {
        nextIdx = idx <= 0 ? focusables.length - 1 : idx - 1;
      }
      focusables[nextIdx].focus({ preventScroll: true });
      return;
    }

    // Enter / Space activates focused element (buttons handle natively)
    if (e.key === "Enter" || e.key === " ") {
      const active = document.activeElement;
      if (active && dom.overlay.contains(active) && active.tagName === "BUTTON") {
        // Allow native button activation
        return;
      }
    }
  });

  // Track movement keys for gameplay
  document.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (
      key === "w" || key === "a" || key === "s" || key === "d" ||
      key === "arrowup" || key === "arrowdown" || key === "arrowleft" || key === "arrowright"
    ) {
      if (gameState.isPlaying && !gameState.isPaused) {
        e.preventDefault();
      }
      gameState.keys[key] = true;
    }
  });

  document.addEventListener("keyup", (e) => {
    const key = e.key.toLowerCase();
    gameState.keys[key] = false;
  });

  // Pause when window loses focus
  window.addEventListener("blur", () => {
    gameState.keys = Object.create(null);
    if (gameState.isPlaying && !gameState.isPaused) {
      actionPause();
    }
  });

  window.addEventListener("resize", () => {
    render();
  });
}

/* ==========================================================================
   PHASE 2 — INIT
   ========================================================================== */

function cacheDom() {
  dom.overlay = document.getElementById("menuOverlay");
  dom.menuBgCanvas = document.getElementById("menuBgCanvas");
  dom.hud = document.getElementById("gameHud");
  dom.hudLevel = document.getElementById("hudLevel");
  dom.hudTime = document.getElementById("hudTime");
  dom.hudFps = document.getElementById("hudFps");
  dom.pauseBtn = document.getElementById("pauseBtn");
  dom.levelGrid = document.getElementById("levelGrid");
  dom.soundToggleMain = document.getElementById("soundToggleMain");
  dom.soundToggleSettings = document.getElementById("soundToggleSettings");
  dom.musicToggleSettings = document.getElementById("musicToggleSettings");
  dom.fpsToggleSettings = document.getElementById("fpsToggleSettings");

  for (const name of SCREENS) {
    dom.screens[name] = document.getElementById("screen-" + name);
  }
}

function initGame() {
  gameState.statusElement = document.getElementById("gameStatus");

  try {
    cacheDom();
    setupCanvas();
    initializeGameState();
    render();

    setupMenuEvents();
    initMenuBackground();
    syncSoundUi();
    syncMusicUi();
    syncFpsUi();

    // Start on the main menu
    appState.currentScreen = "main";
    if (dom.screens.main) dom.screens.main.classList.add("is-active");

    updateStatus("Phase 2 • Main Menu", "is-ready");
    startGameLoop();
  } catch (error) {
    gameState.isRunning = false;
    updateStatus("Initialization Failed", "is-error");
    console.error("Shrinking Arena initialization error:", error);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initGame);
} else {
  initGame();
}