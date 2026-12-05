"use strict";

/**
 * Shrinking Arena — Phase 6: HUD & Game State Tracking
 *
 * Phase 1: canvas / arena / loop.
 * Phase 2: menu / navigation / settings / pause.
 * Phase 3: character sprite, smooth movement, rotation, speed slider.
 * Phase 4: shrinking arena, danger zone, escalation, game over.
 * Phase 5: AABB collision, obstacles, hazards, health, invulnerability.
 *
 * Phase 6 additions:
 *  - Formal finite state machine (MENU/PLAYING/PAUSED/LEVEL_COMPLETE/GAME_OVER/VICTORY)
 *  - Centralized gameState.score / timer / survival tracking
 *  - Level countdown timer with survival objective
 *  - Animated score counter (lerped display + pop animation)
 *  - Survival progress bar with status label
 *  - Shrink progress bar
 *  - LEVEL_COMPLETE and VICTORY screens with rewards
 *  - Every HUD readout is driven by the tracker — no direct DOM pokes from gameplay code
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
    invulnSeconds: 1.2,
    contactCooldown: 0.45,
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
    cellSize: 64,
  }),
  scoring: Object.freeze({
    // Phase 6: score constants
    perSecond: 10,          // survival tick per second
    healthBonus: 20,        // per point of health at level complete
    timeBonusPerSecond: 15, // per second left on timer at level complete
    levelClearBonus: 250,   // flat bonus on level clear
    victoryBonus: 1500,     // flat bonus on victory
    popThreshold: 40,       // score delta that triggers the pop animation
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
   LEVELS (Phase 6 adds timeLimitSeconds + par)
   ========================================================================== */

const LEVELS = Object.freeze([
  { id: 1, name: "Training", shrinkRate: 0,  unlocked: true,  timeLimitSeconds: 30 },
  { id: 2, name: "Collapse", shrinkRate: 4,  unlocked: true,  timeLimitSeconds: 40 },
  { id: 3, name: "Pressure", shrinkRate: 8,  unlocked: true,  timeLimitSeconds: 50 },
  { id: 4, name: "Squeeze",  shrinkRate: 13, unlocked: false, timeLimitSeconds: 60 },
  { id: 5, name: "Gauntlet", shrinkRate: 18, unlocked: false, timeLimitSeconds: 70 },
  { id: 6, name: "Endgame",  shrinkRate: 24, unlocked: false, timeLimitSeconds: 80 },
]);

/* ==========================================================================
   PHASE 6: GAME STATE MACHINE
   ========================================================================== */

const GameStateEnum = Object.freeze({
  MENU: "MENU",
  PLAYING: "PLAYING",
  PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE",
  GAME_OVER: "GAME_OVER",
  VICTORY: "VICTORY",
});

const GameState = {
  current: GameStateEnum.MENU,
  enter(newState, payload = null) {
    const prev = this.current;
    if (prev === newState) return;
    this.current = newState;
    onStateEnter(newState, payload);
  },
  is(...states) {
    return states.includes(this.current);
  },
  isPlaying() {
    return this.current === GameStateEnum.PLAYING;
  },
};

/**
 * Centralized game session tracking. Single source of truth for HUD + logic.
 * The HUD never pokes its own DOM nodes except through renderHud(), which
 * reads only from tracker.
 */
const tracker = {
  // Score
  score: 0,
  displayScore: 0,          // smoothed toward `score` for animated readout
  scorePopTimer: 0,         // >0 while the pop animation is active
  lastScoreChangeAt: 0,

  // Time
  elapsedSeconds: 0,        // cumulative since session start (survives levels)
  levelElapsedSeconds: 0,   // seconds in current level
  remainingSeconds: 0,      // countdown for current level
  levelDuration: 0,

  // Level
  currentLevel: 1,
  levelsCompleted: 0,
  totalLevels: LEVELS.length,

  // Health
  health: GAME_CONFIG.player.maxHealth,
  maxHealth: GAME_CONFIG.player.maxHealth,

  // Arena / shrink
  arenaStartWidth: GAME_CONFIG.arena.width,
  arenaStartHeight: GAME_CONFIG.arena.height,
  arenaWidth: GAME_CONFIG.arena.width,
  arenaHeight: GAME_CONFIG.arena.height,
  shrinkProgress: 0,        // 0..1 (0 = full arena, 1 = at min)

  // Survival status
  survival: 0,              // 0..1
  survivalLabel: "Standby",
  survivalTier: "safe",     // safe | warning | critical | dead

  // FPS
  fps: 60,

  // Session feedback
  lastLevelBonus: 0,
};

function resetTrackerForLevel(levelId) {
  const level = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
  tracker.currentLevel = level.id;
  tracker.levelElapsedSeconds = 0;
  tracker.levelDuration = level.timeLimitSeconds;
  tracker.remainingSeconds = level.timeLimitSeconds;
  tracker.health = tracker.maxHealth;
  tracker.arenaWidth = GAME_CONFIG.arena.width;
  tracker.arenaHeight = GAME_CONFIG.arena.height;
  tracker.shrinkProgress = 0;
  tracker.survival = 0;
  tracker.survivalLabel = "Standby";
  tracker.survivalTier = "safe";
  tracker.lastLevelBonus = 0;
}

function resetTrackerForSession() {
  tracker.score = 0;
  tracker.displayScore = 0;
  tracker.scorePopTimer = 0;
  tracker.elapsedSeconds = 0;
  tracker.levelsCompleted = 0;
}

function addScore(amount) {
  if (!Number.isFinite(amount) || amount <= 0) return;
  tracker.score += Math.round(amount);
  if (amount >= GAME_CONFIG.scoring.popThreshold) {
    tracker.scorePopTimer = 0.35;
  }
}

/**
 * Recomputes derived tracker values from gameplay state.
 * Called once per frame BEFORE renderHud().
 */
function recomputeTracker() {
  // Health mirror
  if (gameState.player) {
    tracker.health = gameState.player.health;
  }

  // Arena dims + shrink progress
  const a = gameState.arena;
  tracker.arenaWidth = a.width;
  tracker.arenaHeight = a.height;
  const minW = GAME_CONFIG.arena.minWidth;
  const startW = GAME_CONFIG.arena.width;
  // Use width for progress since shrink is uniform; width is the larger
  // dimension and hits the floor first, so it's a good proxy.
  const denom = Math.max(1, startW - minW);
  tracker.shrinkProgress = Math.max(0, Math.min(1, (startW - a.width) / denom));

  // Survival: inverse of shrink progress, with a small danger curve
  const survivalRaw = 1 - tracker.shrinkProgress;
  tracker.survival = survivalRaw;

  if (tracker.health <= 0) {
    tracker.survivalLabel = "Down";
    tracker.survivalTier = "dead";
  } else if (survivalRaw <= 0.15 || tracker.health <= 25) {
    tracker.survivalLabel = "Critical";
    tracker.survivalTier = "critical";
  } else if (survivalRaw <= 0.4 || tracker.health <= 60) {
    tracker.survivalLabel = "Warning";
    tracker.survivalTier = "warning";
  } else {
    tracker.survivalLabel = "Safe";
    tracker.survivalTier = "safe";
  }

  tracker.fps = gameState.fps;

  // Animate displayScore toward real score
  const delta = tracker.score - tracker.displayScore;
  if (Math.abs(delta) < 1) {
    tracker.displayScore = tracker.score;
  } else {
    tracker.displayScore += delta * 0.18 + Math.sign(delta) * Math.min(Math.abs(delta), 1);
  }

  if (tracker.scorePopTimer > 0) {
    tracker.scorePopTimer = Math.max(0, tracker.scorePopTimer - (1 / 60));
  }
}

/* ==========================================================================
   GAME STATE (gameplay world — Phase 1–5 preserved)
   ========================================================================== */

const gameState = {
  initialized: false,
  isRunning: false,
  animationFrameId: null,
  lastTimestamp: 0,
  fps: 60,
  fpsAccumulator: 0,
  fpsFrames: 0,
  canvas: null,
  ctx: null,
  statusElement: null,
  arena: null,
  player: null,
  keys: new Set(),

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

  obstacles: [],
  hazards: [],
  spatialGrid: null,

  shake: { intensity: 0, decay: 3 },
  damageFlashTimer: 0,
  hitStopTimer: 0,
  lastHazardTick: 0,

  // Phase 6: score accumulator (fractional, floored into tracker)
  scoreAccumulator: 0,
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
  // Unlocked levels tracked by ID set (persists across sessions in-memory)
  unlockedLevelIds: new Set([1, 2, 3]),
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

  // HUD nodes
  hudLevel: null,
  hudLevelItem: null,
  hudScore: null,
  hudScoreItem: null,
  hudTimer: null,
  hudTimerItem: null,
  hudHealth: null,
  hudHealthItem: null,
  hudFps: null,
  hudFpsItem: null,
  hudSurvivalFill: null,
  hudSurvivalPct: null,
  hudSurvivalStatus: null,
  hudShrinkFill: null,
  hudShrinkPct: null,
  hudArenaSize: null,

  pauseBtn: null,
  damageFlash: null,
  dangerBanner: null,

  // Menu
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

  // Game over
  gameoverReason: null,
  gameoverScore: null,
  gameoverTime: null,
  gameoverLevel: null,

  // Level complete
  levelCompleteScore: null,
  levelCompleteTime: null,
  levelCompleteHealth: null,
  levelCompleteSubtitle: null,
  bonusValue: null,

  // Victory
  victoryScore: null,
  victoryTime: null,
  victoryHealth: null,
  victoryLevels: null,
};

/* ==========================================================================
   PHASE 1/2 HELPERS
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
    width, height, centerX, centerY,
    cornerRadius, borderWidth, gridSize,
    baseWidth: width, baseHeight: height,
  };
}

function createPlayerState(arena) {
  const { size, cornerRadius, maxHealth } = GAME_CONFIG.player;
  return {
    width: size, height: size,
    x: arena.centerX - size / 2,
    y: arena.centerY - size / 2,
    centerX: arena.centerX, centerY: arena.centerY,
    cornerRadius,
    vx: 0, vy: 0,
    angle: -Math.PI / 2, targetAngle: -Math.PI / 2,
    animTime: 0, isMoving: false,
    facing: { x: 0, y: -1 },
    health: maxHealth, maxHealth,
    invulnTimer: 0,
    hurtFlash: 0,
    blockSparks: [],
  };
}

function initializeGameState() {
  const arena = createArenaState();
  const player = createPlayerState(arena);
  gameState.arena = arena;
  gameState.player = player;
  gameState.lastTimestamp = 0;
  gameState.initialized = true;
  gameState.obstacles = [];
  gameState.hazards = [];
  buildObstaclesForLevel(tracker.currentLevel, arena);
  resetTrackerForSession();
  resetTrackerForLevel(tracker.currentLevel);
}

/* ==========================================================================
   PHASE 5 — WORLD BUILDING (preserved)
   ========================================================================== */

function buildObstaclesForLevel(levelId, arena) {
  const obstacles = [];
  const hazards = [];
  const cx = arena.centerX;
  const cy = arena.centerY;

  const mk = (x, y, w, h) => ({
    x, y, width: w, height: h, right: x + w, bottom: y + h,
  });

  switch (levelId) {
    case 1:
      obstacles.push(mk(cx - 200, cy - 80, 60, 30));
      obstacles.push(mk(cx + 140, cy + 50, 60, 30));
      hazards.push(mk(cx - 60, cy - 140, 120, 40));
      break;
    case 2:
      obstacles.push(mk(cx - 220, cy - 100, 80, 36));
      obstacles.push(mk(cx + 140, cy - 100, 80, 36));
      obstacles.push(mk(cx - 60, cy + 60, 120, 36));
      hazards.push(mk(cx - 140, cy - 40, 60, 80));
      hazards.push(mk(cx + 80, cy - 40, 60, 80));
      break;
    case 3:
    default:
      obstacles.push(mk(cx - 240, cy - 120, 70, 40));
      obstacles.push(mk(cx + 170, cy - 120, 70, 40));
      obstacles.push(mk(cx - 240, cy + 80, 70, 40));
      obstacles.push(mk(cx + 170, cy + 80, 70, 40));
      hazards.push(mk(cx - 40, cy - 160, 80, 50));
      hazards.push(mk(cx - 40, cy + 110, 80, 50));
      break;
  }

  for (const o of obstacles) { o.right = o.x + o.width; o.bottom = o.y + o.height; }
  for (const h of hazards) { h.right = h.x + h.width; h.bottom = h.y + h.height; }
  gameState.obstacles = obstacles;
  gameState.hazards = hazards;
}

/* ==========================================================================
   PHASE 5 — COLLISION CORE (preserved)
   ========================================================================== */

function aabbOverlap(a, b) {
  return !(
    a.x + a.width <= b.x ||
    b.x + b.width <= a.x ||
    a.y + a.height <= b.y ||
    b.y + b.height <= a.y
  );
}

function rectInsideArena(rect, arena) {
  return (
    rect.x >= arena.x &&
    rect.y >= arena.y &&
    rect.x + rect.width <= arena.x + arena.width &&
    rect.y + rect.height <= arena.y + arena.height
  );
}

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
}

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

function movePlayerWithCollision(dx, dy) {
  const p = gameState.player;
  const a = gameState.arena;
  let blockedX = false, blockedY = false, obstacleHit = null;

  p.x += dx;
  const xColliders = queryGrid({ x: p.x - 8, y: p.y - 8, width: p.width + 16, height: p.height + 16 }, "obstacle");
  for (const o of xColliders) {
    if (!aabbOverlap(p, o)) continue;
    if (dx > 0) p.x = o.x - p.width;
    else if (dx < 0) p.x = o.x + o.width;
    p.vx = 0; blockedX = true; obstacleHit = o;
  }
  const minX = a.x, maxX = a.x + a.width - p.width;
  if (p.x < minX) { p.x = minX; p.vx = 0; blockedX = true; }
  if (p.x > maxX) { p.x = maxX; p.vx = 0; blockedX = true; }

  p.y += dy;
  const yColliders = queryGrid({ x: p.x - 8, y: p.y - 8, width: p.width + 16, height: p.height + 16 }, "obstacle");
  for (const o of yColliders) {
    if (!aabbOverlap(p, o)) continue;
    if (dy > 0) p.y = o.y - p.height;
    else if (dy < 0) p.y = o.y + o.height;
    p.vy = 0; blockedY = true; obstacleHit = o;
  }
  const minY = a.y, maxY = a.y + a.height - p.height;
  if (p.y < minY) { p.y = minY; p.vy = 0; blockedY = true; }
  if (p.y > maxY) { p.y = maxY; p.vy = 0; blockedY = true; }

  p.centerX = p.x + p.width / 2;
  p.centerY = p.y + p.height / 2;
  return { blockedX, blockedY, obstacleHit };
}

/**
 * Phase 6: damage now returns whether the hit landed. Also plays feedback.
 */
function damagePlayer(amount, reason) {
  const p = gameState.player;
  if (!p) return false;
  if (GameState.is(GameStateEnum.GAME_OVER, GameStateEnum.LEVEL_COMPLETE, GameStateEnum.VICTORY)) return false;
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
  return true;
}

/* ==========================================================================
   RENDER — Phase 4/5 preserved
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
  const { dangerZone } = GAME_CONFIG.colors;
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

  if (GameState.isPlaying() && gameState.shrink.baseRate > 0) {
    drawShrinkArrows(ctx, arena);
  }
}

function drawShrinkArrows(ctx, arena) {
  const sz = 7, inset = 16;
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

function drawObstacles(ctx) {
  const { obstacleFill, obstacleEdge, obstacleHighlight } = GAME_CONFIG.colors;
  for (const o of gameState.obstacles) {
    ctx.save();
    traceRoundedRect(ctx, o.x, o.y, o.width, o.height, 6);
    const g = ctx.createLinearGradient(o.x, o.y, o.x, o.y + o.height);
    g.addColorStop(0, obstacleFill);
    g.addColorStop(1, "#0f172a");
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = obstacleEdge; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = obstacleHighlight; ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(o.x + 6, o.y + 2);
    ctx.lineTo(o.x + o.width - 6, o.y + 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
}

function drawHazards(ctx) {
  const { hazardFill, hazardEdge } = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  for (const h of gameState.hazards) {
    ctx.save();
    traceRoundedRect(ctx, h.x, h.y, h.width, h.height, 4);
    ctx.fillStyle = hazardFill; ctx.fill();
    ctx.strokeStyle = hazardEdge; ctx.lineWidth = 2; ctx.stroke();
    ctx.clip();
    ctx.strokeStyle = "rgba(249, 115, 22, 0.35)"; ctx.lineWidth = 2;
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
  const invulnBlink = player.invulnTimer > 0
    ? (Math.floor(player.invulnTimer * 14) % 2 === 0 ? 0.5 : 1) : 1;

  ctx.save();
  ctx.globalAlpha = invulnBlink;
  ctx.translate(cx, cy);
  ctx.rotate(player.angle + Math.PI / 2);

  if (animationOn && player.isMoving) {
    const flameLen = 14 + Math.sin(player.animTime * 22) * 4;
    const fg = ctx.createLinearGradient(0, half + 2, 0, half + 2 + flameLen);
    fg.addColorStop(0, thrusterInner);
    fg.addColorStop(0.5, thrusterOuter);
    fg.addColorStop(1, "rgba(249, 115, 22, 0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-5, half + 2);
    ctx.quadraticCurveTo(0, half + 2 + flameLen, 5, half + 2);
    ctx.closePath();
    ctx.fill();
  }

  const bodyGrad = ctx.createLinearGradient(0, -half, 0, half);
  bodyGrad.addColorStop(0, playerFillTop);
  bodyGrad.addColorStop(1, playerFillBottom);

  ctx.shadowColor = playerGlow;
  ctx.shadowBlur = 16 * pulse;
  traceRoundedRect(ctx, -half, -half, player.width, player.height, player.cornerRadius);
  ctx.fillStyle = bodyGrad; ctx.fill();
  ctx.shadowBlur = 0;

  if (dangerFlash > 0.01) {
    ctx.globalAlpha = dangerFlash * 0.75;
    ctx.fillStyle = "#ef4444"; ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (player.hurtFlash > 0.01) {
    ctx.globalAlpha = player.hurtFlash * 0.85;
    ctx.fillStyle = "#fff"; ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.strokeStyle = gameState.inDanger ? "#fee2e2" : playerBorder;
  ctx.lineWidth = 2; ctx.stroke();

  ctx.fillStyle = directionPointer;
  ctx.beginPath();
  ctx.moveTo(0, -half - 4);
  ctx.lineTo(-6, -half + 4);
  ctx.lineTo(6, -half + 4);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(191, 219, 254, 0.5)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, half * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = playerCore;
  ctx.beginPath();
  ctx.arc(0, 0, 4.5 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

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

function drawDebugOverlay(ctx) {
  if (!appState.collisionDebug) return;
  const cellSize = GAME_CONFIG.collision.cellSize;
  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < GAME_CONFIG.canvas.width; x += cellSize) {
    ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, GAME_CONFIG.canvas.height); ctx.stroke();
  }
  for (let y = 0; y < GAME_CONFIG.canvas.height; y += cellSize) {
    ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(GAME_CONFIG.canvas.width, y + 0.5); ctx.stroke();
  }
  const p = gameState.player;
  ctx.strokeStyle = "rgba(52, 211, 153, 0.9)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(p.x, p.y, p.width, p.height);
  ctx.strokeStyle = "rgba(56, 189, 248, 0.9)";
  for (const o of gameState.obstacles) ctx.strokeRect(o.x, o.y, o.width, o.height);
  ctx.strokeStyle = "rgba(249, 115, 22, 0.9)";
  for (const h of gameState.hazards) ctx.strokeRect(h.x, h.y, h.width, h.height);
  const a = gameState.arena;
  ctx.strokeStyle = "rgba(239, 68, 68, 0.85)";
  ctx.strokeRect(a.x, a.y, a.width, a.height);
  ctx.restore();
}

function render() {
  if (!gameState.initialized || !gameState.ctx) return;
  const { ctx, arena, player } = gameState;
  const { width, height } = GAME_CONFIG.canvas;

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
   INPUT
   ========================================================================== */

function readMovementInput() {
  let dx = 0, dy = 0;
  const k = gameState.keys;
  if (k.has("w") || k.has("arrowup")) dy -= 1;
  if (k.has("s") || k.has("arrowdown")) dy += 1;
  if (k.has("a") || k.has("arrowleft")) dx -= 1;
  if (k.has("d") || k.has("arrowright")) dx += 1;
  if (dx !== 0 && dy !== 0) { const inv = 1 / Math.SQRT2; dx *= inv; dy *= inv; }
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
    s.warningActive = true; s.warningTimer = 0;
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
    s.stage += 1; s.stageTimer = 0;
    s.warningActive = false; s.warningTimer = 0;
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
   DANGER DETECTION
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
  const was = gameState.inDanger;
  const now = isPlayerInDanger();
  gameState.inDanger = now;
  return now && !was;
}

/* ==========================================================================
   UPDATE LOOP
   ========================================================================== */

function update(deltaTimeSeconds) {
  if (!GameState.isPlaying()) return;

  const dt = deltaTimeSeconds;
  tracker.elapsedSeconds += dt;
  tracker.levelElapsedSeconds += dt;

  // Countdown
  tracker.remainingSeconds = Math.max(0, tracker.remainingSeconds - dt);

  // Survival score tick
  gameState.scoreAccumulator += dt * GAME_CONFIG.scoring.perSecond;
  const whole = Math.floor(gameState.scoreAccumulator);
  if (whole > 0) {
    addScore(whole);
    gameState.scoreAccumulator -= whole;
  }

  const p = gameState.player;
  const a = gameState.arena;
  const cfg = GAME_CONFIG.player;

  // Hit stop
  if (gameState.hitStopTimer > 0) {
    gameState.hitStopTimer = Math.max(0, gameState.hitStopTimer - dt);
    updateFeedbackTimers(dt);
    recomputeTracker();
    renderHud();
    return;
  }

  // Movement
  const input = readMovementInput();
  const targetVX = input.dx * appState.playerSpeed;
  const targetVY = input.dy * appState.playerSpeed;
  const accelX = input.active ? cfg.acceleration : cfg.deceleration;
  const accelY = input.active ? cfg.acceleration : cfg.deceleration;
  const stepX = accelX * dt, stepY = accelY * dt;
  if (p.vx < targetVX) p.vx = Math.min(targetVX, p.vx + stepX);
  else if (p.vx > targetVX) p.vx = Math.max(targetVX, p.vx - stepX);
  if (p.vy < targetVY) p.vy = Math.min(targetVY, p.vy + stepY);
  else if (p.vy > targetVY) p.vy = Math.max(targetVY, p.vy - stepY);
  if (Math.abs(p.vx) < 4 && !input.active) p.vx = 0;
  if (Math.abs(p.vy) < 4 && !input.active) p.vy = 0;

  rebuildSpatialGrid();
  const dx = p.vx * dt, dy = p.vy * dt;
  const moveResult = movePlayerWithCollision(dx, dy);

  if (moveResult.obstacleHit) {
    const o = moveResult.obstacleHit;
    const hitX = Math.max(o.x, Math.min(p.centerX, o.x + o.width));
    const hitY = Math.max(o.y, Math.min(p.centerY, o.y + o.height));
    p.blockSparks.push({
      x: hitX, y: hitY,
      angle: Math.atan2(p.centerY - hitY, p.centerX - hitX),
      ttl: 0.35,
    });
    if (moveResult.blockedX || moveResult.blockedY) {
      gameState.shake.intensity = Math.min(1, gameState.shake.intensity + 0.15);
    }
  }

  // Rotation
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

  // Shrink
  updateShrinkEscalation(dt);
  applyArenaShrink(dt);

  // Danger → instant game over
  const justEnteredDanger = updateDangerState();
  if (justEnteredDanger) {
    triggerGameOver("You were caught in the danger zone.");
    return;
  }

  // Hazard damage
  gameState.lastHazardTick += dt;
  if (gameState.lastHazardTick >= cfg.contactCooldown) {
    const candidates = queryGrid(
      { x: p.x - 8, y: p.y - 8, width: p.width + 16, height: p.height + 16 },
      "hazard"
    );
    for (const h of candidates) {
      if (aabbOverlap(p, h)) {
        if (damagePlayer(12, "Burned by a hazard tile.")) {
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

  // Arena crush
  if (p.invulnTimer <= 0) {
    if (!rectInsideArena(p, a)) {
      p.x = Math.max(a.x, Math.min(p.x, a.x + a.width - p.width));
      p.y = Math.max(a.y, Math.min(p.y, a.y + a.height - p.height));
      p.centerX = p.x + p.width / 2;
      p.centerY = p.y + p.height / 2;
      damagePlayer(15, "Crushed by the collapsing walls.");
    }
  } else {
    p.x = Math.max(a.x, Math.min(p.x, a.x + a.width - p.width));
    p.y = Math.max(a.y, Math.min(p.y, a.y + a.height - p.height));
    p.centerX = p.x + p.width / 2;
    p.centerY = p.y + p.height / 2;
  }

  updateFeedbackTimers(dt);

  // Level complete: time ran out and player alive
  if (tracker.remainingSeconds <= 0 && GameState.isPlaying()) {
    triggerLevelComplete();
    return;
  }

  recomputeTracker();
  renderHud();
}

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
   PHASE 6: STATE TRANSITIONS
   ========================================================================== */

function onStateEnter(newState) {
  switch (newState) {
    case GameStateEnum.MENU:
      dom.hud.classList.add("is-hidden");
      dom.dangerBanner.classList.add("is-hidden");
      showMenu();
      break;
    case GameStateEnum.PLAYING:
      hideMenu();
      dom.hud.classList.remove("is-hidden");
      break;
    case GameStateEnum.PAUSED:
      dom.hud.classList.add("is-hidden");
      dom.dangerBanner.classList.add("is-hidden");
      showMenu();
      break;
    case GameStateEnum.LEVEL_COMPLETE:
    case GameStateEnum.GAME_OVER:
    case GameStateEnum.VICTORY:
      dom.hud.classList.add("is-hidden");
      dom.dangerBanner.classList.add("is-hidden");
      showMenu();
      break;
  }
}

function startSessionAtLevel(levelId) {
  tracker.currentLevel = levelId;
  resetTrackerForSession();
  resetTrackerForLevel(levelId);
  resetWorldForLevel(levelId);
  GameState.enter(GameStateEnum.PLAYING);
  updateStatus("Playing • Level " + levelId, "is-ready");
}

function resetWorldForLevel(levelId) {
  const arena = createArenaState();
  const player = createPlayerState(arena);
  gameState.arena = arena;
  gameState.player = player;
  gameState.keys.clear();
  gameState.inDanger = false;
  gameState.hitStopTimer = 0;
  gameState.damageFlashTimer = 0;
  gameState.shake.intensity = 0;
  gameState.lastHazardTick = 0;
  gameState.scoreAccumulator = 0;
  buildObstaclesForLevel(levelId, arena);
  rebuildSpatialGrid();

  const level = LEVELS.find((l) => l.id === levelId);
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
}

function triggerGameOver(reason) {
  if (GameState.is(GameStateEnum.GAME_OVER, GameStateEnum.VICTORY, GameStateEnum.LEVEL_COMPLETE)) return;
  if (gameState.player) { gameState.player.vx = 0; gameState.player.vy = 0; }

  if (dom.gameoverReason) dom.gameoverReason.textContent = reason;
  if (dom.gameoverScore) dom.gameoverScore.textContent = String(tracker.score);
  if (dom.gameoverTime) dom.gameoverTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
  if (dom.gameoverLevel) dom.gameoverLevel.textContent = String(tracker.currentLevel);

  GameState.enter(GameStateEnum.GAME_OVER);
  showScreen("gameover", false);
  updateStatus("Game Over", "is-error");
  playGameOverSound();
}

function triggerLevelComplete() {
  if (!GameState.isPlaying()) return;
  if (gameState.player) { gameState.player.vx = 0; gameState.player.vy = 0; }

  // Bonus: health * healthBonus + timeLeft * timeBonusPerSecond + flat clear
  const level = LEVELS.find((l) => l.id === tracker.currentLevel);
  const timeLeft = Math.max(0, tracker.remainingSeconds);
  const health = Math.max(0, Math.round(tracker.health));
  const bonus =
    level ? GAME_CONFIG.scoring.levelClearBonus : 0;

  const healthBonus = health * GAME_CONFIG.scoring.healthBonus;
  const timeBonus = Math.round(timeLeft * GAME_CONFIG.scoring.timeBonusPerSecond);
  const totalBonus = bonus + healthBonus + timeBonus;
  tracker.lastLevelBonus = totalBonus;
  addScore(totalBonus);

  tracker.levelsCompleted = Math.max(tracker.levelsCompleted, tracker.currentLevel);

  // Unlock next level
  const nextId = tracker.currentLevel + 1;
  const nextLevel = LEVELS.find((l) => l.id === nextId);
  if (nextLevel) appState.unlockedLevelIds.add(nextId);

  if (dom.levelCompleteScore) dom.levelCompleteScore.textContent = String(tracker.score);
  if (dom.levelCompleteTime) dom.levelCompleteTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
  if (dom.levelCompleteHealth) dom.levelCompleteHealth.textContent = String(health);
  if (dom.bonusValue) dom.bonusValue.textContent = "+" + totalBonus;
  if (dom.levelCompleteSubtitle) {
    dom.levelCompleteSubtitle.textContent = level
      ? "Level " + level.id + " — " + level.name + " cleared!"
      : "Level cleared!";
  }

  recomputeTracker();
  renderHud();

  if (tracker.currentLevel >= LEVELS.length) {
    triggerVictory();
    return;
  }

  GameState.enter(GameStateEnum.LEVEL_COMPLETE);
  showScreen("levelcomplete", false);
  updateStatus("Level Complete", "is-ready");
  playVictorySound();
}

function triggerVictory() {
  if (dom.victoryScore) dom.victoryScore.textContent = String(tracker.score + GAME_CONFIG.scoring.victoryBonus);
  if (dom.victoryTime) dom.victoryTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
  if (dom.victoryHealth) dom.victoryHealth.textContent = String(Math.round(tracker.health));
  if (dom.victoryLevels) dom.victoryLevels.textContent = tracker.levelsCompleted + "/" + tracker.totalLevels;

  addScore(GAME_CONFIG.scoring.victoryBonus);

  GameState.enter(GameStateEnum.VICTORY);
  showScreen("victory", false);
  updateStatus("Victory!", "is-ready");
  playVictorySound();
}

/* ==========================================================================
   PHASE 6: HUD RENDER (only place that touches HUD DOM)
   ========================================================================== */

function renderHud() {
  if (!dom.hudLevel) return;

  // Level
  dom.hudLevel.textContent = String(tracker.currentLevel);
  if (dom.hudLevelItem) {
    dom.hudLevelItem.classList.toggle("is-high", tracker.currentLevel >= 4);
  }

  // Score
  const displayScore = Math.round(tracker.displayScore);
  if (dom.hudScore) dom.hudScore.textContent = String(displayScore);
  if (dom.hudScoreItem) {
    dom.hudScoreItem.classList.toggle("is-popping", tracker.scorePopTimer > 0);
  }

  // Timer
  if (dom.hudTimer) {
    dom.hudTimer.textContent = tracker.remainingSeconds.toFixed(1) + "s";
  }
  if (dom.hudTimerItem) {
    const pct = tracker.levelDuration > 0
      ? tracker.remainingSeconds / tracker.levelDuration
      : 0;
    dom.hudTimerItem.classList.toggle("is-warning", pct <= 0.5 && pct > 0.2);
    dom.hudTimerItem.classList.toggle("is-critical", pct <= 0.2);
  }

  // Health
  if (dom.hudHealth) dom.hudHealth.textContent = String(Math.round(tracker.health));
  if (dom.hudHealthItem) {
    const pct = tracker.maxHealth > 0 ? tracker.health / tracker.maxHealth : 0;
    dom.hudHealthItem.classList.toggle("is-mid", pct <= 0.6 && pct > 0.3);
    dom.hudHealthItem.classList.toggle("is-low", pct <= 0.3);
  }

  // FPS
  if (dom.hudFps) dom.hudFps.textContent = String(Math.round(tracker.fps));

  // Survival bar
  if (dom.hudSurvivalFill) {
    dom.hudSurvivalFill.style.width = (tracker.survival * 100).toFixed(1) + "%";
    dom.hudSurvivalFill.classList.toggle("is-warning", tracker.survivalTier === "warning");
    dom.hudSurvivalFill.classList.toggle("is-critical",
      tracker.survivalTier === "critical" || tracker.survivalTier === "dead");
  }
  if (dom.hudSurvivalPct) {
    dom.hudSurvivalPct.textContent = Math.round(tracker.survival * 100) + "%";
  }
  if (dom.hudSurvivalStatus) {
    dom.hudSurvivalStatus.textContent = tracker.survivalLabel;
    dom.hudSurvivalStatus.classList.remove("is-safe", "is-warning", "is-critical", "is-dead");
    dom.hudSurvivalStatus.classList.add("is-" + tracker.survivalTier);
  }

  // Shrink bar
  if (dom.hudShrinkFill) {
    dom.hudShrinkFill.style.width = (tracker.shrinkProgress * 100).toFixed(1) + "%";
  }
  if (dom.hudShrinkPct) {
    dom.hudShrinkPct.textContent = Math.round(tracker.shrinkProgress * 100) + "%";
  }
  if (dom.hudArenaSize) {
    dom.hudArenaSize.textContent =
      Math.round(tracker.arenaWidth) + " × " + Math.round(tracker.arenaHeight);
  }

  // Danger banner (Phase 4 preserved)
  if (dom.dangerBanner) {
    const s = gameState.shrink;
    const show = GameState.isPlaying() && s.warningActive;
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

  if (GameState.isPlaying()) {
    update(deltaTimeSeconds);
  } else {
    if (gameState.player) gameState.player.animTime += deltaTimeSeconds;
    updateShrinkEscalation(deltaTimeSeconds);
    updateFeedbackTimers(deltaTimeSeconds);
    recomputeTracker();
    renderHud();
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
   MENU BACKGROUND (preserved)
   ========================================================================== */

const menuBgState = {
  particles: [], animationId: null, width: 0, height: 0, time: 0,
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
  ctx.strokeStyle = "rgba(56, 189, 248, 0.10)"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(w / 2, h / 2, ringR, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
  ctx.beginPath(); ctx.arc(w / 2, h / 2, ringR * 0.66, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(w / 2, h / 2, ringR * 1.35, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = "rgba(56, 189, 248, 0.035)"; ctx.lineWidth = 1;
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
   SCREEN NAVIGATION
   ========================================================================== */

const SCREENS = ["main", "levels", "instructions", "settings", "pause", "levelcomplete", "gameover", "victory"];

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
  const startLevel = tracker.currentLevel || 1;
  startSessionAtLevel(startLevel);
  playUiClick();
}

function actionOpenLevels() {
  buildLevelGrid();
  showScreen("levels");
}

function actionResume() {
  if (GameState.is(GameStateEnum.PAUSED)) {
    GameState.enter(GameStateEnum.PLAYING);
    updateStatus("Playing • Level " + tracker.currentLevel, "is-ready");
    playUiClick();
  }
}

function actionRestart() {
  startSessionAtLevel(tracker.currentLevel || 1);
  playUiClick();
}

function actionNextLevel() {
  const next = Math.min(LEVELS.length, tracker.currentLevel + 1);
  startSessionAtLevel(next);
  playUiClick();
}

function actionMainMenu() {
  GameState.enter(GameStateEnum.MENU);
  showScreen("main", false);
  updateStatus("Phase 6 • Ready", "is-ready");
  playUiClick();
}

function actionPause() {
  if (!GameState.isPlaying()) return;
  if (gameState.player) { gameState.player.vx = 0; gameState.player.vy = 0; }
  GameState.enter(GameStateEnum.PAUSED);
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

/* ==========================================================================
   LEVEL GRID
   ========================================================================== */

function buildLevelGrid() {
  if (!dom.levelGrid) return;
  dom.levelGrid.innerHTML = "";
  for (const level of LEVELS) {
    const unlocked = appState.unlockedLevelIds.has(level.id);
    const card = document.createElement("button");
    card.type = "button";
    card.className = "level-card" + (unlocked ? "" : " is-locked");
    card.dataset.level = String(level.id);
    card.disabled = !unlocked;
    card.innerHTML =
      '<span class="level-num">' + level.id + "</span>" +
      '<span class="level-name">' + level.name + "</span>" +
      (!unlocked ? '<span class="level-lock">🔒</span>' : "");
    card.addEventListener("click", () => {
      if (!unlocked) return;
      tracker.currentLevel = level.id;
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

function playVictorySound() {
  if (!appState.soundEnabled) return;
  const ctx = ensureAudioContext(); if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator(); const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + i * 0.1);
      gain.gain.setValueAtTime(0.0001, now + i * 0.1);
      gain.gain.exponentialRampToValueAtTime(0.09, now + i * 0.1 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.1 + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.1); osc.stop(now + i * 0.1 + 0.25);
    });
  } catch (e) {}
}

/* ==========================================================================
   SETTINGS SYNC
   ========================================================================== */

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
  if (dom.hudFpsItem) dom.hudFpsItem.style.display = appState.fpsVisible ? "" : "none";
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
    case "nextlevel": actionNextLevel(); break;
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
    const apply = (v) => {
      appState.playerSpeed = Math.max(GAME_CONFIG.player.speedMin, Math.min(GAME_CONFIG.player.speedMax, Number(v)));
      syncSpeedUi(); recomputeTracker(); renderHud();
    };
    dom.speedSlider.addEventListener("input", (e) => apply(e.target.value));
    dom.speedSlider.addEventListener("change", (e) => { apply(e.target.value); playUiClick(); });
  }
  if (dom.shrinkSlider) {
    const apply = (v) => {
      appState.shrinkSpeed = Math.max(GAME_CONFIG.shrink.min, Math.min(GAME_CONFIG.shrink.max, Number(v)));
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
      if (GameState.is(GameStateEnum.PLAYING)) actionPause();
      else if (GameState.is(GameStateEnum.PAUSED)) actionResume();
      else if (appState.currentScreen !== "main" && appState.currentScreen !== "gameover" && appState.currentScreen !== "victory" && appState.currentScreen !== "levelcomplete") goBack();
      return;
    }

    if (MOVE_KEYS.has(key)) {
      if (GameState.isPlaying()) e.preventDefault();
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
    if (GameState.isPlaying()) actionPause();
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
  dom.hudLevelItem = document.getElementById("hudLevelItem");
  dom.hudScore = document.getElementById("hudScore");
  dom.hudScoreItem = document.getElementById("hudScoreItem");
  dom.hudTimer = document.getElementById("hudTimer");
  dom.hudTimerItem = document.getElementById("hudTimerItem");
  dom.hudHealth = document.getElementById("hudHealth");
  dom.hudHealthItem = document.getElementById("hudHealthItem");
  dom.hudFps = document.getElementById("hudFps");
  dom.hudFpsItem = document.getElementById("hudFpsItem");
  dom.hudSurvivalFill = document.getElementById("hudSurvivalFill");
  dom.hudSurvivalPct = document.getElementById("hudSurvivalPct");
  dom.hudSurvivalStatus = document.getElementById("hudSurvivalStatus");
  dom.hudShrinkFill = document.getElementById("hudShrinkFill");
  dom.hudShrinkPct = document.getElementById("hudShrinkPct");
  dom.hudArenaSize = document.getElementById("hudArenaSize");

  dom.pauseBtn = document.getElementById("pauseBtn");
  dom.damageFlash = document.getElementById("damageFlash");
  dom.dangerBanner = document.getElementById("dangerBanner");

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

  dom.gameoverReason = document.getElementById("gameoverReason");
  dom.gameoverScore = document.getElementById("gameoverScore");
  dom.gameoverTime = document.getElementById("gameoverTime");
  dom.gameoverLevel = document.getElementById("gameoverLevel");

  dom.levelCompleteScore = document.getElementById("levelCompleteScore");
  dom.levelCompleteTime = document.getElementById("levelCompleteTime");
  dom.levelCompleteHealth = document.getElementById("levelCompleteHealth");
  dom.levelCompleteSubtitle = document.getElementById("levelCompleteSubtitle");
  dom.bonusValue = document.getElementById("bonusValue");

  dom.victoryScore = document.getElementById("victoryScore");
  dom.victoryTime = document.getElementById("victoryTime");
  dom.victoryHealth = document.getElementById("victoryHealth");
  dom.victoryLevels = document.getElementById("victoryLevels");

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
    recomputeTracker();
    renderHud();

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

    GameState.current = GameStateEnum.MENU;
    updateStatus("Phase 6 • Ready", "is-ready");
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