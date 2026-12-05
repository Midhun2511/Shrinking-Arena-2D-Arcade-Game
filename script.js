"use strict";

/**
 * Shrinking Arena — Phase 16: Visual Effects and Animations
 * Phases 1–15 preserved. Full implementation.
 */

/* ==========================================================================
   CONFIG
   ========================================================================== */

const GAME_CONFIG = Object.freeze({
  canvas: Object.freeze({ width: 900, height: 600 }),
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
  { id: 1, name: "Training", unlocked: true, timeLimitSeconds: 60, isTutorial: true, shrinkRate: GAME_CONFIG.tutorial.baseShrinkRate },
  { id: 2, name: "Collapse", unlocked: true, timeLimitSeconds: GAME_CONFIG.l2.timeLimitSeconds, isShifting: true, shrinkRate: GAME_CONFIG.l2.baseShrinkRate },
  { id: 3, name: "Hazard Zone", unlocked: true, timeLimitSeconds: GAME_CONFIG.l3.timeLimitSeconds, isHazardZone: true, shrinkRate: GAME_CONFIG.l3.baseShrinkRate },
  { id: 4, name: "Survival", unlocked: true, timeLimitSeconds: GAME_CONFIG.l4.timeLimitSeconds, isSurvival: true, shrinkRate: GAME_CONFIG.l4.baseShrinkRate },
  { id: 5, name: "Ultimate", unlocked: true, timeLimitSeconds: GAME_CONFIG.l5.timeLimitSeconds, isUltimate: true, shrinkRate: GAME_CONFIG.l5.baseShrinkRate },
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

/* ==========================================================================
   STATE MACHINE
   ========================================================================== */

const GameStateEnum = Object.freeze({
  MENU: "MENU", PLAYING: "PLAYING", PAUSED: "PAUSED",
  LEVEL_COMPLETE: "LEVEL_COMPLETE", GAME_OVER: "GAME_OVER", VICTORY: "VICTORY",
});

const GameState = {
  current: GameStateEnum.MENU,
  enter(newState, payload = null) {
    const prev = this.current;
    if (prev === newState) return;
    this.current = newState;
    onStateEnter(newState, payload);
  },
  is(...states) { return states.includes(this.current); },
  isPlaying() { return this.current === GameStateEnum.PLAYING; },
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
};

function resetTrackerForLevel(levelId) {
  const level = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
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

function resetTrackerForSession() {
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
    if (tracker.effects.multiplier > 0 && category !== "powerup" && !opts.skipMultiplierLabel) {
      label += " ×2";
    }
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
   PHASE 16: PARTICLE POOL
   ========================================================================== */

const FX = (() => {
  const MAX = 400;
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
    beginFrame: (b) => { emitBudget = b; },
    reset: () => { for (let i = 0; i < MAX; i++) pool[i].active = false; cursor = 0; buckets.behind.length = 0; buckets.normal.length = 0; buckets.front.length = 0; },
  };
})();

/* ==========================================================================
   PHASE 16: SCREEN SHAKE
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
   PHASE 16: ARENA ANIMATOR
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
   DOM CACHE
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

  // Dynamically created layers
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
   CANVAS + ARENA + PLAYER SETUP
   ========================================================================== */

function setupCanvas() {
  const canvas = document.getElementById("gameCanvas");
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Missing #gameCanvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2D context");
  canvas.width = GAME_CONFIG.canvas.width;
  canvas.height = GAME_CONFIG.canvas.height;
  gameState.canvas = canvas;
  gameState.ctx = ctx;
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
   ENEMY LOGIC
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
        p.centerX = p.x + p.width / 2; p.centerY = p.y + p.height / 2;
      }
      for (const e of gameState.enemies) if (e.alive) clampEnemyInsideArena(e);
      ArenaAnimator.pulseCollapse();
      FX.burst(a.centerX, a.centerY, 40, { color: "rgba(239,68,68,0.9)", speed: 340, size: 5, life: 0.9, shape: "spark" });
      ScreenShake.add(0.75);
      if (dom.damageFlash) {
        dom.damageFlash.classList.add("is-active");
        setTimeout(() => dom.damageFlash.classList.remove("is-active"), 220);
      }
      showFinalSurgeBanner(wave.label);
      if (appState.soundEnabled) AudioEngine.playSfx("collapse");
      tracker.collapseWaveIndex++;
    }
  } else if (tracker.collapseSurgeActive) {
    tracker.collapseSurgeTimer += dt;
    if (tracker.collapseSurgeTimer >= 0.8) { tracker.collapseSurgeActive = false; hideFinalSurgeBanner(); }
  }
}

function showFinalSurgeBanner(text) {
  if (!dom.finalSurgeBanner) return;
  const el = dom.finalSurgeBanner.querySelector(".final-surge-text");
  if (el) el.textContent = text;
  dom.finalSurgeBanner.classList.remove("is-hidden");
}

function hideFinalSurgeBanner() {
  if (dom.finalSurgeBanner) dom.finalSurgeBanner.classList.add("is-hidden");
}

function updateRotators(dt) {
  if (gameState.rotators.length === 0) return;
  const a = gameState.arena;
  const p = gameState.player;
  for (const rot of gameState.rotators) {
    rot.centerX = a.centerX + rot.offsetX;
    rot.centerY = a.centerY + rot.offsetY;
    rot.angle += rot.angularSpeed * dt;
    if (!p || p.invulnTimer > 0 || tracker.onSafePad || hasEffect("shield")) continue;
    const c = Math.cos(rot.angle), s = Math.sin(rot.angle);
    const x1 = rot.centerX - c * rot.armLength, y1 = rot.centerY - s * rot.armLength;
    const x2 = rot.centerX + c * rot.armLength, y2 = rot.centerY + s * rot.armLength;
    const pr = Math.max(p.width, p.height) / 2 - 4;
    const d = pointToSegmentDistance(p.centerX, p.centerY, x1, y1, x2, y2);
    if (d <= rot.barThickness / 2 + pr) {
      if (damagePlayer(11, "Hit by a rotating spike bar.")) {
        const ang = Math.atan2(p.centerY - rot.centerY, p.centerX - rot.centerX);
        p.vx = Math.cos(ang) * 280; p.vy = Math.sin(ang) * 280;
        gameState.hitStopTimer = 0.05;
        FX.burst(p.centerX, p.centerY, 12, { color: "#fb7185", speed: 220, size: 3, life: 0.5 });
        ScreenShake.add(0.3);
      }
    }
  }
}

/* ==========================================================================
   SHRINK RATE + DAMAGE
   ========================================================================== */

function getCurrentShrinkRate() {
  const id = tracker.currentLevel;
  const elapsed = tracker.levelElapsedSeconds;
  let base = appState.shrinkSpeed, interval = GAME_CONFIG.shrink.escalationInterval;
  let bonus = GAME_CONFIG.shrink.escalationBonus, max = GAME_CONFIG.shrink.max;
  if (isTutorialLevel(id)) { base = GAME_CONFIG.tutorial.baseShrinkRate; interval = GAME_CONFIG.tutorial.escalationInterval; bonus = GAME_CONFIG.tutorial.escalationBonus; max = GAME_CONFIG.tutorial.maxShrinkRate; }
  else if (isShiftingLevel(id)) { base = GAME_CONFIG.l2.baseShrinkRate; interval = GAME_CONFIG.l2.escalationInterval; bonus = GAME_CONFIG.l2.escalationBonus; max = GAME_CONFIG.l2.maxShrinkRate; }
  else if (isHazardZoneLevel(id)) { base = GAME_CONFIG.l3.baseShrinkRate; interval = GAME_CONFIG.l3.escalationInterval; bonus = GAME_CONFIG.l3.escalationBonus; max = GAME_CONFIG.l3.maxShrinkRate; }
  else if (isSurvivalLevel(id)) { base = GAME_CONFIG.l4.baseShrinkRate; interval = GAME_CONFIG.l4.escalationInterval; bonus = GAME_CONFIG.l4.escalationBonus; max = GAME_CONFIG.l4.maxShrinkRate; }
  else if (isUltimateLevel(id)) { base = GAME_CONFIG.l5.baseShrinkRate; interval = GAME_CONFIG.l5.escalationInterval; bonus = GAME_CONFIG.l5.escalationBonus; max = GAME_CONFIG.l5.maxShrinkRate; }
  const stages = Math.floor(elapsed / interval);
  let rate = Math.min(max, base + stages * bonus);
  if (hasEffect("slowShrink")) rate *= GAME_CONFIG.powerups.effects.slowShrink.shrinkMultiplier;
  return rate;
}

function damagePlayer(amount, reason) {
  const p = gameState.player;
  if (!p || p.health <= 0 || p.invulnTimer > 0) return false;
  if (hasEffect("shield")) {
    tracker.effects.shield = 0;
    FX.burst(p.centerX, p.centerY, 18, { color: "#38bdf8", speed: 240, size: 4, life: 0.6, shape: "spark" });
    FX.ring(p.centerX, p.centerY, { size: 16, endSize: 56, life: 0.45, color: "rgba(56,189,248,0.9)" });
    ScreenShake.add(0.25);
    p.invulnTimer = 0.6;
    return false;
  }
  p.health = Math.max(0, p.health - amount);
  tracker.health = p.health;
  p.invulnTimer = GAME_CONFIG.player.invulnSeconds;
  p.hurtFlash = 1;
  gameState.damageFlashTimer = 0.35;
  FX.burst(p.centerX, p.centerY, 16, { color: "#fca5a5", speed: 260, size: 3, life: 0.55, shape: "spark" });
  FX.burst(p.centerX, p.centerY, 6, { color: "#ef4444", speed: 140, size: 5, life: 0.4 });
  ScreenShake.add(0.45, Math.random() * 0.3 - 0.15, Math.random() * 0.3 - 0.15);
  if (dom.damageFlash) {
    dom.damageFlash.classList.add("is-active");
    setTimeout(() => dom.damageFlash.classList.remove("is-active"), 180);
  }
  if (appState.soundEnabled) AudioEngine.playSfx("hit");
  if (p.health <= 0) { handleGameOver(reason); return true; }
  return true;
}

/* ==========================================================================
   LEVEL FLOW
   ========================================================================== */

function playLevelTransition(onComplete) {
  const banner = dom.transitionBanner;
  if (!banner) { onComplete && onComplete(); return; }
  const level = LEVELS.find((l) => l.id === tracker.currentLevel);
  const labelEl = banner.querySelector(".level-transition-banner__label");
  const titleEl = banner.querySelector(".level-transition-banner__title");
  const subEl = banner.querySelector(".level-transition-banner__sub");
  if (labelEl) labelEl.textContent = "LEVEL " + tracker.currentLevel;
  if (titleEl) titleEl.textContent = level ? level.name.toUpperCase() : "";
  if (subEl) {
    const intro = isShiftingLevel(tracker.currentLevel) ? GAME_CONFIG.l2.intro
      : isHazardZoneLevel(tracker.currentLevel) ? GAME_CONFIG.l3.intro
      : isSurvivalLevel(tracker.currentLevel) ? GAME_CONFIG.l4.intro
      : isUltimateLevel(tracker.currentLevel) ? GAME_CONFIG.l5.intro
      : null;
    subEl.textContent = intro ? intro.text : "Survive the collapse!";
  }
  banner.classList.add("is-active");
  setTimeout(() => {
    banner.classList.remove("is-active");
    setTimeout(() => { onComplete && onComplete(); }, 300);
  }, 1400);
}

function triggerVictoryCinematic() {
  if (appState.reducedMotion) return;
  if (dom.cinematicVignette) dom.cinematicVignette.classList.add("is-active", "cinematic-vignette--victory");
  const cw = GAME_CONFIG.canvas.width, ch = GAME_CONFIG.canvas.height;
  const colors = ["#fbbf24", "#f472b6", "#38bdf8", "#a855f7", "#34d399", "#f8fafc"];
  for (let i = 0; i < 120; i++) {
    FX.emit({
      x: Math.random() * cw, y: -20,
      vx: (Math.random() - 0.5) * 80, vy: 120 + Math.random() * 180,
      life: 2.5 + Math.random() * 1.5, size: 4 + Math.random() * 4, endSize: 1,
      color: colors[Math.floor(Math.random() * colors.length)],
      drag: 0.99, gravity: 90,
      shape: Math.random() < 0.5 ? "square" : "spark",
      glow: true, layer: "front",
    });
  }
  ScreenShake.add(0.4);
}

function triggerDefeatCinematic() {
  if (appState.reducedMotion) return;
  if (dom.cinematicVignette) dom.cinematicVignette.classList.add("is-active", "cinematic-vignette--defeat");
  const p = gameState.player;
  if (p) {
    FX.burst(p.centerX, p.centerY, 40, { color: "#ef4444", speed: 320, size: 5, life: 1.0, shape: "spark" });
    FX.ring(p.centerX, p.centerY, { size: 20, endSize: 120, life: 0.8, color: "rgba(239,68,68,0.9)" });
  }
  ScreenShake.add(0.9);
}

function resetCinematics() {
  if (dom.cinematicVignette) dom.cinematicVignette.classList.remove("is-active", "cinematic-vignette--victory", "cinematic-vignette--defeat");
  gameState.timeScale = 1;
}

function startLevel(levelId, skipTransition = false) {
  resetTrackerForLevel(levelId);
  const arena = createArenaState(levelId);
  gameState.arena = arena;
  gameState.player = createPlayerState(arena);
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
  gameState.scoreAccumulator = 0;
  gameState.damageFlashTimer = 0;
  gameState.hitStopTimer = 0;
  FX.reset();
  ScreenShake.reset();
  ArenaAnimator.sync(arena, true);
  ArenaAnimator.collapseFlash = 0;
  ArenaAnimator.warningPulse = 0;
  ArenaAnimator.dangerPulse = 0;
  resetCinematics();

  buildObstaclesForLevel(levelId, arena);
  buildMovingWallsForLevel(levelId, arena);
  buildRotatorsForLevel(levelId, arena);
  buildHazardZoneForLevel(levelId, arena);
  buildPowerupsForLevel(levelId, arena);
  buildEnemySpawnEventsForLevel(levelId);
  buildPickupsForLevel(levelId, arena);

  hideFinalSurgeBanner();
  if (dom.hud) dom.hud.classList.remove("is-hidden");
  if (dom.tutorialBanner) dom.tutorialBanner.classList.add("is-hidden");

  if (skipTransition) {
    GameState.enter(GameStateEnum.PLAYING);
  } else {
    playLevelTransition(() => {
      GameState.enter(GameStateEnum.PLAYING);
      if (isTutorialLevel(levelId)) showTutorialHint(0);
    });
  }
}

function completeLevel() {
  if (!GameState.isPlaying()) return;
  const levelBonus = isUltimateLevel(tracker.currentLevel) ? GAME_CONFIG.scoring.ultimateClearBonus : GAME_CONFIG.scoring.levelClearBonus;
  const healthBonus = Math.round((gameState.player ? gameState.player.health : 0) * GAME_CONFIG.scoring.healthBonus / 100);
  const timeBonus = Math.round(tracker.remainingSeconds * GAME_CONFIG.scoring.timeBonusPerSecond);
  const total = levelBonus + healthBonus + timeBonus;
  tracker.lastBreakdown = { clear: levelBonus, health: healthBonus, time: timeBonus };
  tracker.lastLevelBonus = total;
  addScore(total, "bonus", { popup: false });
  tracker.levelsCompleted++;
  if (appState.soundEnabled) AudioEngine.playSfx("victory");
  FX.burst(gameState.canvas.width / 2, gameState.canvas.height / 2, 60, {
    color: "#fbbf24", speed: 360, size: 5, life: 1.2, shape: "spark", layer: "front",
  });
  ScreenShake.add(0.5);
  GameState.enter(GameStateEnum.LEVEL_COMPLETE);
}

function handleGameOver(reason) {
  if (GameState.is(GameStateEnum.GAME_OVER)) return;
  if (appState.soundEnabled) AudioEngine.playSfx("gameOver");
  triggerDefeatCinematic();
  GameState.enter(GameStateEnum.GAME_OVER, { reason });
}

function handleVictory() {
  if (appState.soundEnabled) AudioEngine.playSfx("victory");
  triggerVictoryCinematic();
  GameState.enter(GameStateEnum.VICTORY);
}

/* ==========================================================================
   PLAYER MOVEMENT
   ========================================================================== */

function updatePlayer(dt) {
  const p = gameState.player;
  if (!p) return;
  const keys = gameState.keys;
  let ax = 0, ay = 0;
  if (keys.has("w") || keys.has("arrowup")) ay -= 1;
  if (keys.has("s") || keys.has("arrowdown")) ay += 1;
  if (keys.has("a") || keys.has("arrowleft")) ax -= 1;
  if (keys.has("d") || keys.has("arrowright")) ax += 1;

  const moving = ax !== 0 || ay !== 0;
  if (moving) {
    const len = Math.hypot(ax, ay);
    ax /= len; ay /= len;
    p.targetAngle = Math.atan2(ay, ax);
    p.facing.x = ax; p.facing.y = ay;
  }

  const speed = getEffectivePlayerSpeed();
  const tvx = ax * speed, tvy = ay * speed;
  const accel = moving ? GAME_CONFIG.player.acceleration : GAME_CONFIG.player.deceleration;
  const blend = Math.min(1, accel * dt / Math.max(1, speed));
  p.vx += (tvx - p.vx) * blend;
  p.vy += (tvy - p.vy) * blend;

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  const a = gameState.arena;
  p.x = Math.max(a.x + 2, Math.min(p.x, a.x + a.width - p.width - 2));
  p.y = Math.max(a.y + 2, Math.min(p.y, a.y + a.height - p.height - 2));
  p.centerX = p.x + p.width / 2;
  p.centerY = p.y + p.height / 2;

  p.isMoving = moving;
  const ease = Math.min(1, GAME_CONFIG.player.rotationEase * dt);
  let da = p.targetAngle - p.angle;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  p.angle += da * ease;

  p.invulnTimer = Math.max(0, p.invulnTimer - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt * 3);
}

function updateArenaShrink(dt) {
  const a = gameState.arena;
  if (!a) return;
  const rate = getCurrentShrinkRate();
  const id = tracker.currentLevel;
  const minW = isTutorialLevel(id) ? GAME_CONFIG.tutorial.minWidth
    : isShiftingLevel(id) ? GAME_CONFIG.l2.minWidth
    : isHazardZoneLevel(id) ? GAME_CONFIG.l3.minWidth
    : isSurvivalLevel(id) ? GAME_CONFIG.l4.minWidth
    : GAME_CONFIG.l5.minWidth;
  const minH = isTutorialLevel(id) ? GAME_CONFIG.tutorial.minHeight
    : isShiftingLevel(id) ? GAME_CONFIG.l2.minHeight
    : isHazardZoneLevel(id) ? GAME_CONFIG.l3.minHeight
    : isSurvivalLevel(id) ? GAME_CONFIG.l4.minHeight
    : GAME_CONFIG.l5.minHeight;
  if (a.width > minW) {
    a.width = Math.max(minW, a.width - rate * dt * 2);
    a.x = GAME_CONFIG.canvas.width / 2 - a.width / 2;
    a.centerX = a.x + a.width / 2;
  }
  if (a.height > minH) {
    a.height = Math.max(minH, a.height - rate * dt * 2);
    a.y = GAME_CONFIG.canvas.height / 2 - a.height / 2;
    a.centerY = a.y + a.height / 2;
  }
  const p = gameState.player;
  if (p) {
    p.x = Math.max(a.x + 2, Math.min(p.x, a.x + a.width - p.width - 2));
    p.y = Math.max(a.y + 2, Math.min(p.y, a.y + a.height - p.height - 2));
    p.centerX = p.x + p.width / 2;
    p.centerY = p.y + p.height / 2;
  }
}

/* ==========================================================================
   PICKUPS / HAZARDS / WALLS / SCORING / TIMERS
   ========================================================================== */

function updatePickups(dt) {
  const p = gameState.player;
  if (!p) return;
  const collectR = p.width / 2 + 8;
  for (const orb of gameState.pickups) {
    const a = gameState.arena;
    orb.x += Math.cos(orb.driftAngle) * GAME_CONFIG.pickups.driftSpeed * dt;
    orb.y += Math.sin(orb.driftAngle) * GAME_CONFIG.pickups.driftSpeed * dt;
    if (orb.x < a.x + 20 || orb.x > a.x + a.width - 20) orb.driftAngle = Math.PI - orb.driftAngle;
    if (orb.y < a.y + 20 || orb.y > a.y + a.height - 20) orb.driftAngle = -orb.driftAngle;
    orb.x = Math.max(a.x + 16, Math.min(orb.x, a.x + a.width - 16));
    orb.y = Math.max(a.y + 16, Math.min(orb.y, a.y + a.height - 16));
    if (Math.hypot(p.centerX - orb.x, p.centerY - orb.y) <= collectR + orb.radius) {
      onOrbCollected(orb);
    }
  }
}

function onOrbCollected(orb) {
  tracker.streak++;
  tracker.streakTimer = GAME_CONFIG.scoring.streakWindowSeconds;
  const mult = Math.min(GAME_CONFIG.scoring.comboMaxMultiplier, 1 + (tracker.streak - 1) * GAME_CONFIG.scoring.orbComboStep);
  tracker.comboMultiplier = mult;
  const pts = Math.round(GAME_CONFIG.scoring.orbBasePoints * mult);
  addScore(pts, "pickup", { x: orb.x, y: orb.y, label: "+" + pts + " ×" + mult.toFixed(1) });
  if (tracker.streak % GAME_CONFIG.scoring.streakBonusEvery === 0) {
    addScore(GAME_CONFIG.scoring.streakBonusPoints, "pickup", { x: orb.x, y: orb.y - 20, label: "STREAK +" + GAME_CONFIG.scoring.streakBonusPoints });
  }
  if (appState.soundEnabled) AudioEngine.playSfx("pickup", { streak: tracker.streak });
  FX.burst(orb.x, orb.y, 12, { color: "#fbbf24", speed: 180, size: 3, life: 0.5 });
  FX.ring(orb.x, orb.y, { size: 8, endSize: 32, life: 0.4, color: "rgba(251,191,36,0.9)" });
  ScreenShake.add(0.08);
  const a = gameState.arena;
  orb.x = a.x + 50 + Math.random() * Math.max(1, a.width - 100);
  orb.y = a.y + 50 + Math.random() * Math.max(1, a.height - 100);
}

function updateStreak(dt) {
  if (tracker.streak > 0) {
    tracker.streakTimer -= dt;
    if (tracker.streakTimer <= 0) {
      tracker.streak = Math.max(0, tracker.streak - GAME_CONFIG.scoring.streakDecayPerSecond);
      tracker.streakTimer = GAME_CONFIG.scoring.streakWindowSeconds;
      tracker.comboMultiplier = Math.max(1, 1 + (tracker.streak - 1) * GAME_CONFIG.scoring.orbComboStep);
    }
  }
}

function updateHazards(dt) {
  // Floor hazards
  gameState.lastFloorHazardTick += dt;
  if (gameState.lastFloorHazardTick >= 0.5) {
    gameState.lastFloorHazardTick = 0;
    const p = gameState.player;
    if (p && p.invulnTimer <= 0 && !hasEffect("shield")) {
      for (const fh of gameState.floorHazards) {
        if (Math.hypot(p.centerX - fh.x, p.centerY - fh.y) <= fh.radius + p.width * 0.3) {
          damagePlayer(Math.round(fh.dps * 0.5), "Touched a floor hazard.");
          break;
        }
      }
    }
  }

  // Safe pads
  tracker.onSafePad = false;
  const p = gameState.player;
  if (p) {
    for (const sp of gameState.safePads) {
      sp.active = Math.hypot(p.centerX - sp.x, p.centerY - sp.y) <= sp.radius + p.width * 0.3;
      if (sp.active) {
        tracker.onSafePad = true;
        if (p.health < p.maxHealth) {
          p.health = Math.min(p.maxHealth, p.health + 4 * dt);
          tracker.health = p.health;
        }
      }
    }
  }

  // Lasers
  gameState.lastLaserTick += dt;
  if (gameState.lastLaserTick >= 0.25) {
    gameState.lastLaserTick = 0;
    const time = gameState.fxTime;
    for (const laser of gameState.lasers) {
      const t = (time + laser.phaseOffset) % laser.cycleTime;
      const active = t >= laser.chargeTime && t < laser.chargeTime + laser.activeTime;
      if (!active) continue;
      if (!p || p.invulnTimer > 0 || hasEffect("shield") || tracker.onSafePad) continue;
      if (aabbOverlap(p, laser)) damagePlayer(15, "Zapped by a laser.");
    }
  }

  // Health packs
  gameState.lastHealthPackTick += dt;
  if (gameState.lastHealthPackTick >= 0.1) {
    gameState.lastHealthPackTick = 0;
    for (const hp of gameState.healthPacks) {
      if (!hp.active) {
        hp.respawnTimer -= 0.1;
        if (hp.respawnTimer <= 0) hp.active = true;
        continue;
      }
      if (!p) continue;
      if (Math.hypot(p.centerX - hp.x, p.centerY - hp.y) <= hp.radius + p.width * 0.4) {
        hp.active = false;
        hp.respawnTimer = hp.respawnSeconds;
        const before = p.health;
        p.health = Math.min(p.maxHealth, p.health + hp.healAmount);
        tracker.health = p.health;
        tracker.healthPacksCollected++;
        const healed = Math.round(p.health - before);
        addScore(GAME_CONFIG.scoring.healthPackPoints, "pickup", { x: hp.x, y: hp.y, label: "+" + healed + " HP" });
        FX.burst(hp.x, hp.y, 14, { color: "#22c55e", speed: 200, size: 3, life: 0.6 });
        FX.ring(hp.x, hp.y, { size: 10, endSize: 40, life: 0.45, color: "rgba(34,197,94,0.9)" });
        if (appState.soundEnabled) AudioEngine.playSfx("powerup");
      }
    }
  }

  // Spikes
  gameState.lastSpikeTick += dt;
  if (gameState.lastSpikeTick >= 0.5) {
    gameState.lastSpikeTick = 0;
    if (p && p.invulnTimer <= 0 && !hasEffect("shield") && !tracker.onSafePad) {
      for (const s of gameState.spikes) {
        if (aabbOverlap(p, s)) { damagePlayer(12, "Impaled on spikes."); break; }
      }
    }
  }
}

function updateMovingWalls(dt) {
  if (gameState.movingWalls.length === 0) return;
  const cx = gameState.arena.centerX, cy = gameState.arena.centerY;
  for (const w of gameState.movingWalls) {
    w.phase += dt * (Math.PI * 2) / w.period;
    const off = Math.sin(w.phase) * w.amp;
    if (w.axis === "x") { w.x = cx + off - w.width / 2; w.y = cy + w.offsetY - w.height / 2; }
    else { w.y = cy + off - w.height / 2; w.x = cx + w.offsetX - w.width / 2; }
    w.right = w.x + w.width;
    w.bottom = w.y + w.height;
  }
  const p = gameState.player;
  if (p && p.invulnTimer <= 0 && !hasEffect("shield")) {
    for (const w of gameState.movingWalls) {
      if (aabbOverlap(p, w)) {
        const ol = p.x + p.width - w.x;
        const or = w.x + w.width - p.x;
        const ot = p.y + p.height - w.y;
        const ob = w.y + w.height - p.y;
        const m = Math.min(ol, or, ot, ob);
        if (m === ol) p.x = w.x - p.width;
        else if (m === or) p.x = w.x + w.width;
        else if (m === ot) p.y = w.y - p.height;
        else p.y = w.y + w.height;
        p.centerX = p.x + p.width / 2;
        p.centerY = p.y + p.height / 2;
        FX.burst(p.centerX, p.centerY, 4, { color: "#818cf8", speed: 80, size: 2, life: 0.25 });
      }
    }
  }
}

function updateScoring(dt) {
  gameState.scoreAccumulator += GAME_CONFIG.scoring.perSecond * dt;
  if (gameState.scoreAccumulator >= 1) {
    const whole = Math.floor(gameState.scoreAccumulator);
    gameState.scoreAccumulator -= whole;
    addScore(whole, "survival", { popup: false });
  }
  tracker.survivalPopupTimer += dt;
  if (tracker.survivalPopupTimer >= GAME_CONFIG.scoring.survivalPopupInterval) {
    tracker.survivalPopupTimer = 0;
    if (GameState.isPlaying() && gameState.player) {
      spawnScorePopup("+" + GAME_CONFIG.scoring.perSecond + "/s", gameState.player.centerX, gameState.player.centerY - 40, "survival");
    }
  }
}

function updateTimers(dt) {
  if (!GameState.isPlaying()) return;
  tracker.elapsedSeconds += dt;
  tracker.levelElapsedSeconds += dt;
  tracker.remainingSeconds = Math.max(0, tracker.levelDuration - tracker.levelElapsedSeconds);
  const sec = Math.ceil(tracker.remainingSeconds);
  if (sec !== tracker.lastCountdownSecond) {
    tracker.lastCountdownSecond = sec;
    if (sec <= 5 && sec > 0 && appState.soundEnabled) AudioEngine.playSfx("countdown", { urgent: sec <= 2 });
  }
  if (tracker.remainingSeconds <= 0) completeLevel();
}

/* ==========================================================================
   PHASE 16: RENDERING
   ========================================================================== */

function drawGlowingArenaBorder(ctx) {
  const x = ArenaAnimator.currentX, y = ArenaAnimator.currentY;
  const w = ArenaAnimator.currentW, h = ArenaAnimator.currentH;
  if (w <= 0 || h <= 0) return;
  const pulse = (Math.sin(ArenaAnimator.glowPhase) + 1) * 0.5;
  const danger = ArenaAnimator.dangerPulse;
  const warning = ArenaAnimator.warningPulse;
  const flash = ArenaAnimator.collapseFlash;

  ctx.save();
  ctx.shadowColor = danger > 0.2 ? `rgba(239,68,68,${0.5 + danger * 0.4})` : GAME_CONFIG.colors.arenaGlow;
  ctx.shadowBlur = 18 + pulse * 10 + danger * 18 + flash * 40;
  ctx.strokeStyle = danger > 0.4 ? `rgba(248,113,113,${0.6 + pulse * 0.3})` : GAME_CONFIG.colors.arenaBorder;
  ctx.lineWidth = GAME_CONFIG.arena.borderWidth + pulse * 0.8;
  traceRoundedRect(ctx, x, y, w, h, GAME_CONFIG.arena.cornerRadius);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = warning > 0.1 ? "rgba(251,191,36,0.9)" : "rgba(186,230,253,0.55)";
  ctx.lineWidth = 1;
  traceRoundedRect(ctx, x + 2, y + 2, w - 4, h - 4, GAME_CONFIG.arena.cornerRadius);
  ctx.stroke();
  ctx.restore();

  drawCornerBrackets(ctx, { x, y, width: w, height: h }, 18 + pulse * 4, 4 + pulse * 2, GAME_CONFIG.colors.arenaBracket);

  if (flash > 0) {
    ctx.save();
    ctx.globalAlpha = flash * 0.6;
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    traceRoundedRect(ctx, x, y, w, h, GAME_CONFIG.arena.cornerRadius);
    ctx.fill();
    ctx.restore();
  }
}

function drawArenaWithFX(ctx) {
  const x = ArenaAnimator.currentX, y = ArenaAnimator.currentY;
  const w = ArenaAnimator.currentW, h = ArenaAnimator.currentH;
  if (w <= 0 || h <= 0) return;

  ctx.fillStyle = GAME_CONFIG.colors.arenaFill;
  traceRoundedRect(ctx, x, y, w, h, GAME_CONFIG.arena.cornerRadius);
  ctx.fill();

  drawGridLines(ctx, { x, y, width: w, height: h }, GAME_CONFIG.arena.gridSize, GAME_CONFIG.colors.arenaGrid);

  ctx.save();
  ctx.strokeStyle = GAME_CONFIG.colors.arenaCenterMark;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + h / 2 - 8);
  ctx.lineTo(x + w / 2, y + h / 2 + 8);
  ctx.moveTo(x + w / 2 - 8, y + h / 2);
  ctx.lineTo(x + w / 2 + 8, y + h / 2);
  ctx.stroke();
  ctx.restore();

  if (ArenaAnimator.dangerPulse > 0.05) {
    ctx.save();
    ctx.globalAlpha = ArenaAnimator.dangerPulse * 0.35;
    ctx.fillStyle = GAME_CONFIG.colors.dangerZone;
    traceRoundedRect(ctx, x, y, w, h, GAME_CONFIG.arena.cornerRadius);
    ctx.fill();
    ctx.restore();
  }

  drawGlowingArenaBorder(ctx);
}

function drawPlayerWithFX(ctx, p, time) {
  if (!p) return;
  const anim = appState.playerAnimation && !appState.reducedMotion;

  if (anim && p.isMoving && Math.random() < 0.7) {
    const back = Math.atan2(p.facing.y, p.facing.x);
    FX.trail(p.centerX - Math.cos(back) * (p.width * 0.45), p.centerY - Math.sin(back) * (p.height * 0.45), {
      vx: -Math.cos(back) * 60 + (Math.random() - 0.5) * 40,
      vy: -Math.sin(back) * 60 + (Math.random() - 0.5) * 40,
      life: 0.3, size: 3 + Math.random() * 2,
      color: Math.random() < 0.5 ? "#fde68a" : "#f97316",
    });
  }
  if (anim && p.isMoving && Math.random() < 0.5) {
    FX.trail(p.centerX, p.centerY, { vx: -p.vx * 0.08, vy: -p.vy * 0.08, life: 0.28, size: p.width * 0.28, color: "rgba(96,165,250,0.35)" });
  }

  ctx.save();
  ctx.translate(p.centerX, p.centerY);
  ctx.rotate(p.angle + Math.PI / 2);

  ctx.save();
  ctx.shadowColor = p.hurtFlash > 0 ? "rgba(248,113,113,0.9)" : GAME_CONFIG.colors.playerGlow;
  ctx.shadowBlur = 14 + (anim ? Math.sin(time * 4) * 4 : 0);
  ctx.fillStyle = p.hurtFlash > 0 ? "rgba(248,113,113,0.4)" : "rgba(59,130,246,0.28)";
  ctx.beginPath();
  ctx.arc(0, 0, p.width * 0.75 + (anim ? Math.sin(time * 3) * 1.5 : 0), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const grad = ctx.createLinearGradient(0, -p.height / 2, 0, p.height / 2);
  grad.addColorStop(0, GAME_CONFIG.colors.playerFillTop);
  grad.addColorStop(1, GAME_CONFIG.colors.playerFillBottom);
  ctx.fillStyle = grad;
  ctx.strokeStyle = p.hurtFlash > 0 ? "#fca5a5" : GAME_CONFIG.colors.playerBorder;
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, -p.width / 2, -p.height / 2, p.width, p.height, p.cornerRadius);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = GAME_CONFIG.colors.playerCore;
  ctx.beginPath();
  ctx.arc(0, 0, p.width * 0.18 + (anim ? Math.sin(time * 6) * 0.8 : 0), 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = GAME_CONFIG.colors.directionPointer;
  ctx.beginPath();
  ctx.moveTo(0, -p.height / 2 - 5);
  ctx.lineTo(-4, -p.height / 2 + 2);
  ctx.lineTo(4, -p.height / 2 + 2);
  ctx.closePath();
  ctx.fill();

  if (p.invulnTimer > 0) {
    ctx.strokeStyle = `rgba(147,197,253,${0.4 + Math.sin(time * 18) * 0.3})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, p.width * 0.8, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (hasEffect("shield")) {
    ctx.strokeStyle = `rgba(56,189,248,${0.6 + Math.sin(time * 6) * 0.25})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, p.width * 0.95, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawOrbWithFX(ctx, orb, time, index) {
  const vis = collectibleVisual(index + 1, time, orb.y);
  const x = orb.x, y = vis.y, r = orb.radius;

  ctx.save();
  ctx.shadowColor = GAME_CONFIG.colors.orbGlow;
  ctx.shadowBlur = 14 + vis.sparkle * 8;

  ctx.strokeStyle = GAME_CONFIG.colors.orbEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r + 4, vis.rot, vis.rot + Math.PI * 1.2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r + 4, vis.rot + Math.PI, vis.rot + Math.PI * 2.2);
  ctx.stroke();

  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, GAME_CONFIG.colors.orbCore);
  grad.addColorStop(0.6, GAME_CONFIG.colors.orbMid);
  grad.addColorStop(1, GAME_CONFIG.colors.orbEdge);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(255,255,255,${0.4 + vis.sparkle * 0.5})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.4, y); ctx.lineTo(x + r * 0.4, y);
  ctx.moveTo(x, y - r * 0.4); ctx.lineTo(x, y + r * 0.4);
  ctx.stroke();
  ctx.restore();
}

function drawPowerupWithFX(ctx, pu, time) {
  const vis = collectibleVisual(pu.id, time, pu.y);
  const x = pu.x, y = vis.y, r = pu.radius;
  const colorMap = {
    health: ["#dcfce7", "#22c55e", "#15803d", "rgba(34,197,94,0.85)"],
    shield: ["#e0f2fe", "#38bdf8", "#0369a1", "rgba(56,189,248,0.85)"],
    speed: ["#fef3c7", "#fbbf24", "#b45309", "rgba(251,191,36,0.85)"],
    multiplier: ["#f3e8ff", "#a855f7", "#6b21a8", "rgba(168,85,247,0.85)"],
    slowShrink: ["#ffedd5", "#f97316", "#9a3412", "rgba(249,115,22,0.85)"],
  };
  const [core, mid, edge, glow] = colorMap[pu.type] || colorMap.shield;

  ctx.save();
  ctx.shadowColor = glow;
  ctx.shadowBlur = 16 + vis.sparkle * 6;
  ctx.translate(x, y);
  ctx.rotate(Math.sin(time * 2 + pu.id) * 0.15);

  ctx.fillStyle = mid;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -r); ctx.lineTo(r, 0); ctx.lineTo(0, r); ctx.lineTo(-r, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = core;
  if (pu.type === "health") {
    ctx.fillRect(-r * 0.15, -r * 0.5, r * 0.3, r);
    ctx.fillRect(-r * 0.5, -r * 0.15, r, r * 0.3);
  } else if (pu.type === "shield") {
    ctx.beginPath(); ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2); ctx.fill();
  } else if (pu.type === "speed") {
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.2); ctx.lineTo(r * 0.1, -r * 0.2);
    ctx.lineTo(-r * 0.1, r * 0.3); ctx.lineTo(r * 0.4, r * 0.3);
    ctx.lineTo(-r * 0.3, r * 0.6); ctx.closePath();
    ctx.fill();
  } else if (pu.type === "multiplier") {
    ctx.font = `bold ${Math.floor(r * 1.2)}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("×2", 0, 0);
  } else {
    ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawEnemyWithFX(ctx, e) {
  const typeCfg = GAME_CONFIG.enemies.types[e.type];
  const colorMap = {
    purple: ["#6d28d9", "#c4b5fd", "#ede9fe", "rgba(139,92,246,0.75)"],
    amber: ["#b45309", "#fcd34d", "#fef3c7", "rgba(251,191,36,0.7)"],
    rose: ["#9f1239", "#fda4af", "#ffe4e6", "rgba(251,113,133,0.75)"],
    cyan: ["#0e7490", "#67e8f9", "#cffafe", "rgba(34,211,238,0.7)"],
  };
  const [fill, edge, core, glow] = colorMap[typeCfg.color] || colorMap.purple;
  ctx.save();
  ctx.globalAlpha = e.spawnProgress < 1 ? e.spawnProgress : 1;
  ctx.translate(e.centerX, e.centerY);
  ctx.rotate(e.facing + Math.PI / 2);
  const pulse = (Math.sin(e.pulse) + 1) * 0.5;
  ctx.shadowColor = glow;
  ctx.shadowBlur = 10 + pulse * 6;
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, -e.width / 2, -e.height / 2, e.width, e.height, typeCfg.cornerRadius);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, e.width * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWorldEntities(ctx) {
  const time = gameState.fxTime;

  for (const o of gameState.obstacles) {
    ctx.fillStyle = GAME_CONFIG.colors.obstacleFill;
    ctx.strokeStyle = GAME_CONFIG.colors.obstacleEdge;
    ctx.lineWidth = 1.5;
    ctx.fillRect(o.x, o.y, o.width, o.height);
    ctx.strokeRect(o.x, o.y, o.width, o.height);
  }

  for (const w of gameState.movingWalls) {
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.movingWallGlow;
    ctx.shadowBlur = 8;
    ctx.fillStyle = GAME_CONFIG.colors.movingWallFill;
    ctx.strokeStyle = GAME_CONFIG.colors.movingWallEdge;
    ctx.lineWidth = 2;
    ctx.fillRect(w.x, w.y, w.width, w.height);
    ctx.strokeRect(w.x, w.y, w.width, w.height);
    ctx.restore();
  }

  for (const s of gameState.spikes) {
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.spikeGlow;
    ctx.shadowBlur = 8;
    ctx.fillStyle = GAME_CONFIG.colors.spikeFill;
    ctx.strokeStyle = GAME_CONFIG.colors.spikeEdge;
    ctx.lineWidth = 1.5;
    ctx.fillRect(s.x, s.y, s.width, s.height);
    ctx.strokeRect(s.x, s.y, s.width, s.height);
    ctx.restore();
  }

  for (const fh of gameState.floorHazards) {
    const pulse = (Math.sin(time * 3 + fh.phase) + 1) * 0.5;
    const isMagma = fh.color === "magma";
    ctx.save();
    ctx.globalAlpha = 0.6 + pulse * 0.3;
    ctx.fillStyle = isMagma ? GAME_CONFIG.colors.floorMagmaMid : GAME_CONFIG.colors.floorToxicMid;
    ctx.shadowColor = isMagma ? GAME_CONFIG.colors.floorMagmaGlow : GAME_CONFIG.colors.floorToxicGlow;
    ctx.shadowBlur = 16 + pulse * 8;
    ctx.beginPath();
    ctx.arc(fh.x, fh.y, fh.radius + pulse * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const sp of gameState.safePads) {
    const pulse = (Math.sin(time * 4 + sp.pulse) + 1) * 0.5;
    ctx.save();
    ctx.strokeStyle = sp.active ? GAME_CONFIG.colors.safePadActive : GAME_CONFIG.colors.safePadRing;
    ctx.lineWidth = sp.active ? 3 : 1.5;
    ctx.shadowColor = GAME_CONFIG.colors.safePadGlow;
    ctx.shadowBlur = 12 + pulse * 8;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.radius + pulse * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = GAME_CONFIG.colors.safePadFill;
    ctx.fill();
    ctx.restore();
  }

  for (const hp of gameState.healthPacks) {
    if (!hp.active) continue;
    const vis = collectibleVisual(hp.x * 0.1, time, hp.y);
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.healthPackGlow;
    ctx.shadowBlur = 14 + vis.sparkle * 6;
    ctx.fillStyle = GAME_CONFIG.colors.healthPackMid;
    ctx.strokeStyle = GAME_CONFIG.colors.healthPackEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hp.x, vis.y, hp.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = GAME_CONFIG.colors.healthPackCross;
    ctx.fillRect(hp.x - 2, vis.y - hp.radius * 0.6, 4, hp.radius * 1.2);
    ctx.fillRect(hp.x - hp.radius * 0.6, vis.y - 2, hp.radius * 1.2, 4);
    ctx.restore();
  }

  for (const laser of gameState.lasers) {
    const t = (time + laser.phaseOffset) % laser.cycleTime;
    let phase = "rest";
    if (t < laser.chargeTime) phase = "charge";
    else if (t < laser.chargeTime + laser.activeTime) phase = "active";
    if (phase === "charge") {
      const p = t / laser.chargeTime;
      ctx.save();
      ctx.globalAlpha = 0.4 + p * 0.4;
      ctx.strokeStyle = GAME_CONFIG.colors.laserChargeColor;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      if (laser.axis === "x") {
        ctx.moveTo(laser.x + laser.width / 2, laser.y);
        ctx.lineTo(laser.x + laser.width / 2, laser.y + laser.height);
      } else {
        ctx.moveTo(laser.x, laser.y + laser.height / 2);
        ctx.lineTo(laser.x + laser.width, laser.y + laser.height / 2);
      }
      ctx.stroke();
      ctx.restore();
    } else if (phase === "active") {
      const isMagenta = laser.color === "magenta";
      ctx.save();
      ctx.shadowColor = isMagenta ? GAME_CONFIG.colors.laserMagentaGlow : GAME_CONFIG.colors.laserBeamGlow;
      ctx.shadowBlur = 14;
      ctx.fillStyle = isMagenta ? GAME_CONFIG.colors.laserMagentaMid : GAME_CONFIG.colors.laserBeamMid;
      ctx.fillRect(laser.x, laser.y, laser.width, laser.height);
      ctx.restore();
    }
  }

  for (const rot of gameState.rotators) {
    const c = Math.cos(rot.angle), s = Math.sin(rot.angle);
    const x1 = rot.centerX - c * rot.armLength, y1 = rot.centerY - s * rot.armLength;
    const x2 = rot.centerX + c * rot.armLength, y2 = rot.centerY + s * rot.armLength;
    ctx.save();
    ctx.shadowColor = GAME_CONFIG.colors.rotatorGlow;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = GAME_CONFIG.colors.rotatorEdge;
    ctx.lineWidth = rot.barThickness;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.fillStyle = GAME_CONFIG.colors.rotatorTip;
    ctx.beginPath(); ctx.arc(x1, y1, rot.tipRadius, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x2, y2, rot.tipRadius, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < gameState.pickups.length; i++) {
    drawOrbWithFX(ctx, gameState.pickups[i], time, i);
  }

  for (const pu of gameState.powerups) {
    if (pu.active) drawPowerupWithFX(ctx, pu, time);
  }

  for (const e of gameState.enemies) {
    if (e.alive) drawEnemyWithFX(ctx, e);
  }
}

function renderFrame(dt) {
  const ctx = gameState.ctx;
  const canvas = gameState.canvas;
  if (!ctx || !canvas) return;

  gameState.fxTime += dt;
  ArenaAnimator.sync(gameState.arena);
  ArenaAnimator.update(dt);
  ScreenShake.update(dt);
  FX.beginFrame(80);
  FX.update(dt);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const bg = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, 80, canvas.width / 2, canvas.height / 2, canvas.width * 0.75);
  bg.addColorStop(0, GAME_CONFIG.colors.bgCenter);
  bg.addColorStop(1, GAME_CONFIG.colors.bgEdge);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawGridLines(ctx, { x: 0, y: 0, width: canvas.width, height: canvas.height }, 40, GAME_CONFIG.colors.bgGrid);

  ctx.save();
  ScreenShake.apply(ctx);
  FX.drawLayer(ctx, "behind");
  drawArenaWithFX(ctx);
  drawWorldEntities(ctx);
  FX.drawLayer(ctx, "normal");
  if (gameState.player) drawPlayerWithFX(ctx, gameState.player, gameState.fxTime);
  FX.drawLayer(ctx, "front");
  ctx.restore();

  const dangerAlpha = ArenaAnimator.dangerPulse * 0.22;
  if (dangerAlpha > 0.01) {
    const vg = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.3, canvas.width / 2, canvas.height / 2, canvas.height * 0.75);
    vg.addColorStop(0, "rgba(239,68,68,0)");
    vg.addColorStop(1, `rgba(239,68,68,${dangerAlpha})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (gameState.damageFlashTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.4, gameState.damageFlashTimer * 1.5);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    gameState.damageFlashTimer = Math.max(0, gameState.damageFlashTimer - dt);
  }
}

/* ==========================================================================
   UI: score popups, tutorial, screens
   ========================================================================== */

function spawnScorePopup(text, x, y, variant) {
  if (!dom.popupLayer) return;
  const cw = GAME_CONFIG.canvas.width, ch = GAME_CONFIG.canvas.height;
  const el = document.createElement("div");
  el.className = "score-popup score-popup--" + (variant || "combo");
  el.textContent = text;
  el.style.left = ((x / cw) * 100) + "%";
  el.style.top = ((y / ch) * 100) + "%";
  dom.popupLayer.appendChild(el);
  setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, GAME_CONFIG.scoring.popupLifetimeMs);
}

function spawnPowerupPopup(type, x, y) {
  const labels = {
    health: "HEALTH +35", shield: "SHIELD 6s", speed: "SPEED 8s",
    multiplier: "×2 SCORE 10s", slowShrink: "SLOW SHRINK 5s",
  };
  spawnScorePopup(labels[type] || type.toUpperCase(), x, y, "powerup");
}

function showTutorialHint(index) {
  if (!dom.tutorialBanner) return;
  const hints = GAME_CONFIG.tutorial.hints;
  if (index >= hints.length) { hideTutorialHint(); return; }
  const h = hints[index];
  if (dom.tutorialTitle) dom.tutorialTitle.textContent = h.title;
  if (dom.tutorialHint) dom.tutorialHint.textContent = h.text;
  dom.tutorialBanner.classList.remove("is-hidden");
  tracker.tutorialHintIndex = index;
  clearTimeout(showTutorialHint._timer);
  if (h.duration < 9000) {
    showTutorialHint._timer = setTimeout(() => showTutorialHint(index + 1), h.duration * 1000);
  }
}

function hideTutorialHint() {
  if (dom.tutorialBanner) dom.tutorialBanner.classList.add("is-hidden");
  tracker.tutorialVisible = false;
  clearTimeout(showTutorialHint._timer);
}

function refreshMenuHighscore() {
  if (dom.menuHighscoreValue) dom.menuHighscoreValue.textContent = String(tracker.bestScore);
}

function renderLeaderboard() {
  if (!dom.leaderboardList) return;
  const entries = HighScoreStorage.load();
  dom.leaderboardList.innerHTML = "";
  if (entries.length === 0) {
    const empty = document.createElement("div");
    empty.className = "leaderboard-empty";
    empty.textContent = "No scores yet — go play!";
    dom.leaderboardList.appendChild(empty);
    return;
  }
  entries.forEach((e, i) => {
    const row = document.createElement("div");
    row.className = "leaderboard-row";
    row.innerHTML = '<span class="leaderboard-rank">#' + (i + 1) + '</span>' +
      '<span class="leaderboard-score">' + e.score + '</span>' +
      '<span class="leaderboard-meta">Lv.' + e.level + ' · ' + e.seconds.toFixed(1) + 's</span>';
    dom.leaderboardList.appendChild(row);
  });
}

function renderLevelGrid() {
  if (!dom.levelGrid) return;
  dom.levelGrid.innerHTML = "";
  for (const lv of LEVELS) {
    const btn = document.createElement("button");
    btn.className = "level-card";
    btn.innerHTML = '<span class="level-card__num">' + lv.id + '</span>' +
      '<span class="level-card__name">' + lv.name + '</span>' +
      '<span class="level-card__meta">' + lv.timeLimitSeconds + 's</span>';
    btn.addEventListener("click", () => {
      if (appState.soundEnabled) AudioEngine.playSfx("click");
      if (dom.overlay) dom.overlay.classList.add("is-hidden");
      startLevel(lv.id);
    });
    dom.levelGrid.appendChild(btn);
  }
}

function showScreen(name) {
  appState.screenHistory.push(appState.currentScreen);
  appState.currentScreen = name;
  for (const k of Object.keys(dom.screens)) {
    const s = dom.screens[k];
    if (s) s.classList.toggle("is-active", k === name);
  }
  if (dom.overlay) dom.overlay.classList.remove("is-hidden");
  if (dom.hud) dom.hud.classList.add("is-hidden");
  if (name === "leaderboard") renderLeaderboard();
  if (name === "levels") renderLevelGrid();
  if (name === "settings") syncSettingsUI();
}

function returnToPreviousScreen() {
  const prev = appState.screenHistory.pop() || "main";
  showScreen(prev);
}

function showMainMenu() {
  GameState.enter(GameStateEnum.MENU);
  showScreen("main");
  if (dom.hud) dom.hud.classList.add("is-hidden");
  if (dom.overlay) dom.overlay.classList.remove("is-hidden");
  hideTutorialHint();
  hideFinalSurgeBanner();
  resetCinematics();
  FX.reset();
  ScreenShake.reset();
  refreshMenuHighscore();
}

function togglePause(paused) {
  if (paused && GameState.isPlaying()) {
    GameState.enter(GameStateEnum.PAUSED);
  } else if (!paused && GameState.is(GameStateEnum.PAUSED)) {
    GameState.enter(GameStateEnum.PLAYING);
    if (dom.overlay) dom.overlay.classList.add("is-hidden");
    if (dom.hud) dom.hud.classList.remove("is-hidden");
  }
}

function syncSettingsUI() {
  const set = (el, v) => { if (el) el.setAttribute("aria-pressed", String(v)); };
  set(dom.soundToggleMain, appState.soundEnabled);
  set(dom.soundToggleSettings, appState.soundEnabled);
  set(dom.musicToggleSettings, appState.musicEnabled);
  set(dom.fpsToggleSettings, appState.fpsVisible);
  set(dom.animToggleSettings, appState.playerAnimation);
  set(dom.warnToggleSettings, appState.shrinkWarnings);
  set(dom.debugToggleSettings, appState.collisionDebug);
  if (dom.sfxVolumeSlider) dom.sfxVolumeSlider.value = String(Math.round(appState.sfxVolume * 100));
  if (dom.sfxVolumeLabel) dom.sfxVolumeLabel.textContent = Math.round(appState.sfxVolume * 100) + "%";
  if (dom.musicVolumeSlider) dom.musicVolumeSlider.value = String(Math.round(appState.musicVolume * 100));
  if (dom.musicVolumeLabel) dom.musicVolumeLabel.textContent = Math.round(appState.musicVolume * 100) + "%";
  if (dom.speedSlider) dom.speedSlider.value = String(appState.playerSpeed);
  if (dom.speedValueLabel) dom.speedValueLabel.textContent = appState.playerSpeed + " px/s";
  if (dom.shrinkSlider) dom.shrinkSlider.value = String(appState.shrinkSpeed);
  if (dom.shrinkValueLabel) dom.shrinkValueLabel.textContent = appState.shrinkSpeed + " px/s per side";
}

/* ==========================================================================
   STATE ENTER HANDLERS
   ========================================================================== */

function onStateEnter(state, payload) {
  if (state === GameStateEnum.PLAYING) {
    if (dom.overlay) dom.overlay.classList.add("is-hidden");
    if (dom.hud) dom.hud.classList.remove("is-hidden");
  } else if (state === GameStateEnum.PAUSED) {
    showScreen("pause");
  } else if (state === GameStateEnum.LEVEL_COMPLETE) {
    const p = gameState.player;
    if (dom.levelCompleteScore) dom.levelCompleteScore.textContent = String(Math.round(tracker.score));
    if (dom.levelCompleteTime) dom.levelCompleteTime.textContent = tracker.levelElapsedSeconds.toFixed(1) + "s";
    if (dom.levelCompleteHealth) dom.levelCompleteHealth.textContent = String(Math.round(p ? p.health : 0));
    if (dom.levelCompleteTitle) dom.levelCompleteTitle.textContent = "Level " + tracker.currentLevel + " Complete";
    if (dom.levelCompleteSubtitle) dom.levelCompleteSubtitle.textContent = "You survived the collapse!";
    if (dom.breakClear) dom.breakClear.textContent = "+" + tracker.lastBreakdown.clear;
    if (dom.breakHealth) dom.breakHealth.textContent = "+" + tracker.lastBreakdown.health;
    if (dom.breakTime) dom.breakTime.textContent = "+" + tracker.lastBreakdown.time;
    if (dom.bonusValue) dom.bonusValue.textContent = "+" + tracker.lastLevelBonus;
    if (dom.tutorialCongrats) dom.tutorialCongrats.classList.toggle("is-hidden", !isTutorialLevel(tracker.currentLevel));
    showScreen("levelcomplete");
  } else if (state === GameStateEnum.GAME_OVER) {
    const p = gameState.player;
    if (dom.gameoverReason) dom.gameoverReason.textContent = (payload && payload.reason) || "You were caught in the danger zone.";
    if (dom.gameoverScore) dom.gameoverScore.textContent = String(Math.round(tracker.score));
    if (dom.gameoverTime) dom.gameoverTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
    if (dom.gameoverLevel) dom.gameoverLevel.textContent = String(tracker.currentLevel);
    const result = HighScoreStorage.submit({ score: tracker.score, level: tracker.currentLevel, seconds: tracker.elapsedSeconds });
    tracker.highScores = result.entries;
    tracker.bestScore = result.entries.length > 0 ? result.entries[0].score : 0;
    refreshMenuHighscore();
    if (dom.gameoverNewRecord) dom.gameoverNewRecord.classList.toggle("is-hidden", !result.isNewRecord);
    showScreen("gameover");
  } else if (state === GameStateEnum.VICTORY) {
    const p = gameState.player;
    if (dom.victoryScore) dom.victoryScore.textContent = String(Math.round(tracker.score));
    if (dom.victoryTime) dom.victoryTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
    if (dom.victoryHealth) dom.victoryHealth.textContent = String(Math.round(p ? p.health : 0));
    if (dom.victoryLevels) dom.victoryLevels.textContent = tracker.levelsCompleted + "/" + MAX_LEVEL;
    const result = HighScoreStorage.submit({ score: tracker.score, level: tracker.currentLevel, seconds: tracker.elapsedSeconds });
    tracker.highScores = result.entries;
    tracker.bestScore = result.entries.length > 0 ? result.entries[0].score : 0;
    refreshMenuHighscore();
    if (dom.victoryNewRecord) dom.victoryNewRecord.classList.toggle("is-hidden", !result.isNewRecord);
    showScreen("victory");
  } else if (state === GameStateEnum.MENU) {
    if (dom.hud) dom.hud.classList.add("is-hidden");
  }
}

/* ==========================================================================
   INPUT
   ========================================================================== */

function handleKeyDown(e) {
  const k = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " ", "escape", "enter", "tab"].includes(k)) e.preventDefault();
  gameState.keys.add(k);
  if (k === "escape") {
    if (GameState.isPlaying()) togglePause(true);
    else if (GameState.is(GameStateEnum.PAUSED)) togglePause(false);
  }
  if (k === "p" && GameState.isPlaying()) togglePause(true);
}

function handleKeyUp(e) { gameState.keys.delete(e.key.toLowerCase()); }

/* ==========================================================================
   HUD
   ========================================================================== */

function updateHUD() {
  if (!dom.hud || dom.hud.classList.contains("is-hidden")) return;
  if (dom.hudLevel) dom.hudLevel.textContent = String(tracker.currentLevel);
  if (dom.hudScore) dom.hudScore.textContent = String(Math.round(tracker.displayScore));
  if (dom.hudCombo) dom.hudCombo.textContent = "×" + tracker.comboMultiplier.toFixed(1);
  if (dom.hudTimer) dom.hudTimer.textContent = tracker.remainingSeconds.toFixed(1) + "s";
  if (dom.hudHealth) dom.hudHealth.textContent = String(Math.round(tracker.health));
  if (dom.hudFps && appState.fpsVisible) dom.hudFps.textContent = String(gameState.fps);
  if (dom.hudSurvivalFill) dom.hudSurvivalFill.style.width = Math.round(tracker.survival * 100) + "%";
  if (dom.hudSurvivalPct) dom.hudSurvivalPct.textContent = Math.round(tracker.survival * 100) + "%";
  if (dom.hudSurvivalStatus) dom.hudSurvivalStatus.textContent = tracker.survivalLabel;
  if (dom.hudShrinkFill) dom.hudShrinkFill.style.width = Math.round(tracker.shrinkProgress * 100) + "%";
  if (dom.hudShrinkPct) dom.hudShrinkPct.textContent = Math.round(tracker.shrinkProgress * 100) + "%";
  if (dom.hudArenaSize && gameState.arena) dom.hudArenaSize.textContent = Math.round(gameState.arena.width) + " × " + Math.round(gameState.arena.height);
  if (dom.hudStreak) dom.hudStreak.textContent = String(tracker.streak);
  if (dom.hudStreakFill) dom.hudStreakFill.style.width = Math.min(100, (tracker.streak / GAME_CONFIG.scoring.streakMax) * 100) + "%";
  if (dom.hudStreakStatus) dom.hudStreakStatus.textContent = tracker.streak > 0 ? "Streak active" : "No streak";
  updateChip(dom.chipShield, dom.chipShieldTimer, dom.chipShieldFill, tracker.effects.shield, tracker.effectMax.shield);
  updateChip(dom.chipSpeed, dom.chipSpeedTimer, dom.chipSpeedFill, tracker.effects.speed, tracker.effectMax.speed);
  updateChip(dom.chipMultiplier, dom.chipMultiplierTimer, dom.chipMultiplierFill, tracker.effects.multiplier, tracker.effectMax.multiplier);
  updateChip(dom.chipSlowShrink, dom.chipSlowShrinkTimer, dom.chipSlowShrinkFill, tracker.effects.slowShrink, tracker.effectMax.slowShrink);
}

function updateChip(el, timerEl, fillEl, value, max) {
  if (!el) return;
  if (value > 0) {
    el.style.display = "";
    if (timerEl) timerEl.textContent = value.toFixed(1) + "s";
    if (fillEl) fillEl.style.width = Math.max(0, Math.min(100, (value / max) * 100)) + "%";
  } else {
    el.style.display = "none";
  }
}

/* ==========================================================================
   MAIN LOOP
   ========================================================================== */

function update(dt) {
  if (gameState.hitStopTimer > 0) { gameState.hitStopTimer -= dt; dt *= 0.15; }

  if (GameState.isPlaying()) {
    updatePlayer(dt);
    updateTimers(dt);
    updateArenaShrink(dt);
    updateMovingWalls(dt);
    updateHazards(dt);
    updatePickups(dt);
    updateStreak(dt);
    updateCollapseWaves(dt);
    updateRotators(dt);
    updateEnemySpawning();
    updateEnemies(dt);
    updatePowerups(dt);
    updatePowerupTimers(dt);
    updateScoring(dt);
    recomputeTracker();
  }

  FX.update(dt);
  ScreenShake.update(dt);
  ArenaAnimator.update(dt);
}

function frame(timestamp) {
  if (!gameState.isRunning) return;
  const rawDt = gameState.lastTimestamp ? (timestamp - gameState.lastTimestamp) / 1000 : 1 / 60;
  gameState.lastTimestamp = timestamp;
  const dt = Math.min(0.05, rawDt);
  gameState.lastFrameDt = dt;

  gameState.fpsAccumulator += dt;
  gameState.fpsFrames++;
  if (gameState.fpsAccumulator >= 0.5) {
    gameState.fps = Math.round(gameState.fpsFrames / gameState.fpsAccumulator);
    gameState.fpsAccumulator = 0;
    gameState.fpsFrames = 0;
  }

  update(dt);
  renderFrame(dt);
  updateHUD();
  gameState.animationFrameId = requestAnimationFrame(frame);
}

/* ==========================================================================
   ACTION HANDLING
   ========================================================================== */

function handleAction(action) {
  if (!action) return;
  if (action === "start") {
    if (dom.overlay) dom.overlay.classList.add("is-hidden");
    startLevel(1);
  } else if (action === "levels") showScreen("levels");
  else if (action === "leaderboard") showScreen("leaderboard");
  else if (action === "instructions") showScreen("instructions");
  else if (action === "settings") showScreen("settings");
  else if (action === "back") returnToPreviousScreen();
  else if (action === "resume") togglePause(false);
  else if (action === "restart") {
    if (dom.overlay) dom.overlay.classList.add("is-hidden");
    startLevel(tracker.currentLevel);
  } else if (action === "mainmenu") showMainMenu();
  else if (action === "nextlevel") {
    const next = tracker.currentLevel + 1;
    if (next > MAX_LEVEL) handleVictory();
    else {
      if (dom.overlay) dom.overlay.classList.add("is-hidden");
      startLevel(next);
    }
  } else if (action === "sound") {
    appState.soundEnabled = !appState.soundEnabled;
    AudioEngine.setMuted(!appState.soundEnabled);
    syncSettingsUI();
  } else if (action === "music") {
    appState.musicEnabled = !appState.musicEnabled;
    if (appState.musicEnabled) AudioEngine.startMusic();
    else AudioEngine.stopMusic();
    syncSettingsUI();
  } else if (action === "fps") {
    appState.fpsVisible = !appState.fpsVisible;
    if (dom.hudFpsItem) dom.hudFpsItem.style.display = appState.fpsVisible ? "" : "none";
    syncSettingsUI();
  } else if (action === "anim") { appState.playerAnimation = !appState.playerAnimation; syncSettingsUI(); }
  else if (action === "warn") { appState.shrinkWarnings = !appState.shrinkWarnings; syncSettingsUI(); }
  else if (action === "debug") { appState.collisionDebug = !appState.collisionDebug; syncSettingsUI(); }
}

function bindUI() {
  document.querySelectorAll("[data-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (appState.soundEnabled) AudioEngine.playSfx("click");
      handleAction(btn.getAttribute("data-action"));
    });
  });

  if (dom.pauseBtn) dom.pauseBtn.addEventListener("click", () => togglePause(true));
  if (dom.clearHighscoresBtn) dom.clearHighscoresBtn.addEventListener("click", () => {
    HighScoreStorage.clear();
    renderLeaderboard();
    refreshMenuHighscore();
  });

  if (dom.speedSlider) dom.speedSlider.addEventListener("input", () => {
    appState.playerSpeed = Number(dom.speedSlider.value);
    if (dom.speedValueLabel) dom.speedValueLabel.textContent = appState.playerSpeed + " px/s";
  });
  if (dom.shrinkSlider) dom.shrinkSlider.addEventListener("input", () => {
    appState.shrinkSpeed = Number(dom.shrinkSlider.value);
    if (dom.shrinkValueLabel) dom.shrinkValueLabel.textContent = appState.shrinkSpeed + " px/s per side";
  });
  if (dom.sfxVolumeSlider) dom.sfxVolumeSlider.addEventListener("input", () => {
    appState.sfxVolume = Number(dom.sfxVolumeSlider.value) / 100;
    if (dom.sfxVolumeLabel) dom.sfxVolumeLabel.textContent = Math.round(appState.sfxVolume * 100) + "%";
    AudioEngine.setSfxVolume(appState.sfxVolume);
  });
  if (dom.musicVolumeSlider) dom.musicVolumeSlider.addEventListener("input", () => {
    appState.musicVolume = Number(dom.musicVolumeSlider.value) / 100;
    if (dom.musicVolumeLabel) dom.musicVolumeLabel.textContent = Math.round(appState.musicVolume * 100) + "%";
    AudioEngine.setMusicVolume(appState.musicVolume);
  });

  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);

  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    appState.reducedMotion = mq.matches;
    if (mq.addEventListener) mq.addEventListener("change", (ev) => { appState.reducedMotion = ev.matches; });
  }
}

/* ==========================================================================
   INIT
   ========================================================================== */

function init() {
  cacheDom();
  setupCanvas();
  bindUI();
  tracker.highScores = HighScoreStorage.load();
  tracker.bestScore = tracker.highScores.length > 0 ? tracker.highScores[0].score : 0;
  refreshMenuHighscore();
  syncSettingsUI();
  showMainMenu();
  gameState.isRunning = true;
  gameState.animationFrameId = requestAnimationFrame(frame);
}

window.addEventListener("DOMContentLoaded", init);
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initGame);
} else {
  initGame();
}