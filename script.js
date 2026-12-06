"use strict";

/**
 * Shrinking Arena — Phase 19: Testing, Optimization & Bug Fixing
 * Phases 1–18 preserved. Hardened collision, symmetric shrink, DPR-aware
 * rendering, leak-free overlays, restart-safe timers, and diagnostics.
 */

/* ==========================================================================
   CONFIG  (Phase 19: added render + perf knobs)
   ========================================================================== */

const GAME_CONFIG = Object.freeze({
  canvas: Object.freeze({ width: 900, height: 600 }),
  render: Object.freeze({
    maxDPR: 2,              // cap devicePixelRatio for perf
    bgGridSpacing: 40,
    arenaGridSpacing: 40,
    popupBudgetMs: 1100,
    fpsSampleWindow: 0.5,
  }),
  perf: Object.freeze({
    maxParticles: 400,
    particleBudgetPerFrame: 40,
    maxScorePopups: 24,
    maxPopupsPerFrame: 6,
  }),
  arena: Object.freeze({
    width: 680, height: 440, cornerRadius: 8, borderWidth: 3, gridSize: 40,
    minWidth: 180, minHeight: 120,
  }),
  player: Object.freeze({
    size: 32, cornerRadius: 7, speedMin: 120, speedMax: 380, speedDefault: 230,
    acceleration: 2400, deceleration: 2000, rotationEase: 12,
    maxHealth: 100, invulnSeconds: 1.2, contactCooldown: 0.45,
  }),
  shrink: Object.freeze({
    min: 2, max: 24, default: 8, escalationInterval: 8, escalationBonus: 3,
    warningLeadTime: 2.0, warningFlashRate: 6,
  }),
  collision: Object.freeze({ cellSize: 64 }),
  scoring: Object.freeze({
    perSecond: 10, healthBonus: 20, timeBonusPerSecond: 15,
    levelClearBonus: 250, victoryBonus: 1500, popThreshold: 40,
    orbBasePoints: 50, orbComboStep: 0.5, comboMaxMultiplier: 5,
    streakWindowSeconds: 2.5, streakDecayPerSecond: 1, streakMax: 10,
    streakBonusEvery: 5, streakBonusPoints: 100,
    survivalPopupInterval: 5, popupLifetimeMs: 1100,
    l2BonusOrbPoints: 90, healthPackPoints: 30,
    ultimateClearBonus: 500, enemyDodgeBonus: 25, powerupPoints: 40,
  }),
  pickups: Object.freeze({ count: 6, size: 14, radius: 7, driftSpeed: 22, respawnOnCollect: false }),
  tutorial: Object.freeze({
    arenaWidth: 800, arenaHeight: 540, timeLimitSeconds: 60,
    baseShrinkRate: 0.35, escalationInterval: 15, escalationBonus: 0.6,
    maxShrinkRate: 4, minWidth: 260, minHeight: 180,
    orbCount: 8, orbRadius: 9, orbDriftSpeed: 14, pickupCollectRadiusBonus: 8,
    hints: [
      { id: "welcome", title: "Welcome to Training!", text: "Let's learn the core mechanic. No hazards here — take your time.", duration: 4.0 },
      { id: "move", title: "Move your ship", text: "Use W A S D or arrow keys to fly around the arena.", duration: 6.0 },
      { id: "collect", title: "Collect gold orbs", text: "Fly over the glowing orbs to grab them. Chain pickups for combo points!", duration: 7.0 },
      { id: "shrink", title: "Watch the walls", text: "The arena shrinks over time. The blue zone is safe — the red zone is deadly.", duration: 8.0 },
      { id: "survive", title: "Survive the countdown", text: "Stay inside the blue zone until the timer runs out. You've got this!", duration: 9999.0 },
    ],
  }),
  l2: Object.freeze({
    timeLimitSeconds: 55, baseShrinkRate: 5.5, escalationInterval: 7,
    escalationBonus: 1.5, maxShrinkRate: 11, minWidth: 200, minHeight: 140,
    orbCount: 10, bonusOrbCount: 3, orbRadius: 8, orbDriftSpeed: 26,
    pickupCollectRadiusBonus: 2,
    intro: { title: "Shifting Walls", text: "Grey walls slide back and forth. Time your gaps — the passages narrow!", duration: 4.0 },
    walls: [
      { id: "L2-TOP", axis: "x", offsetY: -110, width: 170, height: 22, amp: 190, period: 6.0, phase: 0.0 },
      { id: "L2-BOT", axis: "x", offsetY: 110, width: 170, height: 22, amp: 190, period: 5.2, phase: Math.PI },
      { id: "L2-LEFT", axis: "y", offsetX: -240, width: 22, height: 120, amp: 130, period: 4.8, phase: Math.PI / 3 },
      { id: "L2-RIGHT", axis: "y", offsetX: 240, width: 22, height: 120, amp: 130, period: 5.6, phase: -Math.PI / 4 },
    ],
  }),
  l3: Object.freeze({
    timeLimitSeconds: 45, baseShrinkRate: 10, escalationInterval: 6,
    escalationBonus: 1.8, maxShrinkRate: 16, minWidth: 220, minHeight: 150,
    orbCount: 9, orbRadius: 8, orbDriftSpeed: 30, pickupCollectRadiusBonus: 2,
    intro: { title: "Hazard Zone", text: "Spikes, lasers, toxic floor — AND enemies. Use the green safe pads to survive!", duration: 4.5 },
    spikes: [
      { offsetX: -230, offsetY: -140, width: 140, height: 26, orientation: "up" },
      { offsetX: 90, offsetY: -140, width: 140, height: 26, orientation: "up" },
      { offsetX: -230, offsetY: 114, width: 140, height: 26, orientation: "down" },
      { offsetX: 90, offsetY: 114, width: 140, height: 26, orientation: "down" },
      { offsetX: -14, offsetY: -60, width: 28, height: 120, orientation: "left" },
    ],
    lasers: [
      { id: "L3-LASER-V", axis: "x", offsetY: 0, beamThickness: 8, length: 460, from: -260, to: 260, chargeTime: 0.8, activeTime: 0.9, restTime: 1.2, phaseOffset: 0.0, color: "red" },
      { id: "L3-LASER-H", axis: "y", offsetX: 0, beamThickness: 8, length: 640, from: -220, to: 220, chargeTime: 0.8, activeTime: 0.9, restTime: 1.2, phaseOffset: 1.6, color: "red" },
      { id: "L3-LASER-V2", axis: "x", offsetY: 60, beamThickness: 6, length: 460, from: 260, to: -260, chargeTime: 0.7, activeTime: 0.8, restTime: 1.0, phaseOffset: 3.2, color: "magenta" },
    ],
    floorHazards: [
      { offsetX: -150, offsetY: 40, radius: 55, dps: 18, color: "toxic" },
      { offsetX: 150, offsetY: -50, radius: 50, dps: 18, color: "toxic" },
      { offsetX: 0, offsetY: 120, radius: 40, dps: 22, color: "magma" },
    ],
    safePads: [
      { offsetX: -280, offsetY: -60, radius: 38 },
      { offsetX: 280, offsetY: 60, radius: 38 },
      { offsetX: -60, offsetY: -180, radius: 34 },
      { offsetX: 60, offsetY: 180, radius: 34 },
    ],
    safePadRegenPerSecond: 4, safePadProtectionSeconds: 1.0,
    enemies: { maxAlive: 4, spawnEvents: [
      { atSeconds: 8, types: ["drone", "drone", "sentry"] },
      { atSeconds: 20, types: ["drone", "hunter"] },
    ] },
    powerups: { health: 1, shield: 2, speed: 2, multiplier: 1, slowShrink: 1 },
  }),
  l4: Object.freeze({
    timeLimitSeconds: 50, baseShrinkRate: 14, escalationInterval: 5,
    escalationBonus: 2, maxShrinkRate: 22, minWidth: 200, minHeight: 130,
    arenaStartWidth: 560, arenaStartHeight: 360,
    orbCount: 7, orbRadius: 8, orbDriftSpeed: 32, pickupCollectRadiusBonus: 2,
    intro: { title: "Survival Challenge", text: "Compact arena, six walls, hazards, AND enemies. Grab health packs to stay alive!", duration: 4.5 },
    walls: [
      { id: "L4-H1", axis: "x", offsetY: -70, width: 120, height: 18, amp: 140, period: 3.6, phase: 0.0 },
      { id: "L4-H2", axis: "x", offsetY: 70, width: 120, height: 18, amp: 140, period: 4.2, phase: Math.PI },
      { id: "L4-V1", axis: "y", offsetX: -160, width: 18, height: 100, amp: 100, period: 3.2, phase: Math.PI / 3 },
      { id: "L4-V2", axis: "y", offsetX: 160, width: 18, height: 100, amp: 100, period: 3.8, phase: -Math.PI / 4 },
      { id: "L4-H3", axis: "x", offsetY: 0, width: 90, height: 16, amp: 110, period: 2.8, phase: Math.PI / 2 },
      { id: "L4-V3", axis: "y", offsetX: 0, width: 16, height: 90, amp: 90, period: 3.0, phase: Math.PI },
    ],
    obstacles: [
      { offsetX: -240, offsetY: -150, width: 60, height: 30 },
      { offsetX: -240, offsetY: -150, width: 30, height: 80 },
      { offsetX: 180, offsetY: -150, width: 60, height: 30 },
      { offsetX: 210, offsetY: -150, width: 30, height: 80 },
      { offsetX: -240, offsetY: 120, width: 60, height: 30 },
      { offsetX: -240, offsetY: 70, width: 30, height: 80 },
      { offsetX: 180, offsetY: 120, width: 60, height: 30 },
      { offsetX: 210, offsetY: 70, width: 30, height: 80 },
      { offsetX: -15, offsetY: -15, width: 30, height: 30 },
    ],
    lasers: [
      { id: "L4-LASER-V", axis: "x", offsetY: 0, beamThickness: 7, length: 380, from: -200, to: 200, chargeTime: 0.9, activeTime: 0.8, restTime: 1.0, phaseOffset: 0.0, color: "red" },
      { id: "L4-LASER-H", axis: "y", offsetX: 0, beamThickness: 7, length: 540, from: -180, to: 180, chargeTime: 0.9, activeTime: 0.8, restTime: 1.0, phaseOffset: 2.0, color: "red" },
    ],
    floorHazards: [
      { offsetX: -120, offsetY: 30, radius: 45, dps: 16, color: "toxic" },
      { offsetX: 120, offsetY: -30, radius: 45, dps: 16, color: "toxic" },
    ],
    safePads: [
      { offsetX: -210, offsetY: 0, radius: 32 },
      { offsetX: 210, offsetY: 0, radius: 32 },
      { offsetX: 0, offsetY: 130, radius: 30 },
    ],
    safePadRegenPerSecond: 3, safePadProtectionSeconds: 1.0,
    healthPacks: [
      { offsetX: -210, offsetY: -110, healAmount: 25, respawnSeconds: 8 },
      { offsetX: 210, offsetY: 110, healAmount: 25, respawnSeconds: 8 },
    ],
    healthPackRadius: 12, wallSpeedMultiplierPerStage: 0.12,
    enemies: { maxAlive: 6, spawnEvents: [
      { atSeconds: 5, types: ["drone", "drone"] },
      { atSeconds: 18, types: ["sentry", "hunter", "drone"] },
      { atSeconds: 30, types: ["drone", "sentry"] },
    ] },
    powerups: { health: 2, shield: 2, speed: 3, multiplier: 2, slowShrink: 2 },
  }),
  l5: Object.freeze({
    timeLimitSeconds: 60, arenaStartWidth: 720, arenaStartHeight: 480,
    minWidth: 240, minHeight: 170, orbCount: 5, orbRadius: 9, orbDriftSpeed: 34,
    pickupCollectRadiusBonus: 2,
    intro: { title: "Ultimate Arena", text: "The final gauntlet. Collapse waves, rotators, lasers, AND enemies. Become ARENA MASTER!", duration: 5.0 },
    collapseWaves: [
      { atSeconds: 12, shrinkAmount: 60, warningSeconds: 3.0, label: "COLLAPSE WAVE 1" },
      { atSeconds: 28, shrinkAmount: 80, warningSeconds: 3.0, label: "COLLAPSE WAVE 2" },
      { atSeconds: 44, shrinkAmount: 100, warningSeconds: 3.0, label: "FINAL SURGE" },
    ],
    baseShrinkRate: 3.0, escalationInterval: 999, escalationBonus: 0, maxShrinkRate: 3.0,
    walls: [
      { id: "L5-H1", axis: "x", offsetY: -100, width: 100, height: 16, amp: 160, period: 4.0, phase: 0.0 },
      { id: "L5-H2", axis: "x", offsetY: 100, width: 100, height: 16, amp: 160, period: 4.8, phase: Math.PI },
      { id: "L5-V1", axis: "y", offsetX: -180, width: 16, height: 90, amp: 120, period: 3.6, phase: Math.PI / 3 },
      { id: "L5-V2", axis: "y", offsetX: 180, width: 16, height: 90, amp: 120, period: 4.2, phase: -Math.PI / 4 },
    ],
    rotators: [
      { id: "L5-ROT1", offsetX: -130, offsetY: 0, armLength: 80, barThickness: 10, tipRadius: 8, angularSpeed: 1.4, phase: 0.0 },
      { id: "L5-ROT2", offsetX: 130, offsetY: 0, armLength: 80, barThickness: 10, tipRadius: 8, angularSpeed: -1.4, phase: Math.PI / 2 },
    ],
    lasers: [
      { id: "L5-LASER-V", axis: "x", offsetY: 0, beamThickness: 6, length: 380, from: -220, to: 220, chargeTime: 0.9, activeTime: 0.8, restTime: 1.2, phaseOffset: 0.0, color: "red" },
      { id: "L5-LASER-H", axis: "y", offsetX: 0, beamThickness: 6, length: 600, from: -200, to: 200, chargeTime: 0.9, activeTime: 0.8, restTime: 1.2, phaseOffset: Math.PI, color: "red" },
    ],
    floorHazards: [
      { offsetX: 0, offsetY: -140, radius: 42, dps: 14, color: "toxic" },
      { offsetX: 0, offsetY: 140, radius: 42, dps: 14, color: "toxic" },
    ],
    safePads: [
      { offsetX: 0, offsetY: 0, radius: 30 },
      { offsetX: 0, offsetY: -210, radius: 28 },
    ],
    safePadRegenPerSecond: 3, safePadProtectionSeconds: 1.0,
    healthPacks: [
      { offsetX: -260, offsetY: -180, healAmount: 30, respawnSeconds: 10 },
      { offsetX: 260, offsetY: 180, healAmount: 30, respawnSeconds: 10 },
    ],
    healthPackRadius: 12, rotatorSpeedMultiplier: 1.0,
    enemies: { maxAlive: 8, spawnEvents: [
      { atSeconds: 5, types: ["drone", "sentry"] },
      { atSeconds: 15, types: ["drone", "hunter", "wanderer"] },
      { atSeconds: 30, types: ["sentry", "hunter", "drone"] },
      { atSeconds: 45, types: ["drone", "drone", "hunter"] },
    ] },
    powerups: { health: 3, shield: 3, speed: 4, multiplier: 3, slowShrink: 3 },
  }),
  enemies: Object.freeze({
    spawnFadeSeconds: 0.8, minSpawnDistanceFromPlayer: 120, contactCooldown: 0.6,
    types: Object.freeze({
      drone:    { size: 22, cornerRadius: 11, speed: 110, damage: 8,  behavior: "track",        color: "purple" },
      sentry:   { size: 26, cornerRadius: 4,  speed: 70,  damage: 12, behavior: "patrol",       color: "amber" },
      hunter:   { size: 24, cornerRadius: 3,  speed: 90,  damage: 14, behavior: "predictTrack", color: "rose" },
      wanderer: { size: 20, cornerRadius: 10, speed: 60,  damage: 10, behavior: "wander",       color: "cyan" },
    }),
    patrolWaypointsPerEnemy: 3, patrolWaypointRadius: 30,
    wanderChangeInterval: 1.5, predictionTime: 0.5,
  }),
  powerups: Object.freeze({
    radius: 12, collectPadding: 4, respawnSeconds: 12, healthRespawnSeconds: 15,
    effects: Object.freeze({
      health: { healAmount: 35, duration: 0, hudLabel: "HEAL", chipId: null },
      shield: { duration: 6.0, hudLabel: "SHIELD", chipId: "chipShield" },
      speed: { multiplier: 1.5, duration: 8.0, hudLabel: "SPEED", chipId: "chipSpeed" },
      multiplier: { scoreMultiplier: 2.0, duration: 10.0, hudLabel: "×2 SCORE", chipId: "chipMultiplier" },
      slowShrink: { shrinkMultiplier: 0.25, duration: 5.0, hudLabel: "SLOW", chipId: "chipSlowShrink" },
    }),
  }),
  colors: Object.freeze({
    bgCenter: "#0f172a", bgEdge: "#060913", bgGrid: "rgba(56, 189, 248, 0.05)",
    arenaFill: "#111b30", arenaGrid: "rgba(148, 163, 184, 0.09)",
    arenaCenterMark: "rgba(56, 189, 248, 0.28)", arenaBorder: "#38bdf8",
    arenaGlow: "rgba(56, 189, 248, 0.38)", arenaBracket: "#7dd3fc",
    dangerZone: "rgba(127, 29, 29, 0.28)", dangerZoneEdge: "rgba(239, 68, 68, 0.45)",
    dangerWarning: "rgba(239, 68, 68, 0.55)",
    playerFillTop: "#60a5fa", playerFillBottom: "#2563eb", playerBorder: "#bfdbfe",
    playerCore: "#eff6ff", playerGlow: "rgba(59, 130, 246, 0.55)",
    thrusterInner: "#fde68a", thrusterOuter: "#f97316", directionPointer: "#7dd3fc",
    obstacleFill: "#1e293b", obstacleEdge: "#475569", obstacleHighlight: "#64748b",
    hazardFill: "rgba(249, 115, 22, 0.22)", hazardEdge: "rgba(249, 115, 22, 0.75)",
    orbCore: "#fef3c7", orbMid: "#fbbf24", orbEdge: "#f59e0b", orbGlow: "rgba(251, 191, 36, 0.7)",
    safeZoneRing: "rgba(125, 211, 252, 0.55)", safeZoneGlow: "rgba(125, 211, 252, 0.35)",
    safeZoneWarning: "rgba(251, 191, 36, 0.75)",
    movingWallFill: "#1e1b4b", movingWallEdge: "#818cf8",
    movingWallGlow: "rgba(129, 140, 248, 0.55)", movingWallStripe: "rgba(165, 180, 252, 0.55)",
    bonusOrbCore: "#fce7f3", bonusOrbMid: "#f472b6", bonusOrbEdge: "#db2777",
    bonusOrbGlow: "rgba(244, 114, 182, 0.75)",
    spikeFill: "#7f1d1d", spikeEdge: "#fca5a5", spikeGlow: "rgba(239, 68, 68, 0.6)", spikeTip: "#fecaca",
    laserBeamCore: "#fff1f2", laserBeamMid: "rgba(239, 68, 68, 0.9)",
    laserBeamEdge: "rgba(220, 38, 38, 0.35)", laserBeamGlow: "rgba(239, 68, 68, 0.85)",
    laserChargeColor: "rgba(251, 146, 60, 0.85)",
    laserMagentaCore: "#fdf4ff", laserMagentaMid: "rgba(217, 70, 239, 0.9)",
    laserMagentaEdge: "rgba(168, 85, 247, 0.35)", laserMagentaGlow: "rgba(217, 70, 239, 0.85)",
    floorToxicCore: "rgba(74, 222, 128, 0.55)", floorToxicMid: "rgba(34, 197, 94, 0.35)",
    floorToxicEdge: "rgba(21, 128, 61, 0.25)", floorToxicGlow: "rgba(74, 222, 128, 0.5)",
    floorMagmaCore: "rgba(251, 146, 60, 0.6)", floorMagmaMid: "rgba(239, 68, 68, 0.4)",
    floorMagmaEdge: "rgba(153, 27, 27, 0.3)", floorMagmaGlow: "rgba(251, 146, 60, 0.55)",
    safePadFill: "rgba(16, 185, 129, 0.18)", safePadRing: "rgba(110, 231, 183, 0.85)",
    safePadGlow: "rgba(16, 185, 129, 0.55)", safePadActive: "rgba(167, 243, 208, 1)",
    healthPackCore: "#dcfce7", healthPackMid: "#22c55e", healthPackEdge: "#15803d",
    healthPackGlow: "rgba(34, 197, 94, 0.75)", healthPackCross: "#ffffff",
    rotatorFill: "#4c0519", rotatorEdge: "#fb7185",
    rotatorGlow: "rgba(251, 113, 133, 0.7)", rotatorTip: "#fecdd3",
    rotatorTipGlow: "rgba(251, 113, 133, 0.9)",
    collapseWarning: "rgba(239, 68, 68, 0.85)",
    droneFill: "#6d28d9", droneEdge: "#c4b5fd", droneCore: "#ede9fe", droneGlow: "rgba(139, 92, 246, 0.75)",
    sentryFill: "#b45309", sentryEdge: "#fcd34d", sentryCore: "#fef3c7", sentryGlow: "rgba(251, 191, 36, 0.7)",
    hunterFill: "#9f1239", hunterEdge: "#fda4af", hunterCore: "#ffe4e6", hunterGlow: "rgba(251, 113, 133, 0.75)",
    wandererFill: "#0e7490", wandererEdge: "#67e8f9", wandererCore: "#cffafe", wandererGlow: "rgba(34, 211, 238, 0.7)",
    spawnTelegraph: "rgba(255, 255, 255, 0.9)", spawnTelegraphGlow: "rgba(216, 180, 254, 0.85)",
    powerShieldCore: "#e0f2fe", powerShieldMid: "#38bdf8", powerShieldEdge: "#0369a1", powerShieldGlow: "rgba(56, 189, 248, 0.85)",
    powerSpeedCore: "#fef3c7", powerSpeedMid: "#fbbf24", powerSpeedEdge: "#b45309", powerSpeedGlow: "rgba(251, 191, 36, 0.85)",
    powerMultiplierCore: "#f3e8ff", powerMultiplierMid: "#a855f7", powerMultiplierEdge: "#6b21a8", powerMultiplierGlow: "rgba(168, 85, 247, 0.85)",
    powerSlowShrinkCore: "#ffedd5", powerSlowShrinkMid: "#f97316", powerSlowShrinkEdge: "#9a3412", powerSlowShrinkGlow: "rgba(249, 115, 22, 0.85)",
    powerHealthCore: "#dcfce7", powerHealthMid: "#22c55e", powerHealthEdge: "#15803d", powerHealthGlow: "rgba(34, 197, 94, 0.85)",
  }),
});

/* ==========================================================================
   LEVELS
   ========================================================================== */

const LEVELS = Object.freeze([
  { id: 1, name: "Training", timeLimitSeconds: 60, isTutorial: true, shrinkRate: GAME_CONFIG.tutorial.baseShrinkRate, difficulty: 1, difficultyLabel: "Easy", description: "Learn the basics. No hazards, just shrinking walls and gold orbs.", icon: "🎓", accent: "#22c55e" },
  { id: 2, name: "Collapse", timeLimitSeconds: GAME_CONFIG.l2.timeLimitSeconds, isShifting: true, shrinkRate: GAME_CONFIG.l2.baseShrinkRate, difficulty: 2, difficultyLabel: "Normal", description: "Moving walls slide across the arena. Time your gaps carefully.", icon: "◈", accent: "#38bdf8" },
  { id: 3, name: "Hazard Zone", timeLimitSeconds: GAME_CONFIG.l3.timeLimitSeconds, isHazardZone: true, shrinkRate: GAME_CONFIG.l3.baseShrinkRate, difficulty: 3, difficultyLabel: "Hard", description: "Spikes, lasers, toxic floors, safe pads, AND enemies. Stay sharp.", icon: "⚠", accent: "#f59e0b" },
  { id: 4, name: "Survival", timeLimitSeconds: GAME_CONFIG.l4.timeLimitSeconds, isSurvival: true, shrinkRate: GAME_CONFIG.l4.baseShrinkRate, difficulty: 4, difficultyLabel: "Expert", description: "Compact arena with walls, hazards, enemies, and health packs.", icon: "✚", accent: "#f97316" },
  { id: 5, name: "Ultimate", timeLimitSeconds: GAME_CONFIG.l5.timeLimitSeconds, isUltimate: true, shrinkRate: GAME_CONFIG.l5.baseShrinkRate, difficulty: 5, difficultyLabel: "Master", description: "The final gauntlet. Collapse waves, rotators, lasers, and swarms.", icon: "★", accent: "#ef4444" },
]);

const MAX_LEVEL = 5;

function isTutorialLevel(id) { return id === 1; }
function isShiftingLevel(id) { return id === 2; }
function isHazardZoneLevel(id) { return id === 3; }
function isSurvivalLevel(id) { return id === 4; }
function isUltimateLevel(id) { return id === 5; }
function isMovingWallLevel(id) { return isShiftingLevel(id) || isSurvivalLevel(id) || isUltimateLevel(id); }
function isAnyHazardLevel(id) { return isHazardZoneLevel(id) || isSurvivalLevel(id) || isUltimateLevel(id); }
function levelHasEnemies(id) { return isAnyHazardLevel(id); }
function levelHasPowerups(id) { return isAnyHazardLevel(id); }
function getEnemyConfigForLevel(id) {
  if (isHazardZoneLevel(id)) return GAME_CONFIG.l3.enemies;
  if (isSurvivalLevel(id)) return GAME_CONFIG.l4.enemies;
  if (isUltimateLevel(id)) return GAME_CONFIG.l5.enemies;
  return null;
}
function getPowerupConfigForLevel(id) {
  if (isHazardZoneLevel(id)) return GAME_CONFIG.l3.powerups;
  if (isSurvivalLevel(id)) return GAME_CONFIG.l4.powerups;
  if (isUltimateLevel(id)) return GAME_CONFIG.l5.powerups;
  return null;
}
function getLevelDef(id) { return LEVELS.find((l) => l.id === id) || LEVELS[0]; }

/* ==========================================================================
   PROGRESSION STORAGE
   ========================================================================== */

const ProgressionStorage = {
  KEY: "shrinking-arena-progression-v1",
  _default() {
    const levels = {};
    for (const l of LEVELS) {
      levels[l.id] = { unlocked: l.id === 1, completed: false, bestScore: 0, bestTime: 0, completions: 0 };
    }
    return { version: 1, levels, lastPlayedLevel: 1, totalCompletions: 0 };
  },
  load() {
    try {
      const raw = window.localStorage.getItem(this.KEY);
      if (!raw) return this._default();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || !parsed.levels) return this._default();
      const merged = this._default();
      for (const l of LEVELS) {
        const src = parsed.levels[l.id];
        if (src && typeof src === "object") {
          merged.levels[l.id] = {
            unlocked: l.id === 1 ? true : !!src.unlocked,
            completed: !!src.completed,
            bestScore: Math.max(0, Number(src.bestScore) || 0),
            bestTime: Math.max(0, Number(src.bestTime) || 0),
            completions: Math.max(0, Number(src.completions) || 0),
          };
        }
      }
      merged.levels[1].unlocked = true;
      merged.lastPlayedLevel = Math.max(1, Math.min(MAX_LEVEL, Number(parsed.lastPlayedLevel) || 1));
      merged.totalCompletions = Math.max(0, Number(parsed.totalCompletions) || 0);
      for (let i = 2; i <= MAX_LEVEL; i++) {
        if (merged.levels[i].unlocked && !merged.levels[i - 1].completed) {
          merged.levels[i].unlocked = false;
        }
      }
      return merged;
    } catch (e) { return this._default(); }
  },
  save(state) {
    try {
      window.localStorage.setItem(this.KEY, JSON.stringify(state));
      return true;
    } catch (e) { return false; }
  },
  isUnlocked(levelId) {
    const s = this.load();
    return !!(s.levels[levelId] && s.levels[levelId].unlocked);
  },
  getBest(levelId) {
    const s = this.load();
    const l = s.levels[levelId];
    return l ? { score: l.bestScore, time: l.bestTime, completed: l.completed } : { score: 0, time: 0, completed: false };
  },
  recordLevelComplete(levelId, score, seconds) {
    const s = this.load();
    const l = s.levels[levelId];
    if (!l) return s;
    l.completed = true;
    l.completions = (l.completions || 0) + 1;
    if (score > l.bestScore) { l.bestScore = Math.round(score); l.bestTime = Math.round(seconds * 10) / 10; }
    const next = levelId + 1;
    if (next <= MAX_LEVEL && s.levels[next]) s.levels[next].unlocked = true;
    s.totalCompletions = (s.totalCompletions || 0) + 1;
    s.lastPlayedLevel = levelId;
    this.save(s);
    return s;
  },
  reset() { try { window.localStorage.removeItem(this.KEY); } catch (e) {} return this._default(); },
};

/* ==========================================================================
   STATE MACHINE
   ========================================================================== */

const GameStateEnum = Object.freeze({
  MENU: "MENU", PLAYING: "PLAYING", PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE", GAME_OVER: "GAME_OVER", VICTORY: "VICTORY",
  LEVEL_TRANSITION: "LEVEL_TRANSITION",
});

const GameState = {
  current: GameStateEnum.MENU,
  enter(newState, payload = null) {
    const prev = this.current;
    if (prev === newState && newState !== GameStateEnum.PLAYING) return;
    this.current = newState;
    onStateEnter(newState, payload, prev);
  },
  is(...states) { return states.includes(this.current); },
  isPlaying() { return this.current === GameStateEnum.PLAYING; },
  isPaused() { return this.current === GameStateEnum.PAUSED; },
  isGameActive() { return this.current === GameStateEnum.PLAYING || this.current === GameStateEnum.PAUSED; },
};

/* ==========================================================================
   HIGH SCORE STORAGE
   ========================================================================== */

const HighScoreStorage = {
  KEY: "shrinking-arena-highscores-v1",
  MAX_ENTRIES: 5,
  load() {
    try {
      const raw = window.localStorage.getItem(this.KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((e) => e && typeof e.score === "number" && isFinite(e.score) && e.score >= 0)
        .map((e) => ({
          score: Math.round(e.score),
          level: Math.max(1, Math.min(MAX_LEVEL, Number(e.level) || 1)),
          seconds: Math.max(0, Number(e.seconds) || 0),
          date: typeof e.date === "string" ? e.date : new Date().toISOString(),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, this.MAX_ENTRIES);
    } catch (e) { return []; }
  },
  save(entries) {
    try {
      const trimmed = entries.slice().sort((a, b) => b.score - a.score).slice(0, this.MAX_ENTRIES);
      window.localStorage.setItem(this.KEY, JSON.stringify(trimmed));
      return trimmed;
    } catch (e) { return entries; }
  },
  submit(entry) {
    const cleaned = {
      score: Math.round(Math.max(0, Number(entry.score) || 0)),
      level: Math.max(1, Math.min(MAX_LEVEL, Number(entry.level) || 1)),
      seconds: Math.max(0, Number(entry.seconds) || 0),
      date: new Date().toISOString(),
    };
    const existing = this.load();
    const prevBest = existing.length > 0 ? existing[0].score : 0;
    const isNewRecord = cleaned.score > prevBest;
    const merged = existing.concat(cleaned).sort((a, b) => b.score - a.score);
    const top = merged.slice(0, this.MAX_ENTRIES);
    const idx = top.findIndex((e) => e.date === cleaned.date && e.score === cleaned.score);
    const rank = idx >= 0 ? idx + 1 : 0;
    this.save(top);
    return { rank, entries: top, isNewRecord, isTopFive: rank > 0 };
  },
  clear() { try { window.localStorage.removeItem(this.KEY); } catch (e) {} },
};

/* ==========================================================================
   TRACKER
   ========================================================================== */

const tracker = {
  score: 0, displayScore: 0, scorePopTimer: 0,
  survivalScore: 0, pickupScore: 0, bonusScore: 0,
  elapsedSeconds: 0, levelElapsedSeconds: 0, remainingSeconds: 0, levelDuration: 0,
  currentLevel: 1, levelsCompleted: 0,
  health: GAME_CONFIG.player.maxHealth, maxHealth: GAME_CONFIG.player.maxHealth,
  shrinkProgress: 0, survival: 1, survivalLabel: "Standby", survivalTier: "safe",
  comboMultiplier: 1, streak: 0, streakTimer: 0,
  survivalPopupTimer: 0, highScores: [], bestScore: 0,
  tutorialHintIndex: 0, tutorialVisible: false,
  onSafePad: false,
  healthPacksCollected: 0,
  collapseWaveIndex: 0,
  collapseWarningActive: false,
  collapseWarningTimer: 0,
  collapseSurgeActive: false,
  collapseSurgeTimer: 0,
  enemiesSpawned: 0,
  enemiesDefeated: 0,
  enemySpawnIndex: 0,
  effects: { shield: 0, speed: 0, multiplier: 0, slowShrink: 0 },
  effectMax: { shield: 6.0, speed: 8.0, multiplier: 10.0, slowShrink: 5.0 },
  powerupsCollected: 0,
  lastCountdownSecond: -1,
  lastLevelBonus: 0, lastBreakdown: { clear: 0, health: 0, time: 0 },
  sessionStartLevel: 1,
};

function resetTrackerForLevel(levelId) {
  const level = getLevelDef(levelId);
  tracker.currentLevel = level.id;
  tracker.levelElapsedSeconds = 0;
  tracker.levelDuration = level.timeLimitSeconds;
  tracker.remainingSeconds = level.timeLimitSeconds;
  tracker.health = tracker.maxHealth;
  tracker.shrinkProgress = 0;
  tracker.survival = 1;
  tracker.survivalLabel = isTutorialLevel(level.id) ? "Training"
    : isShiftingLevel(level.id) ? "Shifting"
    : isHazardZoneLevel(level.id) ? "Hazard"
    : isSurvivalLevel(level.id) ? "Survival"
    : isUltimateLevel(level.id) ? "Ultimate" : "Standby";
  tracker.survivalTier = "safe";
  tracker.comboMultiplier = 1;
  tracker.streak = 0;
  tracker.streakTimer = 0;
  tracker.survivalPopupTimer = 0;
  tracker.tutorialHintIndex = 0;
  tracker.tutorialVisible = isTutorialLevel(level.id);
  tracker.onSafePad = false;
  tracker.healthPacksCollected = 0;
  tracker.collapseWaveIndex = 0;
  tracker.collapseWarningActive = false;
  tracker.collapseWarningTimer = 0;
  tracker.collapseSurgeActive = false;
  tracker.collapseSurgeTimer = 0;
  tracker.enemiesSpawned = 0;
  tracker.enemiesDefeated = 0;
  tracker.enemySpawnIndex = 0;
  tracker.effects.shield = 0;
  tracker.effects.speed = 0;
  tracker.effects.multiplier = 0;
  tracker.effects.slowShrink = 0;
  tracker.powerupsCollected = 0;
  tracker.lastCountdownSecond = -1;
  tracker.lastLevelBonus = 0;
  tracker.lastBreakdown = { clear: 0, health: 0, time: 0 };
}

function resetTrackerForSession(startLevel = 1) {
  tracker.score = 0;
  tracker.displayScore = 0;
  tracker.scorePopTimer = 0;
  tracker.survivalScore = 0;
  tracker.pickupScore = 0;
  tracker.bonusScore = 0;
  tracker.elapsedSeconds = 0;
  tracker.levelsCompleted = 0;
  tracker.comboMultiplier = 1;
  tracker.streak = 0;
  tracker.streakTimer = 0;
  tracker.survivalPopupTimer = 0;
  tracker.effects.shield = 0;
  tracker.effects.speed = 0;
  tracker.effects.multiplier = 0;
  tracker.effects.slowShrink = 0;
  tracker.powerupsCollected = 0;
  tracker.healthPacksCollected = 0;
  tracker.collapseWaveIndex = 0;
  tracker.collapseWarningActive = false;
  tracker.collapseWarningTimer = 0;
  tracker.collapseSurgeActive = false;
  tracker.collapseSurgeTimer = 0;
  tracker.enemiesSpawned = 0;
  tracker.enemiesDefeated = 0;
  tracker.enemySpawnIndex = 0;
  tracker.lastCountdownSecond = -1;
  tracker.sessionStartLevel = startLevel;
  tracker.highScores = HighScoreStorage.load();
  tracker.bestScore = tracker.highScores.length > 0 ? tracker.highScores[0].score : 0;
  refreshMenuHighscore();
}

function addScore(amount, category = "bonus", opts = {}) {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  let multiplied = amount;
  if (tracker.effects.multiplier > 0 && category !== "powerup") {
    multiplied = amount * GAME_CONFIG.powerups.effects.multiplier.scoreMultiplier;
  }
  const rounded = Math.round(multiplied);
  tracker.score += rounded;
  if (category === "survival") tracker.survivalScore += rounded;
  else if (category === "pickup") tracker.pickupScore += rounded;
  else tracker.bonusScore += rounded;
  if (rounded >= GAME_CONFIG.scoring.popThreshold) tracker.scorePopTimer = 0.35;
  if (opts.popup !== false) {
    const x = typeof opts.x === "number" ? opts.x : GAME_CONFIG.canvas.width / 2;
    const y = typeof opts.y === "number" ? opts.y : 80;
    let label = opts.label || "+" + rounded;
    if (tracker.effects.multiplier > 0 && category !== "powerup" && !opts.skipMultiplierLabel) label += " ×2";
    const variant = category === "survival" ? "survival" : category === "pickup" ? "combo" : "level";
    spawnScorePopup(label, x, y, variant);
  }
  return rounded;
}

function recomputeTracker() {
  if (gameState.player) tracker.health = gameState.player.health;
  const a = gameState.arena;
  if (!a) return;
  const isTut = isTutorialLevel(tracker.currentLevel);
  const isL4 = isSurvivalLevel(tracker.currentLevel);
  const isL5 = isUltimateLevel(tracker.currentLevel);
  let startW = GAME_CONFIG.arena.width;
  if (isTut) startW = GAME_CONFIG.tutorial.arenaWidth;
  else if (isL4) startW = GAME_CONFIG.l4.arenaStartWidth;
  else if (isL5) startW = GAME_CONFIG.l5.arenaStartWidth;
  let minW = GAME_CONFIG.arena.minWidth;
  if (isTut) minW = GAME_CONFIG.tutorial.minWidth;
  else if (isShiftingLevel(tracker.currentLevel)) minW = GAME_CONFIG.l2.minWidth;
  else if (isHazardZoneLevel(tracker.currentLevel)) minW = GAME_CONFIG.l3.minWidth;
  else if (isL4) minW = GAME_CONFIG.l4.minWidth;
  else if (isL5) minW = GAME_CONFIG.l5.minWidth;
  const denom = Math.max(1, startW - minW);
  tracker.shrinkProgress = Math.max(0, Math.min(1, (startW - a.width) / denom));
  tracker.survival = 1 - tracker.shrinkProgress;
  if (tracker.health <= 0) { tracker.survivalLabel = "Down"; tracker.survivalTier = "dead"; }
  else if (tracker.survival <= 0.15 || tracker.health <= 25) { tracker.survivalLabel = "Critical"; tracker.survivalTier = "critical"; }
  else if (tracker.survival <= 0.4 || tracker.health <= 60) { tracker.survivalLabel = "Warning"; tracker.survivalTier = "warning"; }
  else { tracker.survivalTier = "safe"; }
  const delta = tracker.score - tracker.displayScore;
  if (Math.abs(delta) < 1) tracker.displayScore = tracker.score;
  else tracker.displayScore += delta * 0.18 + Math.sign(delta) * Math.min(Math.abs(delta), 1);
}

/* ==========================================================================
   GAME STATE
   ========================================================================== */

const gameState = {
  isRunning: false, animationFrameId: null,
  lastTimestamp: 0, lastFrameDt: 1 / 60,
  fps: 60, fpsAccumulator: 0, fpsFrames: 0,
  canvas: null, ctx: null, statusElement: null,
  arena: null, player: null, keys: new Set(),
  obstacles: [], hazards: [], movingWalls: [],
  spikes: [], lasers: [], floorHazards: [], safePads: [],
  healthPacks: [], rotators: [],
  enemies: [], enemyIdCounter: 0, enemySpawnEvents: [],
  powerups: [], powerupIdCounter: 0,
  pickups: [], pickupIdCounter: 0,
  lastFloorHazardTick: 0, lastSpikeTick: 0, lastLaserTick: 0,
  lastHealthPackTick: 0,
  damageFlashTimer: 0, hitStopTimer: 0,
  scoreAccumulator: 0,
  fxTime: 0,
  timeScale: 1,
  pauseOverlayActive: false,
  previousStateBeforePause: null,
  transitionTimer: null,
  pendingLevelStart: null,
  // Phase 19
  dpr: 1,
  cssWidth: 900, cssHeight: 600,
  popupCount: 0,
  lastFrameTime: 0,
  perfSamples: [],
  contextLost: false,
};

/* ==========================================================================
   APP STATE
   ========================================================================== */

const appState = {
  currentScreen: "main", screenHistory: [],
  soundEnabled: true, musicEnabled: false,
  sfxVolume: 0.7, musicVolume: 0.45,
  fpsVisible: false, playerAnimation: true, shrinkWarnings: true, collisionDebug: false,
  playerSpeed: GAME_CONFIG.player.speedDefault,
  shrinkSpeed: GAME_CONFIG.shrink.default,
  reducedMotion: false,
};

/* ==========================================================================
   AUDIO ENGINE (unchanged, but guarded against double-start)
   ========================================================================== */

const AudioEngine = {
  ctx: null, masterGain: null, sfxGain: null, musicGain: null,
  initialized: false, sfxVolume: 0.7, musicVolume: 0.45,
  masterMuted: false, musicPlaying: false, musicTimer: null,
  musicStep: 0, musicBpm: 128,

  init() {
    if (this.initialized) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;
      this.sfxGain.gain.value = this.sfxVolume;
      this.musicGain.gain.value = this.musicVolume;
      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.initialized = true;
    } catch (e) {}
  },
  _ensure() {
    if (!this.initialized) this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    return true;
  },
  setSfxVolume(v) { this.sfxVolume = Math.max(0, Math.min(1, v)); if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume; },
  setMusicVolume(v) { this.musicVolume = Math.max(0, Math.min(1, v)); if (this.musicGain) this.musicGain.gain.value = this.musicVolume; },
  setMuted(m) { this.masterMuted = m; if (this.masterGain) this.masterGain.gain.value = m ? 0 : 1; },
  playSfx(name, opts = {}) {
    if (this.masterMuted) return;
    if (!this._ensure()) return;
    if (name === "click") this._tone(660, 0.06, "sine", 0.04);
    else if (name === "pickup") this._pickup(opts.streak || 0);
    else if (name === "hit") { this._noise(0.12, 0.08, 900); this._tone(140, 0.15, "sawtooth", 0.08); }
    else if (name === "shrinkAlarm") { for (let i = 0; i < 3; i++) this._tone(220, 0.1, "square", 0.05, i * 0.14); }
    else if (name === "laser") this._tone(880, 0.08, "sawtooth", 0.05);
    else if (name === "countdown") this._tone(opts.urgent ? 880 : 660, 0.08, "square", 0.07);
    else if (name === "victory") [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => this._tone(n, 0.15, "square", 0.07, i * 0.12));
    else if (name === "gameOver") [440, 392, 349.23, 293.66, 261.63].forEach((n, i) => this._tone(n, 0.25, "triangle", 0.08, i * 0.15));
    else if (name === "collapse") { this._noise(0.5, 0.1, 200); this._tone(60, 0.5, "sawtooth", 0.1); }
    else if (name === "powerup") this._tone(659.25, 0.12, "triangle", 0.06);
    else if (name === "move") this._noise(0.08, 0.05, 400);
    else if (name === "unlock") { [523.25, 659.25, 783.99].forEach((n, i) => this._tone(n, 0.14, "square", 0.07, i * 0.1)); }
    else if (name === "locked") this._tone(180, 0.12, "square", 0.06);
  },
  startMusic() {
    if (this.musicPlaying || this.masterMuted) return;
    if (!this._ensure()) return;
    this.musicPlaying = true;
    this.musicStep = 0;
    this._loop();
  },
  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer) { clearTimeout(this.musicTimer); this.musicTimer = null; }
  },
  _loop() {
    if (!this.musicPlaying || !this.ctx) return;
    const stepDur = 60 / this.musicBpm / 2;
    const melody = [440, 523.25, 659.25, 523.25, 440, 392, 440, 523.25, 587.33, 523.25, 440, 392, 349.23, 392, 440, 523.25];
    const bass = [110, 110, 130.81, 130.81, 146.83, 146.83, 130.81, 130.81];
    const now = this.ctx.currentTime;
    for (let i = 0; i < 16; i++) {
      const t = now + i * stepDur;
      this._toneAt(melody[(this.musicStep + i) % 16], t, stepDur * 0.9, "square", 0.16, this.musicGain);
      if (i % 2 === 0) this._toneAt(bass[Math.floor((this.musicStep + i) / 2) % bass.length], t, stepDur * 1.5, "sine", 0.22, this.musicGain);
    }
    this.musicStep = (this.musicStep + 16) % 64;
    const loopMs = stepDur * 16 * 1000;
    this.musicTimer = setTimeout(() => this._loop(), loopMs - 100);
  },
  _pickup(streak) {
    const base = 500 + Math.min(10, streak) * 60;
    this._tone(base, 0.06, "triangle", 0.06);
    this._tone(base * 1.5, 0.08, "triangle", 0.05, 0.05);
  },
  _tone(freq, dur, type, vol, delay = 0) {
    if (!this.ctx) return;
    this._toneAt(freq, this.ctx.currentTime + delay, dur, type, vol, this.sfxGain);
  },
  _toneAt(freq, when, dur, type, vol, dest) {
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(vol, when + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, when + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(when);
      osc.stop(when + dur + 0.02);
    } catch (e) {}
  },
  _noise(dur, vol, filterFreq) {
    if (!this.ctx) return;
    try {
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const g = this.ctx.createGain();
      g.gain.value = vol;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = filterFreq;
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start();
    } catch (e) {}
  },
};

/* ==========================================================================
   PARTICLE POOL (Phase 19: budget-aware reset safe)
   ========================================================================== */

const FX = (() => {
  const MAX = GAME_CONFIG.perf.maxParticles;
  const pool = new Array(MAX);
  let cursor = 0;
  let emitBudget = 0;
  const buckets = { behind: [], normal: [], front: [] };

  for (let i = 0; i < MAX; i++) {
    pool[i] = {
      active: false, x: 0, y: 0, vx: 0, vy: 0,
      life: 0, maxLife: 1, size: 2, endSize: 0,
      color: "#fff", drag: 0.92, gravity: 0,
      shape: "circle", glow: false, angle: 0, spin: 0, layer: "normal",
    };
  }

  function acquire() {
    for (let i = 0; i < MAX; i++) {
      const idx = (cursor + i) % MAX;
      if (!pool[idx].active) { cursor = (idx + 1) % MAX; return pool[idx]; }
    }
    const p = pool[cursor];
    cursor = (cursor + 1) % MAX;
    return p;
  }

  function emit(opts) {
    if (emitBudget <= 0) return null;
    emitBudget--;
    const p = acquire();
    p.active = true;
    p.x = opts.x; p.y = opts.y;
    p.vx = opts.vx || 0; p.vy = opts.vy || 0;
    p.life = p.maxLife = opts.life || 0.6;
    p.size = opts.size || 3;
    p.endSize = opts.endSize != null ? opts.endSize : 0;
    p.color = opts.color || "#fff";
    p.drag = opts.drag != null ? opts.drag : 0.92;
    p.gravity = opts.gravity || 0;
    p.shape = opts.shape || "circle";
    p.glow = !!opts.glow;
    p.angle = opts.angle || 0;
    p.spin = opts.spin || 0;
    p.layer = opts.layer || "normal";
    return p;
  }

  function burst(x, y, count, opts = {}) {
    const speed = opts.speed != null ? opts.speed : 120;
    const spread = opts.spread != null ? opts.spread : Math.PI * 2;
    const dir = opts.dir != null ? opts.dir : Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = dir + (Math.random() - 0.5) * spread;
      const s = speed * (0.4 + Math.random() * 0.8);
      emit({
        x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: (opts.life || 0.5) * (0.6 + Math.random() * 0.6),
        size: (opts.size || 3) * (0.6 + Math.random() * 0.8),
        color: opts.color || "#fff",
        drag: opts.drag != null ? opts.drag : 0.9,
        gravity: opts.gravity || 0,
        shape: opts.shape || "circle",
        glow: opts.glow !== false,
        angle: a, spin: (Math.random() - 0.5) * 8,
        layer: opts.layer || "normal",
      });
    }
  }

  function trail(x, y, opts = {}) {
    emit({
      x, y,
      vx: opts.vx || 0, vy: opts.vy || 0,
      life: opts.life || 0.35, size: opts.size || 3,
      color: opts.color || "rgba(125, 211, 252, 0.8)",
      drag: 0.85, shape: opts.shape || "circle",
      glow: opts.glow !== false, layer: opts.layer || "behind",
    });
  }

  function ring(x, y, opts = {}) {
    emit({
      x, y, life: opts.life || 0.5,
      size: opts.size || 10, endSize: opts.endSize != null ? opts.endSize : 40,
      color: opts.color || "rgba(125, 211, 252, 0.8)",
      shape: "ring", glow: true, layer: opts.layer || "normal",
    });
  }

  function update(dt) {
    buckets.behind.length = 0;
    buckets.normal.length = 0;
    buckets.front.length = 0;
    for (let i = 0; i < MAX; i++) {
      const p = pool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;
      buckets[p.layer].push(p);
    }
  }

  function drawLayer(ctx, name) {
    const arr = buckets[name];
    if (!arr || arr.length === 0) return;
    ctx.save();
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i];
      const t = 1 - p.life / p.maxLife;
      const size = p.size + (p.endSize - p.size) * t;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.glow ? p.color : "transparent";
      ctx.shadowBlur = p.glow ? Math.min(12, size * 2) : 0;
      if (p.shape === "circle") {
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, size), 0, Math.PI * 2); ctx.fill();
      } else if (p.shape === "square") {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
        ctx.fillRect(-size / 2, -size / 2, size, size); ctx.restore();
      } else if (p.shape === "spark") {
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle);
        ctx.fillRect(-size * 2, -size * 0.4, size * 4, size * 0.8); ctx.restore();
      } else if (p.shape === "ring") {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1, size * 0.18);
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.5, size), 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  return {
    emit, burst, trail, ring, update, drawLayer,
    beginFrame: (b) => { emitBudget = Math.min(b, GAME_CONFIG.perf.particleBudgetPerFrame); },
    reset: () => {
      for (let i = 0; i < MAX; i++) pool[i].active = false;
      cursor = 0;
      buckets.behind.length = 0;
      buckets.normal.length = 0;
      buckets.front.length = 0;
    },
  };
})();

/* ==========================================================================
   SCREEN SHAKE
   ========================================================================== */

const ScreenShake = {
  trauma: 0, maxOffset: 14, maxAngle: 0.04, biasX: 0, biasY: 0, time: 0,
  _ox: 0, _oy: 0, _angle: 0,
  add(amount, bx = 0, by = 0) {
    if (appState.reducedMotion) return;
    this.trauma = Math.min(1, this.trauma + amount);
    this.biasX = bx; this.biasY = by;
  },
  update(dt) {
    this.time += dt;
    if (this.trauma > 0) this.trauma = Math.max(0, this.trauma - dt * 1.6);
    const t2 = this.trauma * this.trauma;
    const freq = 22;
    const n1 = Math.sin(this.time * freq + 0.1) * Math.sin(this.time * freq * 0.37 + 1.7);
    const n2 = Math.sin(this.time * freq * 0.93 + 2.4) * Math.sin(this.time * freq * 0.41 + 0.3);
    this._ox = (n1 + this.biasX) * this.maxOffset * t2;
    this._oy = (n2 + this.biasY) * this.maxOffset * t2;
    this._angle = n1 * this.maxAngle * t2;
  },
  apply(ctx) {
    if (this.trauma <= 0.001) return false;
    ctx.translate(this._ox, this._oy);
    ctx.rotate(this._angle);
    return true;
  },
  reset() { this.trauma = 0; this.biasX = this.biasY = 0; this._ox = this._oy = 0; this._angle = 0; },
};

/* ==========================================================================
   ARENA ANIMATOR
   ========================================================================== */

const ArenaAnimator = {
  targetX: 0, targetY: 0, targetW: 0, targetH: 0,
  currentX: 0, currentY: 0, currentW: 0, currentH: 0,
  glowPhase: 0, dangerPulse: 0, collapseFlash: 0, warningPulse: 0,
  sync(arena, instant = false) {
    if (!arena) return;
    this.targetX = arena.x; this.targetY = arena.y;
    this.targetW = arena.width; this.targetH = arena.height;
    if (instant) {
      this.currentX = arena.x; this.currentY = arena.y;
      this.currentW = arena.width; this.currentH = arena.height;
    }
  },
  update(dt) {
    this.glowPhase += dt * 1.6;
    const ease = 1 - Math.pow(0.001, dt * 6);
    this.currentX += (this.targetX - this.currentX) * ease;
    this.currentY += (this.targetY - this.currentY) * ease;
    this.currentW += (this.targetW - this.currentW) * ease;
    this.currentH += (this.targetH - this.currentH) * ease;
    if (this.collapseFlash > 0) this.collapseFlash = Math.max(0, this.collapseFlash - dt * 2.5);
    if (this.warningPulse > 0) this.warningPulse = Math.max(0, this.warningPulse - dt * 1.4);
    const targetDanger = tracker.shrinkProgress > 0.55 ? (tracker.shrinkProgress - 0.55) / 0.45 : 0;
    this.dangerPulse += (targetDanger - this.dangerPulse) * Math.min(1, dt * 4);
  },
  pulseCollapse() { this.collapseFlash = 1; },
  pulseWarning() { this.warningPulse = 1; },
};

function collectibleVisual(id, time, baseY) {
  const phase = (id * 0.77) % (Math.PI * 2);
  const bob = Math.sin(time * 2.4 + phase) * 2.5;
  const rot = time * 1.8 + phase;
  const sparkle = (Math.sin(time * 4 + phase) + 1) * 0.5;
  return { bob, rot, sparkle, y: baseY + bob };
}

/* ==========================================================================
   CONFIRMATION DIALOG (Phase 19: cancel restore fixed)
   ========================================================================== */

const Confirm = {
  pending: null,
  isOpen: false,
  returnScreen: null,

  ask({ title, message, yesLabel = "Yes, restart", onYes = () => {}, onNo = () => {}, returnScreen = null }) {
    this.pending = { onYes, onNo };
    this.isOpen = true;
    this.returnScreen = returnScreen;
    if (dom.confirmTitle) dom.confirmTitle.textContent = title;
    if (dom.confirmMessage) dom.confirmMessage.textContent = message;
    if (dom.confirmYesLabel) dom.confirmYesLabel.textContent = yesLabel;
    showScreen("confirm");
  },

  answer(yes) {
    if (!this.pending) { showScreen("main"); return; }
    const { onYes, onNo } = this.pending;
    const returnScreen = this.returnScreen;
    this.pending = null;
    this.isOpen = false;
    this.returnScreen = null;
    if (yes) { try { onYes(); } catch (e) { console.error(e); } }
    else {
      try { onNo(); } catch (e) { console.error(e); }
      if (returnScreen) showScreen(returnScreen);
      else if (GameState.isPaused()) showPauseScreen();
      else if (GameState.is(GameStateEnum.LEVEL_COMPLETE)) showLevelCompleteScreen();
      else if (GameState.is(GameStateEnum.GAME_OVER)) showGameOverScreen();
      else showScreen("main");
    }
  },

  cancel() {
    if (this.pending) {
      const onNo = this.pending.onNo;
      const returnScreen = this.returnScreen;
      this.pending = null;
      this.isOpen = false;
      this.returnScreen = null;
      try { onNo && onNo(); } catch (e) {}
      if (returnScreen) showScreen(returnScreen);
    }
  },
};

/* ==========================================================================
   DOM
   ========================================================================== */

const dom = {
  overlay: null, screens: {}, hud: null,
  hudLevel: null, hudScore: null, hudCombo: null, hudTimer: null,
  hudHealth: null, hudFps: null, hudFpsItem: null,
  hudSurvivalFill: null, hudSurvivalPct: null, hudSurvivalStatus: null,
  hudShrinkFill: null, hudShrinkPct: null, hudArenaSize: null,
  hudStreak: null, hudStreakFill: null, hudStreakStatus: null,
  pauseBtn: null, damageFlash: null, dangerBanner: null,
  finalSurgeBanner: null,
  chipShield: null, chipShieldTimer: null, chipShieldFill: null,
  chipSpeed: null, chipSpeedTimer: null, chipSpeedFill: null,
  chipMultiplier: null, chipMultiplierTimer: null, chipMultiplierFill: null,
  chipSlowShrink: null, chipSlowShrinkTimer: null, chipSlowShrinkFill: null,
  menuHighscoreValue: null, levelGrid: null, leaderboardList: null, clearHighscoresBtn: null,
  soundToggleMain: null, soundToggleSettings: null, musicToggleSettings: null,
  fpsToggleSettings: null, speedSlider: null, speedValueLabel: null,
  sfxVolumeSlider: null, sfxVolumeLabel: null,
  musicVolumeSlider: null, musicVolumeLabel: null,
  animToggleSettings: null, shrinkSlider: null, shrinkValueLabel: null,
  warnToggleSettings: null, debugToggleSettings: null,
  gameoverReason: null, gameoverScore: null, gameoverTime: null,
  gameoverLevel: null, gameoverNewRecord: null,
  levelCompleteScore: null, levelCompleteTime: null, levelCompleteHealth: null,
  levelCompleteSubtitle: null, levelCompleteTitle: null,
  breakClear: null, breakHealth: null, breakTime: null, bonusValue: null,
  tutorialCongrats: null,
  victoryScore: null, victoryTime: null, victoryHealth: null,
  victoryLevels: null, victoryNewRecord: null,
  popupLayer: null,
  tutorialBanner: null, tutorialTitle: null, tutorialHint: null,
  transitionBanner: null, cinematicVignette: null,
  statusElement: null,
  pauseSubtitle: null, pauseScore: null, pauseTimeLeft: null, pauseHealth: null,
  confirmTitle: null, confirmMessage: null, confirmYesLabel: null,
  levelProgressSummary: null,
  levelTransitionOverlay: null,
  nextLevelBtn: null,
  // Phase 19
  debugPanel: null,
};

function cacheDom() {
  dom.overlay = document.getElementById("menuOverlay");
  dom.hud = document.getElementById("gameHud");
  dom.screens.main = document.getElementById("screen-main");
  dom.screens.levels = document.getElementById("screen-levels");
  dom.screens.leaderboard = document.getElementById("screen-leaderboard");
  dom.screens.instructions = document.getElementById("screen-instructions");
  dom.screens.settings = document.getElementById("screen-settings");
  dom.screens.pause = document.getElementById("screen-pause");
  dom.screens.levelcomplete = document.getElementById("screen-levelcomplete");
  dom.screens.gameover = document.getElementById("screen-gameover");
  dom.screens.victory = document.getElementById("screen-victory");
  dom.screens.confirm = document.getElementById("screen-confirm");

  dom.hudLevel = document.getElementById("hudLevel");
  dom.hudScore = document.getElementById("hudScore");
  dom.hudCombo = document.getElementById("hudCombo");
  dom.hudTimer = document.getElementById("hudTimer");
  dom.hudHealth = document.getElementById("hudHealth");
  dom.hudFps = document.getElementById("hudFps");
  dom.hudFpsItem = document.getElementById("hudFpsItem");
  dom.hudSurvivalFill = document.getElementById("hudSurvivalFill");
  dom.hudSurvivalPct = document.getElementById("hudSurvivalPct");
  dom.hudSurvivalStatus = document.getElementById("hudSurvivalStatus");
  dom.hudShrinkFill = document.getElementById("hudShrinkFill");
  dom.hudShrinkPct = document.getElementById("hudShrinkPct");
  dom.hudArenaSize = document.getElementById("hudArenaSize");
  dom.hudStreak = document.getElementById("hudStreak");
  dom.hudStreakFill = document.getElementById("hudStreakFill");
  dom.hudStreakStatus = document.getElementById("hudStreakStatus");
  dom.pauseBtn = document.getElementById("pauseBtn");
  dom.damageFlash = document.getElementById("damageFlash");
  dom.dangerBanner = document.getElementById("dangerBanner");
  dom.finalSurgeBanner = document.getElementById("finalSurgeBanner");
  dom.chipShield = document.getElementById("chipShield");
  dom.chipShieldTimer = document.getElementById("chipShieldTimer");
  dom.chipShieldFill = document.getElementById("chipShieldFill");
  dom.chipSpeed = document.getElementById("chipSpeed");
  dom.chipSpeedTimer = document.getElementById("chipSpeedTimer");
  dom.chipSpeedFill = document.getElementById("chipSpeedFill");
  dom.chipMultiplier = document.getElementById("chipMultiplier");
  dom.chipMultiplierTimer = document.getElementById("chipMultiplierTimer");
  dom.chipMultiplierFill = document.getElementById("chipMultiplierFill");
  dom.chipSlowShrink = document.getElementById("chipSlowShrink");
  dom.chipSlowShrinkTimer = document.getElementById("chipSlowShrinkTimer");
  dom.chipSlowShrinkFill = document.getElementById("chipSlowShrinkFill");
  dom.menuHighscoreValue = document.getElementById("menuHighscoreValue");
  dom.levelGrid = document.getElementById("levelGrid");
  dom.leaderboardList = document.getElementById("leaderboardList");
  dom.clearHighscoresBtn = document.getElementById("clearHighscoresBtn");
  dom.soundToggleMain = document.getElementById("soundToggleMain");
  dom.soundToggleSettings = document.getElementById("soundToggleSettings");
  dom.musicToggleSettings = document.getElementById("musicToggleSettings");
  dom.fpsToggleSettings = document.getElementById("fpsToggleSettings");
  dom.speedSlider = document.getElementById("speedSlider");
  dom.speedValueLabel = document.getElementById("speedValueLabel");
  dom.sfxVolumeSlider = document.getElementById("sfxVolumeSlider");
  dom.sfxVolumeLabel = document.getElementById("sfxVolumeLabel");
  dom.musicVolumeSlider = document.getElementById("musicVolumeSlider");
  dom.musicVolumeLabel = document.getElementById("musicVolumeLabel");
  dom.animToggleSettings = document.getElementById("animToggleSettings");
  dom.shrinkSlider = document.getElementById("shrinkSlider");
  dom.shrinkValueLabel = document.getElementById("shrinkValueLabel");
  dom.warnToggleSettings = document.getElementById("warnToggleSettings");
  dom.debugToggleSettings = document.getElementById("debugToggleSettings");
  dom.gameoverReason = document.getElementById("gameoverReason");
  dom.gameoverScore = document.getElementById("gameoverScore");
  dom.gameoverTime = document.getElementById("gameoverTime");
  dom.gameoverLevel = document.getElementById("gameoverLevel");
  dom.gameoverNewRecord = document.getElementById("gameoverNewRecord");
  dom.levelCompleteScore = document.getElementById("levelCompleteScore");
  dom.levelCompleteTime = document.getElementById("levelCompleteTime");
  dom.levelCompleteHealth = document.getElementById("levelCompleteHealth");
  dom.levelCompleteSubtitle = document.getElementById("levelCompleteSubtitle");
  dom.levelCompleteTitle = document.getElementById("levelCompleteTitle");
  dom.breakClear = document.getElementById("breakClear");
  dom.breakHealth = document.getElementById("breakHealth");
  dom.breakTime = document.getElementById("breakTime");
  dom.bonusValue = document.getElementById("bonusValue");
  dom.tutorialCongrats = document.getElementById("tutorialCongrats");
  dom.victoryScore = document.getElementById("victoryScore");
  dom.victoryTime = document.getElementById("victoryTime");
  dom.victoryHealth = document.getElementById("victoryHealth");
  dom.victoryLevels = document.getElementById("victoryLevels");
  dom.victoryNewRecord = document.getElementById("victoryNewRecord");
  dom.tutorialBanner = document.getElementById("tutorialBanner");
  dom.tutorialTitle = document.getElementById("tutorialTitle");
  dom.tutorialHint = document.getElementById("tutorialHint");
  dom.statusElement = document.getElementById("gameStatus");
  dom.pauseSubtitle = document.getElementById("pauseSubtitle");
  dom.pauseScore = document.getElementById("pauseScore");
  dom.pauseTimeLeft = document.getElementById("pauseTimeLeft");
  dom.pauseHealth = document.getElementById("pauseHealth");
  dom.confirmTitle = document.getElementById("confirmTitle");
  dom.confirmMessage = document.getElementById("confirmMessage");
  dom.confirmYesLabel = document.getElementById("confirmYesLabel");
  dom.nextLevelBtn = document.querySelector('#screen-levelcomplete [data-action="nextlevel"]');
  dom.debugPanel = document.getElementById("debugPanel");

  let popupLayer = document.getElementById("scorePopupLayer");
  if (!popupLayer) {
    popupLayer = document.createElement("div");
    popupLayer.id = "scorePopupLayer";
    popupLayer.className = "score-popup-layer";
    const frame = document.querySelector(".canvas-frame");
    if (frame) frame.appendChild(popupLayer);
  }
  dom.popupLayer = popupLayer;

  let banner = document.getElementById("levelTransitionBanner");
  if (!banner) {
    banner = document.createElement("div");
    banner.id = "levelTransitionBanner";
    banner.className = "level-transition-banner";
    banner.innerHTML = '<div class="level-transition-banner__inner">' +
      '<div class="level-transition-banner__label">LEVEL 1</div>' +
      '<div class="level-transition-banner__title">TRAINING</div>' +
      '<div class="level-transition-banner__sub">Survive the collapse!</div>' +
      '</div>';
    const frame = document.querySelector(".canvas-frame");
    if (frame) frame.appendChild(banner);
  }
  dom.transitionBanner = banner;

  let vignette = document.getElementById("cinematicVignette");
  if (!vignette) {
    vignette = document.createElement("div");
    vignette.id = "cinematicVignette";
    vignette.className = "cinematic-vignette";
    const frame = document.querySelector(".canvas-frame");
    if (frame) frame.appendChild(vignette);
  }
  dom.cinematicVignette = vignette;

  let transOverlay = document.getElementById("levelTransitionOverlay");
  if (!transOverlay) {
    transOverlay = document.createElement("div");
    transOverlay.id = "levelTransitionOverlay";
    transOverlay.className = "level-transition-overlay";
    transOverlay.innerHTML =
      '<div class="level-transition-card">' +
      '  <div class="lt-badge" id="ltBadge">LEVEL 1</div>' +
      '  <div class="lt-icon" id="ltIcon">🎓</div>' +
      '  <div class="lt-title" id="ltTitle">TRAINING</div>' +
      '  <div class="lt-desc" id="ltDesc">Learn the basics.</div>' +
      '  <div class="lt-meta">' +
      '    <div class="lt-meta-item"><span class="lt-meta-label">DIFFICULTY</span><span class="lt-meta-value" id="ltDifficulty">Easy</span></div>' +
      '    <div class="lt-meta-item"><span class="lt-meta-label">TIME LIMIT</span><span class="lt-meta-value" id="ltTime">60s</span></div>' +
      '    <div class="lt-meta-item"><span class="lt-meta-label">BEST SCORE</span><span class="lt-meta-value" id="ltBest">0</span></div>' +
      '  </div>' +
      '  <div class="lt-progress"><div class="lt-progress-fill" id="ltProgressFill"></div></div>' +
      '  <div class="lt-hint">Get ready...</div>' +
      '</div>';
    const frame = document.querySelector(".canvas-frame");
    if (frame) frame.appendChild(transOverlay);
  }
  dom.levelTransitionOverlay = transOverlay;
}

/* ==========================================================================
   HELPERS
   ========================================================================== */

function traceRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawGridLines(ctx, bounds, spacing, strokeStyle) {
  ctx.save();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = bounds.x + spacing; gx < bounds.x + bounds.width; gx += spacing) {
    const lx = Math.floor(gx) + 0.5;
    ctx.moveTo(lx, bounds.y);
    ctx.lineTo(lx, bounds.y + bounds.height);
  }
  for (let gy = bounds.y + spacing; gy < bounds.y + bounds.height; gy += spacing) {
    const ly = Math.floor(gy) + 0.5;
    ctx.moveTo(bounds.x, ly);
    ctx.lineTo(bounds.x + bounds.width, ly);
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
  for (const c of corners) {
    ctx.moveTo(c.cx, c.cy + c.dy * legLength);
    ctx.lineTo(c.cx, c.cy);
    ctx.lineTo(c.cx + c.dx * legLength, c.cy);
  }
  ctx.stroke();
  ctx.restore();
}

function aabbOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x &&
         a.y < b.y + b.height && a.y + a.height > b.y;
}

function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function rectOverlapsAny(rect, list) {
  for (const o of list) if (aabbOverlap(rect, o)) return true;
  return false;
}

/* ==========================================================================
   CANVAS + ARENA + PLAYER SETUP (Phase 19: DPR-aware, resize-safe)
   ========================================================================== */

function setupCanvas() {
  const canvas = document.getElementById("gameCanvas");
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Missing #gameCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("No 2D context");
  gameState.canvas = canvas;
  gameState.ctx = ctx;

  // DPR-aware backing store: logical 900×600 in CSS, physical dpr× that for crispness
  resizeCanvasForDPR();
  window.addEventListener("resize", () => {
    // debounce to avoid layout thrash
    if (gameState._resizeRaf) cancelAnimationFrame(gameState._resizeRaf);
    gameState._resizeRaf = requestAnimationFrame(() => {
      resizeCanvasForDPR();
      render();
    });
  });

  // Handle context loss gracefully
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gameState.contextLost = true; }, false);
  canvas.addEventListener("webglcontextrestored", () => { gameState.contextLost = false; }, false);
}

function resizeCanvasForDPR() {
  const canvas = gameState.canvas;
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(1, rect.width || GAME_CONFIG.canvas.width);
  const cssH = Math.max(1, rect.height || GAME_CONFIG.canvas.height);
  const dpr = Math.min(GAME_CONFIG.render.maxDPR, window.devicePixelRatio || 1);
  gameState.dpr = dpr;
  gameState.cssWidth = cssW;
  gameState.cssHeight = cssH;
  // Physical pixel size
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  // Scale all draw calls so 1 unit = 1 logical px (900×600)
  const ctx = gameState.ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(canvas.width / GAME_CONFIG.canvas.width, canvas.height / GAME_CONFIG.canvas.height);
  ctx.imageSmoothingEnabled = true;
}

function createArenaState(levelId) {
  let width = GAME_CONFIG.arena.width;
  let height = GAME_CONFIG.arena.height;
  if (isTutorialLevel(levelId)) { width = GAME_CONFIG.tutorial.arenaWidth; height = GAME_CONFIG.tutorial.arenaHeight; }
  else if (isSurvivalLevel(levelId)) { width = GAME_CONFIG.l4.arenaStartWidth; height = GAME_CONFIG.l4.arenaStartHeight; }
  else if (isUltimateLevel(levelId)) { width = GAME_CONFIG.l5.arenaStartWidth; height = GAME_CONFIG.l5.arenaStartHeight; }
  const cx = GAME_CONFIG.canvas.width / 2;
  const cy = GAME_CONFIG.canvas.height / 2;
  return {
    x: cx - width / 2, y: cy - height / 2, width, height,
    centerX: cx, centerY: cy,
    cornerRadius: GAME_CONFIG.arena.cornerRadius,
    borderWidth: GAME_CONFIG.arena.borderWidth,
    gridSize: GAME_CONFIG.arena.gridSize,
    baseWidth: width, baseHeight: height,
  };
}

function createPlayerState(arena) {
  const { size, cornerRadius, maxHealth } = GAME_CONFIG.player;
  return {
    width: size, height: size,
    x: arena.centerX - size / 2, y: arena.centerY - size / 2,
    centerX: arena.centerX, centerY: arena.centerY, cornerRadius,
    vx: 0, vy: 0, angle: -Math.PI / 2, targetAngle: -Math.PI / 2,
    isMoving: false, facing: { x: 0, y: -1 },
    health: maxHealth, maxHealth, invulnTimer: 0, hurtFlash: 0,
  };
}

/* ==========================================================================
   WORLD BUILDERS (identical to Phase 18)
   ========================================================================== */

function buildObstaclesForLevel(levelId, arena) {
  const obstacles = [];
  const hazards = [];
  const cx = arena.centerX;
  const cy = arena.centerY;
  const mk = (x, y, w, h) => ({ x, y, width: w, height: h, right: x + w, bottom: y + h });

  if (isTutorialLevel(levelId)) {
    obstacles.push(mk(cx - 260, cy - 130, 70, 26));
    obstacles.push(mk(cx + 190, cy + 105, 70, 26));
  } else if (isShiftingLevel(levelId)) {
    obstacles.push(mk(cx - 300, cy - 200, 90, 28));
    obstacles.push(mk(cx + 210, cy - 200, 90, 28));
    obstacles.push(mk(cx - 300, cy + 172, 90, 28));
    obstacles.push(mk(cx + 210, cy + 172, 90, 28));
    hazards.push(mk(cx - 40, cy - 30, 80, 60));
    hazards.push(mk(cx - 200, cy + 90, 80, 30));
  } else if (isHazardZoneLevel(levelId)) {
    obstacles.push(mk(cx - 320, cy - 40, 40, 80));
    obstacles.push(mk(cx + 280, cy - 40, 40, 80));
  } else if (isSurvivalLevel(levelId)) {
    for (const d of GAME_CONFIG.l4.obstacles) {
      obstacles.push(mk(cx + d.offsetX - d.width / 2, cy + d.offsetY - d.height / 2, d.width, d.height));
    }
  } else if (isUltimateLevel(levelId)) {
    obstacles.push(mk(cx - 340, cy - 220, 40, 40));
    obstacles.push(mk(cx + 300, cy - 220, 40, 40));
    obstacles.push(mk(cx - 340, cy + 180, 40, 40));
    obstacles.push(mk(cx + 300, cy + 180, 40, 40));
  }

  gameState.obstacles = obstacles;
  gameState.hazards = hazards;
}

function buildMovingWallsForLevel(levelId, arena) {
  gameState.movingWalls = [];
  if (!isMovingWallLevel(levelId)) return;
  const walls = isUltimateLevel(levelId) ? GAME_CONFIG.l5.walls
    : isSurvivalLevel(levelId) ? GAME_CONFIG.l4.walls
    : GAME_CONFIG.l2.walls;
  for (const def of walls) {
    const halfW = def.width / 2, halfH = def.height / 2;
    let x, y;
    if (def.axis === "x") {
      const off = Math.sin(def.phase) * def.amp;
      x = arena.centerX + off - halfW;
      y = arena.centerY + def.offsetY - halfH;
    } else {
      const off = Math.sin(def.phase) * def.amp;
      y = arena.centerY + off - halfH;
      x = arena.centerX + def.offsetX - halfW;
    }
    gameState.movingWalls.push({
      axis: def.axis, offsetX: def.offsetX ?? 0, offsetY: def.offsetY ?? 0,
      amp: def.amp, period: def.period, phase: def.phase,
      width: def.width, height: def.height,
      x, y, right: x + def.width, bottom: y + def.height,
    });
  }
}

function buildRotatorsForLevel(levelId, arena) {
  gameState.rotators = [];
  if (!isUltimateLevel(levelId)) return;
  for (const def of GAME_CONFIG.l5.rotators) {
    gameState.rotators.push({
      offsetX: def.offsetX, offsetY: def.offsetY,
      centerX: arena.centerX + def.offsetX, centerY: arena.centerY + def.offsetY,
      armLength: def.armLength, barThickness: def.barThickness, tipRadius: def.tipRadius,
      angularSpeed: def.angularSpeed, angle: def.phase,
    });
  }
}

function buildHazardZoneForLevel(levelId, arena) {
  gameState.spikes = [];
  gameState.lasers = [];
  gameState.floorHazards = [];
  gameState.safePads = [];
  gameState.healthPacks = [];
  gameState.lastFloorHazardTick = 0;
  gameState.lastSpikeTick = 0;
  gameState.lastLaserTick = 0;
  gameState.lastHealthPackTick = 0;
  if (!isAnyHazardLevel(levelId)) return;
  const cfg = isUltimateLevel(levelId) ? GAME_CONFIG.l5
    : isSurvivalLevel(levelId) ? GAME_CONFIG.l4
    : GAME_CONFIG.l3;
  const cx = arena.centerX, cy = arena.centerY;

  if (cfg.spikes) for (const d of cfg.spikes) {
    const x = cx + d.offsetX - d.width / 2;
    const y = cy + d.offsetY - d.height / 2;
    gameState.spikes.push({ x, y, width: d.width, height: d.height, right: x + d.width, bottom: y + d.height });
  }

  if (cfg.lasers) for (const d of cfg.lasers) {
    const half = d.beamThickness / 2;
    let x, y, w, h;
    if (d.axis === "x") { x = cx + d.from - half; y = cy + d.offsetY - d.length / 2; w = d.beamThickness; h = d.length; }
    else { x = cx + d.offsetX - d.length / 2; y = cy + d.from - half; w = d.length; h = d.beamThickness; }
    gameState.lasers.push({
      axis: d.axis, beamThickness: d.beamThickness,
      chargeTime: d.chargeTime, activeTime: d.activeTime, restTime: d.restTime,
      phaseOffset: d.phaseOffset, color: d.color || "red",
      cycleTime: d.chargeTime + d.activeTime + d.restTime,
      x, y, width: w, height: h, right: x + w, bottom: y + h,
    });
  }

  if (cfg.floorHazards) for (const d of cfg.floorHazards) {
    gameState.floorHazards.push({ x: cx + d.offsetX, y: cy + d.offsetY, radius: d.radius, dps: d.dps, color: d.color, phase: Math.random() * Math.PI * 2 });
  }

  if (cfg.safePads) for (const d of cfg.safePads) {
    gameState.safePads.push({ x: cx + d.offsetX, y: cy + d.offsetY, radius: d.radius, active: false, pulse: Math.random() * Math.PI * 2 });
  }

  if (cfg.healthPacks) for (const d of cfg.healthPacks) {
    gameState.healthPacks.push({
      x: cx + d.offsetX, y: cy + d.offsetY,
      healAmount: d.healAmount, respawnSeconds: d.respawnSeconds,
      radius: cfg.healthPackRadius, active: true, respawnTimer: 0,
    });
  }
}

function buildPowerupsForLevel(levelId, arena) {
  gameState.powerups = [];
  gameState.powerupIdCounter = 0;
  if (!levelHasPowerups(levelId)) return;
  const cfg = getPowerupConfigForLevel(levelId);
  if (!cfg) return;
  for (const type of ["health", "shield", "speed", "multiplier", "slowShrink"]) {
    const count = cfg[type] || 0;
    for (let i = 0; i < count; i++) {
      const pos = findFairPowerupPosition(arena);
      if (pos) spawnPowerupAt(type, pos.x, pos.y);
    }
  }
}

function findFairPowerupPosition(arena) {
  const r = GAME_CONFIG.powerups.radius;
  const pad = 40;
  const p = gameState.player;
  for (let a = 0; a < 60; a++) {
    const x = arena.x + pad + r + Math.random() * Math.max(1, arena.width - (pad + r) * 2);
    const y = arena.y + pad + r + Math.random() * Math.max(1, arena.height - (pad + r) * 2);
    const rect = { x: x - r, y: y - r, width: r * 2, height: r * 2 };
    if (p && Math.hypot(x - p.centerX, y - p.centerY) < 60) continue;
    if (rectOverlapsAny(rect, gameState.obstacles)) continue;
    if (rectOverlapsAny(rect, gameState.movingWalls)) continue;
    if (rectOverlapsAny(rect, gameState.spikes)) continue;
    let bad = false;
    for (const fh of gameState.floorHazards) if (Math.hypot(x - fh.x, y - fh.y) <= fh.radius + r + 8) { bad = true; break; }
    if (bad) continue;
    return { x, y };
  }
  return null;
}

function spawnPowerupAt(type, x, y) {
  gameState.powerupIdCounter++;
  gameState.powerups.push({
    id: gameState.powerupIdCounter, type, x, y,
    radius: GAME_CONFIG.powerups.radius,
    active: true, respawnTimer: 0, spawnAnim: 0,
  });
}

function buildEnemySpawnEventsForLevel(levelId) {
  gameState.enemies = [];
  gameState.enemySpawnEvents = [];
  gameState.enemySpawnIndex = 0;
  if (!levelHasEnemies(levelId)) return;
  const cfg = getEnemyConfigForLevel(levelId);
  if (!cfg) return;
  const schedule = [];
  for (const ev of cfg.spawnEvents) for (const type of ev.types) schedule.push({ atSeconds: ev.atSeconds, type });
  schedule.sort((a, b) => a.atSeconds - b.atSeconds);
  gameState.enemySpawnEvents = schedule;
}

function buildPickupsForLevel(levelId, arena) {
  gameState.pickups = [];
  gameState.pickupIdCounter = 0;
  const count = isTutorialLevel(levelId) ? GAME_CONFIG.tutorial.orbCount
    : isShiftingLevel(levelId) ? GAME_CONFIG.l2.orbCount
    : isHazardZoneLevel(levelId) ? GAME_CONFIG.l3.orbCount
    : isSurvivalLevel(levelId) ? GAME_CONFIG.l4.orbCount
    : GAME_CONFIG.l5.orbCount;
  const radius = isTutorialLevel(levelId) ? GAME_CONFIG.tutorial.orbRadius
    : isShiftingLevel(levelId) ? GAME_CONFIG.l2.orbRadius
    : isHazardZoneLevel(levelId) ? GAME_CONFIG.l3.orbRadius
    : isSurvivalLevel(levelId) ? GAME_CONFIG.l4.orbRadius
    : GAME_CONFIG.l5.orbRadius;
  const pad = 50;
  for (let i = 0; i < count; i++) {
    gameState.pickupIdCounter++;
    const x = arena.x + pad + Math.random() * Math.max(1, arena.width - pad * 2);
    const y = arena.y + pad + Math.random() * Math.max(1, arena.height - pad * 2);
    gameState.pickups.push({ id: gameState.pickupIdCounter, x, y, radius, driftAngle: Math.random() * Math.PI * 2 });
  }
}

/* ==========================================================================
   POWER-UP LOGIC
   ========================================================================== */

function updatePowerups(dt) {
  if (!levelHasPowerups(tracker.currentLevel)) return;
  const p = gameState.player;
  if (!p) return;
  const collectR = p.width / 2 + GAME_CONFIG.powerups.collectPadding;
  for (let i = gameState.powerups.length - 1; i >= 0; i--) {
    const pu = gameState.powerups[i];
    if (!pu.active) {
      pu.respawnTimer -= dt;
      if (pu.respawnTimer <= 0) {
        const pos = findFairPowerupPosition(gameState.arena);
        gameState.powerups.splice(i, 1);
        if (pos) spawnPowerupAt(pu.type, pos.x, pos.y);
      }
      continue;
    }
    if (pu.spawnAnim < 1) pu.spawnAnim = Math.min(1, pu.spawnAnim + dt * 4);
    if (Math.hypot(p.centerX - pu.x, p.centerY - pu.y) <= collectR + pu.radius) {
      applyPowerupEffect(pu.type);
      pu.active = false;
      const def = GAME_CONFIG.powerups.effects[pu.type];
      pu.respawnTimer = pu.type === "health" ? GAME_CONFIG.powerups.healthRespawnSeconds : GAME_CONFIG.powerups.respawnSeconds;
      tracker.powerupsCollected++;
      addScore(GAME_CONFIG.scoring.powerupPoints, "powerup", {
        x: pu.x, y: pu.y, label: def.hudLabel + " +" + GAME_CONFIG.scoring.powerupPoints, skipMultiplierLabel: true,
      });
      spawnPowerupPopup(pu.type, pu.x, pu.y);
      playPowerupSound(pu.type);
      FX.burst(pu.x, pu.y, 14, { color: "#fff", speed: 160, size: 3, life: 0.6, glow: true });
      FX.ring(pu.x, pu.y, { size: 12, endSize: 48, life: 0.5, color: "rgba(255,255,255,0.7)" });
      ScreenShake.add(0.15);
    }
  }
}

function applyPowerupEffect(type) {
  const cfg = GAME_CONFIG.powerups.effects[type];
  if (!cfg) return;
  const p = gameState.player;
  if (!p) return;
  if (type === "health") {
    const before = p.health;
    p.health = Math.min(p.maxHealth, p.health + cfg.healAmount);
    tracker.health = p.health;
    const healed = Math.round(p.health - before);
    if (healed > 0) spawnScorePopup("+" + healed + " HP", p.centerX, p.centerY - 20, "health");
  } else if (type === "shield") tracker.effects.shield = Math.max(tracker.effects.shield, cfg.duration);
  else if (type === "speed") tracker.effects.speed = Math.max(tracker.effects.speed, cfg.duration);
  else if (type === "multiplier") tracker.effects.multiplier = Math.max(tracker.effects.multiplier, cfg.duration);
  else if (type === "slowShrink") tracker.effects.slowShrink = Math.max(tracker.effects.slowShrink, cfg.duration);
}

function updatePowerupTimers(dt) {
  for (const k of Object.keys(tracker.effects)) {
    if (tracker.effects[k] > 0) tracker.effects[k] = Math.max(0, tracker.effects[k] - dt);
  }
}

function hasEffect(name) { return tracker.effects[name] > 0; }
function getEffectivePlayerSpeed() { return hasEffect("speed") ? appState.playerSpeed * GAME_CONFIG.powerups.effects.speed.multiplier : appState.playerSpeed; }

/* ==========================================================================
   ENEMY LOGIC (unchanged — collision already correct)
   ========================================================================== */

function updateEnemySpawning() {
  if (!levelHasEnemies(tracker.currentLevel)) return;
  const cfg = getEnemyConfigForLevel(tracker.currentLevel);
  if (!cfg) return;
  const schedule = gameState.enemySpawnEvents;
  const elapsed = tracker.levelElapsedSeconds;
  while (tracker.enemySpawnIndex < schedule.length && elapsed >= schedule[tracker.enemySpawnIndex].atSeconds) {
    const ev = schedule[tracker.enemySpawnIndex];
    const alive = gameState.enemies.filter((e) => e.alive).length;
    if (alive < cfg.maxAlive) spawnEnemy(ev.type);
    tracker.enemySpawnIndex++;
  }
}

function spawnEnemy(type) {
  const typeCfg = GAME_CONFIG.enemies.types[type];
  if (!typeCfg) return;
  const arena = gameState.arena;
  const p = gameState.player;
  const pad = 40;
  let x = null, y = null;
  for (let a = 0; a < 60; a++) {
    const cx = arena.x + pad + Math.random() * Math.max(1, arena.width - pad * 2 - typeCfg.size);
    const cy = arena.y + pad + Math.random() * Math.max(1, arena.height - pad * 2 - typeCfg.size);
    if (p && Math.hypot(cx - p.centerX, cy - p.centerY) < GAME_CONFIG.enemies.minSpawnDistanceFromPlayer) continue;
    const rect = { x: cx, y: cy, width: typeCfg.size, height: typeCfg.size };
    if (rectOverlapsAny(rect, gameState.obstacles)) continue;
    if (rectOverlapsAny(rect, gameState.movingWalls)) continue;
    if (rectOverlapsAny(rect, gameState.spikes)) continue;
    let overlap = false;
    for (const e of gameState.enemies) if (e.alive && aabbOverlap(rect, e)) { overlap = true; break; }
    if (overlap) continue;
    x = cx; y = cy;
    break;
  }
  if (x === null) return;
  gameState.enemyIdCounter++;
  tracker.enemiesSpawned++;
  const enemy = {
    id: gameState.enemyIdCounter, type,
    width: typeCfg.size, height: typeCfg.size,
    x, y, centerX: x + typeCfg.size / 2, centerY: y + typeCfg.size / 2,
    right: x + typeCfg.size, bottom: y + typeCfg.size,
    vx: 0, vy: 0, speed: typeCfg.speed, damage: typeCfg.damage,
    behavior: typeCfg.behavior, facing: Math.random() * Math.PI * 2,
    alive: true, spawnProgress: 0, spawnDuration: GAME_CONFIG.enemies.spawnFadeSeconds,
    contactCooldownTimer: 0,
    wanderAngle: Math.random() * Math.PI * 2, wanderTimer: 0,
    patrolWaypoints: [], patrolIndex: 0, patrolPauseTimer: 0,
    pulse: Math.random() * Math.PI * 2,
  };
  if (enemy.behavior === "patrol") {
    for (let i = 0; i < GAME_CONFIG.enemies.patrolWaypointsPerEnemy; i++) {
      enemy.patrolWaypoints.push({
        x: arena.x + 60 + Math.random() * (arena.width - 120),
        y: arena.y + 60 + Math.random() * (arena.height - 120),
      });
    }
  }
  gameState.enemies.push(enemy);
}

function updateEnemies(dt) {
  if (gameState.enemies.length === 0) return;
  const arena = gameState.arena;
  const p = gameState.player;
  const eCfg = GAME_CONFIG.enemies;
  for (let i = gameState.enemies.length - 1; i >= 0; i--) {
    const e = gameState.enemies[i];
    if (!e.alive) { gameState.enemies.splice(i, 1); continue; }
    if (e.spawnProgress < 1) {
      e.spawnProgress = Math.min(1, e.spawnProgress + dt / e.spawnDuration);
      clampEnemyInsideArena(e);
      continue;
    }
    let dvx = 0, dvy = 0;
    if (e.behavior === "track" && p) {
      const dx = p.centerX - e.centerX, dy = p.centerY - e.centerY;
      const d = Math.hypot(dx, dy) || 1;
      dvx = (dx / d) * e.speed; dvy = (dy / d) * e.speed;
      e.facing = Math.atan2(dy, dx);
    } else if (e.behavior === "predictTrack" && p) {
      const pt = eCfg.predictionTime;
      const tx = p.centerX + p.vx * pt, ty = p.centerY + p.vy * pt;
      const dx = tx - e.centerX, dy = ty - e.centerY;
      const d = Math.hypot(dx, dy) || 1;
      dvx = (dx / d) * e.speed; dvy = (dy / d) * e.speed;
      e.facing = Math.atan2(dy, dx);
    } else if (e.behavior === "patrol" && e.patrolWaypoints.length) {
      const wp = e.patrolWaypoints[e.patrolIndex];
      const dx = wp.x - e.centerX, dy = wp.y - e.centerY;
      const d = Math.hypot(dx, dy);
      if (d < 20) {
        e.patrolPauseTimer += dt;
        if (e.patrolPauseTimer >= 0.3) { e.patrolPauseTimer = 0; e.patrolIndex = (e.patrolIndex + 1) % e.patrolWaypoints.length; }
      } else { dvx = (dx / d) * e.speed; dvy = (dy / d) * e.speed; e.facing = Math.atan2(dy, dx); }
    } else if (e.behavior === "wander") {
      e.wanderTimer += dt;
      if (e.wanderTimer >= eCfg.wanderChangeInterval) { e.wanderTimer = 0; e.wanderAngle += (Math.random() - 0.5) * Math.PI * 1.5; }
      if (e.centerX < arena.x + 40) e.wanderAngle = (Math.random() - 0.5) * 0.5;
      if (e.centerX > arena.x + arena.width - 40) e.wanderAngle = Math.PI + (Math.random() - 0.5) * 0.5;
      if (e.centerY < arena.y + 40) e.wanderAngle = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      if (e.centerY > arena.y + arena.height - 40) e.wanderAngle = -Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      dvx = Math.cos(e.wanderAngle) * e.speed;
      dvy = Math.sin(e.wanderAngle) * e.speed;
      e.facing = e.wanderAngle;
    }
    const sm = Math.min(1, dt * 6);
    e.vx += (dvx - e.vx) * sm;
    e.vy += (dvy - e.vy) * sm;
    e.x += e.vx * dt; e.y += e.vy * dt;
    clampEnemyInsideArena(e);
    e.contactCooldownTimer = Math.max(0, e.contactCooldownTimer - dt);
    if (p && e.contactCooldownTimer <= 0 && p.invulnTimer <= 0 && !tracker.onSafePad && !hasEffect("shield") && aabbOverlap(p, e)) {
      if (damagePlayer(e.damage, "Hit by a " + e.type + ".")) {
        e.contactCooldownTimer = eCfg.contactCooldown;
        const ang = Math.atan2(p.centerY - e.centerY, p.centerX - e.centerX);
        p.vx = Math.cos(ang) * 300; p.vy = Math.sin(ang) * 300;
        gameState.hitStopTimer = 0.05;
        FX.burst(p.centerX, p.centerY, 8, { color: "#c4b5fd", speed: 200, size: 3, life: 0.4 });
      }
    }
    e.pulse += dt * 3;
  }
}

function clampEnemyInsideArena(e) {
  const a = gameState.arena;
  e.x = Math.max(a.x + 2, Math.min(e.x, a.x + a.width - e.width - 2));
  e.y = Math.max(a.y + 2, Math.min(e.y, a.y + a.height - e.height - 2));
  e.centerX = e.x + e.width / 2;
  e.centerY = e.y + e.height / 2;
  e.right = e.x + e.width;
  e.bottom = e.y + e.height;
}

/* ==========================================================================
   COLLAPSE / ROTATORS
   ========================================================================== */

function updateCollapseWaves(dt) {
  if (!isUltimateLevel(tracker.currentLevel)) return;
  const waves = GAME_CONFIG.l5.collapseWaves;
  if (tracker.collapseWaveIndex >= waves.length) return;
  const wave = waves[tracker.collapseWaveIndex];
  const elapsed = tracker.levelElapsedSeconds;
  if (!tracker.collapseWarningActive && !tracker.collapseSurgeActive) {
    if (elapsed >= wave.atSeconds - wave.warningSeconds) {
      tracker.collapseWarningActive = true;
      tracker.collapseWarningTimer = 0;
      showFinalSurgeBanner(wave.label + " INCOMING");
      if (appState.soundEnabled) AudioEngine.playSfx("shrinkAlarm");
      ArenaAnimator.pulseWarning();
    }
  } else if (tracker.collapseWarningActive) {
    tracker.collapseWarningTimer += dt;
    if (elapsed >= wave.atSeconds) {
      tracker.collapseWarningActive = false;
      tracker.collapseSurgeActive = true;
      tracker.collapseSurgeTimer = 0;
      const a = gameState.arena;
      const newW = Math.max(GAME_CONFIG.l5.minWidth, a.width - wave.shrinkAmount * 2);
      const newH = Math.max(GAME_CONFIG.l5.minHeight, a.height - wave.shrinkAmount * 2);
      a.width = newW; a.height = newH;
      a.x = GAME_CONFIG.canvas.width / 2 - newW / 2;
      a.y = GAME_CONFIG.canvas.height / 2 - newH / 2;
      a.centerX = a.x + newW / 2; a.centerY = a.y + newH / 2;
      const p = gameState.player;
      if (p) {
        p.x = Math.max(a.x + 2, Math.min(p.x, a.x + a.width - p.width - 2));
        p.y = Math.max(a.y + 2, Math.min(p.y, a.y + a.height - p.height - 2));
        p.centerX = p.x + p.width / 2;
        p.centerY = p.y + p.height / 2;
      }
      ArenaAnimator.sync(a);
      ArenaAnimator.pulseCollapse();
      FX.ring(a.centerX, a.centerY, { size: 60, endSize: 300, life: 1.2, color: "rgba(239,68,68,0.7)" });
      ScreenShake.add(0.6);
      if (appState.soundEnabled) AudioEngine.playSfx("collapse");
      tracker.collapseWaveIndex++;
      setTimeout(() => { tracker.collapseSurgeActive = false; }, 600);
    }
  }
}

function updateRotators(dt) {
  if (!gameState.rotators.length) return;
  const p = gameState.player;
  for (const rot of gameState.rotators) {
    rot.angle += rot.angularSpeed * dt;
    if (!p || p.invulnTimer > 0 || hasEffect("shield") || tracker.onSafePad) continue;
    const tipX = rot.centerX + Math.cos(rot.angle) * rot.armLength;
    const tipY = rot.centerY + Math.sin(rot.angle) * rot.armLength;
    const dist = pointToSegmentDistance(p.centerX, p.centerY, rot.centerX, rot.centerY, tipX, tipY);
    if (dist < rot.barThickness / 2 + p.width / 2) {
      damagePlayer(12, "Hit by a rotating bar.");
    }
  }
}

/* ==========================================================================
   LASERS / FLOOR HAZARDS / SPIKES / SAFE PADS
   ========================================================================== */

function getLaserPhase(laser, time) {
  const t = (time + laser.phaseOffset) % laser.cycleTime;
  if (t < laser.chargeTime) return { phase: "charging", t: t / laser.chargeTime };
  if (t < laser.chargeTime + laser.activeTime) return { phase: "active", t: (t - laser.chargeTime) / laser.activeTime };
  return { phase: "rest", t: (t - laser.chargeTime - laser.activeTime) / laser.restTime };
}

function updateLasers(dt) {
  if (!gameState.lasers.length) return;
  const p = gameState.player;
  if (!p) return;
  const time = tracker.levelElapsedSeconds;
  for (const laser of gameState.lasers) {
    const ph = getLaserPhase(laser, time);
    laser.currentPhase = ph;
    if (ph.phase === "active" && p.invulnTimer <= 0 && !hasEffect("shield") && !tracker.onSafePad) {
      if (aabbOverlap(p, laser)) damagePlayer(15, "Hit by a laser beam.");
    }
  }
}

function updateFloorHazards(dt) {
  if (!gameState.floorHazards.length) return;
  const p = gameState.player;
  if (!p) return;
  for (const fh of gameState.floorHazards) {
    fh.phase += dt;
    if (Math.hypot(p.centerX - fh.x, p.centerY - fh.y) <= fh.radius + p.width * 0.4) {
      if (p.invulnTimer <= 0 && !hasEffect("shield") && !tracker.onSafePad) {
        gameState.lastFloorHazardTick += dt;
        if (gameState.lastFloorHazardTick >= 0.5) {
          gameState.lastFloorHazardTick = 0;
          damagePlayer(fh.dps * 0.5, "Toxic floor damage.");
        }
      }
    }
  }
}

function updateSpikes(dt) {
  if (!gameState.spikes.length) return;
  const p = gameState.player;
  if (!p) return;
  for (const spike of gameState.spikes) {
    if (p.invulnTimer <= 0 && !hasEffect("shield") && !tracker.onSafePad && aabbOverlap(p, spike)) {
      gameState.lastSpikeTick += dt;
      if (gameState.lastSpikeTick >= 0.6) {
        gameState.lastSpikeTick = 0;
        damagePlayer(10, "Impaled by spikes.");
      }
    }
  }
}

function updateSafePads(dt) {
  if (!gameState.safePads.length) return;
  const p = gameState.player;
  if (!p) return;
  tracker.onSafePad = false;
  for (const pad of gameState.safePads) {
    pad.pulse += dt * 3;
    const inside = Math.hypot(p.centerX - pad.x, p.centerY - pad.y) <= pad.radius;
    pad.active = inside;
    if (inside) {
      tracker.onSafePad = true;
      const cfg = isUltimateLevel(tracker.currentLevel) ? GAME_CONFIG.l5
        : isSurvivalLevel(tracker.currentLevel) ? GAME_CONFIG.l4
        : GAME_CONFIG.l3;
      const regen = cfg.safePadRegenPerSecond || 0;
      if (regen > 0 && p.health < p.maxHealth) {
        p.health = Math.min(p.maxHealth, p.health + regen * dt);
        tracker.health = p.health;
      }
    }
  }
}

function updateHealthPacks(dt) {
  if (!gameState.healthPacks.length) return;
  const p = gameState.player;
  if (!p) return;
  for (const hp of gameState.healthPacks) {
    if (!hp.active) {
      hp.respawnTimer -= dt;
      if (hp.respawnTimer <= 0) hp.active = true;
      continue;
    }
    if (Math.hypot(p.centerX - hp.x, p.centerY - hp.y) <= hp.radius + p.width / 2) {
      const before = p.health;
      p.health = Math.min(p.maxHealth, p.health + hp.healAmount);
      tracker.health = p.health;
      const healed = Math.round(p.health - before);
      if (healed > 0) {
        spawnScorePopup("+" + healed + " HP", hp.x, hp.y, "health");
        addScore(GAME_CONFIG.scoring.healthPackPoints, "pickup", { x: hp.x, y: hp.y, label: "+" + GAME_CONFIG.scoring.healthPackPoints });
      }
      hp.active = false;
      hp.respawnTimer = hp.respawnSeconds;
      tracker.healthPacksCollected++;
      FX.burst(hp.x, hp.y, 12, { color: "#22c55e", speed: 140, size: 3, life: 0.5 });
      FX.ring(hp.x, hp.y, { size: 10, endSize: 40, life: 0.4, color: "rgba(34,197,94,0.8)" });
    }
  }
}

/* ==========================================================================
   MOVING WALLS / OBSTACLES / ARENA SHRINK  (Phase 19: symmetric shrink)
   ========================================================================== */

function updateMovingWalls() {
  if (!gameState.movingWalls.length) return;
  const arena = gameState.arena;
  const time = tracker.levelElapsedSeconds;
  for (const wall of gameState.movingWalls) {
    const off = Math.sin((time / wall.period) * Math.PI * 2 + wall.phase) * wall.amp;
    let x, y;
    if (wall.axis === "x") {
      x = arena.centerX + off - wall.width / 2;
      y = arena.centerY + wall.offsetY - wall.height / 2;
    } else {
      y = arena.centerY + off - wall.height / 2;
      x = arena.centerX + wall.offsetX - wall.width / 2;
    }
    wall.x = x; wall.y = y;
    wall.right = x + wall.width;
    wall.bottom = y + wall.height;
  }
}

function getShrinkRate() {
  let base = appState.shrinkSpeed;
  if (isTutorialLevel(tracker.currentLevel)) base = GAME_CONFIG.tutorial.baseShrinkRate;
  else if (isShiftingLevel(tracker.currentLevel)) base = GAME_CONFIG.l2.baseShrinkRate;
  else if (isHazardZoneLevel(tracker.currentLevel)) base = GAME_CONFIG.l3.baseShrinkRate;
  else if (isSurvivalLevel(tracker.currentLevel)) base = GAME_CONFIG.l4.baseShrinkRate;
  else if (isUltimateLevel(tracker.currentLevel)) base = GAME_CONFIG.l5.baseShrinkRate;
  if (hasEffect("slowShrink")) base *= GAME_CONFIG.powerups.effects.slowShrink.shrinkMultiplier;
  return base;
}

function shrinkArena(dt) {
  const a = gameState.arena;
  if (!a) return;
  if (isUltimateLevel(tracker.currentLevel)) return; // handled by collapse waves
  const rate = getShrinkRate();
  let minW, minH;
  if (isTutorialLevel(tracker.currentLevel)) { minW = GAME_CONFIG.tutorial.minWidth; minH = GAME_CONFIG.tutorial.minHeight; }
  else if (isShiftingLevel(tracker.currentLevel)) { minW = GAME_CONFIG.l2.minWidth; minH = GAME_CONFIG.l2.minHeight; }
  else if (isHazardZoneLevel(tracker.currentLevel)) { minW = GAME_CONFIG.l3.minWidth; minH = GAME_CONFIG.l3.minHeight; }
  else if (isSurvivalLevel(tracker.currentLevel)) { minW = GAME_CONFIG.l4.minWidth; minH = GAME_CONFIG.l4.minHeight; }
  else { minW = GAME_CONFIG.arena.minWidth; minH = GAME_CONFIG.arena.minHeight; }

  // Phase 19: shrink symmetrically from all four sides and keep center locked.
  // Clamp using per-side delta so max shrink per side doesn't exceed (current-min)/2.
  const targetDeltaX = rate * dt;
  const targetDeltaY = rate * dt;
  const maxDeltaX = Math.max(0, (a.width - minW) / 2);
  const maxDeltaY = Math.max(0, (a.height - minH) / 2);
  const dx = Math.min(targetDeltaX, maxDeltaX);
  const dy = Math.min(targetDeltaY, maxDeltaY);

  a.width -= dx * 2;
  a.height -= dy * 2;
  a.x += dx;
  a.y += dy;
  a.centerX = a.x + a.width / 2;
  a.centerY = a.y + a.height / 2;
  ArenaAnimator.sync(a);
}

function handleObstacleCollisions() {
  const p = gameState.player;
  if (!p) return;
  const solids = gameState.obstacles.concat(gameState.movingWalls);
  for (const o of solids) {
    if (!aabbOverlap(p, o)) continue;
    const pCX = p.x + p.width / 2, pCY = p.y + p.height / 2;
    const oCX = o.x + o.width / 2, oCY = o.y + o.height / 2;
    const dx = pCX - oCX, dy = pCY - oCY;
    const overlapX = (p.width + o.width) / 2 - Math.abs(dx);
    const overlapY = (p.height + o.height) / 2 - Math.abs(dy);
    if (overlapX < overlapY) {
      p.x += dx < 0 ? -overlapX : overlapX;
    } else {
      p.y += dy < 0 ? -overlapY : overlapY;
    }
    p.centerX = p.x + p.width / 2;
    p.centerY = p.y + p.height / 2;
  }
}

function clampPlayerInsideArena() {
  const p = gameState.player;
  const a = gameState.arena;
  if (!p || !a) return;
  const pad = 2;
  p.x = Math.max(a.x + pad, Math.min(p.x, a.x + a.width - p.width - pad));
  p.y = Math.max(a.y + pad, Math.min(p.y, a.y + a.height - p.height - pad));
  p.centerX = p.x + p.width / 2;
  p.centerY = p.y + p.height / 2;
}

/* ==========================================================================
   DAMAGE / HEALTH (Phase 19: sfx-deduped)
   ========================================================================== */

function damagePlayer(amount, reason) {
  const p = gameState.player;
  if (!p || p.invulnTimer > 0 || hasEffect("shield")) return false;
  p.health = Math.max(0, p.health - amount);
  tracker.health = p.health;
  p.invulnTimer = GAME_CONFIG.player.invulnSeconds;
  p.hurtFlash = 1;
  gameState.damageFlashTimer = 0.3;
  ScreenShake.add(0.35);
  if (appState.soundEnabled) AudioEngine.playSfx("hit");
  FX.burst(p.centerX, p.centerY, 10, { color: "#ef4444", speed: 180, size: 3, life: 0.4 });
  if (p.health <= 0) triggerGameOver(reason || "You were destroyed.");
  return true;
}

/* ==========================================================================
   PICKUPS
   ========================================================================== */

function updatePickups(dt) {
  const p = gameState.player;
  if (!p) return;
  const a = gameState.arena;
  const collectR = p.width / 2 + GAME_CONFIG.pickups.radius + (isTutorialLevel(tracker.currentLevel) ? 8 : 2);
  for (let i = gameState.pickups.length - 1; i >= 0; i--) {
    const orb = gameState.pickups[i];
    orb.driftAngle += (Math.random() - 0.5) * dt * 2;
    orb.x += Math.cos(orb.driftAngle) * GAME_CONFIG.pickups.driftSpeed * dt * 0.3;
    orb.y += Math.sin(orb.driftAngle) * GAME_CONFIG.pickups.driftSpeed * dt * 0.3;
    orb.x = Math.max(a.x + 30, Math.min(orb.x, a.x + a.width - 30));
    orb.y = Math.max(a.y + 30, Math.min(orb.y, a.y + a.height - 30));
    if (Math.hypot(p.centerX - orb.x, p.centerY - orb.y) <= collectR) {
      gameState.pickups.splice(i, 1);
      tracker.streak = Math.min(GAME_CONFIG.scoring.streakMax, tracker.streak + 1);
      tracker.streakTimer = GAME_CONFIG.scoring.streakWindowSeconds;
      tracker.comboMultiplier = Math.min(GAME_CONFIG.scoring.comboMaxMultiplier, 1 + (tracker.streak - 1) * GAME_CONFIG.scoring.orbComboStep);
      let pts = Math.round(GAME_CONFIG.scoring.orbBasePoints * tracker.comboMultiplier);
      const isL2 = isShiftingLevel(tracker.currentLevel);
      if (isL2 && Math.random() < 0.3) pts += GAME_CONFIG.scoring.l2BonusOrbPoints;
      addScore(pts, "pickup", { x: orb.x, y: orb.y });
      if (tracker.streak > 0 && tracker.streak % GAME_CONFIG.scoring.streakBonusEvery === 0) {
        addScore(GAME_CONFIG.scoring.streakBonusPoints, "pickup", { x: orb.x, y: orb.y - 20, label: "STREAK BONUS +" + GAME_CONFIG.scoring.streakBonusPoints });
      }
      if (appState.soundEnabled) AudioEngine.playSfx("pickup", { streak: tracker.streak });
      FX.burst(orb.x, orb.y, 10, { color: "#fbbf24", speed: 140, size: 3, life: 0.5 });
      FX.ring(orb.x, orb.y, { size: 8, endSize: 32, life: 0.4, color: "rgba(251,191,36,0.8)" });
      gameState.pickupIdCounter++;
      gameState.pickups.push({
        id: gameState.pickupIdCounter,
        x: a.x + 50 + Math.random() * (a.width - 100),
        y: a.y + 50 + Math.random() * (a.height - 100),
        radius: orb.radius, driftAngle: Math.random() * Math.PI * 2,
      });
    }
  }
}

function updateStreak(dt) {
  if (tracker.streakTimer > 0) {
    tracker.streakTimer -= dt;
    if (tracker.streakTimer <= 0) {
      tracker.streak = 0;
      tracker.comboMultiplier = 1;
    }
  }
}

/* ==========================================================================
   PLAYER UPDATE
   ========================================================================== */

function updatePlayer(dt) {
  const p = gameState.player;
  if (!p) return;
  const keys = gameState.keys;
  let ix = 0, iy = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) iy -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) iy += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) ix -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) ix += 1;
  const len = Math.hypot(ix, iy);
  if (len > 0) { ix /= len; iy /= len; }
  const speed = getEffectivePlayerSpeed();
  const targetVx = ix * speed;
  const targetVy = iy * speed;
  const accel = GAME_CONFIG.player.acceleration;
  if (ix !== 0) p.vx += (targetVx - p.vx) * Math.min(1, accel * dt / speed);
  else p.vx *= Math.pow(0.001, dt);
  if (iy !== 0) p.vy += (targetVy - p.vy) * Math.min(1, accel * dt / speed);
  else p.vy *= Math.pow(0.001, dt);
  p.isMoving = len > 0;
  if (p.isMoving) {
    p.targetAngle = Math.atan2(iy, ix);
    p.facing.x = ix; p.facing.y = iy;
  }
  let da = p.targetAngle - p.angle;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  p.angle += da * Math.min(1, GAME_CONFIG.player.rotationEase * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.centerX = p.x + p.width / 2;
  p.centerY = p.y + p.height / 2;
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  if (p.hurtFlash > 0) p.hurtFlash = Math.max(0, p.hurtFlash - dt * 4);
  handleObstacleCollisions();
  clampPlayerInsideArena();
  if (appState.playerAnimation && p.isMoving) {
    FX.trail(p.centerX - p.facing.x * 14, p.centerY - p.facing.y * 14, {
      vx: -p.facing.x * 40 + (Math.random() - 0.5) * 20,
      vy: -p.facing.y * 40 + (Math.random() - 0.5) * 20,
      size: 3, life: 0.3, color: "rgba(253,230,138,0.8)",
    });
  }
}

/* ==========================================================================
   SCORE POPUPS (Phase 19: capped + leak-free)
   ========================================================================== */

function spawnScorePopup(text, x, y, variant) {
  if (!dom.popupLayer) return;
  if (gameState.popupCount >= GAME_CONFIG.perf.maxScorePopups) return;
  const el = document.createElement("div");
  el.className = "score-popup score-popup--" + variant;
  el.textContent = text;
  el.style.left = (x / GAME_CONFIG.canvas.width * 100) + "%";
  el.style.top = (y / GAME_CONFIG.canvas.height * 100) + "%";
  dom.popupLayer.appendChild(el);
  gameState.popupCount++;
  setTimeout(() => {
    if (el.parentNode) el.parentNode.removeChild(el);
    gameState.popupCount = Math.max(0, gameState.popupCount - 1);
  }, GAME_CONFIG.scoring.popupLifetimeMs);
}

function spawnPowerupPopup(type, x, y) {
  if (!dom.popupLayer) return;
  const cfg = GAME_CONFIG.powerups.effects[type];
  if (!cfg) return;
  if (gameState.popupCount >= GAME_CONFIG.perf.maxScorePopups) return;
  const el = document.createElement("div");
  el.className = "score-popup score-popup--powerup";
  el.textContent = cfg.hudLabel;
  el.style.left = (x / GAME_CONFIG.canvas.width * 100) + "%";
  el.style.top = (y / GAME_CONFIG.canvas.height * 100) + "%";
  dom.popupLayer.appendChild(el);
  gameState.popupCount++;
  setTimeout(() => {
    if (el.parentNode) el.parentNode.removeChild(el);
    gameState.popupCount = Math.max(0, gameState.popupCount - 1);
  }, GAME_CONFIG.scoring.popupLifetimeMs);
}

function playPowerupSound(type) {
  if (!appState.soundEnabled) return;
  AudioEngine.playSfx("powerup");
}

/* ==========================================================================
   STATE TRANSITIONS (Phase 19: purge stale timers & popups)
   ========================================================================== */

function clearAllPopups() {
  if (dom.popupLayer) dom.popupLayer.innerHTML = "";
  gameState.popupCount = 0;
}

function onStateEnter(newState, payload, prevState) {
  switch (newState) {
    case GameStateEnum.MENU:
      gameState.isRunning = false;
      gameState.pauseOverlayActive = false;
      stopGameLoop();
      clearTransitionTimer();
      hideLevelTransitionOverlay();
      clearAllPopups();
      showScreen("main");
      if (dom.hud) dom.hud.classList.add("is-hidden");
      break;
    case GameStateEnum.PLAYING:
      gameState.isRunning = true;
      gameState.pauseOverlayActive = false;
      hideOverlay();
      if (dom.hud) dom.hud.classList.remove("is-hidden");
      startGameLoop();
      break;
    case GameStateEnum.PAUSED:
      gameState.pauseOverlayActive = true;
      showPauseScreen();
      break;
    case GameStateEnum.LEVEL_COMPLETE:
      gameState.isRunning = false;
      stopGameLoop();
      clearAllPopups();
      showLevelCompleteScreen();
      break;
    case GameStateEnum.GAME_OVER:
      gameState.isRunning = false;
      stopGameLoop();
      clearAllPopups();
      showGameOverScreen();
      break;
    case GameStateEnum.VICTORY:
      gameState.isRunning = false;
      stopGameLoop();
      clearAllPopups();
      showVictoryScreen();
      break;
    case GameStateEnum.LEVEL_TRANSITION:
      gameState.isRunning = false;
      stopGameLoop();
      showLevelTransitionScreen(payload);
      break;
  }
}

/* ==========================================================================
   PAUSE / RESUME
   ========================================================================== */

function pauseGame() {
  if (!GameState.isPlaying()) return;
  gameState.previousStateBeforePause = GameStateEnum.PLAYING;
  GameState.enter(GameStateEnum.PAUSED);
}

function resumeGame() {
  if (!GameState.isPaused()) return;
  GameState.enter(GameStateEnum.PLAYING);
  gameState.lastTimestamp = performance.now();
}

function showPauseScreen() {
  if (!dom.overlay) return;
  const level = getLevelDef(tracker.currentLevel);
  if (dom.pauseSubtitle) dom.pauseSubtitle.textContent = "Level " + tracker.currentLevel + " — " + level.name;
  if (dom.pauseScore) dom.pauseScore.textContent = tracker.score.toLocaleString();
  if (dom.pauseTimeLeft) dom.pauseTimeLeft.textContent = Math.max(0, tracker.remainingSeconds).toFixed(1) + "s";
  if (dom.pauseHealth) dom.pauseHealth.textContent = Math.ceil(tracker.health);
  showScreen("pause");
  if (dom.hud) dom.hud.classList.add("is-hidden");
}

/* ==========================================================================
   RESTART / NAVIGATION  (Phase 19: proper confirm returnScreen)
   ========================================================================== */

function restartLevel() {
  const fromScreen = appState.currentScreen;
  Confirm.ask({
    title: "Restart Level?",
    message: "Your progress in this level will be lost. Continue?",
    yesLabel: "Yes, restart level",
    returnScreen: fromScreen === "confirm" ? null : fromScreen,
    onYes: () => {
      Confirm.isOpen = false;
      hideOverlay();
      clearTransitionTimer();
      startLevel(tracker.currentLevel);
    },
    onNo: () => {},
  });
}

function restartGame() {
  const fromScreen = appState.currentScreen;
  Confirm.ask({
    title: "Restart Game?",
    message: "Your current run will be lost and all levels will reset. Continue?",
    yesLabel: "Yes, restart game",
    returnScreen: fromScreen === "confirm" ? null : fromScreen,
    onYes: () => {
      Confirm.isOpen = false;
      hideOverlay();
      clearTransitionTimer();
      startNewGame();
    },
    onNo: () => {},
  });
}

function returnToMainMenu() { GameState.enter(GameStateEnum.MENU); }

/* ==========================================================================
   GAME OVER / LEVEL COMPLETE / VICTORY
   ========================================================================== */

function triggerGameOver(reason) {
  if (!GameState.isPlaying()) return;
  if (appState.soundEnabled) AudioEngine.playSfx("gameOver");
  tracker.highScores = HighScoreStorage.load();
  const result = HighScoreStorage.submit({
    score: tracker.score,
    level: tracker.currentLevel,
    seconds: tracker.elapsedSeconds,
  });
  tracker.highScores = result.entries;
  tracker.bestScore = result.entries[0] ? result.entries[0].score : tracker.score;
  refreshMenuHighscore();
  gameState.lastGameOverReason = reason;
  gameState.lastGameOverResult = result;
  GameState.enter(GameStateEnum.GAME_OVER);
}

function showGameOverScreen() {
  if (dom.gameoverReason) dom.gameoverReason.textContent = gameState.lastGameOverReason || "You were caught in the danger zone.";
  if (dom.gameoverScore) dom.gameoverScore.textContent = tracker.score.toLocaleString();
  if (dom.gameoverTime) dom.gameoverTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
  if (dom.gameoverLevel) dom.gameoverLevel.textContent = tracker.currentLevel;
  if (dom.gameoverNewRecord) {
    if (gameState.lastGameOverResult && gameState.lastGameOverResult.isNewRecord) dom.gameoverNewRecord.classList.remove("is-hidden");
    else dom.gameoverNewRecord.classList.add("is-hidden");
  }
  showScreen("gameover");
  if (dom.hud) dom.hud.classList.add("is-hidden");
}

function triggerLevelComplete() {
  if (!GameState.isPlaying()) return;
  const isFinal = tracker.currentLevel === MAX_LEVEL;
  const clearBonus = isFinal ? GAME_CONFIG.scoring.ultimateClearBonus : GAME_CONFIG.scoring.levelClearBonus;
  const healthBonus = Math.round(tracker.health * GAME_CONFIG.scoring.healthBonus / 100);
  const timeBonus = Math.round(tracker.remainingSeconds * GAME_CONFIG.scoring.timeBonusPerSecond);
  const totalBonus = clearBonus + healthBonus + timeBonus;
  tracker.lastLevelBonus = totalBonus;
  tracker.lastBreakdown = { clear: clearBonus, health: healthBonus, time: timeBonus };
  addScore(totalBonus, "bonus", { x: GAME_CONFIG.canvas.width / 2, y: 100, label: "LEVEL BONUS +" + totalBonus });
  tracker.levelsCompleted++;
  if (appState.soundEnabled) AudioEngine.playSfx("victory");

  const prevState = ProgressionStorage.load();
  const wasNextLocked = tracker.currentLevel < MAX_LEVEL && !prevState.levels[tracker.currentLevel + 1].unlocked;
  ProgressionStorage.recordLevelComplete(tracker.currentLevel, tracker.score, tracker.elapsedSeconds);
  gameState.lastUnlockHappened = wasNextLocked && tracker.currentLevel < MAX_LEVEL;

  if (isFinal) {
    const victoryBonus = GAME_CONFIG.scoring.victoryBonus;
    addScore(victoryBonus, "bonus", { x: GAME_CONFIG.canvas.width / 2, y: 120, label: "VICTORY BONUS +" + victoryBonus });
    tracker.highScores = HighScoreStorage.load();
    const result = HighScoreStorage.submit({
      score: tracker.score,
      level: MAX_LEVEL,
      seconds: tracker.elapsedSeconds,
    });
    tracker.highScores = result.entries;
    tracker.bestScore = result.entries[0] ? result.entries[0].score : tracker.score;
    refreshMenuHighscore();
    gameState.lastVictoryResult = result;
    GameState.enter(GameStateEnum.VICTORY);
  } else {
    GameState.enter(GameStateEnum.LEVEL_COMPLETE);
  }
}

function showLevelCompleteScreen() {
  const level = getLevelDef(tracker.currentLevel);
  if (dom.levelCompleteTitle) dom.levelCompleteTitle.textContent = "Level " + tracker.currentLevel + " Complete!";
  if (dom.levelCompleteSubtitle) dom.levelCompleteSubtitle.textContent = "You survived " + level.name + "!";
  if (dom.levelCompleteScore) dom.levelCompleteScore.textContent = tracker.score.toLocaleString();
  if (dom.levelCompleteTime) dom.levelCompleteTime.textContent = tracker.levelElapsedSeconds.toFixed(1) + "s";
  if (dom.levelCompleteHealth) dom.levelCompleteHealth.textContent = Math.ceil(tracker.health);
  if (dom.breakClear) dom.breakClear.textContent = "+" + tracker.lastBreakdown.clear;
  if (dom.breakHealth) dom.breakHealth.textContent = "+" + tracker.lastBreakdown.health;
  if (dom.breakTime) dom.breakTime.textContent = "+" + tracker.lastBreakdown.time;
  if (dom.bonusValue) dom.bonusValue.textContent = "+" + tracker.lastLevelBonus;
  if (dom.tutorialCongrats) {
    if (isTutorialLevel(tracker.currentLevel)) dom.tutorialCongrats.classList.remove("is-hidden");
    else dom.tutorialCongrats.classList.add("is-hidden");
  }
  if (dom.nextLevelBtn) {
    if (tracker.currentLevel >= MAX_LEVEL) dom.nextLevelBtn.classList.add("is-hidden");
    else dom.nextLevelBtn.classList.remove("is-hidden");
  }
  if (gameState.lastUnlockHappened) {
    const nextLevel = getLevelDef(tracker.currentLevel + 1);
    let notice = document.getElementById("unlockNotice");
    if (!notice) {
      notice = document.createElement("div");
      notice.id = "unlockNotice";
      notice.className = "unlock-notice";
      if (dom.levelCompleteSubtitle && dom.levelCompleteSubtitle.parentNode) {
        dom.levelCompleteSubtitle.parentNode.insertBefore(notice, dom.levelCompleteSubtitle.nextSibling);
      }
    }
    notice.innerHTML = '<span class="unlock-icon">🔓</span> <strong>Level ' + nextLevel.id + ' unlocked:</strong> ' + nextLevel.name;
    notice.style.display = "";
    setTimeout(() => { if (appState.soundEnabled) AudioEngine.playSfx("unlock"); }, 250);
  } else {
    const notice = document.getElementById("unlockNotice");
    if (notice) notice.style.display = "none";
  }
  showScreen("levelcomplete");
  if (dom.hud) dom.hud.classList.add("is-hidden");
}

function showVictoryScreen() {
  if (dom.victoryScore) dom.victoryScore.textContent = tracker.score.toLocaleString();
  if (dom.victoryTime) dom.victoryTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
  if (dom.victoryHealth) dom.victoryHealth.textContent = Math.ceil(tracker.health);
  if (dom.victoryLevels) dom.victoryLevels.textContent = tracker.levelsCompleted + "/" + MAX_LEVEL;
  if (dom.victoryNewRecord) {
    if (gameState.lastVictoryResult && gameState.lastVictoryResult.isNewRecord) dom.victoryNewRecord.classList.remove("is-hidden");
    else dom.victoryNewRecord.classList.add("is-hidden");
  }
  showScreen("victory");
  if (dom.hud) dom.hud.classList.add("is-hidden");
}

/* ==========================================================================
   LEVEL TRANSITION
   ========================================================================== */

function clearTransitionTimer() {
  if (gameState.transitionTimer) {
    clearTimeout(gameState.transitionTimer);
    gameState.transitionTimer = null;
  }
}

function hideLevelTransitionOverlay() {
  if (dom.levelTransitionOverlay) dom.levelTransitionOverlay.classList.remove("is-visible");
  if (dom.overlay) dom.overlay.classList.remove("is-hidden");
}

// Phase 19 BUGFIX: missing in Phase 18 — used by collapse waves
function showFinalSurgeBanner(text) {
  if (!dom.finalSurgeBanner) return;
  const textEl = dom.finalSurgeBanner.querySelector(".final-surge-text");
  if (textEl && typeof text === "string") textEl.textContent = text;
  dom.finalSurgeBanner.classList.remove("is-hidden");
  dom.finalSurgeBanner.style.animation = "none";
  void dom.finalSurgeBanner.offsetWidth;
  dom.finalSurgeBanner.style.animation = "";
  clearTimeout(showFinalSurgeBanner._t);
  showFinalSurgeBanner._t = setTimeout(() => {
    dom.finalSurgeBanner.classList.add("is-hidden");
  }, 2200);
}

function showLevelTransitionScreen(levelId) {
  const level = getLevelDef(levelId);
  const prog = ProgressionStorage.getBest(levelId);
  clearTransitionTimer();
  hideOverlay();
  if (dom.hud) dom.hud.classList.add("is-hidden");

  if (dom.levelTransitionOverlay) {
    dom.levelTransitionOverlay.classList.add("is-visible");
    const badge = document.getElementById("ltBadge");
    const icon = document.getElementById("ltIcon");
    const title = document.getElementById("ltTitle");
    const desc = document.getElementById("ltDesc");
    const diff = document.getElementById("ltDifficulty");
    const timeEl = document.getElementById("ltTime");
    const best = document.getElementById("ltBest");
    const fill = document.getElementById("ltProgressFill");
    if (badge) badge.textContent = "LEVEL " + level.id;
    if (icon) { icon.textContent = level.icon || "◆"; icon.style.color = level.accent || "#38bdf8"; }
    if (title) title.textContent = level.name.toUpperCase();
    if (desc) desc.textContent = level.description;
    if (diff) diff.textContent = level.difficultyLabel;
    if (timeEl) timeEl.textContent = level.timeLimitSeconds + "s";
    if (best) best.textContent = prog.score > 0 ? prog.score.toLocaleString() : "—";
    if (fill) {
      fill.style.background = level.accent || "#38bdf8";
      fill.style.animation = "none";
      void fill.offsetWidth;
      fill.style.animation = "ltFill 1.6s linear forwards";
    }
  }
  if (appState.soundEnabled) AudioEngine.playSfx("click");

  gameState.transitionTimer = setTimeout(() => {
    gameState.transitionTimer = null;
    if (dom.levelTransitionOverlay) dom.levelTransitionOverlay.classList.remove("is-visible");
    startLevel(levelId);
  }, 1700);
}

/* ==========================================================================
   LEVEL START / GAME START
   ========================================================================== */

function prepareLevel(levelId) {
  resetTrackerForLevel(levelId);
  gameState.arena = createArenaState(levelId);
  gameState.player = createPlayerState(gameState.arena);
  gameState.obstacles = [];
  gameState.hazards = [];
  gameState.movingWalls = [];
  gameState.spikes = [];
  gameState.lasers = [];
  gameState.floorHazards = [];
  gameState.safePads = [];
  gameState.healthPacks = [];
  gameState.rotators = [];
  gameState.enemies = [];
  gameState.powerups = [];
  gameState.pickups = [];
  gameState.enemySpawnEvents = [];
  gameState.enemySpawnIndex = 0;
  gameState.lastFloorHazardTick = 0;
  gameState.lastSpikeTick = 0;
  gameState.lastLaserTick = 0;
  gameState.lastHealthPackTick = 0;
  gameState.damageFlashTimer = 0;
  gameState.hitStopTimer = 0;
  gameState.scoreAccumulator = 0;
  gameState.timeScale = 1;
  FX.reset();
  ScreenShake.reset();
  clearAllPopups();
  ArenaAnimator.sync(gameState.arena, true);
  buildObstaclesForLevel(levelId, gameState.arena);
  buildMovingWallsForLevel(levelId, gameState.arena);
  buildRotatorsForLevel(levelId, gameState.arena);
  buildHazardZoneForLevel(levelId, gameState.arena);
  buildPowerupsForLevel(levelId, gameState.arena);
  buildEnemySpawnEventsForLevel(levelId);
  buildPickupsForLevel(levelId, gameState.arena);
  gameState.keys.clear();
}

function startLevel(levelId) {
  const level = getLevelDef(levelId);
  if (!level) return;
  if (!ProgressionStorage.isUnlocked(levelId)) {
    if (appState.soundEnabled) AudioEngine.playSfx("locked");
    showScreen("levels");
    buildLevelGrid();
    return;
  }
  clearTransitionTimer();
  hideLevelTransitionOverlay();
  prepareLevel(levelId);
  GameState.enter(GameStateEnum.PLAYING);
}

function startLevelWithTransition(levelId) {
  const level = getLevelDef(levelId);
  if (!level) return;
  if (!ProgressionStorage.isUnlocked(levelId)) {
    if (appState.soundEnabled) AudioEngine.playSfx("locked");
    showScreen("levels");
    buildLevelGrid();
    return;
  }
  GameState.enter(GameStateEnum.LEVEL_TRANSITION, levelId);
}

function startNewGame() {
  resetTrackerForSession(1);
  tracker.levelsCompleted = 0;
  tracker.currentLevel = 1;
  startLevelWithTransition(1);
}

function continueToNextLevel() {
  const next = Math.min(MAX_LEVEL, tracker.currentLevel + 1);
  if (next === tracker.currentLevel) return;
  if (!ProgressionStorage.isUnlocked(next)) return;
  startLevelWithTransition(next);
}

/* ==========================================================================
   GAME LOOP (Phase 19: stable FPS, perf samples, paused-safe)
   ========================================================================== */

function startGameLoop() {
  if (gameState.animationFrameId !== null) return;
  gameState.lastTimestamp = performance.now();
  gameState.fpsAccumulator = 0;
  gameState.fpsFrames = 0;
  const loop = (timestamp) => {
    gameState.animationFrameId = requestAnimationFrame(loop);
    if (!gameState.isRunning) return;
    const rawDt = Math.min(0.05, (timestamp - gameState.lastTimestamp) / 1000);
    gameState.lastTimestamp = timestamp;
    gameState.lastFrameDt = rawDt;
    gameState.fpsAccumulator += rawDt;
    gameState.fpsFrames++;
    if (gameState.fpsAccumulator >= GAME_CONFIG.render.fpsSampleWindow) {
      gameState.fps = Math.round(gameState.fpsFrames / gameState.fpsAccumulator);
      gameState.fpsAccumulator = 0;
      gameState.fpsFrames = 0;
    }
    let dt = rawDt * gameState.timeScale;
    if (gameState.hitStopTimer > 0) {
      gameState.hitStopTimer -= rawDt;
      dt = 0;
    }
    update(dt, rawDt);
    if (!gameState.contextLost) render();
    updateHud();
  };
  gameState.animationFrameId = requestAnimationFrame(loop);
}

function stopGameLoop() {
  if (gameState.animationFrameId !== null) {
    cancelAnimationFrame(gameState.animationFrameId);
    gameState.animationFrameId = null;
  }
}

function update(dt, rawDt) {
  if (GameState.isPaused()) return;
  if (!GameState.isPlaying()) return;
  if (!gameState.player || !gameState.arena) return;
  gameState.fxTime += dt;
  tracker.elapsedSeconds += dt;
  tracker.levelElapsedSeconds += dt;
  tracker.remainingSeconds = Math.max(0, tracker.levelDuration - tracker.levelElapsedSeconds);
  FX.beginFrame(GAME_CONFIG.perf.particleBudgetPerFrame);
  FX.update(dt);
  ScreenShake.update(dt);
  ArenaAnimator.update(dt);
  updatePlayer(dt);
  updatePowerupTimers(dt);
  updateStreak(dt);
  updatePickups(dt);
  updatePowerups(dt);
  updateEnemySpawning();
  updateEnemies(dt);
  updateCollapseWaves(dt);
  updateRotators(dt);
  updateMovingWalls();
  updateLasers(dt);
  updateFloorHazards(dt);
  updateSpikes(dt);
  updateSafePads(dt);
  updateHealthPacks(dt);
  shrinkArena(dt);
  recomputeTracker();
  gameState.scoreAccumulator += dt;
  if (gameState.scoreAccumulator >= 1) {
    gameState.scoreAccumulator -= 1;
    const survivalScore = Math.round(GAME_CONFIG.scoring.perSecond * (1 + tracker.streak * 0.1));
    addScore(survivalScore, "survival", { popup: false });
    tracker.survivalPopupTimer += 1;
    if (tracker.survivalPopupTimer >= GAME_CONFIG.scoring.survivalPopupInterval) {
      tracker.survivalPopupTimer = 0;
      spawnScorePopup("+" + Math.round(GAME_CONFIG.scoring.perSecond * GAME_CONFIG.scoring.survivalPopupInterval), gameState.player.centerX, gameState.player.centerY - 30, "survival");
    }
  }
  if (gameState.damageFlashTimer > 0) gameState.damageFlashTimer = Math.max(0, gameState.damageFlashTimer - rawDt);
  if (dom.damageFlash) dom.damageFlash.style.opacity = gameState.damageFlashTimer > 0 ? (gameState.damageFlashTimer / 0.3) * 0.5 : 0;
  if (tracker.remainingSeconds <= 0 && GameState.isPlaying()) triggerLevelComplete();
  if (dom.dangerBanner) {
    if (tracker.shrinkProgress > 0.7 && appState.shrinkWarnings) dom.dangerBanner.classList.remove("is-hidden");
    else dom.dangerBanner.classList.add("is-hidden");
  }
  if (isTutorialLevel(tracker.currentLevel) && tracker.tutorialVisible) updateTutorialBanner();
  else if (dom.tutorialBanner) dom.tutorialBanner.classList.add("is-hidden");

  // Phase 19: live diagnostics when Collision Debug is enabled
  if (appState.collisionDebug) updateDebugPanel();
}

function updateTutorialBanner() {
  if (!dom.tutorialBanner) return;
  const hints = GAME_CONFIG.tutorial.hints;
  let cumulative = 0;
  let currentHint = hints[hints.length - 1];
  for (const h of hints) {
    cumulative += h.duration;
    if (tracker.levelElapsedSeconds < cumulative) { currentHint = h; break; }
  }
  dom.tutorialBanner.classList.remove("is-hidden");
  if (dom.tutorialTitle) dom.tutorialTitle.textContent = currentHint.title;
  if (dom.tutorialHint) dom.tutorialHint.textContent = currentHint.text;
}

function updateDebugPanel() {
  if (!dom.debugPanel) return;
  dom.debugPanel.classList.remove("is-hidden");
  const p = gameState.player, a = gameState.arena;
  if (!p || !a) return;
  dom.debugPanel.textContent =
    "FPS " + gameState.fps +
    "  DPR " + gameState.dpr.toFixed(2) +
    "\nARENA " + Math.round(a.width) + "×" + Math.round(a.height) +
    "  center (" + Math.round(a.centerX) + "," + Math.round(a.centerY) + ")" +
    "\nPLAYER " + Math.round(p.centerX) + "," + Math.round(p.centerY) +
    "  hp " + Math.ceil(p.health) +
    "  inv " + p.invulnTimer.toFixed(2) +
    "\nENEMIES " + gameState.enemies.length +
    "  PICKUPS " + gameState.pickups.length +
    "  FX " + (typeof FX !== "undefined" ? "ok" : "?") +
    "\nPOPUPS " + gameState.popupCount +
    "  STATE " + GameState.current;
}

/* ==========================================================================
   RENDER (Phase 19: single fillRect bg + bounded draws)
   ========================================================================== */

function render() {
  const ctx = gameState.ctx;
  if (!ctx) return;
  const W = GAME_CONFIG.canvas.width, H = GAME_CONFIG.canvas.height;

  // Background gradient: cached as a pattern is overkill; a single radial per frame is fine
  const bgGrad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.7);
  bgGrad.addColorStop(0, GAME_CONFIG.colors.bgCenter);
  bgGrad.addColorStop(1, GAME_CONFIG.colors.bgEdge);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);
  drawGridLines(ctx, { x: 0, y: 0, width: W, height: H }, GAME_CONFIG.render.bgGridSpacing, GAME_CONFIG.colors.bgGrid);

  ctx.save();
  ScreenShake.apply(ctx);
  FX.drawLayer(ctx, "behind");
  drawArena(ctx);
  drawSpikes(ctx);
  drawFloorHazards(ctx);
  drawSafePads(ctx);
  drawHealthPacks(ctx);
  drawMovingWalls(ctx);
  drawObstacles(ctx);
  drawRotators(ctx);
  drawLasers(ctx);
  drawPickups(ctx);
  drawPowerups(ctx);
  drawEnemies(ctx);
  drawPlayer(ctx);
  FX.drawLayer(ctx, "normal");
  FX.drawLayer(ctx, "front");
  ctx.restore();
}

function drawArena(ctx) {
  const a = gameState.arena;
  if (!a) return;
  const anim = ArenaAnimator;
  const x = anim.currentX, y = anim.currentY, w = anim.currentW, h = anim.currentH;
  if (w <= 0 || h <= 0) return;
  ctx.save();
  ctx.fillStyle = GAME_CONFIG.colors.dangerZone;
  ctx.beginPath();
  ctx.rect(0, 0, GAME_CONFIG.canvas.width, GAME_CONFIG.canvas.height);
  ctx.moveTo(x + a.cornerRadius, y);
  traceRoundedRect(ctx, x, y, w, h, a.cornerRadius);
  ctx.fill("evenodd");
  ctx.restore();
  ctx.save();
  traceRoundedRect(ctx, x, y, w, h, a.cornerRadius);
  ctx.fillStyle = GAME_CONFIG.colors.arenaFill;
  ctx.fill();
  ctx.clip();
  drawGridLines(ctx, { x, y, width: w, height: h }, a.gridSize, GAME_CONFIG.colors.arenaGrid);
  ctx.strokeStyle = GAME_CONFIG.colors.arenaCenterMark;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.centerX - 20, a.centerY);
  ctx.lineTo(a.centerX + 20, a.centerY);
  ctx.moveTo(a.centerX, a.centerY - 20);
  ctx.lineTo(a.centerX, a.centerY + 20);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.shadowColor = GAME_CONFIG.colors.arenaGlow;
  ctx.shadowBlur = 15 + Math.sin(anim.glowPhase) * 5;
  traceRoundedRect(ctx, x, y, w, h, a.cornerRadius);
  ctx.strokeStyle = GAME_CONFIG.colors.arenaBorder;
  ctx.lineWidth = a.borderWidth;
  ctx.stroke();
  ctx.restore();
  drawCornerBrackets(ctx, { x, y, width: w, height: h }, 18, 6, GAME_CONFIG.colors.arenaBracket);
}

function drawObstacles(ctx) {
  for (const o of gameState.obstacles) {
    traceRoundedRect(ctx, o.x, o.y, o.width, o.height, 4);
    ctx.fillStyle = GAME_CONFIG.colors.obstacleFill;
    ctx.fill();
    ctx.strokeStyle = GAME_CONFIG.colors.obstacleEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = GAME_CONFIG.colors.obstacleHighlight;
    ctx.fillRect(o.x + 3, o.y + 3, o.width - 6, 3);
  }
}

function drawMovingWalls(ctx) {
  for (const wall of gameState.movingWalls) {
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.movingWallGlow;
    ctx.shadowBlur = 10;
    traceRoundedRect(ctx, wall.x, wall.y, wall.width, wall.height, 4);
    ctx.fillStyle = GAME_CONFIG.colors.movingWallFill;
    ctx.fill();
    ctx.strokeStyle = GAME_CONFIG.colors.movingWallEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    traceRoundedRect(ctx, wall.x, wall.y, wall.width, wall.height, 4);
    ctx.clip();
    ctx.strokeStyle = GAME_CONFIG.colors.movingWallStripe;
    ctx.lineWidth = 3;
    for (let i = -wall.height; i < wall.width + wall.height; i += 14) {
      ctx.beginPath();
      ctx.moveTo(wall.x + i, wall.y);
      ctx.lineTo(wall.x + i - wall.height, wall.y + wall.height);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawSpikes(ctx) {
  for (const s of gameState.spikes) {
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.spikeGlow;
    ctx.shadowBlur = 8;
    ctx.fillStyle = GAME_CONFIG.colors.spikeFill;
    ctx.fillRect(s.x, s.y, s.width, s.height);
    ctx.restore();
    ctx.strokeStyle = GAME_CONFIG.colors.spikeEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(s.x, s.y, s.width, s.height);
    const isVertical = s.height > s.width;
    ctx.fillStyle = GAME_CONFIG.colors.spikeTip;
    if (isVertical) {
      for (let y = s.y + 4; y < s.y + s.height - 4; y += 16) {
        ctx.beginPath();
        ctx.moveTo(s.x, y); ctx.lineTo(s.x + s.width / 2, y + 8); ctx.lineTo(s.x + s.width, y);
        ctx.fill();
      }
    } else {
      for (let x = s.x + 4; x < s.x + s.width - 4; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, s.y); ctx.lineTo(x + 8, s.y + s.height / 2); ctx.lineTo(x, s.y + s.height);
        ctx.fill();
      }
    }
  }
}

function drawFloorHazards(ctx) {
  for (const fh of gameState.floorHazards) {
    const isToxic = fh.color === "toxic";
    const pulse = 0.85 + Math.sin(fh.phase * 2) * 0.15;
    const grad = ctx.createRadialGradient(fh.x, fh.y, 0, fh.x, fh.y, fh.radius * pulse);
    if (isToxic) {
      grad.addColorStop(0, GAME_CONFIG.colors.floorToxicCore);
      grad.addColorStop(0.6, GAME_CONFIG.colors.floorToxicMid);
      grad.addColorStop(1, GAME_CONFIG.colors.floorToxicEdge);
    } else {
      grad.addColorStop(0, GAME_CONFIG.colors.floorMagmaCore);
      grad.addColorStop(0.6, GAME_CONFIG.colors.floorMagmaMid);
      grad.addColorStop(1, GAME_CONFIG.colors.floorMagmaEdge);
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fh.x, fh.y, fh.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isToxic ? "rgba(74,222,128,0.5)" : "rgba(251,146,60,0.5)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawSafePads(ctx) {
  for (const pad of gameState.safePads) {
    const pulse = 1 + Math.sin(pad.pulse) * 0.05;
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.safePadGlow;
    ctx.shadowBlur = 12;
    ctx.fillStyle = pad.active ? GAME_CONFIG.colors.safePadActive : GAME_CONFIG.colors.safePadFill;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = GAME_CONFIG.colors.safePadRing;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawHealthPacks(ctx) {
  for (const hp of gameState.healthPacks) {
    if (!hp.active) continue;
    const t = tracker.levelElapsedSeconds;
    const bob = Math.sin(t * 2.5 + hp.x) * 2;
    const y = hp.y + bob;
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.healthPackGlow;
    ctx.shadowBlur = 14;
    ctx.fillStyle = GAME_CONFIG.colors.healthPackMid;
    ctx.beginPath();
    ctx.arc(hp.x, y, hp.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = GAME_CONFIG.colors.healthPackCross;
    ctx.fillRect(hp.x - 2, y - 6, 4, 12);
    ctx.fillRect(hp.x - 6, y - 2, 12, 4);
  }
}

function drawRotators(ctx) {
  for (const rot of gameState.rotators) {
    const tipX = rot.centerX + Math.cos(rot.angle) * rot.armLength;
    const tipY = rot.centerY + Math.sin(rot.angle) * rot.armLength;
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.rotatorGlow;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = GAME_CONFIG.colors.rotatorEdge;
    ctx.lineWidth = rot.barThickness;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(rot.centerX, rot.centerY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.rotatorTipGlow;
    ctx.shadowBlur = 12;
    ctx.fillStyle = GAME_CONFIG.colors.rotatorTip;
    ctx.beginPath();
    ctx.arc(tipX, tipY, rot.tipRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = GAME_CONFIG.colors.rotatorFill;
    ctx.beginPath();
    ctx.arc(rot.centerX, rot.centerY, rot.barThickness * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLasers(ctx) {
  for (const laser of gameState.lasers) {
    const ph = laser.currentPhase || getLaserPhase(laser, tracker.levelElapsedSeconds);
    if (ph.phase === "charging") {
      const alpha = 0.3 + ph.t * 0.5;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = GAME_CONFIG.colors.laserChargeColor;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(laser.x, laser.y, laser.width, laser.height);
      ctx.restore();
    } else if (ph.phase === "active") {
      const isMagenta = laser.color === "magenta";
      ctx.save();
      ctx.shadowColor = isMagenta ? GAME_CONFIG.colors.laserMagentaGlow : GAME_CONFIG.colors.laserBeamGlow;
      ctx.shadowBlur = 18;
      ctx.fillStyle = isMagenta ? GAME_CONFIG.colors.laserMagentaMid : GAME_CONFIG.colors.laserBeamMid;
      ctx.fillRect(laser.x, laser.y, laser.width, laser.height);
      ctx.restore();
      ctx.fillStyle = isMagenta ? GAME_CONFIG.colors.laserMagentaCore : GAME_CONFIG.colors.laserBeamCore;
      if (laser.axis === "x") ctx.fillRect(laser.x + laser.width * 0.3, laser.y, laser.width * 0.4, laser.height);
      else ctx.fillRect(laser.x, laser.y + laser.height * 0.3, laser.width, laser.height * 0.4);
    }
  }
}

function drawPickups(ctx) {
  const time = tracker.levelElapsedSeconds;
  for (const orb of gameState.pickups) {
    const vis = collectibleVisual(orb.id, time, orb.y);
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.orbGlow;
    ctx.shadowBlur = 15;
    const grad = ctx.createRadialGradient(orb.x, vis.y, 0, orb.x, vis.y, orb.radius);
    grad.addColorStop(0, GAME_CONFIG.colors.orbCore);
    grad.addColorStop(0.5, GAME_CONFIG.colors.orbMid);
    grad.addColorStop(1, GAME_CONFIG.colors.orbEdge);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(orb.x, vis.y, orb.radius * (1 + vis.sparkle * 0.1), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPowerups(ctx) {
  const time = tracker.levelElapsedSeconds;
  for (const pu of gameState.powerups) {
    if (!pu.active) continue;
    const vis = collectibleVisual(pu.id, time, pu.y);
    const scale = pu.spawnAnim < 1 ? pu.spawnAnim : 1;
    const r = pu.radius * scale;
    const colors = getPowerupColors(pu.type);
    ctx.save();
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 16;
    const grad = ctx.createRadialGradient(pu.x, vis.y, 0, pu.x, vis.y, r);
    grad.addColorStop(0, colors.core);
    grad.addColorStop(0.5, colors.mid);
    grad.addColorStop(1, colors.edge);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pu.x, vis.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const icons = { health: "+", shield: "S", speed: "»", multiplier: "×2", slowShrink: "⏳" };
    ctx.fillText(icons[pu.type] || "?", pu.x, vis.y);
  }
}

function getPowerupColors(type) {
  switch (type) {
    case "shield": return { core: GAME_CONFIG.colors.powerShieldCore, mid: GAME_CONFIG.colors.powerShieldMid, edge: GAME_CONFIG.colors.powerShieldEdge, glow: GAME_CONFIG.colors.powerShieldGlow };
    case "speed": return { core: GAME_CONFIG.colors.powerSpeedCore, mid: GAME_CONFIG.colors.powerSpeedMid, edge: GAME_CONFIG.colors.powerSpeedEdge, glow: GAME_CONFIG.colors.powerSpeedGlow };
    case "multiplier": return { core: GAME_CONFIG.colors.powerMultiplierCore, mid: GAME_CONFIG.colors.powerMultiplierMid, edge: GAME_CONFIG.colors.powerMultiplierEdge, glow: GAME_CONFIG.colors.powerMultiplierGlow };
    case "slowShrink": return { core: GAME_CONFIG.colors.powerSlowShrinkCore, mid: GAME_CONFIG.colors.powerSlowShrinkMid, edge: GAME_CONFIG.colors.powerSlowShrinkEdge, glow: GAME_CONFIG.colors.powerSlowShrinkGlow };
    default: return { core: GAME_CONFIG.colors.powerHealthCore, mid: GAME_CONFIG.colors.powerHealthMid, edge: GAME_CONFIG.colors.powerHealthEdge, glow: GAME_CONFIG.colors.powerHealthGlow };
  }
}

function drawEnemies(ctx) {
  for (const e of gameState.enemies) {
    if (!e.alive) continue;
    const alpha = e.spawnProgress < 1 ? e.spawnProgress : 1;
    const typeColors = {
      drone: { fill: GAME_CONFIG.colors.droneFill, edge: GAME_CONFIG.colors.droneEdge, core: GAME_CONFIG.colors.droneCore, glow: GAME_CONFIG.colors.droneGlow },
      sentry: { fill: GAME_CONFIG.colors.sentryFill, edge: GAME_CONFIG.colors.sentryEdge, core: GAME_CONFIG.colors.sentryCore, glow: GAME_CONFIG.colors.sentryGlow },
      hunter: { fill: GAME_CONFIG.colors.hunterFill, edge: GAME_CONFIG.colors.hunterEdge, core: GAME_CONFIG.colors.hunterCore, glow: GAME_CONFIG.colors.hunterGlow },
      wanderer: { fill: GAME_CONFIG.colors.wandererFill, edge: GAME_CONFIG.colors.wandererEdge, core: GAME_CONFIG.colors.wandererCore, glow: GAME_CONFIG.colors.wandererGlow },
    }[e.type] || { fill: "#333", edge: "#666", core: "#999", glow: "rgba(100,100,100,0.5)" };
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = typeColors.glow;
    ctx.shadowBlur = 10 + Math.sin(e.pulse) * 4;
    traceRoundedRect(ctx, e.x, e.y, e.width, e.height, GAME_CONFIG.enemies.types[e.type].cornerRadius);
    ctx.fillStyle = typeColors.fill;
    ctx.fill();
    ctx.strokeStyle = typeColors.edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = typeColors.core;
    ctx.beginPath();
    ctx.arc(e.centerX, e.centerY, e.width * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPlayer(ctx) {
  const p = gameState.player;
  if (!p) return;
  const alpha = p.invulnTimer > 0 ? (Math.sin(p.invulnTimer * 20) > 0 ? 1 : 0.35) : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(p.centerX, p.centerY);
  ctx.rotate(p.angle + Math.PI / 2);
  ctx.shadowColor = GAME_CONFIG.colors.playerGlow;
  ctx.shadowBlur = 14;
  const half = p.width / 2;
  const grad = ctx.createLinearGradient(0, -half, 0, half);
  grad.addColorStop(0, GAME_CONFIG.colors.playerFillTop);
  grad.addColorStop(1, GAME_CONFIG.colors.playerFillBottom);
  ctx.fillStyle = grad;
  traceRoundedRect(ctx, -half, -half, p.width, p.height, p.cornerRadius);
  ctx.fill();
  ctx.strokeStyle = GAME_CONFIG.colors.playerBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = GAME_CONFIG.colors.playerCore;
  ctx.beginPath();
  ctx.arc(0, 0, p.width * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GAME_CONFIG.colors.directionPointer;
  ctx.beginPath();
  ctx.moveTo(0, -half - 6);
  ctx.lineTo(-5, -half + 2);
  ctx.lineTo(5, -half + 2);
  ctx.closePath();
  ctx.fill();
  if (appState.playerAnimation && p.isMoving) {
    const flameLen = 10 + Math.sin(gameState.fxTime * 30) * 4;
    ctx.fillStyle = GAME_CONFIG.colors.thrusterInner;
    ctx.beginPath();
    ctx.moveTo(-5, half);
    ctx.lineTo(0, half + flameLen);
    ctx.lineTo(5, half);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (hasEffect("shield")) {
    ctx.save();
    ctx.strokeStyle = "rgba(56,189,248,0.7)";
    ctx.lineWidth = 2;
    ctx.shadowColor = "rgba(56,189,248,0.9)";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(p.centerX, p.centerY, p.width * 0.9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/* ==========================================================================
   HUD UPDATE
   ========================================================================== */

function updateHud() {
  if (!dom.hud || dom.hud.classList.contains("is-hidden")) return;
  if (dom.hudLevel) dom.hudLevel.textContent = tracker.currentLevel;
  if (dom.hudScore) dom.hudScore.textContent = Math.round(tracker.displayScore).toLocaleString();
  if (dom.hudCombo) dom.hudCombo.textContent = "×" + tracker.comboMultiplier.toFixed(1);
  if (dom.hudTimer) dom.hudTimer.textContent = tracker.remainingSeconds.toFixed(1) + "s";
  if (dom.hudHealth) dom.hudHealth.textContent = Math.ceil(tracker.health);
  if (dom.hudFps) dom.hudFps.textContent = gameState.fps;
  if (dom.hudFpsItem) dom.hudFpsItem.style.display = appState.fpsVisible ? "" : "none";
  if (dom.hudSurvivalFill) dom.hudSurvivalFill.style.width = (tracker.survival * 100) + "%";
  if (dom.hudSurvivalPct) dom.hudSurvivalPct.textContent = Math.round(tracker.survival * 100) + "%";
  if (dom.hudSurvivalStatus) dom.hudSurvivalStatus.textContent = tracker.survivalLabel;
  if (dom.hudShrinkFill) dom.hudShrinkFill.style.width = (tracker.shrinkProgress * 100) + "%";
  if (dom.hudShrinkPct) dom.hudShrinkPct.textContent = Math.round(tracker.shrinkProgress * 100) + "%";
  if (dom.hudArenaSize && gameState.arena) dom.hudArenaSize.textContent = Math.round(gameState.arena.width) + " × " + Math.round(gameState.arena.height);
  if (dom.hudStreak) dom.hudStreak.textContent = tracker.streak;
  if (dom.hudStreakFill) dom.hudStreakFill.style.width = ((tracker.streak / GAME_CONFIG.scoring.streakMax) * 100) + "%";
  if (dom.hudStreakStatus) dom.hudStreakStatus.textContent = tracker.streak > 0 ? "×" + tracker.comboMultiplier.toFixed(1) + " combo" : "No streak";
  updatePowerupChip("shield", dom.chipShield, dom.chipShieldTimer, dom.chipShieldFill);
  updatePowerupChip("speed", dom.chipSpeed, dom.chipSpeedTimer, dom.chipSpeedFill);
  updatePowerupChip("multiplier", dom.chipMultiplier, dom.chipMultiplierTimer, dom.chipMultiplierFill);
  updatePowerupChip("slowShrink", dom.chipSlowShrink, dom.chipSlowShrinkTimer, dom.chipSlowShrinkFill);
  if (dom.debugPanel) dom.debugPanel.classList.toggle("is-hidden", !appState.collisionDebug);
}

function updatePowerupChip(name, chipEl, timerEl, fillEl) {
  if (!chipEl) return;
  const remaining = tracker.effects[name] || 0;
  const max = tracker.effectMax[name] || 1;
  if (remaining > 0) {
    chipEl.classList.remove("is-hidden");
    if (timerEl) timerEl.textContent = remaining.toFixed(1) + "s";
    if (fillEl) fillEl.style.width = (remaining / max * 100) + "%";
  } else {
    chipEl.classList.add("is-hidden");
  }
}

/* ==========================================================================
   LEVEL GRID
   ========================================================================== */

function buildLevelGrid() {
  if (!dom.levelGrid) return;
  dom.levelGrid.innerHTML = "";
  const prog = ProgressionStorage.load();
  LEVELS.forEach((level) => {
    const entry = prog.levels[level.id] || { unlocked: level.id === 1, completed: false, bestScore: 0, bestTime: 0 };
    const isLocked = !entry.unlocked;
    const card = document.createElement("div");
    card.className = "level-card" + (isLocked ? " is-locked" : "") + (entry.completed ? " is-completed" : "");
    card.setAttribute("role", "button");
    card.setAttribute("tabindex", isLocked ? "-1" : "0");
    card.dataset.levelId = String(level.id);
    card.style.setProperty("--level-accent", level.accent);

    let diffDots = "";
    for (let d = 1; d <= 5; d++) diffDots += '<span class="diff-dot' + (d <= level.difficulty ? " is-on" : "") + '"></span>';
    const bestScoreText = entry.bestScore > 0 ? entry.bestScore.toLocaleString() : "—";
    const statusBadge = entry.completed
      ? '<span class="level-card-badge level-card-badge--done">✓ CLEARED</span>'
      : isLocked
        ? '<span class="level-card-badge level-card-badge--locked">🔒 LOCKED</span>'
        : '<span class="level-card-badge level-card-badge--new">NEW</span>';

    card.innerHTML =
      '<div class="level-card-top"><span class="level-card-num">' + level.id + '</span>' + statusBadge + '</div>' +
      '<div class="level-card-icon" style="color:' + level.accent + '">' + (level.icon || "◆") + '</div>' +
      '<div class="level-card-name">' + level.name + '</div>' +
      '<div class="level-card-desc">' + level.description + '</div>' +
      '<div class="level-card-meta">' +
      '  <div class="level-card-diff"><span class="level-card-meta-label">DIFFICULTY</span><div class="diff-dots" title="' + level.difficultyLabel + '">' + diffDots + '</div><span class="level-card-diff-label">' + level.difficultyLabel + '</span></div>' +
      '  <div class="level-card-stat"><span class="level-card-meta-label">BEST</span><span class="level-card-stat-value">' + bestScoreText + '</span></div>' +
      '  <div class="level-card-stat"><span class="level-card-meta-label">TIME</span><span class="level-card-stat-value">' + level.timeLimitSeconds + 's</span></div>' +
      '</div>' +
      '<button class="level-card-play" ' + (isLocked ? "disabled" : "") + '>' + (isLocked ? "🔒 Locked" : (entry.completed ? "▶ Replay" : "▶ Play")) + '</button>';

    if (!isLocked) {
      const play = () => {
        if (appState.soundEnabled) AudioEngine.playSfx("click");
        hideOverlay();
        resetTrackerForSession(level.id);
        startLevelWithTransition(level.id);
      };
      card.addEventListener("click", play);
      card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); play(); } });
    } else {
      card.addEventListener("click", () => { if (appState.soundEnabled) AudioEngine.playSfx("locked"); });
    }
    dom.levelGrid.appendChild(card);
  });
  updateLevelProgressSummary(prog);
}

function updateLevelProgressSummary(prog) {
  let summary = document.getElementById("levelProgressSummary");
  const panel = dom.screens.levels ? dom.screens.levels.querySelector(".menu-panel--wide") : null;
  if (!panel) return;
  if (!summary) {
    summary = document.createElement("div");
    summary.id = "levelProgressSummary";
    summary.className = "level-progress-summary";
    const subtitle = panel.querySelector(".screen-subtitle");
    if (subtitle && subtitle.parentNode) subtitle.parentNode.insertBefore(summary, subtitle.nextSibling);
    else panel.insertBefore(summary, panel.firstChild);
  }
  let completed = 0;
  for (let i = 1; i <= MAX_LEVEL; i++) if (prog.levels[i] && prog.levels[i].completed) completed++;
  const pct = Math.round((completed / MAX_LEVEL) * 100);
  summary.innerHTML =
    '<div class="lps-label">PROGRESS</div>' +
    '<div class="lps-bar"><div class="lps-fill" style="width:' + pct + '%"></div></div>' +
    '<div class="lps-text">' + completed + ' / ' + MAX_LEVEL + ' cleared</div>';
}

/* ==========================================================================
   LEADERBOARD
   ========================================================================== */

function buildLeaderboard() {
  if (!dom.leaderboardList) return;
  const entries = HighScoreStorage.load();
  tracker.highScores = entries;
  tracker.bestScore = entries.length > 0 ? entries[0].score : 0;
  if (entries.length === 0) {
    dom.leaderboardList.innerHTML = '<p class="leaderboard-empty">No scores yet. Play a game to set a record!</p>';
    return;
  }
  let html = "";
  entries.forEach((e, i) => {
    const date = new Date(e.date);
    const dateStr = date.toLocaleDateString() + " " + date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    html += '<div class="leaderboard-row">' +
      '<span class="leaderboard-rank">#' + (i + 1) + '</span>' +
      '<span class="leaderboard-score">' + e.score.toLocaleString() + '</span>' +
      '<span class="leaderboard-level">Lv ' + e.level + '</span>' +
      '<span class="leaderboard-time">' + e.seconds.toFixed(1) + 's</span>' +
      '<span class="leaderboard-date">' + dateStr + '</span>' +
      '</div>';
  });
  dom.leaderboardList.innerHTML = html;
}

function refreshMenuHighscore() {
  if (dom.menuHighscoreValue) dom.menuHighscoreValue.textContent = tracker.bestScore > 0 ? tracker.bestScore.toLocaleString() : "0";
}

/* ==========================================================================
   SETTINGS UI
   ========================================================================== */

function syncSettingsUI() {
  if (dom.soundToggleMain) dom.soundToggleMain.setAttribute("aria-pressed", String(appState.soundEnabled));
  if (dom.soundToggleSettings) dom.soundToggleSettings.setAttribute("aria-pressed", String(appState.soundEnabled));
  if (dom.musicToggleSettings) dom.musicToggleSettings.setAttribute("aria-pressed", String(appState.musicEnabled));
  if (dom.fpsToggleSettings) dom.fpsToggleSettings.setAttribute("aria-pressed", String(appState.fpsVisible));
  if (dom.animToggleSettings) dom.animToggleSettings.setAttribute("aria-pressed", String(appState.playerAnimation));
  if (dom.warnToggleSettings) dom.warnToggleSettings.setAttribute("aria-pressed", String(appState.shrinkWarnings));
  if (dom.debugToggleSettings) dom.debugToggleSettings.setAttribute("aria-pressed", String(appState.collisionDebug));
  if (dom.speedSlider) dom.speedSlider.value = String(appState.playerSpeed);
  if (dom.speedValueLabel) dom.speedValueLabel.textContent = appState.playerSpeed + " px/s";
  if (dom.shrinkSlider) dom.shrinkSlider.value = String(appState.shrinkSpeed);
  if (dom.shrinkValueLabel) dom.shrinkValueLabel.textContent = appState.shrinkSpeed + " px/s per side";
  if (dom.sfxVolumeSlider) dom.sfxVolumeSlider.value = String(Math.round(appState.sfxVolume * 100));
  if (dom.sfxVolumeLabel) dom.sfxVolumeLabel.textContent = Math.round(appState.sfxVolume * 100) + "%";
  if (dom.musicVolumeSlider) dom.musicVolumeSlider.value = String(Math.round(appState.musicVolume * 100));
  if (dom.musicVolumeLabel) dom.musicVolumeLabel.textContent = Math.round(appState.musicVolume * 100) + "%";
  if (dom.debugPanel) dom.debugPanel.classList.toggle("is-hidden", !appState.collisionDebug);
}

/* ==========================================================================
   SCREEN MANAGEMENT
   ========================================================================== */

function showScreen(screenName) {
  appState.currentScreen = screenName;
  if (dom.overlay) dom.overlay.classList.remove("is-hidden");
  for (const key of Object.keys(dom.screens)) {
    const el = dom.screens[key];
    if (!el) continue;
    if (key === screenName) el.classList.add("is-active");
    else el.classList.remove("is-active");
  }
  if (screenName === "levels") buildLevelGrid();
  if (screenName === "leaderboard") buildLeaderboard();
  if (screenName === "settings") syncSettingsUI();
  if (screenName === "main") refreshMenuHighscore();
}

function hideOverlay() {
  if (dom.overlay) dom.overlay.classList.add("is-hidden");
  for (const key of Object.keys(dom.screens)) {
    const el = dom.screens[key];
    if (el) el.classList.remove("is-active");
  }
}

/* ==========================================================================
   INPUT HANDLERS (Phase 19: prevent duplicate key auto-repeat drift)
   ========================================================================== */

function setupInputHandlers() {
  window.addEventListener("keydown", (e) => {
    const key = e.code;
    if (GameState.isPlaying()) {
      if (key === "Escape" || key === "KeyP") { e.preventDefault(); pauseGame(); return; }
      gameState.keys.add(key);
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(key)) e.preventDefault();
    } else if (GameState.isPaused()) {
      if (key === "Escape" || key === "KeyP") { e.preventDefault(); resumeGame(); return; }
    } else {
      if (key === "Enter") {
        const activeScreen = dom.screens[appState.currentScreen];
        if (activeScreen) {
          const firstBtn = activeScreen.querySelector(".menu-btn");
          if (firstBtn) firstBtn.click();
        }
      }
    }
  });
  window.addEventListener("keyup", (e) => { gameState.keys.delete(e.code); });
  window.addEventListener("blur", () => {
    gameState.keys.clear();
    if (GameState.isPlaying()) pauseGame();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && GameState.isPlaying()) pauseGame();
  });
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (appState.soundEnabled) AudioEngine.playSfx("click");
    handleMenuAction(action, btn);
  });
  if (dom.pauseBtn) {
    dom.pauseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (appState.soundEnabled) AudioEngine.playSfx("click");
      if (GameState.isPlaying()) pauseGame();
      else if (GameState.isPaused()) resumeGame();
    });
  }
  if (dom.clearHighscoresBtn) {
    dom.clearHighscoresBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      HighScoreStorage.clear();
      tracker.highScores = [];
      tracker.bestScore = 0;
      refreshMenuHighscore();
      buildLeaderboard();
    });
  }
  setupSlider(dom.speedSlider, (v) => { appState.playerSpeed = v; if (dom.speedValueLabel) dom.speedValueLabel.textContent = v + " px/s"; });
  setupSlider(dom.shrinkSlider, (v) => { appState.shrinkSpeed = v; if (dom.shrinkValueLabel) dom.shrinkValueLabel.textContent = v + " px/s per side"; });
  setupSlider(dom.sfxVolumeSlider, (v) => {
    appState.sfxVolume = v / 100;
    AudioEngine.setSfxVolume(appState.sfxVolume);
    if (dom.sfxVolumeLabel) dom.sfxVolumeLabel.textContent = v + "%";
  });
  setupSlider(dom.musicVolumeSlider, (v) => {
    appState.musicVolume = v / 100;
    AudioEngine.setMusicVolume(appState.musicVolume);
    if (dom.musicVolumeLabel) dom.musicVolumeLabel.textContent = v + "%";
  });
}

function setupSlider(el, onChange) {
  if (!el) return;
  el.addEventListener("input", () => { onChange(Number(el.value)); });
}

function handleMenuAction(action, btn) {
  switch (action) {
    case "start": startNewGame(); break;
    case "levels": buildLevelGrid(); showScreen("levels"); break;
    case "leaderboard": buildLeaderboard(); showScreen("leaderboard"); break;
    case "instructions": showScreen("instructions"); break;
    case "settings": syncSettingsUI(); showScreen("settings"); break;
    case "back":
      if (GameState.isPaused()) showPauseScreen();
      else if (GameState.is(GameStateEnum.LEVEL_COMPLETE)) showLevelCompleteScreen();
      else if (GameState.is(GameStateEnum.GAME_OVER)) showGameOverScreen();
      else showScreen("main");
      break;
    case "resume": resumeGame(); break;
    case "restartlevel": restartLevel(); break;
    case "restartgame": restartGame(); break;
    case "mainmenu": returnToMainMenu(); break;
    case "nextlevel": continueToNextLevel(); break;
    case "confirm-yes": Confirm.answer(true); break;
    case "confirm-no": Confirm.answer(false); break;
    case "sound": toggleSound(); break;
    case "music": toggleMusic(); break;
    case "fps":
      appState.fpsVisible = !appState.fpsVisible;
      if (dom.fpsToggleSettings) dom.fpsToggleSettings.setAttribute("aria-pressed", String(appState.fpsVisible));
      break;
    case "anim":
      appState.playerAnimation = !appState.playerAnimation;
      if (dom.animToggleSettings) dom.animToggleSettings.setAttribute("aria-pressed", String(appState.playerAnimation));
      break;
    case "warn":
      appState.shrinkWarnings = !appState.shrinkWarnings;
      if (dom.warnToggleSettings) dom.warnToggleSettings.setAttribute("aria-pressed", String(appState.shrinkWarnings));
      break;
    case "debug":
      appState.collisionDebug = !appState.collisionDebug;
      if (dom.debugToggleSettings) dom.debugToggleSettings.setAttribute("aria-pressed", String(appState.collisionDebug));
      if (dom.debugPanel) dom.debugPanel.classList.toggle("is-hidden", !appState.collisionDebug);
      break;
  }
}

function toggleSound() {
  appState.soundEnabled = !appState.soundEnabled;
  AudioEngine.setMuted(!appState.soundEnabled);
  syncSettingsUI();
}

function toggleMusic() {
  appState.musicEnabled = !appState.musicEnabled;
  if (appState.musicEnabled) AudioEngine.startMusic();
  else AudioEngine.stopMusic();
  syncSettingsUI();
}

/* ==========================================================================
   INIT
   ========================================================================== */

function init() {
  try {
    cacheDom();
    setupCanvas();
    setupInputHandlers();
    ProgressionStorage.load();
    tracker.highScores = HighScoreStorage.load();
    tracker.bestScore = tracker.highScores.length > 0 ? tracker.highScores[0].score : 0;
    refreshMenuHighscore();
    syncSettingsUI();
    showScreen("main");
    if (dom.hud) dom.hud.classList.add("is-hidden");
    GameState.current = GameStateEnum.MENU;
    if (dom.statusElement) dom.statusElement.textContent = "Ready";
    console.log("Shrinking Arena — Phase 19 initialized.");
  } catch (err) {
    console.error("Initialization error:", err);
    if (dom.statusElement) dom.statusElement.textContent = "Error: " + err.message;
  }
}

document.addEventListener("DOMContentLoaded", init);