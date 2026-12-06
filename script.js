"use strict";

/**
 * Shrinking Arena — Phase 20: Final Release & Deployment
 * Complete, production-ready single-file game logic.
 * Phases 1–19 preserved. Added credits, optimization, bug fixes,
 * and deployment polish.
 */

/* ==========================================================================
   CONFIG
   ========================================================================== */

const GAME_CONFIG = Object.freeze({
  canvas: Object.freeze({ width: 900, height: 600 }),
  render: Object.freeze({
    maxDPR: 2,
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
  onSafePad: false, safePadTime: 0,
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
  tracker.safePadTime = 0;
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
   AUDIO ENGINE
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
   PARTICLE POOL
   ========================================================================== */

const FX = (() => {
  const MAX = GAME_CONFIG.perf.maxParticles;
  const pool = new Array(MAX);
  let cursor = 0;
  let emitBudget = 0;
  const buckets = { behind: [], normal: [], front: [] };
  let activeCount = 0;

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
    activeCount = 0;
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
      activeCount++;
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
    activeCount: () => activeCount,
    reset: () => {
      for (let i = 0; i < MAX; i++) pool[i].active = false;
      cursor = 0;
      buckets.behind.length = 0;
      buckets.normal.length = 0;
      buckets.front.length = 0;
      activeCount = 0;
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
   CONFIRMATION DIALOG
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
  debugPanel: null,
};

function cacheDom() {
  dom.overlay = document.getElementById("menuOverlay");
  dom.hud = document.getElementById("gameHud");
  dom.screens.main = document.getElementById("screen-main");
  dom.screens.levels = document.getElementById("screen-levels");
  dom.screens.leaderboard = document.getElementById("screen-leaderboard");
  dom.screens.instructions = document.getElementById("screen-instructions");
  dom.screens.credits = document.getElementById("screen-credits");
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

function rectOverlapsAny(rect, list) {
  for (const o of list) if (aabbOverlap(rect, o)) return true;
  return false;
}

/* ==========================================================================
   CANVAS + ARENA + PLAYER SETUP
   ========================================================================== */

function setupCanvas() {
  const canvas = document.getElementById("gameCanvas");
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Missing #gameCanvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("No 2D context");
  gameState.canvas = canvas;
  gameState.ctx = ctx;

  resizeCanvasForDPR();
  window.addEventListener("resize", () => {
    if (gameState._resizeRaf) cancelAnimationFrame(gameState._resizeRaf);
    gameState._resizeRaf = requestAnimationFrame(() => {
      resizeCanvasForDPR();
      render();
    });
  });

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
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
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
   WORLD BUILDERS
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
      x, y, right: x + def.width, bottom: y + def.height, vx: 0, vy: 0,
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

function playPowerupSound(type) {
  if (type === "health") AudioEngine.playSfx("powerup");
  else if (type === "shield") AudioEngine.playSfx("powerup");
  else if (type === "speed") AudioEngine.playSfx("powerup");
  else if (type === "multiplier") AudioEngine.playSfx("powerup");
  else if (type === "slowShrink") AudioEngine.playSfx("powerup");
}

function spawnPowerupPopup(type, x, y) {
  const labels = {
    health: "+35 HP", shield: "SHIELD!", speed: "SPEED!",
    multiplier: "×2 SCORE!", slowShrink: "SLOW SHRINK!",
  };
  spawnScorePopup(labels[type] || "POWER-UP", x, y - 24, "powerup");
}

function hasEffect(name) {
  return tracker.effects[name] > 0;
}

function getEffectMultiplier() {
  return hasEffect("speed") ? GAME_CONFIG.powerups.effects.speed.multiplier : 1;
}

function getShrinkMultiplier() {
  return hasEffect("slowShrink") ? GAME_CONFIG.powerups.effects.slowShrink.shrinkMultiplier : 1;
}

/* ==========================================================================
   ENEMIES
   ========================================================================== */

function updateEnemies(dt) {
  if (!levelHasEnemies(tracker.currentLevel)) return;
  const p = gameState.player;
  const arena = gameState.arena;
  if (!p || !arena) return;

  const events = gameState.enemySpawnEvents;
  if (events && tracker.enemySpawnIndex < events.length) {
    const ev = events[tracker.enemySpawnIndex];
    if (tracker.levelElapsedSeconds >= ev.atSeconds) {
      const maxAlive = getEnemyConfigForLevel(tracker.currentLevel)?.maxAlive || 4;
      if (gameState.enemies.length < maxAlive) {
        spawnEnemy(ev.type, arena);
      }
      tracker.enemySpawnIndex++;
    }
  }

  for (let i = gameState.enemies.length - 1; i >= 0; i--) {
    const e = gameState.enemies[i];
    if (e.dead) { gameState.enemies.splice(i, 1); continue; }
    if (e.spawnAnim < 1) { e.spawnAnim = Math.min(1, e.spawnAnim + dt / GAME_CONFIG.enemies.spawnFadeSeconds); continue; }

    const cfg = GAME_CONFIG.enemies.types[e.type];
    if (!cfg) continue;

    let vx = 0, vy = 0;
    const dx = p.centerX - e.centerX;
    const dy = p.centerY - e.centerY;
    const dist = Math.hypot(dx, dy) || 1;

    if (cfg.behavior === "track") {
      vx = (dx / dist) * cfg.speed;
      vy = (dy / dist) * cfg.speed;
    } else if (cfg.behavior === "predictTrack") {
      const predX = p.centerX + p.vx * GAME_CONFIG.enemies.predictionTime;
      const predY = p.centerY + p.vy * GAME_CONFIG.enemies.predictionTime;
      const pdx = predX - e.centerX, pdy = predY - e.centerY;
      const pd = Math.hypot(pdx, pdy) || 1;
      vx = (pdx / pd) * cfg.speed;
      vy = (pdy / pd) * cfg.speed;
    } else if (cfg.behavior === "wander") {
      e.wanderTimer = (e.wanderTimer || 0) - dt;
      if (e.wanderTimer <= 0) {
        e.wanderAngle = Math.random() * Math.PI * 2;
        e.wanderTimer = GAME_CONFIG.enemies.wanderChangeInterval;
      }
      vx = Math.cos(e.wanderAngle) * cfg.speed;
      vy = Math.sin(e.wanderAngle) * cfg.speed;
    } else if (cfg.behavior === "patrol") {
      if (!e.waypoints || e.waypoints.length === 0) {
        e.waypoints = [];
        for (let w = 0; w < GAME_CONFIG.enemies.patrolWaypointsPerEnemy; w++) {
          e.waypoints.push({
            x: arena.x + 60 + Math.random() * Math.max(1, arena.width - 120),
            y: arena.y + 60 + Math.random() * Math.max(1, arena.height - 120),
          });
        }
        e.wpIndex = 0;
      }
      const wp = e.waypoints[e.wpIndex];
      const wdx = wp.x - e.centerX, wdy = wp.y - e.centerY;
      const wd = Math.hypot(wdx, wdy) || 1;
      if (wd < GAME_CONFIG.enemies.patrolWaypointRadius) {
        e.wpIndex = (e.wpIndex + 1) % e.waypoints.length;
      } else {
        vx = (wdx / wd) * cfg.speed;
        vy = (wdy / wd) * cfg.speed;
      }
    }

    e.vx = vx; e.vy = vy;
    e.x += vx * dt;
    e.y += vy * dt;
    e.centerX = e.x + e.width / 2;
    e.centerY = e.y + e.height / 2;

    if (e.x < arena.x) { e.x = arena.x; e.vx = Math.abs(e.vx); }
    if (e.x + e.width > arena.x + arena.width) { e.x = arena.x + arena.width - e.width; e.vx = -Math.abs(e.vx); }
    if (e.y < arena.y) { e.y = arena.y; e.vy = Math.abs(e.vy); }
    if (e.y + e.height > arena.y + arena.height) { e.y = arena.y + arena.height - e.height; e.vy = -Math.abs(e.vy); }

    e.contactCooldown = Math.max(0, (e.contactCooldown || 0) - dt);
    if (e.contactCooldown <= 0 && e.spawnAnim >= 1) {
      const pRect = { x: p.x, y: p.y, width: p.width, height: p.height };
      const eRect = { x: e.x, y: e.y, width: e.width, height: e.height };
      if (aabbOverlap(pRect, eRect)) {
        if (hasEffect("shield")) {
          e.contactCooldown = GAME_CONFIG.enemies.contactCooldown;
          FX.burst(e.centerX, e.centerY, 10, { color: "#38bdf8", speed: 120, size: 3, glow: true });
        } else if (p.invulnTimer <= 0) {
          damagePlayer(cfg.damage, "enemy");
          e.contactCooldown = GAME_CONFIG.enemies.contactCooldown;
        }
      }
    }

    if (Math.random() < dt * 8) {
      FX.trail(e.centerX, e.centerY, { color: cfg.color, size: 2, life: 0.3 });
    }
  }
}

function spawnEnemy(type, arena) {
  const cfg = GAME_CONFIG.enemies.types[type];
  if (!cfg) return;
  const p = gameState.player;
  let x, y, attempts = 0;
  do {
    x = arena.x + 40 + Math.random() * Math.max(1, arena.width - 80 - cfg.size);
    y = arena.y + 40 + Math.random() * Math.max(1, arena.height - 80 - cfg.size);
    attempts++;
  } while (p && Math.hypot(x + cfg.size / 2 - p.centerX, y + cfg.size / 2 - p.centerY) < GAME_CONFIG.enemies.minSpawnDistanceFromPlayer && attempts < 30);

  gameState.enemyIdCounter++;
  gameState.enemies.push({
    id: gameState.enemyIdCounter, type,
    x, y, width: cfg.size, height: cfg.size,
    centerX: x + cfg.size / 2, centerY: y + cfg.size / 2,
    vx: 0, vy: 0, cornerRadius: cfg.cornerRadius,
    spawnAnim: 0, contactCooldown: 0,
    wanderAngle: Math.random() * Math.PI * 2, wanderTimer: 0,
    waypoints: null, wpIndex: 0, angle: 0, dead: false,
  });
  tracker.enemiesSpawned++;

  FX.ring(x + cfg.size / 2, y + cfg.size / 2, {
    size: 8, endSize: 40, life: 0.6, color: "rgba(255,255,255,0.7)",
  });
}

function damagePlayer(amount, source) {
  const p = gameState.player;
  if (!p) return;
  if (hasEffect("shield")) {
    FX.burst(p.centerX, p.centerY, 12, { color: "#38bdf8", speed: 140, size: 3, glow: true });
    return;
  }
  if (p.invulnTimer > 0) return;
  p.health = Math.max(0, p.health - amount);
  tracker.health = p.health;
  p.invulnTimer = GAME_CONFIG.player.invulnSeconds;
  p.hurtFlash = 1;
  ScreenShake.add(0.4);
  gameState.damageFlashTimer = 0.3;

  if (dom.damageFlash) {
    dom.damageFlash.classList.add("is-active");
    clearTimeout(gameState._dmgTimer);
    gameState._dmgTimer = setTimeout(() => dom.damageFlash.classList.remove("is-active"), 120);
  }

  AudioEngine.playSfx("hit");
  FX.burst(p.centerX, p.centerY, 16, { color: "#ef4444", speed: 180, size: 4, life: 0.6, glow: true });

  if (p.health <= 0) {
    triggerGameOver("Your ship was destroyed.");
  }
}

/* ==========================================================================
   COLLISION, SHRINK, HAZARDS, PICKUPS
   ========================================================================== */

function clampPlayerToArena() {
  const p = gameState.player;
  const a = gameState.arena;
  if (!p || !a) return;
  const margin = GAME_CONFIG.player.size / 2;
  const minX = a.x + margin, maxX = a.x + a.width - margin;
  const minY = a.y + margin, maxY = a.y + a.height - margin;
  if (p.x < minX) { p.x = minX; p.vx = 0; }
  if (p.x > maxX) { p.x = maxX; p.vx = 0; }
  if (p.y < minY) { p.y = minY; p.vy = 0; }
  if (p.y > maxY) { p.y = maxY; p.vy = 0; }
  p.centerX = p.x + p.width / 2;
  p.centerY = p.y + p.height / 2;
}

function checkObstacleCollisions() {
  const p = gameState.player;
  if (!p) return;
  const pRect = { x: p.x, y: p.y, width: p.width, height: p.height };
  for (const o of gameState.obstacles) {
    if (aabbOverlap(pRect, o)) {
      const overlapX = Math.min(pRect.x + pRect.width, o.x + o.width) - Math.max(pRect.x, o.x);
      const overlapY = Math.min(pRect.y + pRect.height, o.y + o.height) - Math.max(pRect.y, o.y);
      if (overlapX < overlapY) {
        if (pRect.x < o.x) p.x -= overlapX; else p.x += overlapX;
        p.vx = 0;
      } else {
        if (pRect.y < o.y) p.y -= overlapY; else p.y += overlapY;
        p.vy = 0;
      }
      p.centerX = p.x + p.width / 2;
      p.centerY = p.y + p.height / 2;
    }
  }
  for (const w of gameState.movingWalls) {
    if (aabbOverlap(pRect, w)) {
      const overlapX = Math.min(pRect.x + pRect.width, w.x + w.width) - Math.max(pRect.x, w.x);
      const overlapY = Math.min(pRect.y + pRect.height, w.y + w.height) - Math.max(pRect.y, w.y);
      if (overlapX < overlapY) {
        if (pRect.x < w.x) p.x -= overlapX; else p.x += overlapX;
      } else {
        if (pRect.y < w.y) p.y -= overlapY; else p.y += overlapY;
      }
      p.centerX = p.x + p.width / 2;
      p.centerY = p.y + p.height / 2;
      if (w.vx || w.vy) { p.vx += (w.vx || 0) * 0.5; p.vy += (w.vy || 0) * 0.5; }
    }
  }
}

function checkHazardCollisions(dt) {
  const p = gameState.player;
  if (!p || p.invulnTimer > 0) return;
  const level = tracker.currentLevel;
  if (!isAnyHazardLevel(level)) return;

  tracker.onSafePad = false;
  for (const pad of gameState.safePads) {
    if (Math.hypot(p.centerX - pad.x, p.centerY - pad.y) <= pad.radius) {
      tracker.onSafePad = true;
      pad.active = true;
      break;
    }
  }

  const rect = { x: p.x, y: p.y, width: p.width, height: p.height };

  for (const s of gameState.spikes) {
    if (aabbOverlap(rect, s)) {
      if (tracker.onSafePad && tracker.safePadTime > 0) continue;
      if (gameState.lastSpikeTick + 0.5 < tracker.levelElapsedSeconds) {
        gameState.lastSpikeTick = tracker.levelElapsedSeconds;
        damagePlayer(15, "spike");
      }
    }
  }

  const now = tracker.levelElapsedSeconds;
  for (const l of gameState.lasers) {
    const cycle = (now + l.phaseOffset) % l.cycleTime;
    const activeStart = l.chargeTime;
    const activeEnd = l.chargeTime + l.activeTime;
    if (cycle >= activeStart && cycle < activeEnd) {
      const lRect = { x: l.x, y: l.y, width: l.width, height: l.height };
      if (aabbOverlap(rect, lRect)) {
        if (tracker.onSafePad && tracker.safePadTime > 0) continue;
        if (gameState.lastLaserTick + 0.6 < now) {
          gameState.lastLaserTick = now;
          damagePlayer(18, "laser");
        }
      }
    }
  }

  for (const fh of gameState.floorHazards) {
    if (Math.hypot(p.centerX - fh.x, p.centerY - fh.y) <= fh.radius) {
      if (tracker.onSafePad) continue;
      if (gameState.lastFloorHazardTick + 0.5 < now) {
        gameState.lastFloorHazardTick = now;
        damagePlayer(fh.dps * 0.5, "floor");
      }
    }
  }

  if (tracker.onSafePad) {
    tracker.safePadTime = (tracker.safePadTime || 0) + dt;
    if (p.health < p.maxHealth) {
      p.health = Math.min(p.maxHealth, p.health + GAME_CONFIG.l3.safePadRegenPerSecond * dt);
      tracker.health = p.health;
    }
  } else {
    tracker.safePadTime = Math.max(0, (tracker.safePadTime || 0) - dt);
  }

  for (const hp of gameState.healthPacks) {
    if (!hp.active) {
      hp.respawnTimer -= dt;
      if (hp.respawnTimer <= 0) { hp.active = true; }
      continue;
    }
    if (Math.hypot(p.centerX - hp.x, p.centerY - hp.y) <= hp.radius + p.width / 2) {
      p.health = Math.min(p.maxHealth, p.health + hp.healAmount);
      tracker.health = p.health;
      tracker.healthPacksCollected++;
      hp.active = false;
      hp.respawnTimer = hp.respawnSeconds;
      spawnScorePopup("+" + hp.healAmount + " HP", hp.x, hp.y - 20, "health");
      FX.burst(hp.x, hp.y, 12, { color: "#22c55e", speed: 120, size: 3, glow: true });
      AudioEngine.playSfx("pickup");
    }
  }
}

function updateArenaShrink(dt) {
  const a = gameState.arena;
  if (!a) return;
  const level = tracker.currentLevel;

  let shrinkRate = GAME_CONFIG.shrink.default;
  let minW = GAME_CONFIG.arena.minWidth;
  let minH = GAME_CONFIG.arena.minHeight;

  if (isTutorialLevel(level)) {
    shrinkRate = GAME_CONFIG.tutorial.baseShrinkRate;
    minW = GAME_CONFIG.tutorial.minWidth;
    minH = GAME_CONFIG.tutorial.minHeight;
  } else if (isShiftingLevel(level)) {
    shrinkRate = GAME_CONFIG.l2.baseShrinkRate;
    minW = GAME_CONFIG.l2.minWidth;
    minH = GAME_CONFIG.l2.minHeight;
  } else if (isHazardZoneLevel(level)) {
    shrinkRate = GAME_CONFIG.l3.baseShrinkRate;
    minW = GAME_CONFIG.l3.minWidth;
    minH = GAME_CONFIG.l3.minHeight;
  } else if (isSurvivalLevel(level)) {
    shrinkRate = GAME_CONFIG.l4.baseShrinkRate;
    minW = GAME_CONFIG.l4.minWidth;
    minH = GAME_CONFIG.l4.minHeight;
  } else if (isUltimateLevel(level)) {
    shrinkRate = GAME_CONFIG.l5.baseShrinkRate;
    minW = GAME_CONFIG.l5.minWidth;
    minH = GAME_CONFIG.l5.minHeight;
  }

  shrinkRate = (shrinkRate / GAME_CONFIG.shrink.default) * appState.shrinkSpeed;
  shrinkRate *= getShrinkMultiplier();

  const escInterval = isUltimateLevel(level) ? 999 : GAME_CONFIG.shrink.escalationInterval;
  const esc = Math.floor(tracker.levelElapsedSeconds / escInterval);
  shrinkRate += esc * GAME_CONFIG.shrink.escalationBonus;

  if (isUltimateLevel(level)) {
    const waves = GAME_CONFIG.l5.collapseWaves;
    if (tracker.collapseWaveIndex < waves.length) {
      const wave = waves[tracker.collapseWaveIndex];
      if (tracker.levelElapsedSeconds >= wave.atSeconds && !tracker.collapseSurgeActive) {
        tracker.collapseSurgeActive = true;
        tracker.collapseSurgeTimer = 2.0;
        a.width = Math.max(minW, a.width - wave.shrinkAmount);
        a.height = Math.max(minH, a.height - wave.shrinkAmount * 0.6);
        a.x = a.centerX - a.width / 2;
        a.y = a.centerY - a.height / 2;
        ArenaAnimator.pulseCollapse();
        ArenaAnimator.sync(a);
        ScreenShake.add(0.6);
        AudioEngine.playSfx("collapse");
        if (dom.finalSurgeBanner && tracker.collapseWaveIndex === waves.length - 1) {
          dom.finalSurgeBanner.classList.remove("is-hidden");
          setTimeout(() => dom.finalSurgeBanner.classList.add("is-hidden"), 2500);
        }
        tracker.collapseWaveIndex++;
      }
    }
    if (tracker.collapseSurgeActive) {
      tracker.collapseSurgeTimer -= dt;
      if (tracker.collapseSurgeTimer <= 0) tracker.collapseSurgeActive = false;
    }
  }

  if (a.width > minW) {
    const newW = Math.max(minW, a.width - shrinkRate * dt * 2);
    a.x = a.centerX - newW / 2;
    a.width = newW;
  }
  if (a.height > minH) {
    const newH = Math.max(minH, a.height - shrinkRate * dt * 2);
    a.y = a.centerY - newH / 2;
    a.height = newH;
  }

  ArenaAnimator.sync(a);
}

function updatePickups(dt) {
  const p = gameState.player;
  if (!p) return;
  for (let i = gameState.pickups.length - 1; i >= 0; i--) {
    const pick = gameState.pickups[i];
    pick.driftAngle += dt * 0.5;
    pick.x += Math.cos(pick.driftAngle) * 8 * dt;
    pick.y += Math.sin(pick.driftAngle) * 8 * dt;
    pick.x = Math.max(gameState.arena.x + 20, Math.min(gameState.arena.x + gameState.arena.width - 20, pick.x));
    pick.y = Math.max(gameState.arena.y + 20, Math.min(gameState.arena.y + gameState.arena.height - 20, pick.y));

    const dist = Math.hypot(p.centerX - pick.x, p.centerY - pick.y);
    const collectR = p.width / 2 + pick.radius + (isTutorialLevel(tracker.currentLevel) ? 8 : 4);
    if (dist <= collectR) {
      gameState.pickups.splice(i, 1);

      tracker.streak++;
      tracker.streakTimer = GAME_CONFIG.scoring.streakWindowSeconds;
      tracker.comboMultiplier = Math.min(
        GAME_CONFIG.scoring.comboMaxMultiplier,
        1 + tracker.streak * GAME_CONFIG.scoring.orbComboStep
      );
      if (tracker.streak > 0 && tracker.streak % GAME_CONFIG.scoring.streakBonusEvery === 0) {
        addScore(GAME_CONFIG.scoring.streakBonusPoints, "pickup", { x: pick.x, y: pick.y, label: "STREAK +" + GAME_CONFIG.scoring.streakBonusPoints });
      }

      const basePoints = isTutorialLevel(tracker.currentLevel)
        ? GAME_CONFIG.scoring.orbBasePoints
        : GAME_CONFIG.scoring.orbBasePoints * tracker.comboMultiplier;
      addScore(basePoints, "pickup", { x: pick.x, y: pick.y });

      FX.burst(pick.x, pick.y, 12, { color: "#fbbf24", speed: 140, size: 3, life: 0.5, glow: true });
      FX.ring(pick.x, pick.y, { size: 10, endSize: 36, life: 0.4, color: "rgba(251,191,36,0.7)" });
      AudioEngine.playSfx("pickup", { streak: tracker.streak });
      ScreenShake.add(0.08);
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

function triggerGameOver(reason) {
  if (!GameState.isPlaying()) return;
  GameState.enter(GameStateEnum.GAME_OVER, { reason });

  const result = HighScoreStorage.submit({
    score: tracker.score,
    level: tracker.currentLevel,
    seconds: tracker.levelElapsedSeconds,
  });
  tracker.highScores = result.entries;
  tracker.bestScore = result.entries.length > 0 ? result.entries[0].score : 0;

  if (dom.gameoverReason) dom.gameoverReason.textContent = reason;
  if (dom.gameoverScore) dom.gameoverScore.textContent = Math.round(tracker.score).toLocaleString();
  if (dom.gameoverTime) dom.gameoverTime.textContent = tracker.levelElapsedSeconds.toFixed(1) + "s";
  if (dom.gameoverLevel) dom.gameoverLevel.textContent = tracker.currentLevel;
  if (dom.gameoverNewRecord) dom.gameoverNewRecord.classList.toggle("is-hidden", !result.isNewRecord);

  AudioEngine.playSfx("gameOver");
  showGameOverScreen();
  refreshMenuHighscore();
}

function triggerLevelComplete() {
  if (!GameState.isPlaying()) return;
  GameState.enter(GameStateEnum.LEVEL_COMPLETE);

  const clearBonus = isUltimateLevel(tracker.currentLevel)
    ? GAME_CONFIG.scoring.ultimateClearBonus
    : GAME_CONFIG.scoring.levelClearBonus;
  const healthBonus = Math.round(tracker.health * GAME_CONFIG.scoring.healthBonus / 100);
  const timeBonus = Math.round(tracker.remainingSeconds * GAME_CONFIG.scoring.timeBonusPerSecond);
  const totalBonus = clearBonus + healthBonus + timeBonus;

  tracker.lastBreakdown = { clear: clearBonus, health: healthBonus, time: timeBonus };
  tracker.lastLevelBonus = totalBonus;
  addScore(totalBonus, "bonus", { popup: false });

  ProgressionStorage.recordLevelComplete(tracker.currentLevel, tracker.score, tracker.levelElapsedSeconds);
  tracker.levelsCompleted++;

  const result = HighScoreStorage.submit({
    score: tracker.score,
    level: tracker.currentLevel,
    seconds: tracker.levelElapsedSeconds,
  });
  tracker.highScores = result.entries;
  tracker.bestScore = result.entries.length > 0 ? result.entries[0].score : 0;

  if (tracker.currentLevel >= MAX_LEVEL) {
    triggerVictory();
  } else {
    showLevelCompleteScreen();
  }

  AudioEngine.playSfx("victory");
  refreshMenuHighscore();
}

function triggerVictory() {
  GameState.enter(GameStateEnum.VICTORY);
  addScore(GAME_CONFIG.scoring.victoryBonus, "bonus", { popup: false });
  const result = HighScoreStorage.submit({
    score: tracker.score, level: MAX_LEVEL, seconds: tracker.elapsedSeconds,
  });
  tracker.highScores = result.entries;
  tracker.bestScore = result.entries.length > 0 ? result.entries[0].score : 0;

  if (dom.victoryScore) dom.victoryScore.textContent = Math.round(tracker.score).toLocaleString();
  if (dom.victoryTime) dom.victoryTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
  if (dom.victoryHealth) dom.victoryHealth.textContent = Math.round(tracker.health);
  if (dom.victoryLevels) dom.victoryLevels.textContent = "5/5";
  if (dom.victoryNewRecord) dom.victoryNewRecord.classList.toggle("is-hidden", !result.isNewRecord);

  AudioEngine.playSfx("victory");
  showVictoryScreen();
  refreshMenuHighscore();
}

/* ==========================================================================
   SCORE POPUPS
   ========================================================================== */

function spawnScorePopup(text, x, y, variant) {
  if (!dom.popupLayer) return;
  if (dom.popupLayer.children.length >= GAME_CONFIG.perf.maxScorePopups) {
    if (dom.popupLayer.firstChild) dom.popupLayer.removeChild(dom.popupLayer.firstChild);
  }
  const el = document.createElement("div");
  el.className = "score-popup score-popup--" + (variant || "combo");
  el.textContent = text;
  const canvas = gameState.canvas;
  const rect = canvas.getBoundingClientRect();
  const scaleX = rect.width / GAME_CONFIG.canvas.width;
  const scaleY = rect.height / GAME_CONFIG.canvas.height;
  el.style.left = (x * scaleX) + "px";
  el.style.top = (y * scaleY) + "px";
  dom.popupLayer.appendChild(el);
  setTimeout(() => el.remove(), GAME_CONFIG.render.popupBudgetMs);
}

/* ==========================================================================
   RENDER
   ========================================================================== */

function drawBackground(ctx) {
  const w = GAME_CONFIG.canvas.width;
  const h = GAME_CONFIG.canvas.height;
  const grad = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.8);
  grad.addColorStop(0, GAME_CONFIG.colors.bgCenter);
  grad.addColorStop(1, GAME_CONFIG.colors.bgEdge);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  drawGridLines(ctx, { x: 0, y: 0, width: w, height: h },
    GAME_CONFIG.render.bgGridSpacing, GAME_CONFIG.colors.bgGrid);
}

function drawArena(ctx) {
  const a = gameState.arena;
  if (!a) return;
  const anim = ArenaAnimator;
  anim.update(gameState.lastFrameDt);

  const x = anim.currentX, y = anim.currentY;
  const w = anim.currentW, h = anim.currentH;

  const dangerAlpha = 0.15 + anim.dangerPulse * 0.15;
  ctx.fillStyle = `rgba(127, 29, 29, ${dangerAlpha})`;
  ctx.fillRect(0, 0, GAME_CONFIG.canvas.width, GAME_CONFIG.canvas.height);

  traceRoundedRect(ctx, x, y, w, h, a.cornerRadius);
  ctx.fillStyle = GAME_CONFIG.colors.arenaFill;
  ctx.fill();

  ctx.save();
  traceRoundedRect(ctx, x, y, w, h, a.cornerRadius);
  ctx.clip();
  drawGridLines(ctx, { x, y, width: w, height: h },
    GAME_CONFIG.render.arenaGridSpacing, GAME_CONFIG.colors.arenaGrid);
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = GAME_CONFIG.colors.arenaCenterMark;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 8);
  ctx.lineTo(x + w / 2, y + h - 8);
  ctx.moveTo(x + 8, y + h / 2);
  ctx.lineTo(x + w - 8, y + h / 2);
  ctx.stroke();
  ctx.restore();

  traceRoundedRect(ctx, x, y, w, h, a.cornerRadius);
  ctx.strokeStyle = GAME_CONFIG.colors.arenaBorder;
  ctx.lineWidth = a.borderWidth;
  ctx.shadowColor = GAME_CONFIG.colors.arenaGlow;
  ctx.shadowBlur = 16 + anim.glowPhase * 4;
  ctx.stroke();
  ctx.shadowBlur = 0;

  drawCornerBrackets(ctx, { x, y, width: w, height: h }, 18, 4, GAME_CONFIG.colors.arenaBracket);
}

function drawPlayer(ctx) {
  const p = gameState.player;
  if (!p) return;

  const cx = p.centerX, cy = p.centerY;
  const size = p.width;
  const half = size / 2;

  if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 10) % 2 === 0) {
    ctx.globalAlpha = 0.5;
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.angle + Math.PI / 2);

  ctx.shadowColor = GAME_CONFIG.colors.playerGlow;
  ctx.shadowBlur = 20;

  if (p.isMoving && appState.playerAnimation) {
    const thrusterLen = 8 + Math.sin(gameState.fxTime * 30) * 3;
    const grad = ctx.createLinearGradient(0, half, 0, half + thrusterLen);
    grad.addColorStop(0, GAME_CONFIG.colors.thrusterInner);
    grad.addColorStop(1, GAME_CONFIG.colors.thrusterOuter);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-5, half - 2);
    ctx.lineTo(5, half - 2);
    ctx.lineTo(0, half + thrusterLen);
    ctx.closePath();
    ctx.fill();
  }

  traceRoundedRect(ctx, -half, -half, size, size, p.cornerRadius);
  const grad = ctx.createLinearGradient(0, -half, 0, half);
  grad.addColorStop(0, GAME_CONFIG.colors.playerFillTop);
  grad.addColorStop(1, GAME_CONFIG.colors.playerFillBottom);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = GAME_CONFIG.colors.playerBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = GAME_CONFIG.colors.playerCore;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = GAME_CONFIG.colors.directionPointer;
  ctx.beginPath();
  ctx.moveTo(0, -half - 4);
  ctx.lineTo(-4, -half + 2);
  ctx.lineTo(4, -half + 2);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  if (p.hurtFlash > 0) {
    ctx.save();
    ctx.globalAlpha = p.hurtFlash * 0.6;
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(cx, cy, half + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    p.hurtFlash = Math.max(0, p.hurtFlash - gameState.lastFrameDt * 4);
  }

  ctx.globalAlpha = 1;

  if (hasEffect("shield")) {
    const pulse = 1 + Math.sin(gameState.fxTime * 6) * 0.05;
    ctx.save();
    ctx.strokeStyle = GAME_CONFIG.colors.powerShieldMid;
    ctx.lineWidth = 2;
    ctx.shadowColor = GAME_CONFIG.colors.powerShieldGlow;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(cx, cy, (half + 8) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawObstacles(ctx) {
  for (const o of gameState.obstacles) {
    ctx.fillStyle = GAME_CONFIG.colors.obstacleFill;
    ctx.strokeStyle = GAME_CONFIG.colors.obstacleEdge;
    ctx.lineWidth = 1.5;
    traceRoundedRect(ctx, o.x, o.y, o.width, o.height, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = GAME_CONFIG.colors.obstacleHighlight;
    ctx.fillRect(o.x + 4, o.y + 4, Math.max(0, o.width - 8), 2);
  }
}

function drawMovingWalls(ctx) {
  for (const w of gameState.movingWalls) {
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.movingWallGlow;
    ctx.shadowBlur = 12;
    traceRoundedRect(ctx, w.x, w.y, w.width, w.height, 4);
    ctx.fillStyle = GAME_CONFIG.colors.movingWallFill;
    ctx.fill();
    ctx.strokeStyle = GAME_CONFIG.colors.movingWallEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = GAME_CONFIG.colors.movingWallStripe;
    if (w.axis === "x") {
      for (let i = 6; i < w.width - 6; i += 12) ctx.fillRect(w.x + i, w.y + 4, 6, Math.max(0, w.height - 8));
    } else {
      for (let i = 6; i < w.height - 6; i += 12) ctx.fillRect(w.x + 4, w.y + i, Math.max(0, w.width - 8), 6);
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
    ctx.shadowBlur = 0;
    const spikes = 4;
    const sw = s.width / spikes;
    for (let i = 0; i < spikes; i++) {
      ctx.beginPath();
      ctx.moveTo(s.x + i * sw, s.y + s.height);
      ctx.lineTo(s.x + i * sw + sw / 2, s.y);
      ctx.lineTo(s.x + (i + 1) * sw, s.y + s.height);
      ctx.closePath();
      ctx.fillStyle = GAME_CONFIG.colors.spikeTip;
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawLasers(ctx) {
  const now = tracker.levelElapsedSeconds;
  for (const l of gameState.lasers) {
    const cycle = (now + l.phaseOffset) % l.cycleTime;
    const active = cycle >= l.chargeTime && cycle < l.chargeTime + l.activeTime;
    const charging = cycle < l.chargeTime;
    ctx.save();
    if (active) {
      ctx.shadowColor = l.color === "magenta" ? GAME_CONFIG.colors.laserMagentaGlow : GAME_CONFIG.colors.laserBeamGlow;
      ctx.shadowBlur = 20;
      ctx.fillStyle = l.color === "magenta" ? GAME_CONFIG.colors.laserMagentaMid : GAME_CONFIG.colors.laserBeamMid;
      ctx.fillRect(l.x, l.y, l.width, l.height);
      ctx.fillStyle = l.color === "magenta" ? GAME_CONFIG.colors.laserMagentaCore : GAME_CONFIG.colors.laserBeamCore;
      if (l.axis === "x") ctx.fillRect(l.x + 2, l.y, Math.max(0, l.width - 4), l.height);
      else ctx.fillRect(l.x, l.y + 2, l.width, Math.max(0, l.height - 4));
    } else if (charging) {
      ctx.strokeStyle = GAME_CONFIG.colors.laserChargeColor;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      if (l.axis === "x") {
        ctx.beginPath();
        ctx.moveTo(l.x + l.width / 2, l.y);
        ctx.lineTo(l.x + l.width / 2, l.y + l.height);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(l.x, l.y + l.height / 2);
        ctx.lineTo(l.x + l.width, l.y + l.height / 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawFloorHazards(ctx) {
  for (const fh of gameState.floorHazards) {
    const pulse = 1 + Math.sin(gameState.fxTime * 3 + fh.phase) * 0.08;
    ctx.save();
    const grad = ctx.createRadialGradient(fh.x, fh.y, 0, fh.x, fh.y, fh.radius * pulse);
    if (fh.color === "magma") {
      grad.addColorStop(0, GAME_CONFIG.colors.floorMagmaCore);
      grad.addColorStop(1, GAME_CONFIG.colors.floorMagmaEdge);
    } else {
      grad.addColorStop(0, GAME_CONFIG.colors.floorToxicCore);
      grad.addColorStop(1, GAME_CONFIG.colors.floorToxicEdge);
    }
    ctx.fillStyle = grad;
    ctx.shadowColor = fh.color === "magma" ? GAME_CONFIG.colors.floorMagmaGlow : GAME_CONFIG.colors.floorToxicGlow;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(fh.x, fh.y, fh.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawSafePads(ctx) {
  for (const pad of gameState.safePads) {
    const pulse = 1 + Math.sin(gameState.fxTime * 4 + pad.pulse) * 0.08;
    ctx.save();
    ctx.strokeStyle = pad.active ? GAME_CONFIG.colors.safePadActive : GAME_CONFIG.colors.safePadRing;
    ctx.lineWidth = 2;
    ctx.shadowColor = GAME_CONFIG.colors.safePadGlow;
    ctx.shadowBlur = pad.active ? 20 : 10;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = GAME_CONFIG.colors.safePadFill;
    ctx.fill();
    ctx.restore();
  }
}

function drawHealthPacks(ctx) {
  for (const hp of gameState.healthPacks) {
    if (!hp.active) continue;
    const bob = Math.sin(gameState.fxTime * 3) * 2;
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.healthPackGlow;
    ctx.shadowBlur = 12;
    ctx.fillStyle = GAME_CONFIG.colors.healthPackMid;
    ctx.beginPath();
    ctx.arc(hp.x, hp.y + bob, hp.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = GAME_CONFIG.colors.healthPackCross;
    ctx.fillRect(hp.x - 2, hp.y + bob - 7, 4, 14);
    ctx.fillRect(hp.x - 7, hp.y + bob - 2, 14, 4);
    ctx.restore();
  }
}

function drawPickups(ctx) {
  for (const pick of gameState.pickups) {
    const visual = collectibleVisual(pick.id, gameState.fxTime, pick.y);
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.orbGlow;
    ctx.shadowBlur = 12;
    const grad = ctx.createRadialGradient(pick.x, visual.y, 0, pick.x, visual.y, pick.radius);
    grad.addColorStop(0, GAME_CONFIG.colors.orbCore);
    grad.addColorStop(0.6, GAME_CONFIG.colors.orbMid);
    grad.addColorStop(1, GAME_CONFIG.colors.orbEdge);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pick.x, visual.y, pick.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }
}

function drawPowerups(ctx) {
  for (const pu of gameState.powerups) {
    if (!pu.active) continue;
    const scale = pu.spawnAnim < 1 ? pu.spawnAnim : 1;
    const bob = Math.sin(gameState.fxTime * 3 + pu.id) * 2;
    const colors = {
      health: [GAME_CONFIG.colors.powerHealthCore, GAME_CONFIG.colors.powerHealthMid, GAME_CONFIG.colors.powerHealthGlow],
      shield: [GAME_CONFIG.colors.powerShieldCore, GAME_CONFIG.colors.powerShieldMid, GAME_CONFIG.colors.powerShieldGlow],
      speed: [GAME_CONFIG.colors.powerSpeedCore, GAME_CONFIG.colors.powerSpeedMid, GAME_CONFIG.colors.powerSpeedGlow],
      multiplier: [GAME_CONFIG.colors.powerMultiplierCore, GAME_CONFIG.colors.powerMultiplierMid, GAME_CONFIG.colors.powerMultiplierGlow],
      slowShrink: [GAME_CONFIG.colors.powerSlowShrinkCore, GAME_CONFIG.colors.powerSlowShrinkMid, GAME_CONFIG.colors.powerSlowShrinkGlow],
    };
    const c = colors[pu.type] || colors.shield;
    ctx.save();
    ctx.translate(pu.x, pu.y + bob);
    ctx.scale(scale, scale);
    ctx.shadowColor = c[2];
    ctx.shadowBlur = 16;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, pu.radius);
    grad.addColorStop(0, c[0]);
    grad.addColorStop(0.7, c[1]);
    grad.addColorStop(1, c[2]);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, pu.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }
}

function drawEnemies(ctx) {
  for (const e of gameState.enemies) {
    if (e.spawnAnim < 1) {
      ctx.save();
      ctx.globalAlpha = e.spawnAnim;
      ctx.strokeStyle = GAME_CONFIG.colors.spawnTelegraph;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      traceRoundedRect(ctx, e.x, e.y, e.width, e.height, e.cornerRadius);
      ctx.stroke();
      ctx.restore();
      continue;
    }

    const colorMap = {
      drone: [GAME_CONFIG.colors.droneFill, GAME_CONFIG.colors.droneEdge, GAME_CONFIG.colors.droneCore, GAME_CONFIG.colors.droneGlow],
      sentry: [GAME_CONFIG.colors.sentryFill, GAME_CONFIG.colors.sentryEdge, GAME_CONFIG.colors.sentryCore, GAME_CONFIG.colors.sentryGlow],
      hunter: [GAME_CONFIG.colors.hunterFill, GAME_CONFIG.colors.hunterEdge, GAME_CONFIG.colors.hunterCore, GAME_CONFIG.colors.hunterGlow],
      wanderer: [GAME_CONFIG.colors.wandererFill, GAME_CONFIG.colors.wandererEdge, GAME_CONFIG.colors.wandererCore, GAME_CONFIG.colors.wandererGlow],
    };
    const c = colorMap[e.type] || colorMap.drone;

    ctx.save();
    ctx.shadowColor = c[3];
    ctx.shadowBlur = 14;
    traceRoundedRect(ctx, e.x, e.y, e.width, e.height, e.cornerRadius);
    ctx.fillStyle = c[0];
    ctx.fill();
    ctx.strokeStyle = c[1];
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.fillStyle = c[2];
    ctx.beginPath();
    ctx.arc(e.centerX, e.centerY, e.width * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawRotators(ctx) {
  for (const r of gameState.rotators) {
    const cx = gameState.arena.centerX + r.offsetX;
    const cy = gameState.arena.centerY + r.offsetY;
    r.angle += r.angularSpeed * gameState.lastFrameDt;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(r.angle);
    ctx.shadowColor = GAME_CONFIG.colors.rotatorGlow;
    ctx.shadowBlur = 14;
    ctx.fillStyle = GAME_CONFIG.colors.rotatorFill;
    ctx.strokeStyle = GAME_CONFIG.colors.rotatorEdge;
    ctx.lineWidth = 2;
    traceRoundedRect(ctx, -r.armLength, -r.barThickness / 2, r.armLength * 2, r.barThickness, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = GAME_CONFIG.colors.rotatorTip;
    ctx.beginPath();
    ctx.arc(-r.armLength, 0, r.tipRadius, 0, Math.PI * 2);
    ctx.arc(r.armLength, 0, r.tipRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function updateMovingWalls(dt) {
  const arena = gameState.arena;
  if (!arena) return;
  for (const w of gameState.movingWalls) {
    const t = tracker.levelElapsedSeconds;
    const off = Math.sin((t / w.period) * Math.PI * 2 + w.phase) * w.amp;
    const prevX = w.x, prevY = w.y;
    if (w.axis === "x") {
      w.x = arena.centerX + w.offsetX + off - w.width / 2;
      w.y = arena.centerY + w.offsetY - w.height / 2;
    } else {
      w.y = arena.centerY + w.offsetY + off - w.height / 2;
      w.x = arena.centerX + w.offsetX - w.width / 2;
    }
    w.right = w.x + w.width;
    w.bottom = w.y + w.height;
    w.vx = (w.x - prevX) / Math.max(dt, 0.001);
    w.vy = (w.y - prevY) / Math.max(dt, 0.001);
  }
}

/* ==========================================================================
   INPUT
   ========================================================================== */

function updatePlayerMovement(dt) {
  const p = gameState.player;
  if (!p) return;

  let dx = 0, dy = 0;
  if (gameState.keys.has("w") || gameState.keys.has("arrowup")) dy -= 1;
  if (gameState.keys.has("s") || gameState.keys.has("arrowdown")) dy += 1;
  if (gameState.keys.has("a") || gameState.keys.has("arrowleft")) dx -= 1;
  if (gameState.keys.has("d") || gameState.keys.has("arrowright")) dx += 1;

  const len = Math.hypot(dx, dy);
  if (len > 0) { dx /= len; dy /= len; }

  const speed = appState.playerSpeed * getEffectMultiplier();
  const accel = GAME_CONFIG.player.acceleration;
  const decel = GAME_CONFIG.player.deceleration;

  if (len > 0) {
    p.vx += dx * accel * dt;
    p.vy += dy * accel * dt;
    const vlen = Math.hypot(p.vx, p.vy);
    if (vlen > speed) { p.vx = (p.vx / vlen) * speed; p.vy = (p.vy / vlen) * speed; }
    p.isMoving = true;
    p.targetAngle = Math.atan2(dy, dx);
    p.facing.x = dx; p.facing.y = dy;
  } else {
    p.isMoving = false;
    const vlen = Math.hypot(p.vx, p.vy);
    if (vlen > 0) {
      const dec = Math.min(vlen, decel * dt);
      p.vx -= (p.vx / vlen) * dec;
      p.vy -= (p.vy / vlen) * dec;
    }
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.centerX = p.x + p.width / 2;
  p.centerY = p.y + p.height / 2;

  let angleDiff = p.targetAngle - p.angle;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
  p.angle += angleDiff * Math.min(1, dt * GAME_CONFIG.player.rotationEase);

  if (p.invulnTimer > 0) p.invulnTimer -= dt;

  if (p.isMoving && appState.playerAnimation && Math.random() < dt * 20) {
    FX.trail(
      p.centerX - Math.cos(p.angle) * 12,
      p.centerY - Math.sin(p.angle) * 12,
      { color: GAME_CONFIG.colors.thrusterOuter, size: 2.5, life: 0.3, vx: -p.vx * 0.2, vy: -p.vy * 0.2 }
    );
  }
}

/* ==========================================================================
   GAME LOOP
   ========================================================================== */

function update(dt) {
  gameState.fxTime += dt;
  gameState.lastFrameDt = dt;
  FX.update(dt);
  ScreenShake.update(dt);
  ArenaAnimator.update(dt);

  if (GameState.isPlaying()) {
    tracker.levelElapsedSeconds += dt;
    tracker.elapsedSeconds += dt;
    tracker.remainingSeconds = Math.max(0, tracker.levelDuration - tracker.levelElapsedSeconds);

    tracker.survivalPopupTimer += dt;
    tracker.scoreAccumulator += dt;
    if (tracker.scoreAccumulator >= 1) {
      tracker.scoreAccumulator -= 1;
      addScore(GAME_CONFIG.scoring.perSecond, "survival", { popup: false });
    }
    if (tracker.survivalPopupTimer >= GAME_CONFIG.scoring.survivalPopupInterval) {
      tracker.survivalPopupTimer = 0;
      if (gameState.player) {
        spawnScorePopup("+" + (GAME_CONFIG.scoring.perSecond * GAME_CONFIG.scoring.survivalPopupInterval), 60, 60, "survival");
      }
    }

    updatePlayerMovement(dt);
    clampPlayerToArena();
    checkObstacleCollisions();
    updateMovingWalls(dt);
    updateArenaShrink(dt);
    checkHazardCollisions(dt);
    updatePickups(dt);
    updateStreak(dt);
    updateEnemies(dt);
    updatePowerups(dt);
    updatePowerupTimers(dt);

    const p = gameState.player;
    const a = gameState.arena;
    if (p && a) {
      if (p.x < a.x || p.x + p.width > a.x + a.width ||
          p.y < a.y || p.y + p.height > a.y + a.height) {
        damagePlayer(30 * dt, "zone");
      }
    }

    const secLeft = Math.ceil(tracker.remainingSeconds);
    if (secLeft !== tracker.lastCountdownSecond) {
      tracker.lastCountdownSecond = secLeft;
      if (secLeft <= 5 && secLeft > 0) AudioEngine.playSfx("countdown", { urgent: true });
    }

    if (tracker.remainingSeconds <= 0) {
      triggerLevelComplete();
    }

    recomputeTracker();
  }

  if (gameState.damageFlashTimer > 0) {
    gameState.damageFlashTimer -= dt;
  }
}

function render() {
  const ctx = gameState.ctx;
  const canvas = gameState.canvas;
  if (!ctx || !canvas || gameState.contextLost) return;

  ctx.save();
  ScreenShake.apply(ctx);

  drawBackground(ctx);

  if (GameState.isPlaying() || GameState.isPaused() || GameState.is(GameStateEnum.LEVEL_COMPLETE) ||
      GameState.is(GameStateEnum.GAME_OVER) || GameState.is(GameStateEnum.VICTORY)) {
    drawArena(ctx);

    if (gameState.arena) {
      ctx.save();
      traceRoundedRect(ctx, gameState.arena.x, gameState.arena.y,
        gameState.arena.width, gameState.arena.height, gameState.arena.cornerRadius);
      ctx.clip();

      drawFloorHazards(ctx);
      drawSafePads(ctx);
      drawObstacles(ctx);
      drawMovingWalls(ctx);
      drawSpikes(ctx);
      drawLasers(ctx);
      drawRotators(ctx);
      drawHealthPacks(ctx);
      FX.drawLayer(ctx, "behind");
      drawPickups(ctx);
      drawPowerups(ctx);
      drawEnemies(ctx);
      drawPlayer(ctx);
      FX.drawLayer(ctx, "normal");
      FX.drawLayer(ctx, "front");

      ctx.restore();
    }
  } else {
    FX.drawLayer(ctx, "behind");
    FX.drawLayer(ctx, "normal");
    FX.drawLayer(ctx, "front");
  }

  ctx.restore();
}

function gameLoop(timestamp) {
  if (!gameState.isRunning) return;
  const dt = Math.min(0.05, gameState.lastTimestamp ? (timestamp - gameState.lastTimestamp) / 1000 : 1 / 60);
  gameState.lastTimestamp = timestamp;

  gameState.fpsAccumulator += dt;
  gameState.fpsFrames++;
  if (gameState.fpsAccumulator >= GAME_CONFIG.render.fpsSampleWindow) {
    gameState.fps = Math.round(gameState.fpsFrames / gameState.fpsAccumulator);
    gameState.fpsAccumulator = 0;
    gameState.fpsFrames = 0;
  }

  FX.beginFrame(GAME_CONFIG.perf.particleBudgetPerFrame);
  update(dt);
  render();
  updateHUD();
  updateDebugPanel();

  gameState.animationFrameId = requestAnimationFrame(gameLoop);
}

/* ==========================================================================
   HUD UPDATES
   ========================================================================== */

function updateHUD() {
  if (!dom.hud) return;
  const active = GameState.isPlaying() || GameState.isPaused();
  dom.hud.classList.toggle("is-hidden", !active);

  if (!active) return;

  if (dom.hudLevel) dom.hudLevel.textContent = tracker.currentLevel;
  if (dom.hudScore) dom.hudScore.textContent = Math.round(tracker.displayScore).toLocaleString();
  if (dom.hudCombo) dom.hudCombo.textContent = "×" + tracker.comboMultiplier.toFixed(1);
  if (dom.hudTimer) dom.hudTimer.textContent = tracker.remainingSeconds.toFixed(1) + "s";
  if (dom.hudHealth) {
    dom.hudHealth.textContent = Math.round(tracker.health);
    dom.hudHealth.style.color = tracker.health <= 25 ? "#ef4444" : tracker.health <= 60 ? "#f59e0b" : "#22c55e";
  }
  if (dom.hudFps) dom.hudFps.textContent = gameState.fps;
  if (dom.hudFpsItem) dom.hudFpsItem.style.display = appState.fpsVisible ? "" : "none";

  if (dom.hudSurvivalFill) dom.hudSurvivalFill.style.width = (tracker.survival * 100) + "%";
  if (dom.hudSurvivalPct) dom.hudSurvivalPct.textContent = Math.round(tracker.survival * 100) + "%";
  if (dom.hudSurvivalStatus) dom.hudSurvivalStatus.textContent = tracker.survivalLabel;
  if (dom.hudShrinkFill) dom.hudShrinkFill.style.width = (tracker.shrinkProgress * 100) + "%";
  if (dom.hudShrinkPct) dom.hudShrinkPct.textContent = Math.round(tracker.shrinkProgress * 100) + "%";
  if (dom.hudArenaSize && gameState.arena) {
    dom.hudArenaSize.textContent = Math.round(gameState.arena.width) + " × " + Math.round(gameState.arena.height);
  }
  if (dom.hudStreak) dom.hudStreak.textContent = tracker.streak;
  if (dom.hudStreakFill) dom.hudStreakFill.style.width = Math.min(100, (tracker.streak / GAME_CONFIG.scoring.streakMax) * 100) + "%";
  if (dom.hudStreakStatus) dom.hudStreakStatus.textContent = tracker.streak > 0 ? "×" + tracker.comboMultiplier.toFixed(1) : "No streak";

  updateChip(dom.chipShield, dom.chipShieldTimer, dom.chipShieldFill, tracker.effects.shield, tracker.effectMax.shield);
  updateChip(dom.chipSpeed, dom.chipSpeedTimer, dom.chipSpeedFill, tracker.effects.speed, tracker.effectMax.speed);
  updateChip(dom.chipMultiplier, dom.chipMultiplierTimer, dom.chipMultiplierFill, tracker.effects.multiplier, tracker.effectMax.multiplier);
  updateChip(dom.chipSlowShrink, dom.chipSlowShrinkTimer, dom.chipSlowShrinkFill, tracker.effects.slowShrink, tracker.effectMax.slowShrink);
}

function updateChip(chip, timer, fill, value, max) {
  if (!chip || !timer || !fill) return;
  if (value > 0) {
    chip.classList.add("is-active");
    timer.textContent = value.toFixed(1) + "s";
    fill.style.width = (value / max * 100) + "%";
  } else {
    chip.classList.remove("is-active");
  }
}

function updateDebugPanel() {
  if (!dom.debugPanel) return;
  dom.debugPanel.classList.toggle("is-hidden", !appState.collisionDebug);
  if (!appState.collisionDebug) return;
  const p = gameState.player;
  const a = gameState.arena;
  dom.debugPanel.textContent =
    `FPS: ${gameState.fps} | DPR: ${gameState.dpr.toFixed(1)}\n` +
    `Player: (${p ? Math.round(p.centerX) : 0}, ${p ? Math.round(p.centerY) : 0})\n` +
    `Arena: ${a ? Math.round(a.width) + "×" + Math.round(a.height) : "N/A"}\n` +
    `Enemies: ${gameState.enemies.length}\n` +
    `Pickups: ${gameState.pickups.length}\n` +
    `Powerups: ${gameState.powerups.filter(x => x.active).length}\n` +
    `Particles: ${FX.activeCount()}`;
}

/* ==========================================================================
   MENU / SCREEN MANAGEMENT
   ========================================================================== */

function showScreen(name) {
  if (!dom.overlay) return;
  dom.overlay.classList.remove("is-hidden");
  Object.values(dom.screens).forEach(s => s && s.classList.remove("is-active"));
  const target = dom.screens[name];
  if (target) target.classList.add("is-active");
  appState.currentScreen = name;
  if (!appState.screenHistory.length || appState.screenHistory[appState.screenHistory.length - 1] !== name) {
    appState.screenHistory.push(name);
  }

  if (name === "main") refreshMenuHighscore();
  if (name === "levels") renderLevelGrid();
  if (name === "leaderboard") renderLeaderboard();
}

function hideOverlay() {
  if (dom.overlay) dom.overlay.classList.add("is-hidden");
}

function refreshMenuHighscore() {
  if (dom.menuHighscoreValue) {
    const hs = HighScoreStorage.load();
    dom.menuHighscoreValue.textContent = hs.length > 0 ? hs[0].score.toLocaleString() : "0";
  }
}

function renderLevelGrid() {
  if (!dom.levelGrid) return;
  dom.levelGrid.innerHTML = "";
  const prog = ProgressionStorage.load();
  for (const level of LEVELS) {
    const entry = prog.levels[level.id] || {};
    const unlocked = entry.unlocked || level.id === 1;
    const completed = entry.completed;
    const card = document.createElement("button");
    card.className = "level-card" + (unlocked ? "" : " is-locked") + (completed ? " is-completed" : "");
    card.disabled = !unlocked;
    card.innerHTML = `
      <div class="level-card-head">
        <span class="level-card-icon">${level.icon}</span>
        <span class="level-card-number">LVL ${level.id}</span>
      </div>
      <div class="level-card-name">${level.name}</div>
      <div class="level-card-desc">${level.description}</div>
      <div class="level-card-meta">
        <span class="level-difficulty difficulty-${level.difficulty}">${level.difficultyLabel}</span>
        <span>${entry.bestScore ? "Best: " + entry.bestScore.toLocaleString() : unlocked ? "Play" : "Locked"}</span>
      </div>
    `;
    if (unlocked) {
      card.addEventListener("click", () => {
        AudioEngine.playSfx("click");
        startLevel(level.id);
      });
    } else {
      card.addEventListener("click", () => AudioEngine.playSfx("locked"));
    }
    dom.levelGrid.appendChild(card);
  }
}

function renderLeaderboard() {
  if (!dom.leaderboardList) return;
  dom.leaderboardList.innerHTML = "";
  const hs = HighScoreStorage.load();
  if (hs.length === 0) {
    dom.leaderboardList.innerHTML = '<div class="leaderboard-empty">No scores yet — play your first game!</div>';
    return;
  }
  hs.forEach((e, i) => {
    const div = document.createElement("div");
    div.className = "leaderboard-entry";
    const date = new Date(e.date);
    div.innerHTML = `
      <span class="leaderboard-rank">#${i + 1}</span>
      <div class="leaderboard-info">
        <span class="leaderboard-score">${e.score.toLocaleString()}</span>
        <span class="leaderboard-meta">Level ${e.level} · ${e.seconds.toFixed(1)}s · ${date.toLocaleDateString()}</span>
      </div>
    `;
    dom.leaderboardList.appendChild(div);
  });
}

function showPauseScreen() {
  if (dom.pauseSubtitle) dom.pauseSubtitle.textContent = `Level ${tracker.currentLevel} — ${getLevelDef(tracker.currentLevel).name}`;
  if (dom.pauseScore) dom.pauseScore.textContent = Math.round(tracker.score).toLocaleString();
  if (dom.pauseTimeLeft) dom.pauseTimeLeft.textContent = tracker.remainingSeconds.toFixed(1) + "s";
  if (dom.pauseHealth) dom.pauseHealth.textContent = Math.round(tracker.health);
  showScreen("pause");
}

function showGameOverScreen() {
  showScreen("gameover");
}

function showLevelCompleteScreen() {
  if (dom.levelCompleteTitle) {
    dom.levelCompleteTitle.textContent = isTutorialLevel(tracker.currentLevel) ? "Training Complete" : "Level Complete";
  }
  if (dom.levelCompleteSubtitle) {
    dom.levelCompleteSubtitle.textContent = `You survived Level ${tracker.currentLevel} — ${getLevelDef(tracker.currentLevel).name}!`;
  }
  if (dom.levelCompleteScore) dom.levelCompleteScore.textContent = Math.round(tracker.score).toLocaleString();
  if (dom.levelCompleteTime) dom.levelCompleteTime.textContent = tracker.levelElapsedSeconds.toFixed(1) + "s";
  if (dom.levelCompleteHealth) dom.levelCompleteHealth.textContent = Math.round(tracker.health);
  if (dom.breakClear) dom.breakClear.textContent = "+" + tracker.lastBreakdown.clear;
  if (dom.breakHealth) dom.breakHealth.textContent = "+" + tracker.lastBreakdown.health;
  if (dom.breakTime) dom.breakTime.textContent = "+" + tracker.lastBreakdown.time;
  if (dom.bonusValue) dom.bonusValue.textContent = "+" + tracker.lastLevelBonus;
  if (dom.tutorialCongrats) {
    dom.tutorialCongrats.classList.toggle("is-hidden", !isTutorialLevel(tracker.currentLevel));
  }
  if (dom.nextLevelBtn) {
    dom.nextLevelBtn.style.display = tracker.currentLevel < MAX_LEVEL ? "" : "none";
  }
  showScreen("levelcomplete");
}

function showVictoryScreen() {
  showScreen("victory");
}

/* ==========================================================================
   GAME FLOW
   ========================================================================== */

function startLevel(levelId) {
  resetTrackerForLevel(levelId);

  gameState.arena = createArenaState(levelId);
  gameState.player = createPlayerState(gameState.arena);
  ArenaAnimator.sync(gameState.arena, true);
  ArenaAnimator.glowPhase = 0;
  ArenaAnimator.dangerPulse = 0;
  ArenaAnimator.collapseFlash = 0;
  ArenaAnimator.warningPulse = 0;

  buildObstaclesForLevel(levelId, gameState.arena);
  buildMovingWallsForLevel(levelId, gameState.arena);
  buildRotatorsForLevel(levelId, gameState.arena);
  buildHazardZoneForLevel(levelId, gameState.arena);
  buildPowerupsForLevel(levelId, gameState.arena);
  buildEnemySpawnEventsForLevel(levelId);
  buildPickupsForLevel(levelId, gameState.arena);

  gameState.enemies = [];
  gameState.enemyIdCounter = 0;
  gameState.scoreAccumulator = 0;
  gameState.lastFloorHazardTick = 0;
  gameState.lastSpikeTick = 0;
  gameState.lastLaserTick = 0;
  gameState.lastHealthPackTick = 0;
  gameState.damageFlashTimer = 0;
  gameState.hitStopTimer = 0;
  gameState.fxTime = 0;
  gameState.timeScale = 1;
  gameState.pauseOverlayActive = false;
  gameState.previousStateBeforePause = null;
  if (gameState.transitionTimer) clearTimeout(gameState.transitionTimer);
  gameState.pendingLevelStart = null;

  FX.reset();
  ScreenShake.reset();

  GameState.enter(GameStateEnum.PLAYING);
  hideOverlay();
  if (dom.hud) dom.hud.classList.remove("is-hidden");

  AudioEngine.playSfx("click");
  if (appState.musicEnabled) AudioEngine.startMusic();

  if (dom.statusElement) dom.statusElement.textContent = `Level ${levelId} — ${getLevelDef(levelId).name}`;

  if (isTutorialLevel(levelId)) {
    tracker.tutorialVisible = true;
    showTutorialHint(0);
  }
}

function showTutorialHint(index) {
  if (!isTutorialLevel(tracker.currentLevel)) return;
  const hints = GAME_CONFIG.tutorial.hints;
  if (index >= hints.length) {
    if (dom.tutorialBanner) dom.tutorialBanner.classList.add("is-hidden");
    return;
  }
  const hint = hints[index];
  tracker.tutorialHintIndex = index;
  if (dom.tutorialBanner) dom.tutorialBanner.classList.remove("is-hidden");
  if (dom.tutorialTitle) dom.tutorialTitle.textContent = hint.title;
  if (dom.tutorialHint) dom.tutorialHint.textContent = hint.text;

  const duration = hint.duration >= 9999 ? 8000 : hint.duration * 1000;
  clearTimeout(gameState._tutorialTimer);
  gameState._tutorialTimer = setTimeout(() => {
    if (GameState.isPlaying() && isTutorialLevel(tracker.currentLevel)) {
      showTutorialHint(index + 1);
    }
  }, duration);
}

function startNewGame(startAtLevel = 1) {
  resetTrackerForSession(startAtLevel);
  startLevel(startAtLevel);
}

function nextLevel() {
  if (tracker.currentLevel >= MAX_LEVEL) {
    triggerVictory();
    return;
  }
  startLevel(tracker.currentLevel + 1);
}

function restartCurrentLevel() {
  startLevel(tracker.currentLevel);
}

function goToMainMenu() {
  GameState.enter(GameStateEnum.MENU);
  if (dom.hud) dom.hud.classList.add("is-hidden");
  if (dom.tutorialBanner) dom.tutorialBanner.classList.add("is-hidden");
  if (dom.dangerBanner) dom.dangerBanner.classList.add("is-hidden");
  if (dom.finalSurgeBanner) dom.finalSurgeBanner.classList.add("is-hidden");
  showScreen("main");
  AudioEngine.stopMusic();
  if (dom.statusElement) dom.statusElement.textContent = "Ready — Phase 20 Final Release";
}

function pauseGame() {
  if (!GameState.isPlaying()) return;
  GameState.enter(GameStateEnum.PAUSED);
  showPauseScreen();
  if (dom.tutorialBanner) dom.tutorialBanner.classList.add("is-hidden");
}

function resumeGame() {
  if (!GameState.isPaused()) return;
  GameState.enter(GameStateEnum.PLAYING);
  hideOverlay();
  if (dom.hud) dom.hud.classList.remove("is-hidden");
}

/* ==========================================================================
   STATE ENTER HANDLER
   ========================================================================== */

function onStateEnter(newState, payload, prevState) {
  switch (newState) {
    case GameStateEnum.MENU:
      if (dom.hud) dom.hud.classList.add("is-hidden");
      if (dom.tutorialBanner) dom.tutorialBanner.classList.add("is-hidden");
      break;
    case GameStateEnum.PLAYING:
      break;
    case GameStateEnum.PAUSED:
      break;
    case GameStateEnum.LEVEL_COMPLETE:
      if (dom.hud) dom.hud.classList.add("is-hidden");
      break;
    case GameStateEnum.GAME_OVER:
      if (dom.hud) dom.hud.classList.add("is-hidden");
      break;
    case GameStateEnum.VICTORY:
      if (dom.hud) dom.hud.classList.add("is-hidden");
      break;
  }
}

/* ==========================================================================
   INPUT HANDLERS
   ========================================================================== */

function handleKeyDown(e) {
  const key = e.key.toLowerCase();

  if (key === "escape" || key === "p") {
    if (GameState.isPlaying()) { pauseGame(); e.preventDefault(); return; }
    if (GameState.isPaused()) { resumeGame(); e.preventDefault(); return; }
  }

  if (GameState.isPlaying()) {
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      e.preventDefault();
      gameState.keys.add(key);
    }
  }
}

function handleKeyUp(e) {
  const key = e.key.toLowerCase();
  gameState.keys.delete(key);
}

function handleMenuAction(action) {
  AudioEngine.playSfx("click");
  switch (action) {
    case "start": startNewGame(1); break;
    case "levels": showScreen("levels"); break;
    case "leaderboard": showScreen("leaderboard"); break;
    case "instructions": showScreen("instructions"); break;
    case "credits": showScreen("credits"); break;
    case "settings": showScreen("settings"); break;
    case "back": {
      appState.screenHistory.pop();
      showScreen("main");
      break;
    }
    case "resume": resumeGame(); break;
    case "restartlevel": restartCurrentLevel(); break;
    case "restartgame": startNewGame(1); break;
    case "mainmenu": goToMainMenu(); break;
    case "nextlevel": nextLevel(); break;
    case "confirm-yes": Confirm.answer(true); break;
    case "confirm-no": Confirm.answer(false); break;
    case "sound": toggleSound(); break;
    case "music": toggleMusic(); break;
    case "fps": toggleFps(); break;
    case "anim": toggleAnim(); break;
    case "warn": toggleWarn(); break;
    case "debug": toggleDebug(); break;
  }
}

function toggleSound() {
  appState.soundEnabled = !appState.soundEnabled;
  AudioEngine.setMuted(!appState.soundEnabled);
  updateToggleButtons();
  if (appState.soundEnabled) AudioEngine.playSfx("click");
}

function toggleMusic() {
  appState.musicEnabled = !appState.musicEnabled;
  if (appState.musicEnabled && GameState.isPlaying()) AudioEngine.startMusic();
  else AudioEngine.stopMusic();
  updateToggleButtons();
}

function toggleFps() {
  appState.fpsVisible = !appState.fpsVisible;
  updateToggleButtons();
}

function toggleAnim() {
  appState.playerAnimation = !appState.playerAnimation;
  updateToggleButtons();
}

function toggleWarn() {
  appState.shrinkWarnings = !appState.shrinkWarnings;
  updateToggleButtons();
}

function toggleDebug() {
  appState.collisionDebug = !appState.collisionDebug;
  if (dom.debugPanel) dom.debugPanel.classList.toggle("is-hidden", !appState.collisionDebug);
  updateToggleButtons();
}

function updateToggleButtons() {
  if (dom.soundToggleMain) dom.soundToggleMain.setAttribute("aria-pressed", String(appState.soundEnabled));
  if (dom.soundToggleSettings) dom.soundToggleSettings.setAttribute("aria-pressed", String(appState.soundEnabled));
  if (dom.musicToggleSettings) dom.musicToggleSettings.setAttribute("aria-pressed", String(appState.musicEnabled));
  if (dom.fpsToggleSettings) dom.fpsToggleSettings.setAttribute("aria-pressed", String(appState.fpsVisible));
  if (dom.animToggleSettings) dom.animToggleSettings.setAttribute("aria-pressed", String(appState.playerAnimation));
  if (dom.warnToggleSettings) dom.warnToggleSettings.setAttribute("aria-pressed", String(appState.shrinkWarnings));
  if (dom.debugToggleSettings) dom.debugToggleSettings.setAttribute("aria-pressed", String(appState.collisionDebug));
}

function initEventListeners() {
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("keyup", handleKeyUp);

  document.querySelectorAll("[data-action]").forEach(btn => {
    btn.addEventListener("click", () => {
      const action = btn.dataset.action;
      if (action) handleMenuAction(action);
    });
  });

  if (dom.pauseBtn) {
    dom.pauseBtn.addEventListener("click", () => pauseGame());
  }

  if (dom.speedSlider) {
    dom.speedSlider.addEventListener("input", () => {
      appState.playerSpeed = Number(dom.speedSlider.value);
      if (dom.speedValueLabel) dom.speedValueLabel.textContent = appState.playerSpeed + " px/s";
    });
  }
  if (dom.sfxVolumeSlider) {
    dom.sfxVolumeSlider.addEventListener("input", () => {
      appState.sfxVolume = Number(dom.sfxVolumeSlider.value) / 100;
      AudioEngine.setSfxVolume(appState.sfxVolume);
      if (dom.sfxVolumeLabel) dom.sfxVolumeLabel.textContent = dom.sfxVolumeSlider.value + "%";
    });
  }
  if (dom.musicVolumeSlider) {
    dom.musicVolumeSlider.addEventListener("input", () => {
      appState.musicVolume = Number(dom.musicVolumeSlider.value) / 100;
      AudioEngine.setMusicVolume(appState.musicVolume);
      if (dom.musicVolumeLabel) dom.musicVolumeLabel.textContent = dom.musicVolumeSlider.value + "%";
    });
  }
  if (dom.shrinkSlider) {
    dom.shrinkSlider.addEventListener("input", () => {
      appState.shrinkSpeed = Number(dom.shrinkSlider.value);
      if (dom.shrinkValueLabel) dom.shrinkValueLabel.textContent = appState.shrinkSpeed + " px/s per side";
    });
  }
  if (dom.clearHighscoresBtn) {
    dom.clearHighscoresBtn.addEventListener("click", () => {
      Confirm.ask({
        title: "Clear High Scores?",
        message: "This will permanently remove all saved high scores.",
        yesLabel: "Yes, clear",
        onYes: () => {
          HighScoreStorage.clear();
          refreshMenuHighscore();
          renderLeaderboard();
          AudioEngine.playSfx("click");
        },
        returnScreen: "leaderboard",
      });
    });
  }

  initMenuBackground();
}

function initMenuBackground() {
  const canvas = document.getElementById("menuBgCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const particles = [];
  for (let i = 0; i < 30; i++) {
    particles.push({
      x: Math.random(), y: Math.random(),
      vx: (Math.random() - 0.5) * 0.0003,
      vy: (Math.random() - 0.5) * 0.0003,
      r: 1 + Math.random() * 2,
      a: 0.2 + Math.random() * 0.5,
    });
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width));
    canvas.height = Math.max(1, Math.floor(rect.height));
  }
  resize();
  window.addEventListener("resize", resize);
  function draw() {
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > 1) p.vx *= -1;
      if (p.y < 0 || p.y > 1) p.vy *= -1;
      ctx.fillStyle = `rgba(56,189,248,${p.a * 0.4})`;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(draw);
  }
  draw();
}

/* ==========================================================================
   INIT
   ========================================================================== */

function init() {
  try {
    cacheDom();
    setupCanvas();
    initEventListeners();
    updateToggleButtons();

    const hs = HighScoreStorage.load();
    tracker.highScores = hs;
    tracker.bestScore = hs.length > 0 ? hs[0].score : 0;

    GameState.current = GameStateEnum.MENU;
    showScreen("main");
    if (dom.hud) dom.hud.classList.add("is-hidden");

    gameState.isRunning = true;
    gameState.lastTimestamp = 0;
    gameState.animationFrameId = requestAnimationFrame(gameLoop);

    if (dom.statusElement) dom.statusElement.textContent = "Ready — Phase 20 Final Release";
  } catch (e) {
    console.error("Init error:", e);
    const status = document.getElementById("gameStatus");
    if (status) status.textContent = "Error — see console";
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}