"use strict";

/**
 * Shrinking Arena — Phase 5: Sprite Collision Detection
 *
 * Phase 1: canvas / arena / loop.
 * Phase 2: menu / navigation / settings / pause.
 * Phase 3: character sprite, smooth movement, rotation, speed slider.
 * Phase 4: shrinking arena, danger zone, escalation, game over.
 *
 * Phase 5 additions:
 *  - AABB rectangle collision detection helper suite
 *  - Swept + iterative axis-separated collision resolution against arena walls
 *  - Solid obstacles (static rectangles) rendered inside the arena
 *  - Hazard tiles (damage-over-time zones) with cooldown
 *  - Health pool, damage feedback (flash + shake), temporary invulnerability
 *  - Collision feedback animations (knock-back pulse, block sparks)
 *  - Spatial hash grid to cull collision checks each frame
 *  - Collision debug overlay toggled from Settings
 */

/* ==========================================================================
   CONFIG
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
    minWidth: 180,
    minHeight: 120,
  }),
  player: Object.freeze({
    size: 32,
    cornerRadius: 7,
    speedMin: 120,
    speedMax: 380,
    speedDefault: 230,
    acceleration: 2400,
    deceleration: 2000,
    rotationEase: 12,
    maxHealth: 100,
    invulnSeconds: 1.2,   // Phase 5: invuln window after a hit
    contactCooldown: 0.45, // seconds between hazard damage ticks
  }),
  shrink: Object.freeze({
    min: 2,
    max: 24,
    default: 8,
    escalationInterval: 8,
    escalationBonus: 3,
    warningLeadTime: 2.0,
    warningFlashRate: 6,
  }),
  collision: Object.freeze({
    cellSize: 64, // spatial hash cell size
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
    dangerZone: "rgba(127, 29, 29, 0.28)",
    dangerZoneEdge: "rgba(239, 68, 68, 0.45)",
    dangerWarning: "rgba(239, 68, 68, 0.55)",
    playerFillTop: "#60a5fa",
    playerFillBottom: "#2563eb",
    playerBorder: "#bfdbfe",
    playerCore: "#eff6ff",
    playerGlow: "rgba(59, 130, 246, 0.55)",
    thrusterInner: "#fde68a",
    thrusterOuter: "#f97316",
    directionPointer: "#7dd3fc",
    obstacleFill: "#1e293b",
    obstacleEdge: "#475569",
    obstacleHighlight: "#64748b",
    hazardFill: "rgba(249, 115, 22, 0.22)",
    hazardEdge: "rgba(249, 115, 22, 0.75)",
  }),
});

/* ==========================================================================
   LEVELS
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
  isGameOver: false,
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
  keys: new Set(),

  // Phase 4 shrink/escalation
  shrink: {
    baseRate: GAME_CONFIG.shrink.default,
    stage: 0,
    stageTimer: 0,
    warningActive: false,
    warningTimer: 0,
    warningFlashOn: false,
    vignetteAlpha: 0,
  },
  inDanger: false,

  // Phase 5 collision world
  obstacles: [],       // static solid rects
  hazards: [],         // static damage zones
  spatialGrid: null,   // rebuilt each frame

  // Phase 5 feedback
  shake: {
    intensity: 0,
    decay: 3,
  },
  damageFlashTimer: 0,
  hitStopTimer: 0,      // tiny pause on hard hits
  lastHazardTick: 0,
};

/* ==========================================================================
   APP STATE
   ========================================================================== */

const appState = {
  currentScreen: "main",
  screenHistory: [],
  soundEnabled: true,
  musicEnabled: false,
  fpsVisible: false,
  playerAnimation: true,
  shrinkWarnings: true,
  collisionDebug: false,
  audioContext: null,
  playerSpeed: GAME_CONFIG.player.speedDefault,
  shrinkSpeed: GAME_CONFIG.shrink.default,
};

/* ==========================================================================
   DOM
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
  hudSpeed: null,
  hudArenaSize: null,
  hudArenaItem: null,
  hudHealth: null,
  hudHealthItem: null,
  healthBar: null,
  healthFill: null,
  damageFlash: null,
  pauseBtn: null,
  levelGrid: null,
  soundToggleMain: null,
  soundToggleSettings: null,
  musicToggleSettings: null,
  fpsToggleSettings: null,
  speedSlider: null,
  speedValueLabel: null,
  animToggleSettings: null,
  shrinkSlider: null,
  shrinkValueLabel: null,
  warnToggleSettings: null,
  debugToggleSettings: null,
  dangerBanner: null,
  gameoverReason: null,
  gameoverTime: null,
  gameoverLevel: null,
  gameoverSize: null,
};

/* ==========================================================================
   PHASE 1/2 HELPERS (unchanged)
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
  const centerX = GAME_CONFIG.canvas.width / 2;
  const centerY = GAME_CONFIG.canvas.height / 2;
  return {
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
    centerX,
    centerY,
    cornerRadius, borderWidth, gridSize,
    baseWidth: width,
    baseHeight: height,
  };
}

function createPlayerState(arena) {
  const { size, cornerRadius, maxHealth } = GAME_CONFIG.player;
  return {
    width: size,
    height: size,
    x: arena.centerX - size / 2,
    y: arena.centerY - size / 2,
    centerX: arena.centerX,
    centerY: arena.centerY,
    cornerRadius,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    targetAngle: -Math.PI / 2,
    animTime: 0,
    isMoving: false,
    facing: { x: 0, y: -1 },

    // Phase 5 fields
    health: maxHealth,
    maxHealth,
    invulnTimer: 0,       // seconds of remaining invulnerability
    hurtFlash: 0,         // 0..1 visual flash factor (decays)
    blockSparks: [],      // {x,y,angle,ttl}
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

  // Phase 5 world objects
  gameState.obstacles = [];
  gameState.hazards = [];
  buildObstaclesForLevel(gameState.currentLevel, arena);
}

/* ==========================================================================
   PHASE 5 — WORLD BUILDING (obstacles & hazards)
   ========================================================================== */

/**
 * Spawns a small curated set of obstacles and hazard tiles that fit inside
 * the starting arena. All are axis-aligned rectangles → perfect for AABB.
 */
function buildObstaclesForLevel(levelId, arena) {
  const obstacles = [];
  const hazards = [];

  const cx = arena.centerX;
  const cy = arena.centerY;

  const mk = (x, y, w, h, kind) => ({
    x, y, width: w, height: h, kind,
    // cache for fast overlap checks
    right: x + w, bottom: y + h,
  });

  switch (levelId) {
    case 1:
      // Training: gentle layout, small obstacles
      obstacles.push(mk(cx - 200, cy - 80, 60, 30, "obstacle"));
      obstacles.push(mk(cx + 140, cy + 50, 60, 30, "obstacle"));
      hazards.push(mk(cx - 60, cy - 140, 120, 40, "hazard"));
      break;
    case 2:
      obstacles.push(mk(cx - 220, cy - 100, 80, 36, "obstacle"));
      obstacles.push(mk(cx + 140, cy - 100, 80, 36, "obstacle"));
      obstacles.push(mk(cx - 60, cy + 60, 120, 36, "obstacle"));
      hazards.push(mk(cx - 140, cy - 40, 60, 80, "hazard"));
      hazards.push(mk(cx + 80, cy - 40, 60, 80, "hazard"));
      break;
    case 3:
    default:
      obstacles.push(mk(cx - 240, cy - 120, 70, 40, "obstacle"));
      obstacles.push(mk(cx + 170, cy - 120, 70, 40, "obstacle"));
      obstacles.push(mk(cx - 240, cy + 80, 70, 40, "obstacle"));
      obstacles.push(mk(cx + 170, cy + 80, 70, 40, "obstacle"));
      hazards.push(mk(cx - 40, cy - 160, 80, 50, "hazard"));
      hazards.push(mk(cx - 40, cy + 110, 80, 50, "hazard"));
      break;
  }

  // Recompute derived fields
  for (const o of obstacles) { o.right = o.x + o.width; o.bottom = o.y + o.height; }
  for (const h of hazards) { h.right = h.x + h.width; h.bottom = h.y + h.height; }

  gameState.obstacles = obstacles;
  gameState.hazards = hazards;
}

/* ==========================================================================
   PHASE 5 — COLLISION CORE
   ========================================================================== */

/**
 * AABB vs AABB overlap test using cached right/bottom for speed.
 */
function aabbOverlap(a, b) {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

/**
 * Rectangle inside arena check. Uses player box vs arena box with corner
 * radius ignored (rounding is visual only).
 */
function rectInsideArena(rect, arena) {
  return (
    rect.x >= arena.x &&
    rect.y >= arena.y &&
    rect.x + rect.width <= arena.x + arena.width &&
    rect.y + rect.height <= arena.y + arena.height
  );
}

/**
 * Spatial hash grid — rebuild each frame using obstacle/hazard world rects.
 * Player is inserted too so we can query neighbors quickly. Cell size is a
 * tunable in GAME_CONFIG.collision.
 */
function rebuildSpatialGrid() {
  const cellSize = GAME_CONFIG.collision.cellSize;
  const grid = new Map();

  const insert = (obj, tag) => {
    const minX = Math.floor(obj.x / cellSize);
    const maxX = Math.floor((obj.x + obj.width) / cellSize);
    const minY = Math.floor(obj.y / cellSize);
    const maxY = Math.floor((obj.y + obj.height) / cellSize);
    for (let gx = minX; gx <= maxX; gx++) {
      for (let gy = minY; gy <= maxY; gy++) {
        const key = gx + "," + gy;
        let bucket = grid.get(key);
        if (!bucket) { bucket = []; grid.set(key, bucket); }
        bucket.push({ obj, tag });
      }
    }
  };

  for (const o of gameState.obstacles) insert(o, "obstacle");
  for (const h of gameState.hazards) insert(h, "hazard");
  insert(gameState.player, "player");

  gameState.spatialGrid = grid;
  return grid;
}

/**
 * Query candidate objects near a rectangle (deduplicated).
 */
function queryGrid(rect, tag) {
  const grid = gameState.spatialGrid;
  if (!grid) return [];
  const cellSize = GAME_CONFIG.collision.cellSize;
  const minX = Math.floor(rect.x / cellSize);
  const maxX = Math.floor((rect.x + rect.width) / cellSize);
  const minY = Math.floor(rect.y / cellSize);
  const maxY = Math.floor((rect.y + rect.height) / cellSize);
  const out = [];
  const seen = new Set();
  for (let gx = minX; gx <= maxX; gx++) {
    for (let gy = minY; gy <= maxY; gy++) {
      const bucket = grid.get(gx + "," + gy);
      if (!bucket) continue;
      for (const item of bucket) {
        if (item.tag !== tag) continue;
        if (seen.has(item.obj)) continue;
        seen.add(item.obj);
        out.push(item.obj);
      }
    }
  }
  return out;
}

/**
 * Move the player by dx,dy with axis-separated resolution against obstacles
 * and arena walls. This prevents tunneling and gives a clean "slide" response.
 * Returns { blockedX, blockedY, obstacleHit }.
 */
function movePlayerWithCollision(dx, dy) {
  const p = gameState.player;
  const a = gameState.arena;

  let blockedX = false;
  let blockedY = false;
  let obstacleHit = null;

  // --- X axis ---
  p.x += dx;
  const xColliders = queryGrid({ x: p.x - 8, y: p.y - 8, width: p.width + 16, height: p.height + 16 }, "obstacle");
  for (const o of xColliders) {
    if (!aabbOverlap(p, o)) continue;
    if (dx > 0) p.x = o.x - p.width;
    else if (dx < 0) p.x = o.x + o.width;
    p.vx = 0;
    blockedX = true;
    obstacleHit = o;
  }

  // --- Arena X walls ---
  const minX = a.x;
  const maxX = a.x + a.width - p.width;
  if (p.x < minX) { p.x = minX; p.vx = 0; blockedX = true; }
  if (p.x > maxX) { p.x = maxX; p.vx = 0; blockedX = true; }

  // --- Y axis ---
  p.y += dy;
  const yColliders = queryGrid({ x: p.x - 8, y: p.y - 8, width: p.width + 16, height: p.height + 16 }, "obstacle");
  for (const o of yColliders) {
    if (!aabbOverlap(p, o)) continue;
    if (dy > 0) p.y = o.y - p.height;
    else if (dy < 0) p.y = o.y + o.height;
    p.vy = 0;
    blockedY = true;
    obstacleHit = o;
  }

  // --- Arena Y walls ---
  const minY = a.y;
  const maxY = a.y + a.height - p.height;
  if (p.y < minY) { p.y = minY; p.vy = 0; blockedY = true; }
  if (p.y > maxY) { p.y = maxY; p.vy = 0; blockedY = true; }

  // Update cached centers
  p.centerX = p.x + p.width / 2;
  p.centerY = p.y + p.height / 2;

  return { blockedX, blockedY, obstacleHit };
}

/**
 * Damage the player. Applies invulnerability, health, feedback, and death
 * check. Returns true if the hit landed (not invulnerable).
 */
function damagePlayer(amount, reason) {
  const p = gameState.player;
  if (!p || gameState.isGameOver) return false;
  if (p.invulnTimer > 0) return false;

  p.health = Math.max(0, p.health - amount);
  p.invulnTimer = GAME_CONFIG.player.invulnSeconds;
  p.hurtFlash = 1;
  gameState.shake.intensity = Math.min(1, gameState.shake.intensity + 0.55);
  gameState.damageFlashTimer = 0.22;

  if (dom.damageFlash) {
    dom.damageFlash.classList.add("is-active");
    window.setTimeout(() => dom.damageFlash.classList.remove("is-active"), 120);
  }

  playHitSound();

  if (p.health <= 0) {
    triggerGameOver(reason || "You took too much damage.");
  }
  updateHud();
  return true;
}

/* ==========================================================================
   RENDER — PHASE 4 render preserved, Phase 5 additions layered in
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

function drawDangerZone(ctx, arena) {
  const { width, height } = GAME_CONFIG.canvas;
  const { dangerZone, dangerWarning } = GAME_CONFIG.colors;
  const warningBoost = gameState.shrink.vignetteAlpha;

  ctx.save();
  ctx.fillStyle = dangerZone;
  ctx.fillRect(0, 0, width, height);

  if (warningBoost > 0.001) {
    const grad = ctx.createRadialGradient(
      arena.centerX, arena.centerY, Math.max(arena.width, arena.height) * 0.35,
      arena.centerX, arena.centerY, Math.max(width, height) * 0.75
    );
    grad.addColorStop(0, "rgba(239, 68, 68, 0)");
    grad.addColorStop(0.55, "rgba(239, 68, 68, " + (0.18 * warningBoost) + ")");
    grad.addColorStop(1, "rgba(239, 68, 68, " + 0.55 * warningBoost + ")");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  const pulse = 0.5 + Math.sin(performance.now() * 0.004) * 0.25 + warningBoost * 0.4;
  ctx.strokeStyle = "rgba(239, 68, 68, " + Math.min(0.9, 0.25 + pulse * 0.4) + ")";
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, arena.x - 2, arena.y - 2, arena.width + 4, arena.height + 4, arena.cornerRadius + 2);
  ctx.stroke();
  ctx.restore();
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

  if (gameState.isPlaying && !gameState.isPaused && gameState.shrink.baseRate > 0) {
    drawShrinkArrows(ctx, arena);
  }
}

function drawShrinkArrows(ctx, arena) {
  const sz = 7;
  const inset = 16;
  ctx.save();
  ctx.fillStyle = "rgba(239, 68, 68, 0.55)";
  drawArrow(ctx, arena.centerX, arena.y + inset, Math.PI / 2, sz);
  drawArrow(ctx, arena.centerX, arena.y + arena.height - inset, -Math.PI / 2, sz);
  drawArrow(ctx, arena.x + inset, arena.centerY, 0, sz);
  drawArrow(ctx, arena.x + arena.width - inset, arena.centerY, Math.PI, sz);
  ctx.restore();
}

function drawArrow(ctx, x, y, dirAngle, sz) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(dirAngle);
  ctx.beginPath();
  ctx.moveTo(sz, 0);
  ctx.lineTo(-sz * 0.6, -sz * 0.7);
  ctx.lineTo(-sz * 0.6, sz * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Phase 5: static obstacles with a rounded neon frame.
 */
function drawObstacles(ctx) {
  const { obstacleFill, obstacleEdge, obstacleHighlight } = GAME_CONFIG.colors;
  for (const o of gameState.obstacles) {
    ctx.save();
    traceRoundedRect(ctx, o.x, o.y, o.width, o.height, 6);
    const g = ctx.createLinearGradient(o.x, o.y, o.x, o.y + o.height);
    g.addColorStop(0, obstacleFill);
    g.addColorStop(1, "#0f172a");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = obstacleEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Highlight strip on top
    ctx.strokeStyle = obstacleHighlight;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(o.x + 6, o.y + 2);
    ctx.lineTo(o.x + o.width - 6, o.y + 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

/**
 * Phase 5: hazard tiles with animated scan lines.
 */
function drawHazards(ctx) {
  const { hazardFill, hazardEdge } = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  for (const h of gameState.hazards) {
    ctx.save();
    traceRoundedRect(ctx, h.x, h.y, h.width, h.height, 4);
    ctx.fillStyle = hazardFill;
    ctx.fill();
    ctx.strokeStyle = hazardEdge;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Animated diagonal stripes
    ctx.clip();
    ctx.strokeStyle = "rgba(249, 115, 22, 0.35)";
    ctx.lineWidth = 2;
    const offset = (t * 24) % 20;
    ctx.beginPath();
    for (let x = -h.height; x < h.width + h.height; x += 20) {
      ctx.moveTo(h.x + x + offset, h.y);
      ctx.lineTo(h.x + x + offset - h.height, h.y + h.height);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Phase 5: draw player with hit-flash, block sparks, invuln shimmer.
 */
function drawPlayer(ctx, player) {
  const {
    playerFillTop, playerFillBottom, playerBorder, playerCore, playerGlow,
    thrusterInner, thrusterOuter, directionPointer,
  } = GAME_CONFIG.colors;

  const cx = player.x + player.width / 2;
  const cy = player.y + player.height / 2;
  const half = player.width / 2;

  const animationOn = appState.playerAnimation;
  const pulse = animationOn ? 0.85 + Math.sin(player.animTime * 6) * 0.15 : 1;
  const dangerFlash = gameState.inDanger ? 0.65 + Math.sin(performance.now() * 0.02) * 0.35 : 0;

  // Phase 5: invuln shimmer (alpha blink)
  const invulnBlink = player.invulnTimer > 0
    ? (Math.floor(player.invulnTimer * 14) % 2 === 0 ? 0.5 : 1)
    : 1;

  ctx.save();
  ctx.globalAlpha = invulnBlink;
  ctx.translate(cx, cy);
  ctx.rotate(player.angle + Math.PI / 2);

  // Thruster
  if (animationOn && player.isMoving) {
    const flameLen = 14 + Math.sin(player.animTime * 22) * 4;
    const flameGrad = ctx.createLinearGradient(0, half + 2, 0, half + 2 + flameLen);
    flameGrad.addColorStop(0, thrusterInner);
    flameGrad.addColorStop(0.5, thrusterOuter);
    flameGrad.addColorStop(1, "rgba(249, 115, 22, 0)");
    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-5, half + 2);
    ctx.quadraticCurveTo(0, half + 2 + flameLen, 5, half + 2);
    ctx.closePath();
    ctx.fill();
  }

  // Body
  const bodyGrad = ctx.createLinearGradient(0, -half, 0, half);
  bodyGrad.addColorStop(0, playerFillTop);
  bodyGrad.addColorStop(1, playerFillBottom);

  ctx.shadowColor = playerGlow;
  ctx.shadowBlur = 16 * pulse;
  traceRoundedRect(ctx, -half, -half, player.width, player.height, player.cornerRadius);
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.shadowBlur = 0;

  // Danger tint
  if (dangerFlash > 0.01) {
    ctx.globalAlpha = dangerFlash * 0.75;
    ctx.fillStyle = "#ef4444";
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Phase 5: hurt flash overlay (white-hot)
  if (player.hurtFlash > 0.01) {
    ctx.globalAlpha = player.hurtFlash * 0.85;
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = gameState.inDanger ? "#fee2e2" : playerBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Direction pointer
  ctx.fillStyle = directionPointer;
  ctx.beginPath();
  ctx.moveTo(0, -half - 4);
  ctx.lineTo(-6, -half + 4);
  ctx.lineTo(6, -half + 4);
  ctx.closePath();
  ctx.fill();

  // Cockpit ring
  ctx.strokeStyle = "rgba(191, 219, 254, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, half * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  // Core
  ctx.fillStyle = playerCore;
  ctx.beginPath();
  ctx.arc(0, 0, 4.5 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Phase 5: block sparks
  for (const spark of player.blockSparks) {
    const alpha = Math.max(0, spark.ttl / 0.35);
    ctx.save();
    ctx.translate(spark.x, spark.y);
    ctx.rotate(spark.angle);
    ctx.strokeStyle = "rgba(253, 224, 71, " + alpha + ")";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(10 + (1 - alpha) * 6, 0);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Phase 5: optional debug overlay showing AABBs and spatial grid.
 */
function drawDebugOverlay(ctx) {
  if (!appState.collisionDebug) return;

  const cellSize = GAME_CONFIG.collision.cellSize;
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < GAME_CONFIG.canvas.width; x += cellSize) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, GAME_CONFIG.canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < GAME_CONFIG.canvas.height; y += cellSize) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(GAME_CONFIG.canvas.width, y + 0.5);
    ctx.stroke();
  }

  // Player AABB
  const p = gameState.player;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.9)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(p.x, p.y, p.width, p.height);

  // Obstacle AABBs
  ctx.strokeStyle = "rgba(56, 189, 248, 0.9)";
  for (const o of gameState.obstacles) {
    ctx.strokeRect(o.x, o.y, o.width, o.height);
  }

  // Hazard AABBs
  ctx.strokeStyle = "rgba(249, 115, 22, 0.9)";
  for (const h of gameState.hazards) {
    ctx.strokeRect(h.x, h.y, h.width, h.height);
  }

  // Arena AABB
  const a = gameState.arena;
  ctx.strokeStyle = "rgba(239, 68, 68, 0.85)";
  ctx.strokeRect(a.x, a.y, a.width, a.height);
  ctx.restore();
}

function render() {
  if (!gameState.initialized || !gameState.ctx) return;
  const { ctx, arena, player } = gameState;
  const { width, height } = GAME_CONFIG.canvas;

  // Phase 5: camera shake
  const shake = gameState.shake.intensity;
  let sx = 0, sy = 0;
  if (shake > 0.001) {
    sx = (Math.random() - 0.5) * shake * 12;
    sy = (Math.random() - 0.5) * shake * 12;
  }

  ctx.save();
  ctx.translate(sx, sy);

  ctx.clearRect(-20, -20, width + 40, height + 40);
  drawBackground(ctx);
  drawDangerZone(ctx, arena);
  drawArena(ctx, arena);
  drawHazards(ctx);
  drawObstacles(ctx);
  drawPlayer(ctx, player);
  drawDebugOverlay(ctx);

  ctx.restore();
}

/* ==========================================================================
   INPUT (preserved)
   ========================================================================== */

function readMovementInput() {
  let dx = 0;
  let dy = 0;
  const k = gameState.keys;
  if (k.has("w") || k.has("arrowup")) dy -= 1;
  if (k.has("s") || k.has("arrowdown")) dy += 1;
  if (k.has("a") || k.has("arrowleft")) dx -= 1;
  if (k.has("d") || k.has("arrowright")) dx += 1;

  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }
  return { dx, dy, active: dx !== 0 || dy !== 0 };
}

/* ==========================================================================
   SHRINK LOGIC (Phase 4 preserved)
   ========================================================================== */

function getCurrentShrinkRate() {
  const s = gameState.shrink;
  const effectiveBase = s.baseRate > 0 ? s.baseRate : 0;
  const raw = effectiveBase + s.stage * GAME_CONFIG.shrink.escalationBonus;
  return Math.min(GAME_CONFIG.shrink.max, raw);
}

function updateShrinkEscalation(dt) {
  const s = gameState.shrink;
  const cfg = GAME_CONFIG.shrink;
  if (s.baseRate <= 0) return;

  const maxStage = Math.ceil((cfg.max - s.baseRate) / cfg.escalationBonus);
  if (s.stage >= maxStage) {
    s.warningActive = false;
    s.vignetteAlpha = lerp(s.vignetteAlpha, 0, Math.min(1, dt * 4));
    return;
  }

  s.stageTimer += dt;
  const timeLeft = cfg.escalationInterval - s.stageTimer;

  if (!s.warningActive && timeLeft <= cfg.warningLeadTime) {
    s.warningActive = true;
    s.warningTimer = 0;
  }

  if (s.warningActive) {
    s.warningTimer += dt;
    s.warningFlashOn = Math.floor(s.warningTimer * cfg.warningFlashRate) % 2 === 0;
    const targetAlpha = s.warningFlashOn ? 0.85 : 0.55;
    s.vignetteAlpha = lerp(s.vignetteAlpha, targetAlpha, Math.min(1, dt * 10));
  } else {
    s.vignetteAlpha = lerp(s.vignetteAlpha, 0, Math.min(1, dt * 4));
  }

  if (s.stageTimer >= cfg.escalationInterval) {
    s.stage += 1;
    s.stageTimer = 0;
    s.warningActive = false;
    s.warningTimer = 0;
    playShrinkAlarm();
  }
}

function lerp(a, b, t) { return a + (b - a) * t; }

function applyArenaShrink(dt) {
  const a = gameState.arena;
  const rate = getCurrentShrinkRate();
  if (rate <= 0) return;

  const cfg = GAME_CONFIG.arena;
  const amount = rate * dt;
  const newW = Math.max(cfg.minWidth, a.width - amount * 2);
  const newH = Math.max(cfg.minHeight, a.height - amount * 2);
  const dw = (a.width - newW) / 2;
  const dh = (a.height - newH) / 2;
  if (dw > 0) { a.width = newW; a.x += dw; }
  if (dh > 0) { a.height = newH; a.y += dh; }
  a.centerX = a.x + a.width / 2;
  a.centerY = a.y + a.height / 2;
}

/* ==========================================================================
   DANGER DETECTION (Phase 4 preserved)
   ========================================================================== */

function isPlayerInDanger() {
  const p = gameState.player;
  const a = gameState.arena;
  return (
    p.x + p.width <= a.x ||
    p.x >= a.x + a.width ||
    p.y + p.height <= a.y ||
    p.y >= a.y + a.height
  );
}

function updateDangerState() {
  const wasInDanger = gameState.inDanger;
  const now = isPlayerInDanger();
  gameState.inDanger = now;
  return now && !wasInDanger;
}

/* ==========================================================================
   UPDATE
   ========================================================================== */

function update(deltaTimeSeconds) {
  if (!gameState.isPlaying || gameState.isPaused || gameState.isGameOver) return;

  const dt = deltaTimeSeconds;
  gameState.elapsedSeconds += dt;

  const p = gameState.player;
  const a = gameState.arena;
  const cfg = GAME_CONFIG.player;

  // Phase 5: hit-stop freeze
  if (gameState.hitStopTimer > 0) {
    gameState.hitStopTimer = Math.max(0, gameState.hitStopTimer - dt);
    updateFeedbackTimers(dt);
    updateHud();
    return;
  }

  // --- Input & velocity easing ---
  const input = readMovementInput();
  const targetVX = input.dx * appState.playerSpeed;
  const targetVY = input.dy * appState.playerSpeed;
  const accelX = input.active ? cfg.acceleration : cfg.deceleration;
  const accelY = input.active ? cfg.acceleration : cfg.deceleration;
  const stepX = accelX * dt;
  const stepY = accelY * dt;

  if (p.vx < targetVX) p.vx = Math.min(targetVX, p.vx + stepX);
  else if (p.vx > targetVX) p.vx = Math.max(targetVX, p.vx - stepX);
  if (p.vy < targetVY) p.vy = Math.min(targetVY, p.vy + stepY);
  else if (p.vy > targetVY) p.vy = Math.max(targetVY, p.vy - stepY);

  if (Math.abs(p.vx) < 4 && !input.active) p.vx = 0;
  if (Math.abs(p.vy) < 4 && !input.active) p.vy = 0;

  // --- Phase 5: spatial hash rebuild, then collision-resolved movement ---
  rebuildSpatialGrid();
  const dx = p.vx * dt;
  const dy = p.vy * dt;
  const moveResult = movePlayerWithCollision(dx, dy);

  // Block sparks when a solid obstacle stops movement
  if (moveResult.obstacleHit) {
    const o = moveResult.obstacleHit;
    const hitX = Math.max(o.x, Math.min(p.centerX, o.x + o.width));
    const hitY = Math.max(o.y, Math.min(p.centerY, o.y + o.height));
    p.blockSparks.push({
      x: hitX,
      y: hitY,
      angle: Math.atan2(p.centerY - hitY, p.centerX - hitX),
      ttl: 0.35,
    });
    if (moveResult.blockedX || moveResult.blockedY) {
      gameState.shake.intensity = Math.min(1, gameState.shake.intensity + 0.15);
    }
  }

  // --- Rotation ---
  const speed = Math.hypot(p.vx, p.vy);
  p.isMoving = speed > 8;
  if (p.isMoving) {
    const targetAngle = Math.atan2(p.vy, p.vx);
    p.targetAngle = targetAngle;
    p.facing.x = Math.cos(targetAngle);
    p.facing.y = Math.sin(targetAngle);
  }
  let delta = p.targetAngle - p.angle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  p.angle += delta * Math.min(1, cfg.rotationEase * dt);

  p.animTime += dt;

  // --- Phase 4: shrink escalation + arena shrink ---
  updateShrinkEscalation(dt);
  applyArenaShrink(dt);

  // --- Phase 4: danger detection ---
  const justEnteredDanger = updateDangerState();
  if (justEnteredDanger) {
    triggerGameOver("You were caught in the danger zone.");
    return;
  }

  // --- Phase 5: hazard damage ---
  gameState.lastHazardTick += dt;
  if (gameState.lastHazardTick >= cfg.contactCooldown) {
    const candidates = queryGrid(
      { x: p.x - 8, y: p.y - 8, width: p.width + 16, height: p.height + 16 },
      "hazard"
    );
    for (const h of candidates) {
      if (aabbOverlap(p, h)) {
        if (damagePlayer(12, "Burned by a hazard tile.")) {
          // small knockback away from hazard center
          const hcx = h.x + h.width / 2;
          const hcy = h.y + h.height / 2;
          const ang = Math.atan2(p.centerY - hcy, p.centerX - hcx);
          p.vx = Math.cos(ang) * 260;
          p.vy = Math.sin(ang) * 260;
          gameState.hitStopTimer = 0.05;
        }
        gameState.lastHazardTick = 0;
        break;
      }
    }
  }

  // Phase 5: arena walls also damage the player if the shrink squeezes them
  // (soft check — invuln prevents repeated damage).
  if (p.invulnTimer <= 0) {
    const outsideArena = !rectInsideArena(p, a);
    if (outsideArena) {
      // Attempt to nudge them back inside
      p.x = Math.max(a.x, Math.min(p.x, a.x + a.width - p.width));
      p.y = Math.max(a.y, Math.min(p.y, a.y + a.height - p.height));
      p.centerX = p.x + p.width / 2;
      p.centerY = p.y + p.height / 2;
      damagePlayer(15, "Crushed by the collapsing walls.");
    }
  } else {
    // Clamp position regardless so we don't pass through
    p.x = Math.max(a.x, Math.min(p.x, a.x + a.width - p.width));
    p.y = Math.max(a.y, Math.min(p.y, a.y + a.height - p.height));
    p.centerX = p.x + p.width / 2;
    p.centerY = p.y + p.height / 2;
  }

  updateFeedbackTimers(dt);
  updateHud();
}

/**
 * Decays shake, invuln, hurt flash, block sparks, damage flash.
 */
function updateFeedbackTimers(dt) {
  const p = gameState.player;
  if (p) {
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt * 3.5);
    for (const s of p.blockSparks) s.ttl -= dt;
    p.blockSparks = p.blockSparks.filter((s) => s.ttl > 0);
  }
  if (gameState.shake.intensity > 0) {
    gameState.shake.intensity = Math.max(0, gameState.shake.intensity - dt * gameState.shake.decay);
  }
  if (gameState.damageFlashTimer > 0) {
    gameState.damageFlashTimer = Math.max(0, gameState.damageFlashTimer - dt);
  }
}

/* ==========================================================================
   GAME OVER
   ========================================================================== */

function triggerGameOver(reason) {
  if (gameState.isGameOver) return;
  gameState.isGameOver = true;
  gameState.isPlaying = false;
  gameState.inDanger = false;

  if (gameState.player) {
    gameState.player.vx = 0;
    gameState.player.vy = 0;
  }

  if (dom.gameoverReason) dom.gameoverReason.textContent = reason;
  if (dom.gameoverTime) dom.gameoverTime.textContent = gameState.elapsedSeconds.toFixed(1) + "s";
  if (dom.gameoverLevel) dom.gameoverLevel.textContent = String(gameState.currentLevel);
  if (dom.gameoverSize) {
    dom.gameoverSize.textContent =
      Math.round(gameState.arena.width) + "×" + Math.round(gameState.arena.height);
  }

  dom.hud.classList.add("is-hidden");
  dom.healthBar.classList.add("is-hidden");
  dom.dangerBanner.classList.add("is-hidden");
  showMenu();
  showScreen("gameover", false);
  updateStatus("Game Over", "is-error");
  playGameOverSound();
}

/* ==========================================================================
   HUD
   ========================================================================== */

function updateHud() {
  if (!dom.hudLevel) return;
  dom.hudLevel.textContent = String(gameState.currentLevel);
  dom.hudTime.textContent = gameState.elapsedSeconds.toFixed(1) + "s";
  dom.hudFps.textContent = String(Math.round(gameState.fps));
  if (dom.hudSpeed) dom.hudSpeed.textContent = String(Math.round(appState.playerSpeed));

  const a = gameState.arena;
  if (dom.hudArenaSize) {
    dom.hudArenaSize.textContent = Math.round(a.width) + " × " + Math.round(a.height);
  }
  if (dom.hudArenaItem) {
    const critical =
      a.width <= GAME_CONFIG.arena.minWidth + 20 ||
      a.height <= GAME_CONFIG.arena.minHeight + 20;
    dom.hudArenaItem.classList.toggle("is-critical", critical);
  }

  // Phase 5: health
  const p = gameState.player;
  if (p) {
    const hp = Math.max(0, Math.round(p.health));
    if (dom.hudHealth) dom.hudHealth.textContent = String(hp);
    if (dom.healthFill) {
      const pct = Math.max(0, Math.min(1, p.health / p.maxHealth));
      dom.healthFill.style.width = (pct * 100) + "%";
      dom.healthFill.classList.toggle("is-mid", pct <= 0.6 && pct > 0.3);
      dom.healthFill.classList.toggle("is-low", pct <= 0.3);
    }
    if (dom.hudHealthItem) {
      const pct = p.health / p.maxHealth;
      dom.hudHealthItem.classList.toggle("is-mid", pct <= 0.6 && pct > 0.3);
      dom.hudHealthItem.classList.toggle("is-low", pct <= 0.3);
    }
  }

  if (dom.dangerBanner) {
    const s = gameState.shrink;
    const show = gameState.isPlaying && !gameState.isPaused && s.warningActive;
    dom.dangerBanner.classList.toggle("is-hidden", !show);
  }
}

/* ==========================================================================
   GAME LOOP
   ========================================================================== */

function gameLoop(timestamp) {
  if (!gameState.isRunning) return;

  if (gameState.lastTimestamp === 0) gameState.lastTimestamp = timestamp;
  const deltaTimeSeconds = Math.min((timestamp - gameState.lastTimestamp) / 1000, 0.1);
  gameState.lastTimestamp = timestamp;

  gameState.fpsAccumulator += deltaTimeSeconds;
  gameState.fpsFrames++;
  if (gameState.fpsAccumulator >= 0.5) {
    gameState.fps = gameState.fpsFrames / gameState.fpsAccumulator;
    gameState.fpsAccumulator = 0;
    gameState.fpsFrames = 0;
  }

  if (gameState.isPlaying && !gameState.isPaused && !gameState.isGameOver) {
    update(deltaTimeSeconds);
  } else {
    if (gameState.player) gameState.player.animTime += deltaTimeSeconds;
    updateShrinkEscalation(deltaTimeSeconds);
    updateFeedbackTimers(deltaTimeSeconds);
    updateHud();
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
   MENU BACKGROUND (Phase 2 preserved)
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

  const count = 42;
  const w = menuBgState.width || 600;
  const h = menuBgState.height || 400;
  menuBgState.particles = [];
  for (let i = 0; i < count; i++) {
    menuBgState.particles.push({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 14,
      r: Math.random() * 1.8 + 0.6, a: Math.random() * 0.5 + 0.25,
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
  const w = menuBgState.width, h = menuBgState.height;
  if (w === 0 || h === 0) return;

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.8);
  grad.addColorStop(0, "#0b1224");
  grad.addColorStop(1, "#04060d");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const ringR = Math.min(w, h) * 0.32 + Math.sin(menuBgState.time * 1.1) * 8;
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.10)";
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, ringR, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
  ctx.beginPath(); ctx.arc(w / 2, h / 2, ringR * 0.66, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(w / 2, h / 2, ringR * 1.35, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.035)";
  ctx.lineWidth = 1;
  const spacing = 46;
  ctx.beginPath();
  for (let x = 0; x < w; x += spacing) { ctx.moveTo(Math.floor(x) + 0.5, 0); ctx.lineTo(Math.floor(x) + 0.5, h); }
  for (let y = 0; y < h; y += spacing) { ctx.moveTo(0, Math.floor(y) + 0.5); ctx.lineTo(w, Math.floor(y) + 0.5); }
  ctx.stroke();
  ctx.restore();

  const parts = menuBgState.particles;
  for (const p of parts) {
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.x < -10) p.x = w + 10;
    if (p.x > w + 10) p.x = -10;
    if (p.y < -10) p.y = h + 10;
    if (p.y > h + 10) p.y = -10;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(125, 211, 252, " + p.a + ")"; ctx.fill();
  }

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
        ctx.beginPath(); ctx.moveTo(parts[i].x, parts[i].y); ctx.lineTo(parts[j].x, parts[j].y); ctx.stroke();
      }
    }
  }
  ctx.restore();

  const scanY = (menuBgState.time * 40) % (h + 80) - 40;
  const scanGrad = ctx.createLinearGradient(0, scanY - 30, 0, scanY + 30);
  scanGrad.addColorStop(0, "rgba(56, 189, 248, 0)");
  scanGrad.addColorStop(0.5, "rgba(56, 189, 248, 0.04)");
  scanGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = scanGrad;
  ctx.fillRect(0, scanY - 30, w, 60);
}

/* ==========================================================================
   SCREEN NAVIGATION (Phase 2 preserved)
   ========================================================================== */

const SCREENS = ["main", "levels", "instructions", "settings", "pause", "gameover"];

function showScreen(name, pushHistory = true) {
  if (!dom.screens[name]) return;
  const current = appState.currentScreen;
  if (pushHistory && current && current !== name) appState.screenHistory.push(current);
  appState.currentScreen = name;

  for (const key of SCREENS) {
    const el = dom.screens[key];
    if (!el) continue;
    el.classList.toggle("is-active", key === name);
  }

  window.setTimeout(() => {
    const active = dom.screens[name];
    if (!active) return;
    const focusTarget = active.querySelector(
      ".menu-btn, .level-card, .toggle-switch, .sound-toggle, .speed-slider"
    );
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  }, 60);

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
   ACTIONS
   ========================================================================== */

function actionStartGame() {
  hideMenu();
  resetGameSession();
  gameState.isPlaying = true;
  gameState.isPaused = false;
  gameState.isGameOver = false;
  dom.hud.classList.remove("is-hidden");
  dom.healthBar.classList.remove("is-hidden");
  updateStatus("Playing • Level " + gameState.currentLevel, "is-ready");
  playUiClick();
}

function actionOpenLevels() {
  buildLevelGrid();
  showScreen("levels");
}

function actionResume() {
  if (!gameState.isPlaying || gameState.isGameOver) return;
  gameState.isPaused = false;
  hideMenu();
  dom.hud.classList.remove("is-hidden");
  dom.healthBar.classList.remove("is-hidden");
  updateStatus("Playing • Level " + gameState.currentLevel, "is-ready");
  playUiClick();
}

function actionRestart() {
  resetGameSession();
  gameState.isPaused = false;
  gameState.isPlaying = true;
  gameState.isGameOver = false;
  hideMenu();
  dom.hud.classList.remove("is-hidden");
  dom.healthBar.classList.remove("is-hidden");
  dom.dangerBanner.classList.add("is-hidden");
  updateStatus("Playing • Level " + gameState.currentLevel, "is-ready");
  playUiClick();
}

function actionMainMenu() {
  gameState.isPlaying = false;
  gameState.isPaused = false;
  gameState.isGameOver = false;
  gameState.elapsedSeconds = 0;
  dom.hud.classList.add("is-hidden");
  dom.healthBar.classList.add("is-hidden");
  dom.dangerBanner.classList.add("is-hidden");
  showMenu();
  showScreen("main", false);
  updateStatus("Phase 5 • Ready", "is-ready");
}

function actionPause() {
  if (!gameState.isPlaying || gameState.isPaused || gameState.isGameOver) return;
  gameState.isPaused = true;
  if (gameState.player) { gameState.player.vx = 0; gameState.player.vy = 0; }
  dom.hud.classList.add("is-hidden");
  dom.healthBar.classList.add("is-hidden");
  dom.dangerBanner.classList.add("is-hidden");
  showMenu();
  showScreen("pause", false);
  playUiClick();
}

function hideMenu() {
  dom.overlay.classList.add("is-hidden");
  if (dom.menuBgCanvas && menuBgState.animationId) {
    cancelAnimationFrame(menuBgState.animationId);
    menuBgState.animationId = null;
  }
}

function showMenu() {
  dom.overlay.classList.remove("is-hidden");
  if (dom.menuBgCanvas && !menuBgState.animationId) {
    menuBgState.animationId = requestAnimationFrame(function restart() {
      if (!dom.overlay.classList.contains("is-hidden")) drawMenuBackground(0.016);
      menuBgState.animationId = requestAnimationFrame(restart);
    });
  }
}

function resetGameSession() {
  gameState.elapsedSeconds = 0;
  gameState.inDanger = false;
  gameState.hitStopTimer = 0;
  gameState.damageFlashTimer = 0;
  gameState.shake.intensity = 0;
  gameState.lastHazardTick = 0;

  const arena = createArenaState();
  const player = createPlayerState(arena);
  gameState.arena = arena;
  gameState.player = player;
  gameState.keys.clear();

  // Phase 5: rebuild obstacle set for current level
  buildObstaclesForLevel(gameState.currentLevel, arena);
  rebuildSpatialGrid();

  const level = LEVELS.find((l) => l.id === gameState.currentLevel);
  let baseRate = appState.shrinkSpeed;
  if (level && level.shrinkRate > 0) {
    baseRate = Math.max(level.shrinkRate, appState.shrinkSpeed);
  } else if (level && level.id === 1) {
    baseRate = 0;
  }

  gameState.shrink = {
    baseRate,
    stage: 0, stageTimer: 0,
    warningActive: false, warningTimer: 0,
    warningFlashOn: false, vignetteAlpha: 0,
  };

  updateHud();
}

/* ==========================================================================
   LEVEL GRID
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
   AUDIO
   ========================================================================== */

function ensureAudioContext() {
  if (!appState.soundEnabled) return null;
  if (!appState.audioContext) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { appState.audioContext = new Ctx(); } catch (e) { return null; }
  }
  if (appState.audioContext.state === "suspended") {
    appState.audioContext.resume().catch(() => {});
  }
  return appState.audioContext;
}

function playUiClick() {
  if (!appState.soundEnabled) return;
  const ctx = ensureAudioContext(); if (!ctx) return;
  try {
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.06);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.12);
  } catch (e) {}
}

function playShrinkAlarm() {
  if (!appState.soundEnabled || !appState.shrinkWarnings) return;
  const ctx = ensureAudioContext(); if (!ctx) return;
  try {
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(330, now + i * 0.09);
      osc.frequency.exponentialRampToValueAtTime(220, now + i * 0.09 + 0.08);
      gain.gain.setValueAtTime(0.0001, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.09 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.09 + 0.08);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.09); osc.stop(now + i * 0.09 + 0.1);
    }
  } catch (e) {}
}

function playHitSound() {
  if (!appState.soundEnabled) return;
  const ctx = ensureAudioContext(); if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.15);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.2);
  } catch (e) {}
}

function playGameOverSound() {
  if (!appState.soundEnabled) return;
  const ctx = ensureAudioContext(); if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.6);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now); osc.stop(now + 0.7);
  } catch (e) {}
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
  if (dom.soundToggleSettings) dom.soundToggleSettings.setAttribute("aria-pressed", String(on));
}
function syncMusicUi() {
  if (dom.musicToggleSettings) dom.musicToggleSettings.setAttribute("aria-pressed", String(appState.musicEnabled));
}
function syncFpsUi() {
  if (dom.fpsToggleSettings) dom.fpsToggleSettings.setAttribute("aria-pressed", String(appState.fpsVisible));
  const fpsItem = dom.hudFps ? dom.hudFps.closest(".hud-item") : null;
  if (fpsItem) fpsItem.style.display = appState.fpsVisible ? "" : "none";
}
function syncSpeedUi() {
  if (dom.speedSlider) dom.speedSlider.value = String(appState.playerSpeed);
  if (dom.speedValueLabel) dom.speedValueLabel.textContent = Math.round(appState.playerSpeed) + " px/s";
}
function syncAnimUi() {
  if (dom.animToggleSettings) dom.animToggleSettings.setAttribute("aria-pressed", String(appState.playerAnimation));
}
function syncShrinkUi() {
  if (dom.shrinkSlider) dom.shrinkSlider.value = String(appState.shrinkSpeed);
  if (dom.shrinkValueLabel) dom.shrinkValueLabel.textContent = appState.shrinkSpeed + " px/s per side";
}
function syncWarnUi() {
  if (dom.warnToggleSettings) dom.warnToggleSettings.setAttribute("aria-pressed", String(appState.shrinkWarnings));
}
function syncDebugUi() {
  if (dom.debugToggleSettings) dom.debugToggleSettings.setAttribute("aria-pressed", String(appState.collisionDebug));
}

/* ==========================================================================
   INPUT WIRING
   ========================================================================== */

function handleAction(action) {
  switch (action) {
    case "start": actionStartGame(); break;
    case "levels": actionOpenLevels(); break;
    case "instructions": showScreen("instructions"); break;
    case "settings": showScreen("settings"); break;
    case "back": goBack(); break;
    case "sound": setSoundEnabled(!appState.soundEnabled); break;
    case "music": appState.musicEnabled = !appState.musicEnabled; syncMusicUi(); playUiClick(); break;
    case "fps": appState.fpsVisible = !appState.fpsVisible; syncFpsUi(); playUiClick(); break;
    case "anim": appState.playerAnimation = !appState.playerAnimation; syncAnimUi(); playUiClick(); break;
    case "warn": appState.shrinkWarnings = !appState.shrinkWarnings; syncWarnUi(); playUiClick(); break;
    case "debug": appState.collisionDebug = !appState.collisionDebug; syncDebugUi(); playUiClick(); break;
    case "resume": actionResume(); break;
    case "restart": actionRestart(); break;
    case "mainmenu": actionMainMenu(); break;
    default: break;
  }
}

const MOVE_KEYS = new Set([
  "w", "a", "s", "d",
  "arrowup", "arrowdown", "arrowleft", "arrowright",
]);

function setupMenuEvents() {
  dom.overlay.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");
    if (action) handleAction(action);
  });

  if (dom.pauseBtn) dom.pauseBtn.addEventListener("click", actionPause);

  if (dom.speedSlider) {
    const apply = (value) => {
      appState.playerSpeed = Math.max(GAME_CONFIG.player.speedMin, Math.min(GAME_CONFIG.player.speedMax, Number(value)));
      syncSpeedUi(); updateHud();
    };
    dom.speedSlider.addEventListener("input", (e) => apply(e.target.value));
    dom.speedSlider.addEventListener("change", (e) => { apply(e.target.value); playUiClick(); });
  }

  if (dom.shrinkSlider) {
    const apply = (value) => {
      appState.shrinkSpeed = Math.max(GAME_CONFIG.shrink.min, Math.min(GAME_CONFIG.shrink.max, Number(value)));
      syncShrinkUi();
      if (gameState.shrink) gameState.shrink.baseRate = appState.shrinkSpeed;
    };
    dom.shrinkSlider.addEventListener("input", (e) => apply(e.target.value));
    dom.shrinkSlider.addEventListener("change", (e) => { apply(e.target.value); playUiClick(); });
  }

  document.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();

    if (e.key === "Escape") {
      e.preventDefault();
      const overlayVisible = !dom.overlay.classList.contains("is-hidden");
      if (gameState.isPlaying && !gameState.isPaused && !gameState.isGameOver) actionPause();
      else if (overlayVisible) {
        if (appState.currentScreen === "pause") actionResume();
        else if (appState.currentScreen !== "main" && appState.currentScreen !== "gameover") goBack();
      }
      return;
    }

    if (MOVE_KEYS.has(key)) {
      if (gameState.isPlaying && !gameState.isPaused && !gameState.isGameOver) e.preventDefault();
      gameState.keys.add(key);
      return;
    }

    const overlayVisible = !dom.overlay.classList.contains("is-hidden");
    if (!overlayVisible) return;

    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Tab") {
      const screen = dom.screens[appState.currentScreen];
      if (!screen) return;
      const focusables = Array.from(
        screen.querySelectorAll(
          ".menu-btn:not([disabled]), .level-card:not([disabled]), .toggle-switch, .sound-toggle, .speed-slider"
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      if (e.key === "Tab") return;

      e.preventDefault();
      const idx = focusables.indexOf(document.activeElement);
      const nextIdx = e.key === "ArrowDown"
        ? (idx < 0 ? 0 : (idx + 1) % focusables.length)
        : (idx <= 0 ? focusables.length - 1 : idx - 1);
      focusables[nextIdx].focus({ preventScroll: true });
    }
  });

  document.addEventListener("keyup", (e) => {
    gameState.keys.delete(e.key.toLowerCase());
  });

  window.addEventListener("blur", () => {
    gameState.keys.clear();
    if (gameState.player) { gameState.player.vx = 0; gameState.player.vy = 0; }
    if (gameState.isPlaying && !gameState.isPaused && !gameState.isGameOver) actionPause();
  });

  window.addEventListener("resize", () => render());
}

/* ==========================================================================
   INIT
   ========================================================================== */

function cacheDom() {
  dom.overlay = document.getElementById("menuOverlay");
  dom.menuBgCanvas = document.getElementById("menuBgCanvas");
  dom.hud = document.getElementById("gameHud");
  dom.hudLevel = document.getElementById("hudLevel");
  dom.hudTime = document.getElementById("hudTime");
  dom.hudFps = document.getElementById("hudFps");
  dom.hudSpeed = document.getElementById("hudSpeed");
  dom.hudArenaSize = document.getElementById("hudArenaSize");
  dom.hudArenaItem = dom.hudArenaSize ? dom.hudArenaSize.closest(".hud-item") : null;
  dom.hudHealth = document.getElementById("hudHealth");
  dom.hudHealthItem = dom.hudHealth ? dom.hudHealth.closest(".hud-item") : null;
  dom.healthBar = document.getElementById("healthBar");
  dom.healthFill = document.getElementById("healthFill");
  dom.damageFlash = document.getElementById("damageFlash");
  dom.pauseBtn = document.getElementById("pauseBtn");
  dom.levelGrid = document.getElementById("levelGrid");
  dom.soundToggleMain = document.getElementById("soundToggleMain");
  dom.soundToggleSettings = document.getElementById("soundToggleSettings");
  dom.musicToggleSettings = document.getElementById("musicToggleSettings");
  dom.fpsToggleSettings = document.getElementById("fpsToggleSettings");
  dom.speedSlider = document.getElementById("speedSlider");
  dom.speedValueLabel = document.getElementById("speedValueLabel");
  dom.animToggleSettings = document.getElementById("animToggleSettings");
  dom.shrinkSlider = document.getElementById("shrinkSlider");
  dom.shrinkValueLabel = document.getElementById("shrinkValueLabel");
  dom.warnToggleSettings = document.getElementById("warnToggleSettings");
  dom.debugToggleSettings = document.getElementById("debugToggleSettings");
  dom.dangerBanner = document.getElementById("dangerBanner");
  dom.gameoverReason = document.getElementById("gameoverReason");
  dom.gameoverTime = document.getElementById("gameoverTime");
  dom.gameoverLevel = document.getElementById("gameoverLevel");
  dom.gameoverSize = document.getElementById("gameoverSize");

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
    syncSpeedUi();
    syncAnimUi();
    syncShrinkUi();
    syncWarnUi();
    syncDebugUi();

    appState.currentScreen = "main";
    if (dom.screens.main) dom.screens.main.classList.add("is-active");

    updateStatus("Phase 5 • Ready", "is-ready");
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