"use strict";

/**
 * Shrinking Arena — Phase 15: Sound and Music System
 *
 * Phases 1–14 preserved.
 *
 * Phase 15 additions:
 *  - AudioEngine singleton:
 *      * Procedural chiptune music loop (lead/arp/bass/hats @ 128 BPM)
 *      * Synthesized SFX for every game event
 *      * Optional WAV/MP3 override at assets/audio/[name].{mp3,wav}
 *      * Separate sfxGain / musicGain / masterGain buses
 *  - SFX coverage:
 *      * Menu clicks
 *      * Player movement whoosh
 *      * Orb pickup (pitch scales with streak)
 *      * Power-up pickup (type-specific)
 *      * Damage hit (noise + saw)
 *      * Laser fire
 *      * Shrink warning (triple beep)
 *      * Countdown tick (last 5s)
 *      * Collapse wave rumble
 *      * Level complete fanfare
 *      * Game-over descent
 *      * Victory chord
 *  - Volume controls:
 *      * SFX Volume slider (0–100%)
 *      * Music Volume slider (0–100%)
 *      * Master mute (Sound toggle)
 *  - AudioContext lazy-init on first user gesture (autoplay policy)
 */

/* ==========================================================================
   CONFIG (unchanged from Phase 14)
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
    l2BonusOrbPoints: 90,
    healthPackPoints: 30,
    ultimateClearBonus: 500,
    enemyDodgeBonus: 25,
    powerupPoints: 40,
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
  { id: 6, name: "Endgame", shrinkRate: 24, unlocked: false, timeLimitSeconds: 80 },
]);

function isTutorialLevel(levelId) { return levelId === 1; }
function isShiftingLevel(levelId) { return levelId === 2; }
function isMovingWallLevel(levelId) { return isShiftingLevel(levelId) || isSurvivalLevel(levelId) || isUltimateLevel(levelId); }
function isHazardZoneLevel(levelId) { return levelId === 3; }
function isSurvivalLevel(levelId) { return levelId === 4; }
function isUltimateLevel(levelId) { return levelId === 5; }
function isAnyHazardLevel(levelId) { return isHazardZoneLevel(levelId) || isSurvivalLevel(levelId) || isUltimateLevel(levelId); }
function levelHasEnemies(levelId) { return isHazardZoneLevel(levelId) || isSurvivalLevel(levelId) || isUltimateLevel(levelId); }
function levelHasPowerups(levelId) { return isHazardZoneLevel(levelId) || isSurvivalLevel(levelId) || isUltimateLevel(levelId); }
function getEnemyConfigForLevel(levelId) {
  if (isHazardZoneLevel(levelId)) return GAME_CONFIG.l3.enemies;
  if (isSurvivalLevel(levelId)) return GAME_CONFIG.l4.enemies;
  if (isUltimateLevel(levelId)) return GAME_CONFIG.l5.enemies;
  return null;
}
function getPowerupConfigForLevel(levelId) {
  if (isHazardZoneLevel(levelId)) return GAME_CONFIG.l3.powerups;
  if (isSurvivalLevel(levelId)) return GAME_CONFIG.l4.powerups;
  if (isUltimateLevel(levelId)) return GAME_CONFIG.l5.powerups;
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
          level: Math.max(1, Math.min(LEVELS.length, Number(e.level) || 1)),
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
      level: Math.max(1, Math.min(LEVELS.length, Number(entry.level) || 1)),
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
  score: 0, displayScore: 0, scorePopTimer: 0, lastScoreChangeAt: 0,
  survivalScore: 0, pickupScore: 0, bonusScore: 0,
  elapsedSeconds: 0, levelElapsedSeconds: 0, remainingSeconds: 0, levelDuration: 0,
  currentLevel: 1, levelsCompleted: 0, totalLevels: LEVELS.length,
  health: GAME_CONFIG.player.maxHealth, maxHealth: GAME_CONFIG.player.maxHealth,
  arenaStartWidth: GAME_CONFIG.arena.width, arenaStartHeight: GAME_CONFIG.arena.height,
  arenaWidth: GAME_CONFIG.arena.width, arenaHeight: GAME_CONFIG.arena.height,
  shrinkProgress: 0, survival: 0, survivalLabel: "Standby", survivalTier: "safe",
  fps: 60, lastLevelBonus: 0, lastBreakdown: { clear: 0, health: 0, time: 0 },
  comboMultiplier: 1, streak: 0, streakTimer: 0, streakWindow: GAME_CONFIG.scoring.streakWindowSeconds,
  survivalPopupTimer: 0, scoredLevels: new Set(), highScores: [], bestScore: 0,
  tutorialHintIndex: 0, tutorialHintTimer: 0, tutorialVisible: false, tutorialSeen: false,
  safeZoneWarn: 0, introTimer: 0, introActive: false,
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
  // Phase 15
  lastCountdownSecond: -1,
  playerWasMoving: false,
};

function resetTrackerForLevel(levelId) {
  const level = LEVELS.find((l) => l.id === levelId) || LEVELS[0];
  const isTut = isTutorialLevel(level.id);
  const isL2 = isShiftingLevel(level.id);
  const isL3 = isHazardZoneLevel(level.id);
  const isL4 = isSurvivalLevel(level.id);
  const isL5 = isUltimateLevel(level.id);
  tracker.currentLevel = level.id;
  tracker.levelElapsedSeconds = 0;
  tracker.levelDuration = level.timeLimitSeconds;
  tracker.remainingSeconds = level.timeLimitSeconds;
  tracker.health = tracker.maxHealth;
  let startW = GAME_CONFIG.arena.width;
  let startH = GAME_CONFIG.arena.height;
  if (isTut) { startW = GAME_CONFIG.tutorial.arenaWidth; startH = GAME_CONFIG.tutorial.arenaHeight; }
  else if (isL4) { startW = GAME_CONFIG.l4.arenaStartWidth; startH = GAME_CONFIG.l4.arenaStartHeight; }
  else if (isL5) { startW = GAME_CONFIG.l5.arenaStartWidth; startH = GAME_CONFIG.l5.arenaStartHeight; }
  tracker.arenaStartWidth = startW;
  tracker.arenaStartHeight = startH;
  tracker.arenaWidth = startW;
  tracker.arenaHeight = startH;
  tracker.shrinkProgress = 0;
  tracker.survival = 0;
  tracker.survivalLabel = isTut ? "Training" : isL2 ? "Shifting" : isL3 ? "Hazard" : isL4 ? "Survival" : isL5 ? "Ultimate" : "Standby";
  tracker.survivalTier = "safe";
  tracker.lastLevelBonus = 0;
  tracker.lastBreakdown = { clear: 0, health: 0, time: 0 };
  tracker.comboMultiplier = 1;
  tracker.streak = 0;
  tracker.streakTimer = 0;
  tracker.survivalPopupTimer = 0;
  tracker.tutorialHintIndex = 0;
  tracker.tutorialHintTimer = 0;
  tracker.tutorialVisible = isTut;
  tracker.tutorialSeen = isTut;
  tracker.safeZoneWarn = 0;
  tracker.introActive = isL2 || isL3 || isL4 || isL5;
  tracker.introTimer = 0;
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
  tracker.playerWasMoving = false;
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
  tracker.scoredLevels.clear();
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
  tracker.playerWasMoving = false;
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
  tracker.arenaWidth = a.width;
  tracker.arenaHeight = a.height;
  const isTut = isTutorialLevel(tracker.currentLevel);
  const isL2 = isShiftingLevel(tracker.currentLevel);
  const isL3 = isHazardZoneLevel(tracker.currentLevel);
  const isL4 = isSurvivalLevel(tracker.currentLevel);
  const isL5 = isUltimateLevel(tracker.currentLevel);
  let startW = GAME_CONFIG.arena.width;
  if (isTut) startW = GAME_CONFIG.tutorial.arenaWidth;
  else if (isL4) startW = GAME_CONFIG.l4.arenaStartWidth;
  else if (isL5) startW = GAME_CONFIG.l5.arenaStartWidth;
  let minW = GAME_CONFIG.arena.minWidth;
  if (isTut) minW = GAME_CONFIG.tutorial.minWidth;
  else if (isL2) minW = GAME_CONFIG.l2.minWidth;
  else if (isL3) minW = GAME_CONFIG.l3.minWidth;
  else if (isL4) minW = GAME_CONFIG.l4.minWidth;
  else if (isL5) minW = GAME_CONFIG.l5.minWidth;
  const denom = Math.max(1, startW - minW);
  tracker.shrinkProgress = Math.max(0, Math.min(1, (startW - a.width) / denom));
  const survivalRaw = 1 - tracker.shrinkProgress;
  tracker.survival = survivalRaw;
  if (tracker.health <= 0) {
    tracker.survivalLabel = "Down"; tracker.survivalTier = "dead";
  } else if (survivalRaw <= 0.15 || tracker.health <= 25) {
    tracker.survivalLabel = "Critical"; tracker.survivalTier = "critical";
  } else if (survivalRaw <= 0.4 || tracker.health <= 60) {
    tracker.survivalLabel = "Warning"; tracker.survivalTier = "warning";
  } else if (isTut) {
    tracker.survivalLabel = "Safe zone"; tracker.survivalTier = "safe";
  } else if (isL2) {
    tracker.survivalLabel = "Shifting"; tracker.survivalTier = "safe";
  } else if (isL3) {
    tracker.survivalLabel = "Hazard"; tracker.survivalTier = "safe";
  } else if (isL4) {
    tracker.survivalLabel = "Survival"; tracker.survivalTier = "safe";
  } else if (isL5) {
    tracker.survivalLabel = "Ultimate"; tracker.survivalTier = "safe";
  } else {
    tracker.survivalLabel = "Safe"; tracker.survivalTier = "safe";
  }
  tracker.fps = gameState.fps;
  const delta = tracker.score - tracker.displayScore;
  if (Math.abs(delta) < 1) tracker.displayScore = tracker.score;
  else tracker.displayScore += delta * 0.18 + Math.sign(delta) * Math.min(Math.abs(delta), 1);
  if (tracker.scorePopTimer > 0) tracker.scorePopTimer = Math.max(0, tracker.scorePopTimer - (1 / 60));
}

/* ==========================================================================
   GAME STATE
   ========================================================================== */

const gameState = {
  initialized: false, isRunning: false, animationFrameId: null,
  lastTimestamp: 0, fps: 60, fpsAccumulator: 0, fpsFrames: 0,
  canvas: null, ctx: null, statusElement: null,
  arena: null, player: null, keys: new Set(),
  shrink: { baseRate: GAME_CONFIG.shrink.default, stage: 0, stageTimer: 0, warningActive: false, warningTimer: 0, warningFlashOn: false, vignetteAlpha: 0 },
  inDanger: false,
  obstacles: [], hazards: [], movingWalls: [],
  spikes: [], lasers: [], floorHazards: [], safePads: [],
  healthPacks: [], rotators: [], collapseWaves: [],
  enemies: [], enemyIdCounter: 0, enemySpawnEvents: [],
  powerups: [], powerupIdCounter: 0,
  safePadActiveTimer: 0, lastFloorHazardTick: 0, lastSpikeTick: 0, lastLaserTick: 0,
  lastHealthPackTick: 0, lastRotatorTick: 0,
  spatialGrid: null,
  shake: { intensity: 0, decay: 3 },
  damageFlashTimer: 0, hitStopTimer: 0, lastHazardTick: 0, lastMovingWallTick: 0,
  scoreAccumulator: 0,
  pickups: [], collectedPickupIds: new Set(), pickupIdCounter: 0, activePopups: 0,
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
  unlockedLevelIds: new Set([1, 2, 3, 4, 5]),
};

/* ==========================================================================
   PHASE 15: AUDIO ENGINE
   ========================================================================== */

const AudioEngine = {
  ctx: null,
  masterGain: null,
  sfxGain: null,
  musicGain: null,
  initialized: false,
  sfxVolume: 0.7,
  musicVolume: 0.45,
  masterMuted: false,
  musicPlaying: false,
  musicTimer: null,
  musicStep: 0,
  musicBpm: 128,
  assetUrls: {
    music: null, pickup: null, hit: null, click: null, shrinkAlarm: null,
    laser: null, countdown: null, victory: null, gameOver: null, collapse: null,
    powerup: null, move: null,
  },
  _audioElCache: {},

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
      this._detectAssetOverrides();
    } catch (e) {
      console.warn("AudioContext unavailable:", e);
    }
  },

  _detectAssetOverrides() {
    const names = ["music", "pickup", "hit", "click", "shrinkAlarm", "laser",
                   "countdown", "victory", "gameOver", "collapse", "powerup", "move"];
    for (const name of names) {
      this._probeAsset(name, "mp3", () => {
        this._probeAsset(name, "wav", () => {});
      });
    }
  },

  _probeAsset(name, ext, onFail) {
    try {
      const url = "assets/audio/" + name + "." + ext;
      const el = new Audio();
      el.preload = "auto";
      el.src = url;
      el.addEventListener("canplaythrough", () => {
        this.assetUrls[name] = url;
        this._audioElCache[name] = el;
        el.loop = name === "music";
      }, { once: true });
      el.addEventListener("error", () => { onFail && onFail(); }, { once: true });
      el.load();
    } catch (e) {
      onFail && onFail();
    }
  },

  _ensureRunning() {
    if (!this.initialized) this.init();
    if (!this.ctx) return false;
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return true;
  },

  setSfxVolume(v) {
    this.sfxVolume = Math.max(0, Math.min(1, v));
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
  },

  setMusicVolume(v) {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.musicGain) this.musicGain.gain.value = this.musicVolume;
    if (this._audioElCache.music) {
      try { this._audioElCache.music.volume = this.musicVolume; } catch (e) {}
    }
  },

  setMuted(muted) {
    this.masterMuted = muted;
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 1;
  },

  playSfx(name, opts = {}) {
    if (this.masterMuted) return;
    if (!this._ensureRunning()) return;
    if (this.assetUrls[name] && this._audioElCache[name]) {
      try {
        const clone = this._audioElCache[name].cloneNode();
        clone.volume = this.sfxVolume;
        clone.play().catch(() => {});
        return;
      } catch (e) {}
    }
    if (name === "click") this._sfxClick();
    else if (name === "pickup") this._sfxPickup(opts.streak || 0);
    else if (name === "hit") this._sfxHit();
    else if (name === "shrinkAlarm") this._sfxShrinkAlarm();
    else if (name === "laser") this._sfxLaser();
    else if (name === "countdown") this._sfxCountdown(opts.urgent === true);
    else if (name === "victory") this._sfxVictory();
    else if (name === "gameOver") this._sfxGameOver();
    else if (name === "collapse") this._sfxCollapse();
    else if (name === "powerup") this._sfxPowerup(opts.type || "");
    else if (name === "move") this._sfxMove();
  },

  startMusic() {
    if (this.musicPlaying) return;
    if (this.masterMuted) return;
    if (!this._ensureRunning()) return;
    if (this.assetUrls.music && this._audioElCache.music) {
      try {
        this._audioElCache.music.loop = true;
        this._audioElCache.music.volume = this.musicVolume;
        this._audioElCache.music.currentTime = 0;
        this._audioElCache.music.play().catch(() => {});
        this.musicPlaying = true;
        return;
      } catch (e) {}
    }
    this.musicPlaying = true;
    this.musicStep = 0;
    this._scheduleMusicLoop();
  },

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    if (this._audioElCache.music && this._audioElCache.music.pause) {
      try { this._audioElCache.music.pause(); } catch (e) {}
    }
  },

  _scheduleMusicLoop() {
    if (!this.musicPlaying || !this.ctx) return;
    const stepDur = 60 / this.musicBpm / 2;
    const melody = [
      440, 523.25, 659.25, 523.25, 440, 392, 440, 523.25,
      587.33, 523.25, 440, 392, 349.23, 392, 440, 523.25,
    ];
    const bass = [110, 110, 130.81, 130.81, 146.83, 146.83, 130.81, 130.81];
    const arp = [880, 1046.5, 1318.5, 1046.5, 880, 784, 880, 1046.5];
    const now = this.ctx.currentTime;
    for (let i = 0; i < 16; i++) {
      const t = now + i * stepDur;
      const midiIndex = (this.musicStep + i) % 16;
      this._playNoteAt(melody[midiIndex], t, stepDur * 0.9, "square", 0.16);
      if (i % 2 === 0) {
        this._playNoteAt(arp[(this.musicStep + i) % arp.length], t, stepDur * 0.5, "triangle", 0.08);
      }
      if (i % 2 === 0) {
        this._playNoteAt(bass[Math.floor((this.musicStep + i) / 2) % bass.length], t, stepDur * 1.5, "sine", 0.22);
      }
      this._playHatAt(t, 0.02);
    }
    this.musicStep = (this.musicStep + 16) % 64;
    const loopMs = stepDur * 16 * 1000;
    this.musicTimer = setTimeout(() => {
      if (this.musicPlaying) this._scheduleMusicLoop();
    }, loopMs - 100);
  },

  _playNoteAt(freq, when, dur, type, vol) {
    try {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0, when);
      g.gain.linearRampToValueAtTime(vol, when + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, when + dur);
      osc.connect(g);
      g.connect(this.musicGain);
      osc.start(when);
      osc.stop(when + dur + 0.02);
    } catch (e) {}
  },

  _playHatAt(when, dur) {
    try {
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.06;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 6000;
      src.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      src.start(when);
    } catch (e) {}
  },

  _sfxClick() {
    this._tone(660, 0.06, "sine", 0.04);
    this._tone(990, 0.04, "sine", 0.02, 0.04);
  },

  _sfxPickup(streak) {
    const base = 500 + Math.min(10, streak) * 60;
    this._tone(base, 0.06, "triangle", 0.06);
    this._tone(base * 1.5, 0.08, "triangle", 0.05, 0.05);
    this._tone(base * 2, 0.1, "sine", 0.04, 0.11);
  },

  _sfxHit() {
    this._noiseBurst(0.12, 0.08, 900);
    this._tone(140, 0.15, "sawtooth", 0.08);
    this._tone(90, 0.2, "sawtooth", 0.06, 0.03);
  },

  _sfxShrinkAlarm() {
    for (let i = 0; i < 3; i++) {
      this._tone(220, 0.1, "square", 0.05, i * 0.14);
      this._tone(330, 0.1, "square", 0.04, i * 0.14 + 0.05);
    }
  },

  _sfxLaser() {
    this._tone(880, 0.08, "sawtooth", 0.05);
    this._tone(440, 0.12, "sawtooth", 0.05, 0.02);
    this._tone(220, 0.1, "square", 0.04, 0.05);
  },

  _sfxCountdown(urgent) {
    const freq = urgent ? 880 : 660;
    this._tone(freq, 0.08, "square", 0.07);
    this._tone(freq * 1.5, 0.1, "square", 0.05, 0.06);
  },

  _sfxVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._tone(n, 0.15, "square", 0.07, i * 0.12);
      this._tone(n * 0.5, 0.18, "triangle", 0.05, i * 0.12);
    });
    this._tone(1046.5, 0.5, "square", 0.06, 0.5);
    this._tone(1318.5, 0.5, "square", 0.05, 0.5);
    this._tone(1568, 0.5, "square", 0.04, 0.5);
  },

  _sfxGameOver() {
    const notes = [440, 392, 349.23, 293.66, 261.63];
    notes.forEach((n, i) => {
      this._tone(n, 0.25, "triangle", 0.08, i * 0.15);
    });
    this._noiseBurst(0.4, 0.06, 400, 0.7);
  },

  _sfxCollapse() {
    this._noiseBurst(0.5, 0.1, 200);
    this._tone(60, 0.5, "sawtooth", 0.1);
    this._tone(40, 0.4, "square", 0.08, 0.08);
  },

  _sfxPowerup(type) {
    const baseByType = {
      health: 523.25, shield: 659.25, speed: 783.99,
      multiplier: 880, slowShrink: 587.33, "": 587.33,
    };
    const base = baseByType[type] || 587.33;
    this._tone(base, 0.08, "triangle", 0.06);
    this._tone(base * 1.25, 0.08, "triangle", 0.06, 0.06);
    this._tone(base * 1.5, 0.12, "sine", 0.05, 0.12);
    this._tone(base * 2, 0.15, "sine", 0.04, 0.18);
  },

  _sfxMove() {
    if (!this.ctx) return;
    try {
      const dur = 0.08;
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize) * 0.5;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 400;
      filter.Q.value = 8;
      const g = this.ctx.createGain();
      g.gain.value = 0.05;
      src.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      src.start();
    } catch (e) {}
  },

  _tone(freq, dur, type, vol, delay = 0) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch (e) {}
  },

  _noiseBurst(dur, vol, filterFreq, delay = 0) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime + delay;
      const bufferSize = Math.floor(this.ctx.sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      }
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
      src.start(t);
    } catch (e) {}
  },
};

/* ==========================================================================
   DOM
   ========================================================================== */

const dom = {
  overlay: null, screens: {}, menuBgCanvas: null, menuBgCtx: null, hud: null,
  hudLevel: null, hudLevelItem: null, hudScore: null, hudScoreItem: null,
  hudCombo: null, hudComboItem: null, hudTimer: null, hudTimerItem: null,
  hudHealth: null, hudHealthItem: null, hudFps: null, hudFpsItem: null,
  hudSurvivalFill: null, hudSurvivalPct: null, hudSurvivalStatus: null,
  hudShrinkFill: null, hudShrinkPct: null, hudArenaSize: null,
  hudStreak: null, hudStreakFill: null, hudStreakStatus: null, hudStreakBlock: null,
  pauseBtn: null, damageFlash: null, dangerBanner: null,
  finalSurgeBanner: null, enemyWarning: null,
  hudPowerupsRow: null,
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
  victoryLevels: null, victoryNewRecord: null, victorySubtitle: null,
  victoryParticles: null,
  popupLayer: null,
  tutorialBanner: null, tutorialTitle: null, tutorialHint: null, tutorialIcon: null,
};

/* ==========================================================================
   HELPERS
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
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error("Could not find the #gameCanvas element.");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D Canvas rendering context is unavailable.");
  canvas.width = GAME_CONFIG.canvas.width;
  canvas.height = GAME_CONFIG.canvas.height;
  gameState.canvas = canvas;
  gameState.ctx = ctx;
}

function createArenaState(levelId) {
  const isTut = isTutorialLevel(levelId ?? tracker.currentLevel);
  const isL4 = isSurvivalLevel(levelId ?? tracker.currentLevel);
  const isL5 = isUltimateLevel(levelId ?? tracker.currentLevel);
  let width = GAME_CONFIG.arena.width;
  let height = GAME_CONFIG.arena.height;
  if (isTut) { width = GAME_CONFIG.tutorial.arenaWidth; height = GAME_CONFIG.tutorial.arenaHeight; }
  else if (isL4) { width = GAME_CONFIG.l4.arenaStartWidth; height = GAME_CONFIG.l4.arenaStartHeight; }
  else if (isL5) { width = GAME_CONFIG.l5.arenaStartWidth; height = GAME_CONFIG.l5.arenaStartHeight; }
  const { cornerRadius, borderWidth, gridSize } = GAME_CONFIG.arena;
  const centerX = GAME_CONFIG.canvas.width / 2;
  const centerY = GAME_CONFIG.canvas.height / 2;
  return {
    x: centerX - width / 2, y: centerY - height / 2, width, height,
    centerX, centerY, cornerRadius, borderWidth, gridSize,
    baseWidth: width, baseHeight: height, isTutorial: isTut,
  };
}

function createPlayerState(arena) {
  const { size, cornerRadius, maxHealth } = GAME_CONFIG.player;
  return {
    width: size, height: size,
    x: arena.centerX - size / 2, y: arena.centerY - size / 2,
    centerX: arena.centerX, centerY: arena.centerY, cornerRadius,
    vx: 0, vy: 0, angle: -Math.PI / 2, targetAngle: -Math.PI / 2,
    animTime: 0, isMoving: false, facing: { x: 0, y: -1 },
    health: maxHealth, maxHealth, invulnTimer: 0, hurtFlash: 0, blockSparks: [],
  };
}

/* ==========================================================================
   WORLD BUILDING (Phase 14 — unchanged)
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
    for (const def of GAME_CONFIG.l4.obstacles) {
      obstacles.push(mk(cx + def.offsetX - def.width / 2, cy + def.offsetY - def.height / 2, def.width, def.height));
    }
  } else if (isUltimateLevel(levelId)) {
    obstacles.push(mk(cx - 340, cy - 220, 40, 40));
    obstacles.push(mk(cx + 300, cy - 220, 40, 40));
    obstacles.push(mk(cx - 340, cy + 180, 40, 40));
    obstacles.push(mk(cx + 300, cy + 180, 40, 40));
  }
  for (const o of obstacles) { o.right = o.x + o.width; o.bottom = o.y + o.height; }
  for (const h of hazards) { h.right = h.x + h.width; h.bottom = h.y + h.height; }
  gameState.obstacles = obstacles;
  gameState.hazards = hazards;
}

function buildMovingWallsForLevel(levelId, arena) {
  gameState.movingWalls = [];
  if (!isMovingWallLevel(levelId)) return;
  const cx = arena.centerX;
  const cy = arena.centerY;
  let walls;
  if (isUltimateLevel(levelId)) walls = GAME_CONFIG.l5.walls;
  else if (isSurvivalLevel(levelId)) walls = GAME_CONFIG.l4.walls;
  else walls = GAME_CONFIG.l2.walls;
  for (const def of walls) {
    const halfW = def.width / 2;
    const halfH = def.height / 2;
    let x, y;
    if (def.axis === "x") {
      const offset = Math.sin(def.phase) * def.amp;
      x = cx + offset - halfW;
      y = cy + def.offsetY - halfH;
    } else {
      const offset = Math.sin(def.phase) * def.amp;
      y = cy + offset - halfH;
      x = cx + def.offsetX - halfW;
    }
    gameState.movingWalls.push({
      id: def.id, axis: def.axis, offsetX: def.offsetX ?? 0, offsetY: def.offsetY ?? 0,
      amp: def.amp, period: def.period, phase: def.phase,
      width: def.width, height: def.height,
      x, y, right: x + def.width, bottom: y + def.height,
      lastX: x, lastY: y, vx: 0, vy: 0, basePeriod: def.period,
    });
  }
}

function buildRotatorsForLevel(levelId, arena) {
  gameState.rotators = [];
  if (!isUltimateLevel(levelId)) return;
  const cx = arena.centerX;
  const cy = arena.centerY;
  for (const def of GAME_CONFIG.l5.rotators) {
    gameState.rotators.push({
      id: def.id, offsetX: def.offsetX, offsetY: def.offsetY,
      centerX: cx + def.offsetX, centerY: cy + def.offsetY,
      armLength: def.armLength, barThickness: def.barThickness, tipRadius: def.tipRadius,
      angularSpeed: def.angularSpeed, phase: def.phase, angle: def.phase,
    });
  }
}

function buildHazardZoneForLevel(levelId, arena) {
  gameState.spikes = [];
  gameState.lasers = [];
  gameState.floorHazards = [];
  gameState.safePads = [];
  gameState.healthPacks = [];
  gameState.safePadActiveTimer = 0;
  gameState.lastFloorHazardTick = 0;
  gameState.lastSpikeTick = 0;
  gameState.lastLaserTick = 0;
  gameState.lastHealthPackTick = 0;
  gameState.lastRotatorTick = 0;
  if (!isAnyHazardLevel(levelId)) return;
  let cfg;
  if (isUltimateLevel(levelId)) cfg = GAME_CONFIG.l5;
  else if (isSurvivalLevel(levelId)) cfg = GAME_CONFIG.l4;
  else cfg = GAME_CONFIG.l3;
  const cx = arena.centerX;
  const cy = arena.centerY;
  if (cfg.spikes) {
    for (const def of cfg.spikes) {
      const x = cx + def.offsetX - def.width / 2;
      const y = cy + def.offsetY - def.height / 2;
      gameState.spikes.push({
        x, y, width: def.width, height: def.height,
        orientation: def.orientation,
        right: x + def.width, bottom: y + def.height,
        pulse: Math.random() * Math.PI * 2,
      });
    }
  }
  if (cfg.lasers) {
    for (const def of cfg.lasers) {
      const half = def.beamThickness / 2;
      let x, y, w, h;
      if (def.axis === "x") {
        x = cx + def.from - half;
        y = cy + def.offsetY - def.length / 2;
        w = def.beamThickness;
        h = def.length;
      } else {
        x = cx + def.offsetX - def.length / 2;
        y = cy + def.from - half;
        w = def.length;
        h = def.beamThickness;
      }
      gameState.lasers.push({
        id: def.id, axis: def.axis,
        offsetX: def.offsetX ?? 0, offsetY: def.offsetY ?? 0,
        beamThickness: def.beamThickness, length: def.length,
        from: def.from, to: def.to,
        chargeTime: def.chargeTime, activeTime: def.activeTime, restTime: def.restTime,
        phaseOffset: def.phaseOffset, color: def.color || "red",
        cycleTime: def.chargeTime + def.activeTime + def.restTime,
        x, y, width: w, height: h, right: x + w, bottom: y + h,
        state: "rest", stateTimer: 0, progress: 0,
      });
    }
  }
  if (cfg.floorHazards) {
    for (const def of cfg.floorHazards) {
      gameState.floorHazards.push({
        x: cx + def.offsetX, y: cy + def.offsetY,
        radius: def.radius, dps: def.dps, color: def.color,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }
  if (cfg.safePads) {
    for (const def of cfg.safePads) {
      gameState.safePads.push({
        x: cx + def.offsetX, y: cy + def.offsetY,
        radius: def.radius, active: false, pulse: Math.random() * Math.PI * 2,
      });
    }
  }
  if ((isSurvivalLevel(levelId) || isUltimateLevel(levelId)) && cfg.healthPacks) {
    for (const def of cfg.healthPacks) {
      gameState.healthPacks.push({
        x: cx + def.offsetX, y: cy + def.offsetY,
        healAmount: def.healAmount, respawnSeconds: def.respawnSeconds,
        radius: cfg.healthPackRadius, active: true, respawnTimer: 0,
        pulse: Math.random() * Math.PI * 2,
        offsetX: def.offsetX, offsetY: def.offsetY,
      });
    }
  }
}

/* ==========================================================================
   POWER-UP SYSTEM (Phase 14 — unchanged)
   ========================================================================== */

function buildPowerupsForLevel(levelId, arena) {
  gameState.powerups = [];
  gameState.powerupIdCounter = 0;
  if (!levelHasPowerups(levelId)) return;
  const cfg = getPowerupConfigForLevel(levelId);
  if (!cfg) return;
  const types = ["health", "shield", "speed", "multiplier", "slowShrink"];
  for (const type of types) {
    const count = cfg[type] || 0;
    for (let i = 0; i < count; i++) {
      const pos = findFairPowerupPosition(arena, type);
      if (pos) spawnPowerupAt(type, pos.x, pos.y);
    }
  }
}

function spawnPowerupAt(type, x, y) {
  const pcfg = GAME_CONFIG.powerups;
  gameState.powerupIdCounter++;
  if (!GAME_CONFIG.powerups.effects[type]) return;
  gameState.powerups.push({
    id: gameState.powerupIdCounter, type, x, y, radius: pcfg.radius,
    active: true, respawnTimer: 0, pulse: Math.random() * Math.PI * 2, spawnAnim: 0,
  });
}

function findFairPowerupPosition(arena, type) {
  const pcfg = GAME_CONFIG.powerups;
  const r = pcfg.radius;
  const padding = 40;
  const minX = arena.x + padding + r;
  const maxX = arena.x + arena.width - padding - r;
  const minY = arena.y + padding + r;
  const maxY = arena.y + arena.height - padding - r;
  const player = gameState.player;
  for (let attempt = 0; attempt < 80; attempt++) {
    const x = minX + Math.random() * Math.max(1, (maxX - minX));
    const y = minY + Math.random() * Math.max(1, (maxY - minY));
    const rect = { x: x - r, y: y - r, width: r * 2, height: r * 2 };
    if (player) {
      const d = Math.hypot(x - player.centerX, y - player.centerY);
      if (d < 60) continue;
    }
    if (rectOverlapsAny(rect, gameState.obstacles)) continue;
    if (rectOverlapsAny(rect, gameState.movingWalls)) continue;
    if (rectOverlapsAny(rect, gameState.spikes)) continue;
    let onFloorHazard = false;
    for (const fh of gameState.floorHazards) {
      if (Math.hypot(x - fh.x, y - fh.y) <= fh.radius + r + 8) { onFloorHazard = true; break; }
    }
    if (onFloorHazard) continue;
    let tooClose = false;
    for (const p of gameState.powerups) {
      if (Math.hypot(x - p.x, y - p.y) < r * 4) { tooClose = true; break; }
    }
    if (tooClose) continue;
    return { x, y };
  }
  return null;
}

function updatePowerups(dt) {
  if (!levelHasPowerups(tracker.currentLevel)) return;
  const p = gameState.player;
  if (!p) return;
  const pcfg = GAME_CONFIG.powerups;
  const pcx = p.centerX;
  const pcy = p.centerY;
  const collectR = p.width / 2 + pcfg.collectPadding;
  for (let i = gameState.powerups.length - 1; i >= 0; i--) {
    const pu = gameState.powerups[i];
    if (!pu.active) {
      pu.respawnTimer -= dt;
      if (pu.respawnTimer <= 0) {
        const arena = gameState.arena;
        gameState.powerups.splice(i, 1);
        const pos = findFairPowerupPosition(arena, pu.type);
        if (pos) spawnPowerupAt(pu.type, pos.x, pos.y);
      }
      continue;
    }
    if (pu.spawnAnim < 1) pu.spawnAnim = Math.min(1, pu.spawnAnim + dt * 4);
    const d = Math.hypot(pcx - pu.x, pcy - pu.y);
    if (d <= collectR + pu.radius) {
      applyPowerupEffect(pu.type);
      pu.active = false;
      const def = GAME_CONFIG.powerups.effects[pu.type];
      const respawnSec = pu.type === "health" ? pcfg.healthRespawnSeconds : pcfg.respawnSeconds;
      pu.respawnTimer = respawnSec;
      tracker.powerupsCollected++;
      addScore(GAME_CONFIG.scoring.powerupPoints, "powerup", {
        x: pu.x, y: pu.y,
        label: def.hudLabel + " +" + GAME_CONFIG.scoring.powerupPoints,
        skipMultiplierLabel: true,
      });
      spawnPowerupPopup(pu.type, pu.x, pu.y);
      playPowerupSound(pu.type);
    }
  }
}

function spawnPowerupPopup(type, x, y) {
  if (!dom.popupLayer || !gameState.canvas) return;
  const cw = GAME_CONFIG.canvas.width;
  const ch = GAME_CONFIG.canvas.height;
  const el = document.createElement("div");
  el.className = "score-popup score-popup--powerup";
  const labels = {
    health: "HEALTH +35", shield: "SHIELD 6s", speed: "SPEED 8s",
    multiplier: "×2 SCORE 10s", slowShrink: "SLOW SHRINK 5s",
  };
  el.textContent = labels[type] || type.toUpperCase();
  el.style.left = ((x / cw) * 100) + "%";
  el.style.top = ((y / ch) * 100) + "%";
  dom.popupLayer.appendChild(el);
  window.setTimeout(() => {
    if (el.parentNode) el.parentNode.removeChild(el);
  }, GAME_CONFIG.scoring.popupLifetimeMs);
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
  } else if (type === "shield") {
    tracker.effects.shield = Math.max(tracker.effects.shield, cfg.duration);
  } else if (type === "speed") {
    tracker.effects.speed = Math.max(tracker.effects.speed, cfg.duration);
  } else if (type === "multiplier") {
    tracker.effects.multiplier = Math.max(tracker.effects.multiplier, cfg.duration);
  } else if (type === "slowShrink") {
    tracker.effects.slowShrink = Math.max(tracker.effects.slowShrink, cfg.duration);
  }
}

function updatePowerupTimers(dt) {
  for (const key of Object.keys(tracker.effects)) {
    if (tracker.effects[key] > 0) {
      tracker.effects[key] = Math.max(0, tracker.effects[key] - dt);
    }
  }
}

function hasEffect(name) { return tracker.effects[name] > 0; }

function getEffectivePlayerSpeed() {
  if (hasEffect("speed")) return appState.playerSpeed * GAME_CONFIG.powerups.effects.speed.multiplier;
  return appState.playerSpeed;
}

function getEffectiveShrinkRate() {
  const base = getCurrentShrinkRate();
  if (hasEffect("slowShrink")) return base * GAME_CONFIG.powerups.effects.slowShrink.shrinkMultiplier;
  return base;
}

/* ==========================================================================
   ENEMY SYSTEM (Phase 13 — unchanged)
   ========================================================================== */

function buildEnemySpawnEventsForLevel(levelId) {
  gameState.enemies = [];
  gameState.enemyIdCounter = 0;
  gameState.enemySpawnEvents = [];
  if (!levelHasEnemies(levelId)) return;
  const cfg = getEnemyConfigForLevel(levelId);
  if (!cfg || !cfg.spawnEvents) return;
  const schedule = [];
  for (const ev of cfg.spawnEvents) {
    for (const type of ev.types) schedule.push({ atSeconds: ev.atSeconds, type });
  }
  schedule.sort((a, b) => a.atSeconds - b.atSeconds);
  gameState.enemySpawnEvents = schedule;
}

function updateEnemySpawning() {
  if (!levelHasEnemies(tracker.currentLevel)) return;
  const cfg = getEnemyConfigForLevel(tracker.currentLevel);
  if (!cfg) return;
  const schedule = gameState.enemySpawnEvents;
  const elapsed = tracker.levelElapsedSeconds;
  while (tracker.enemySpawnIndex < schedule.length &&
         elapsed >= schedule[tracker.enemySpawnIndex].atSeconds) {
    const ev = schedule[tracker.enemySpawnIndex];
    const aliveCount = gameState.enemies.filter((e) => e.alive).length;
    if (aliveCount < cfg.maxAlive) spawnEnemy(ev.type);
    tracker.enemySpawnIndex++;
  }
}

function spawnEnemy(type) {
  const typeCfg = GAME_CONFIG.enemies.types[type];
  if (!typeCfg) return;
  const arena = gameState.arena;
  const p = gameState.player;
  const enemyCfg = GAME_CONFIG.enemies;
  const padding = 40;
  const minX = arena.x + padding;
  const maxX = arena.x + arena.width - padding - typeCfg.size;
  const minY = arena.y + padding;
  const maxY = arena.y + arena.height - padding - typeCfg.size;
  let x = null, y = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const candidateX = minX + Math.random() * Math.max(1, (maxX - minX));
    const candidateY = minY + Math.random() * Math.max(1, (maxY - minY));
    const cx = candidateX + typeCfg.size / 2;
    const cy = candidateY + typeCfg.size / 2;
    if (p) {
      const d = Math.hypot(cx - p.centerX, cy - p.centerY);
      if (d < enemyCfg.minSpawnDistanceFromPlayer) continue;
    }
    const rect = { x: candidateX, y: candidateY, width: typeCfg.size, height: typeCfg.size };
    if (rectOverlapsAny(rect, gameState.obstacles)) continue;
    if (rectOverlapsAny(rect, gameState.movingWalls)) continue;
    if (rectOverlapsAny(rect, gameState.spikes)) continue;
    let overlapsEnemy = false;
    for (const e of gameState.enemies) {
      if (!e.alive) continue;
      if (aabbOverlap(rect, e)) { overlapsEnemy = true; break; }
    }
    if (overlapsEnemy) continue;
    x = candidateX; y = candidateY;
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
    animTime: 0, alive: true, spawnProgress: 0, spawnDuration: enemyCfg.spawnFadeSeconds,
    invulnerableDuringSpawn: true, contactCooldownTimer: 0,
    wanderAngle: Math.random() * Math.PI * 2, wanderTimer: 0,
    patrolWaypoints: [], patrolIndex: 0, patrolPauseTimer: 0,
    pulse: Math.random() * Math.PI * 2,
  };
  if (enemy.behavior === "patrol") {
    const n = enemyCfg.patrolWaypointsPerEnemy;
    for (let i = 0; i < n; i++) {
      const wx = arena.x + 60 + Math.random() * (arena.width - 120);
      const wy = arena.y + 60 + Math.random() * (arena.height - 120);
      enemy.patrolWaypoints.push({ x: wx, y: wy });
    }
  }
  gameState.enemies.push(enemy);
}

function rectOverlapsAny(rect, list) {
  for (const obj of list) {
    if (aabbOverlap(rect, obj)) return true;
  }
  return false;
}

function updateEnemies(dt) {
  if (gameState.enemies.length === 0) return;
  const arena = gameState.arena;
  const p = gameState.player;
  const enemyCfg = GAME_CONFIG.enemies;
  for (let i = gameState.enemies.length - 1; i >= 0; i--) {
    const e = gameState.enemies[i];
    if (!e.alive) { gameState.enemies.splice(i, 1); continue; }
    if (e.spawnProgress < 1) {
      e.spawnProgress = Math.min(1, e.spawnProgress + dt / e.spawnDuration);
      if (e.spawnProgress >= 1) e.invulnerableDuringSpawn = false;
      clampEnemyInsideArena(e);
      continue;
    }
    let desiredVX = 0, desiredVY = 0;
    if (e.behavior === "track") {
      if (p) {
        const dx = p.centerX - e.centerX;
        const dy = p.centerY - e.centerY;
        const d = Math.hypot(dx, dy) || 1;
        desiredVX = (dx / d) * e.speed;
        desiredVY = (dy / d) * e.speed;
        e.facing = Math.atan2(dy, dx);
      }
    } else if (e.behavior === "predictTrack") {
      if (p) {
        const pt = enemyCfg.predictionTime;
        const tx = p.centerX + (p.vx || 0) * pt;
        const ty = p.centerY + (p.vy || 0) * pt;
        const dx = tx - e.centerX;
        const dy = ty - e.centerY;
        const d = Math.hypot(dx, dy) || 1;
        desiredVX = (dx / d) * e.speed;
        desiredVY = (dy / d) * e.speed;
        e.facing = Math.atan2(dy, dx);
      }
    } else if (e.behavior === "patrol") {
      if (e.patrolWaypoints.length > 0) {
        const wp = e.patrolWaypoints[e.patrolIndex];
        const dx = wp.x - e.centerX;
        const dy = wp.y - e.centerY;
        const d = Math.hypot(dx, dy);
        if (d < 20) {
          e.patrolPauseTimer += dt;
          if (e.patrolPauseTimer >= 0.3) {
            e.patrolPauseTimer = 0;
            e.patrolIndex = (e.patrolIndex + 1) % e.patrolWaypoints.length;
          }
        } else {
          desiredVX = (dx / d) * e.speed;
          desiredVY = (dy / d) * e.speed;
          e.facing = Math.atan2(dy, dx);
        }
      }
    } else if (e.behavior === "wander") {
      e.wanderTimer += dt;
      if (e.wanderTimer >= enemyCfg.wanderChangeInterval) {
        e.wanderTimer = 0;
        e.wanderAngle += (Math.random() - 0.5) * Math.PI * 1.5;
      }
      if (e.centerX < arena.x + 40) e.wanderAngle = 0 + (Math.random() - 0.5) * 0.5;
      if (e.centerX > arena.x + arena.width - 40) e.wanderAngle = Math.PI + (Math.random() - 0.5) * 0.5;
      if (e.centerY < arena.y + 40) e.wanderAngle = Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      if (e.centerY > arena.y + arena.height - 40) e.wanderAngle = -Math.PI / 2 + (Math.random() - 0.5) * 0.5;
      desiredVX = Math.cos(e.wanderAngle) * e.speed;
      desiredVY = Math.sin(e.wanderAngle) * e.speed;
      e.facing = e.wanderAngle;
    }
    const smoothFactor = Math.min(1, dt * 6);
    e.vx += (desiredVX - e.vx) * smoothFactor;
    e.vy += (desiredVY - e.vy) * smoothFactor;
    moveEnemyWithCollision(e, e.vx * dt, e.vy * dt);
    clampEnemyInsideArena(e);
    e.contactCooldownTimer = Math.max(0, e.contactCooldownTimer - dt);
    if (p && e.contactCooldownTimer <= 0 && p.invulnTimer <= 0 && !tracker.onSafePad && !hasEffect("shield")) {
      if (aabbOverlap(p, e)) {
        if (damagePlayer(e.damage, "Hit by a " + e.type + ".")) {
          e.contactCooldownTimer = enemyCfg.contactCooldown;
          const ang = Math.atan2(p.centerY - e.centerY, p.centerX - e.centerX);
          p.vx = Math.cos(ang) * 300;
          p.vy = Math.sin(ang) * 300;
          gameState.hitStopTimer = 0.05;
        }
      }
    }
    e.animTime += dt;
    e.pulse += dt * 3;
  }
}

function moveEnemyWithCollision(enemy, dx, dy) {
  const a = gameState.arena;
  enemy.x += dx;
  const xColliders = queryGrid({ x: enemy.x - 8, y: enemy.y - 8, width: enemy.width + 16, height: enemy.height + 16 }, "obstacle");
  for (const o of xColliders) {
    if (!aabbOverlap(enemy, o)) continue;
    if (dx > 0) enemy.x = o.x - enemy.width;
    else if (dx < 0) enemy.x = o.x + o.width;
    enemy.vx = 0;
  }
  if (enemy.x < a.x) { enemy.x = a.x; enemy.vx = 0; }
  if (enemy.x > a.x + a.width - enemy.width) { enemy.x = a.x + a.width - enemy.width; enemy.vx = 0; }
  enemy.y += dy;
  const yColliders = queryGrid({ x: enemy.x - 8, y: enemy.y - 8, width: enemy.width + 16, height: enemy.height + 16 }, "obstacle");
  for (const o of yColliders) {
    if (!aabbOverlap(enemy, o)) continue;
    if (dy > 0) enemy.y = o.y - enemy.height;
    else if (dy < 0) enemy.y = o.y + o.height;
    enemy.vy = 0;
  }
  if (enemy.y < a.y) { enemy.y = a.y; enemy.vy = 0; }
  if (enemy.y > a.y + a.height - enemy.height) { enemy.y = a.y + a.height - enemy.height; enemy.vy = 0; }
  enemy.centerX = enemy.x + enemy.width / 2;
  enemy.centerY = enemy.y + enemy.height / 2;
  enemy.right = enemy.x + enemy.width;
  enemy.bottom = enemy.y + enemy.height;
}

function clampEnemyInsideArena(e) {
  const a = gameState.arena;
  if (e.x < a.x) e.x = a.x + 2;
  if (e.x + e.width > a.x + a.width) e.x = a.x + a.width - e.width - 2;
  if (e.y < a.y) e.y = a.y + 2;
  if (e.y + e.height > a.y + a.height) e.y = a.y + a.height - e.height - 2;
  e.centerX = e.x + e.width / 2;
  e.centerY = e.y + e.height / 2;
  e.right = e.x + e.width;
  e.bottom = e.y + e.height;
}

/* ==========================================================================
   COLLAPSE WAVES / ROTATORS (Phase 12 — unchanged)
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
      playShrinkAlarm();
    }
  } else if (tracker.collapseWarningActive) {
    tracker.collapseWarningTimer += dt;
    if (elapsed >= wave.atSeconds) {
      tracker.collapseWarningActive = false;
      tracker.collapseSurgeActive = true;
      tracker.collapseSurgeTimer = 0;
      const a = gameState.arena;
      const shrink = wave.shrinkAmount;
      const newW = Math.max(GAME_CONFIG.l5.minWidth, a.width - shrink * 2);
      const newH = Math.max(GAME_CONFIG.l5.minHeight, a.height - shrink * 2);
      const dw = (a.width - newW) / 2;
      const dh = (a.height - newH) / 2;
      if (dw > 0) { a.width = newW; a.x += dw; }
      if (dh > 0) { a.height = newH; a.y += dh; }
      a.centerX = a.x + a.width / 2;
      a.centerY = a.y + a.height / 2;
      const p = gameState.player;
      if (p) {
        p.x = Math.max(a.x + 2, Math.min(p.x, a.x + a.width - p.width - 2));
        p.y = Math.max(a.y + 2, Math.min(p.y, a.y + a.height - p.height - 2));
        p.centerX = p.x + p.width / 2;
        p.centerY = p.y + p.height / 2;
      }
      for (const e of gameState.enemies) if (e.alive) clampEnemyInsideArena(e);
      gameState.shake.intensity = Math.min(1, gameState.shake.intensity + 0.7);
      if (dom.damageFlash) {
        dom.damageFlash.classList.add("is-active");
        window.setTimeout(() => dom.damageFlash.classList.remove("is-active"), 220);
      }
      showFinalSurgeBanner(wave.label);
      playCollapseSound();
      tracker.collapseWaveIndex++;
    }
  } else if (tracker.collapseSurgeActive) {
    tracker.collapseSurgeTimer += dt;
    if (tracker.collapseSurgeTimer >= 0.8) {
      tracker.collapseSurgeActive = false;
      hideFinalSurgeBanner();
    }
  }
}

function showFinalSurgeBanner(text) {
  if (!dom.finalSurgeBanner) return;
  const textEl = dom.finalSurgeBanner.querySelector(".final-surge-text");
  if (textEl) textEl.textContent = text;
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
    const c = Math.cos(rot.angle);
    const s = Math.sin(rot.angle);
    const x1 = rot.centerX - c * rot.armLength;
    const y1 = rot.centerY - s * rot.armLength;
    const x2 = rot.centerX + c * rot.armLength;
    const y2 = rot.centerY + s * rot.armLength;
    const pcx = p.centerX;
    const pcy = p.centerY;
    const pr = Math.max(p.width, p.height) / 2 - 4;
    const d = pointToSegmentDistance(pcx, pcy, x1, y1, x2, y2);
    const barHalf = rot.barThickness / 2 + pr;
    if (d <= barHalf) {
      if (damagePlayer(11, "Hit by a rotating spike bar.")) {
        const ang = Math.atan2(pcy - rot.centerY, pcx - rot.centerX);
        p.vx = Math.cos(ang) * 280;
        p.vy = Math.sin(ang) * 280;
        gameState.hitStopTimer = 0.05;
      }
      continue;
    }
    const tip1Dist = Math.hypot(pcx - x1, pcy - y1);
    const tip2Dist = Math.hypot(pcx - x2, pcy - y2);
    const tipHit = rot.tipRadius + pr;
    if (tip1Dist <= tipHit || tip2Dist <= tipHit) {
      if (damagePlayer(11, "Hit by a rotating spike bar.")) {
        const cx = tip1Dist <= tipHit ? x1 : x2;
        const cy = tip1Dist <= tipHit ? y1 : y2;
        const ang = Math.atan2(pcy - cy, pcx - cx);
        p.vx = Math.cos(ang) * 300;
        p.vy = Math.sin(ang) * 300;
        gameState.hitStopTimer = 0.05;
      }
    }
  }
}

function pointToSegmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/* ==========================================================================
   LASER / WALL / HAZARD UPDATE
   ========================================================================== */

function updateLasers(dt) {
  if (gameState.lasers.length === 0) return;
  const cx = gameState.arena.centerX;
  const cy = gameState.arena.centerY;
  const p = gameState.player;
  for (const laser of gameState.lasers) {
    laser.stateTimer += dt;
    if (laser.state === "rest") {
      if (laser.stateTimer >= laser.restTime) { laser.state = "charging"; laser.stateTimer = 0; laser.progress = 0; }
    } else if (laser.state === "charging") {
      laser.progress = Math.min(1, laser.stateTimer / laser.chargeTime);
      if (laser.stateTimer >= laser.chargeTime) {
        laser.state = "active"; laser.stateTimer = 0; laser.progress = 1;
        playLaserFireSound();
      }
    } else if (laser.state === "active") {
      if (laser.stateTimer >= laser.activeTime) { laser.state = "rest"; laser.stateTimer = 0; laser.progress = 0; }
    }
    let travelT = 0;
    if (laser.state === "charging") travelT = laser.progress;
    else if (laser.state === "active") travelT = 1;
    const axisPos = laser.from + (laser.to - laser.from) * travelT;
    const half = laser.beamThickness / 2;
    if (laser.axis === "x") {
      laser.x = cx + axisPos - half;
      laser.y = cy + laser.offsetY - laser.length / 2;
      laser.width = laser.beamThickness;
      laser.height = laser.length;
    } else {
      laser.x = cx + laser.offsetX - laser.length / 2;
      laser.y = cy + axisPos - half;
      laser.width = laser.length;
      laser.height = laser.beamThickness;
    }
    laser.right = laser.x + laser.width;
    laser.bottom = laser.y + laser.height;
    if (laser.state === "active" && p && p.invulnTimer <= 0 && !tracker.onSafePad && !hasEffect("shield")) {
      if (aabbOverlap(p, laser)) {
        if (damagePlayer(14, "Sliced by a laser beam.")) {
          const bcx = laser.x + laser.width / 2;
          const bcy = laser.y + laser.height / 2;
          const ang = Math.atan2(p.centerY - bcy, p.centerX - bcx);
          p.vx = Math.cos(ang) * 300;
          p.vy = Math.sin(ang) * 300;
          gameState.hitStopTimer = 0.05;
        }
      }
    }
  }
}

function updateMovingWalls(dt) {
  if (gameState.movingWalls.length === 0) return;
  const cx = gameState.arena.centerX;
  const cy = gameState.arena.centerY;
  const p = gameState.player;
  const now = performance.now() / 1000;
  const isL4 = isSurvivalLevel(tracker.currentLevel);
  const speedMult = isL4 ? (1 + gameState.shrink.stage * GAME_CONFIG.l4.wallSpeedMultiplierPerStage) : 1;
  for (const wall of gameState.movingWalls) {
    const prevX = wall.x;
    const prevY = wall.y;
    const effectivePeriod = wall.basePeriod / speedMult;
    const s = Math.sin((now / effectivePeriod) * Math.PI * 2 + wall.phase);
    let nx, ny;
    if (wall.axis === "x") {
      nx = cx + s * wall.amp - wall.width / 2;
      ny = cy + wall.offsetY - wall.height / 2;
    } else {
      nx = cx + wall.offsetX - wall.width / 2;
      ny = cy + s * wall.amp - wall.height / 2;
    }
    wall.lastX = prevX;
    wall.lastY = prevY;
    wall.x = nx;
    wall.y = ny;
    wall.right = wall.x + wall.width;
    wall.bottom = wall.y + wall.height;
    wall.vx = (wall.x - prevX) / Math.max(1e-6, dt);
    wall.vy = (wall.y - prevY) / Math.max(1e-6, dt);
    if (p && rectOverlap(p, wall)) {
      pushPlayerOutOfWall(wall, prevX, prevY);
      gameState.lastMovingWallTick += dt;
      if (gameState.lastMovingWallTick >= GAME_CONFIG.player.contactCooldown) {
        gameState.lastMovingWallTick = 0;
        if (p.invulnTimer <= 0 && !tracker.onSafePad && !hasEffect("shield")) {
          damagePlayer(10, "Crushed by a shifting wall.");
          gameState.hitStopTimer = 0.04;
        }
      }
    }
  }
}

function pushPlayerOutOfWall(wall, prevX, prevY) {
  const p = gameState.player;
  if (!p) return;
  const overlapLeft = (p.x + p.width) - wall.x;
  const overlapRight = (wall.x + wall.width) - p.x;
  const overlapTop = (p.y + p.height) - wall.y;
  const overlapBottom = (wall.y + wall.height) - p.y;
  const minOverlap = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);
  if (minOverlap === overlapLeft) p.x = wall.x - p.width - 0.5;
  else if (minOverlap === overlapRight) p.x = wall.x + wall.width + 0.5;
  else if (minOverlap === overlapTop) p.y = wall.y - p.height - 0.5;
  else p.y = wall.y + wall.height + 0.5;
  p.centerX = p.x + p.width / 2;
  p.centerY = p.y + p.height / 2;
  if (minOverlap === overlapLeft || minOverlap === overlapRight) p.vx = 0;
  else p.vy = 0;
}

function updateSafePadsAndFloors(dt) {
  if (!isAnyHazardLevel(tracker.currentLevel)) {
    tracker.onSafePad = false;
    return false;
  }
  const p = gameState.player;
  if (!p) { tracker.onSafePad = false; return false; }
  const pcx = p.centerX;
  const pcy = p.centerY;
  let onSafe = false;
  for (const pad of gameState.safePads) {
    const d = Math.hypot(pcx - pad.x, pcy - pad.y);
    pad.active = d <= pad.radius;
    if (pad.active) onSafe = true;
  }
  tracker.onSafePad = onSafe;
  if (onSafe) {
    let regenRate = GAME_CONFIG.l3.safePadRegenPerSecond;
    if (isSurvivalLevel(tracker.currentLevel)) regenRate = GAME_CONFIG.l4.safePadRegenPerSecond;
    else if (isUltimateLevel(tracker.currentLevel)) regenRate = GAME_CONFIG.l5.safePadRegenPerSecond;
    const regen = regenRate * dt;
    if (p.health < p.maxHealth) {
      p.health = Math.min(p.maxHealth, p.health + regen);
      tracker.health = p.health;
    }
  }
  gameState.lastFloorHazardTick += dt;
  const tickInterval = 0.5;
  if (gameState.lastFloorHazardTick >= tickInterval) {
    gameState.lastFloorHazardTick = 0;
    if (!onSafe && !hasEffect("shield")) {
      for (const fh of gameState.floorHazards) {
        if (Math.hypot(pcx - fh.x, pcy - fh.y) <= fh.radius) {
          const dotAmount = Math.max(1, Math.round(fh.dps * tickInterval));
          if (damagePlayer(dotAmount, "Burned by hazardous floor.")) {
            p.vx *= 0.6;
            p.vy *= 0.6;
          }
          break;
        }
      }
    }
  }
  if (isSurvivalLevel(tracker.currentLevel) || isUltimateLevel(tracker.currentLevel)) {
    for (const pack of gameState.healthPacks) {
      if (!pack.active) {
        pack.respawnTimer -= dt;
        if (pack.respawnTimer <= 0) {
          pack.active = true;
          pack.x = gameState.arena.centerX + pack.offsetX;
          pack.y = gameState.arena.centerY + pack.offsetY;
        }
        continue;
      }
      pack.x = gameState.arena.centerX + pack.offsetX;
      pack.y = gameState.arena.centerY + pack.offsetY;
      const dist = Math.hypot(pcx - pack.x, pcy - pack.y);
      if (dist <= pack.radius + p.width / 2) {
        const before = p.health;
        p.health = Math.min(p.maxHealth, p.health + pack.healAmount);
        const healed = Math.round(p.health - before);
        tracker.health = p.health;
        tracker.healthPacksCollected++;
        pack.active = false;
        pack.respawnTimer = pack.respawnSeconds;
        if (healed > 0) {
          addScore(GAME_CONFIG.scoring.healthPackPoints, "bonus", {
            x: pack.x, y: pack.y, label: "+" + healed + " HP",
          });
          playPickupSound(3);
        } else { playPickupSound(1); }
      }
    }
  }
  return onSafe;
}

function checkSpikeCollisions(dt) {
  if (gameState.spikes.length === 0) return;
  const p = gameState.player;
  if (!p || p.invulnTimer > 0 || tracker.onSafePad || hasEffect("shield")) return;
  gameState.lastSpikeTick += dt;
  if (gameState.lastSpikeTick < GAME_CONFIG.player.contactCooldown) return;
  gameState.lastSpikeTick = 0;
  for (const spike of gameState.spikes) {
    if (aabbOverlap(p, spike)) {
      if (damagePlayer(12, "Impaled by a spike strip.")) {
        const scx = spike.x + spike.width / 2;
        const scy = spike.y + spike.height / 2;
        const ang = Math.atan2(p.centerY - scy, p.centerX - scx);
        p.vx = Math.cos(ang) * 320;
        p.vy = Math.sin(ang) * 320;
        gameState.hitStopTimer = 0.05;
      }
      break;
    }
  }
}

/* ==========================================================================
   PICKUPS / COLLISION / DAMAGE
   ========================================================================== */

function buildPickupsForLevel(levelId, arena) {
  gameState.pickups = [];
  gameState.collectedPickupIds.clear();
  gameState.pickupIdCounter = 0;
  const isTut = isTutorialLevel(levelId);
  const isL2 = isShiftingLevel(levelId);
  const isL3 = isHazardZoneLevel(levelId);
  const isL4 = isSurvivalLevel(levelId);
  const isL5 = isUltimateLevel(levelId);
  let orbCount = GAME_CONFIG.pickups.count;
  let orbRadius = GAME_CONFIG.pickups.radius;
  let driftSpeed = GAME_CONFIG.pickups.driftSpeed;
  let bonusCount = 0;
  if (isTut) { orbCount = GAME_CONFIG.tutorial.orbCount; orbRadius = GAME_CONFIG.tutorial.orbRadius; driftSpeed = GAME_CONFIG.tutorial.orbDriftSpeed; }
  else if (isL2) { orbCount = GAME_CONFIG.l2.orbCount; orbRadius = GAME_CONFIG.l2.orbRadius; driftSpeed = GAME_CONFIG.l2.orbDriftSpeed; bonusCount = GAME_CONFIG.l2.bonusOrbCount; }
  else if (isL3) { orbCount = GAME_CONFIG.l3.orbCount; orbRadius = GAME_CONFIG.l3.orbRadius; driftSpeed = GAME_CONFIG.l3.orbDriftSpeed; }
  else if (isL4) { orbCount = GAME_CONFIG.l4.orbCount; orbRadius = GAME_CONFIG.l4.orbRadius; driftSpeed = GAME_CONFIG.l4.orbDriftSpeed; }
  else if (isL5) { orbCount = GAME_CONFIG.l5.orbCount; orbRadius = GAME_CONFIG.l5.orbRadius; driftSpeed = GAME_CONFIG.l5.orbDriftSpeed; }
  const padding = 24;
  const player = gameState.player;
  const overlapsSomething = (rect) => {
    for (const o of gameState.obstacles) {
      if (!(rect.x + rect.w <= o.x || rect.x >= o.x + o.width || rect.y + rect.h <= o.y || rect.y >= o.y + o.height)) return true;
    }
    for (const h of gameState.hazards) {
      if (!(rect.x + rect.w <= h.x || rect.x >= h.x + h.width || rect.y + rect.h <= h.y || rect.y >= h.y + h.height)) return true;
    }
    if (isL3 || isL4 || isL5) {
      for (const sp of gameState.spikes) {
        if (!(rect.x + rect.w <= sp.x || rect.x >= sp.x + sp.width || rect.y + rect.h <= sp.y || rect.y >= sp.y + sp.height)) return true;
      }
      for (const fh of gameState.floorHazards) {
        if (Math.hypot(rect.x + rect.w / 2 - fh.x, rect.y + rect.h / 2 - fh.y) <= fh.radius + 10) return true;
      }
    }
    if (player) {
      const pcx = player.x + player.width / 2;
      const pcy = player.y + player.height / 2;
      if (!(rect.x + rect.w <= pcx - 40 || rect.x >= pcx + 40 || rect.y + rect.h <= pcy - 40 || rect.y >= pcy + 40)) return true;
    }
    return false;
  };
  const minX = arena.x + padding;
  const maxX = arena.x + arena.width - padding;
  const minY = arena.y + padding;
  const maxY = arena.y + arena.height - padding;
  let attempts = 0;
  while (gameState.pickups.length < orbCount && attempts < 400) {
    attempts++;
    const r = orbRadius;
    const x = minX + Math.random() * Math.max(1, (maxX - minX)) - r;
    const y = minY + Math.random() * Math.max(1, (maxY - minY)) - r;
    const rect = { x: x - r, y: y - r, w: r * 2, h: r * 2 };
    if (overlapsSomething(rect)) continue;
    gameState.pickupIdCounter++;
    const isBonus = isL2 && gameState.pickups.length >= orbCount - bonusCount;
    gameState.pickups.push({
      id: gameState.pickupIdCounter, x, y, baseX: x, baseY: y,
      vx: (Math.random() - 0.5) * driftSpeed, vy: (Math.random() - 0.5) * driftSpeed,
      phase: Math.random() * Math.PI * 2, bornAt: performance.now(), alive: true,
      radius: r, isBonus,
    });
  }
}

function aabbOverlap(a, b) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}
function rectOverlap(a, b) { return aabbOverlap(a, b); }
function circleRectOverlap(cx, cy, r, rect) {
  const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.width));
  const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.height));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= r * r;
}
function rectInsideArena(rect, arena) {
  return (rect.x >= arena.x && rect.y >= arena.y &&
    rect.x + rect.width <= arena.x + arena.width &&
    rect.y + rect.height <= arena.y + arena.height);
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
  for (const w of gameState.movingWalls) insert(w, "obstacle");
  for (const sp of gameState.spikes) insert(sp, "spike");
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

function damagePlayer(amount, reason) {
  const p = gameState.player;
  if (!p) return false;
  if (GameState.is(GameStateEnum.GAME_OVER, GameStateEnum.LEVEL_COMPLETE, GameStateEnum.VICTORY)) return false;
  if (p.invulnTimer > 0) return false;
  if (hasEffect("shield")) return false;
  p.health = Math.max(0, p.health - amount);
  p.invulnTimer = GAME_CONFIG.player.invulnSeconds;
  p.hurtFlash = 1;
  gameState.shake.intensity = Math.min(1, gameState.shake.intensity + 0.55);
  gameState.damageFlashTimer = 0.22;
  if (tracker.comboMultiplier > 1 || tracker.streak > 0) {
    tracker.comboMultiplier = 1;
    tracker.streak = 0;
    tracker.streakTimer = 0;
  }
  if (dom.damageFlash) {
    dom.damageFlash.classList.add("is-active");
    window.setTimeout(() => dom.damageFlash.classList.remove("is-active"), 120);
  }
  playHitSound();
  if (p.health <= 0) triggerGameOver(reason || "You took too much damage.");
  return true;
}

function spawnScorePopup(text, worldX, worldY, variant = "level") {
  if (!dom.popupLayer || !gameState.canvas) return;
  const cw = GAME_CONFIG.canvas.width;
  const ch = GAME_CONFIG.canvas.height;
  const el = document.createElement("div");
  let cls = "score-popup";
  if (variant === "survival") cls += " score-popup--survival";
  else if (variant === "combo") cls += " score-popup--combo";
  else if (variant === "health") cls += " score-popup--health";
  else cls += " score-popup--level";
  el.className = cls;
  el.textContent = text;
  el.style.left = ((worldX / cw) * 100) + "%";
  el.style.top = ((worldY / ch) * 100) + "%";
  dom.popupLayer.appendChild(el);
  gameState.activePopups++;
  window.setTimeout(() => {
    if (el.parentNode) el.parentNode.removeChild(el);
    gameState.activePopups = Math.max(0, gameState.activePopups - 1);
  }, GAME_CONFIG.scoring.popupLifetimeMs);
}

function refreshMenuHighscore() {
  if (!dom.menuHighscoreValue) return;
  const best = tracker.highScores.length > 0 ? tracker.highScores[0].score : 0;
  dom.menuHighscoreValue.textContent = String(best);
}

/* ==========================================================================
   PHASE 15: AUDIO WRAPPER FUNCTIONS
   ========================================================================== */

function getAudioContext() {
  if (!AudioEngine.initialized) AudioEngine.init();
  return AudioEngine.ctx;
}

function playClickSound() { AudioEngine.playSfx("click"); }
function playPickupSound(streak) { AudioEngine.playSfx("pickup", { streak }); }
function playHitSound() { AudioEngine.playSfx("hit"); }
function playShrinkAlarm() { AudioEngine.playSfx("shrinkAlarm"); }
function playLaserFireSound() { AudioEngine.playSfx("laser"); }
function playGameOverSound() { AudioEngine.playSfx("gameOver"); }
function playVictorySound() { AudioEngine.playSfx("victory"); }
function playCollapseSound() { AudioEngine.playSfx("collapse"); }
function playCountdownSound(urgent) { AudioEngine.playSfx("countdown", { urgent }); }
function playPowerupSound(type) { AudioEngine.playSfx("powerup", { type }); }
function playMoveSound() { AudioEngine.playSfx("move"); }

/* ==========================================================================
   RENDER
   ========================================================================== */

function drawBackground(ctx) {
  const { width, height } = GAME_CONFIG.canvas;
  const { bgCenter, bgEdge, bgGrid } = GAME_CONFIG.colors;
  const gradient = ctx.createRadialGradient(width / 2, height / 2, 40, width / 2, height / 2, width * 0.65);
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

function drawSafeZoneIndicator(ctx, arena) {
  const { safeZoneRing, safeZoneGlow, safeZoneWarning } = GAME_CONFIG.colors;
  const p = gameState.player;
  if (!p) return;
  const inset = 18;
  const ix = arena.x + inset;
  const iy = arena.y + inset;
  const iw = Math.max(1, arena.width - inset * 2);
  const ih = Math.max(1, arena.height - inset * 2);
  const pad = 34;
  const nearEdge = (p.x < arena.x + pad) || (p.x + p.width > arena.x + arena.width - pad) ||
    (p.y < arena.y + pad) || (p.y + p.height > arena.y + arena.height - pad);
  tracker.safeZoneWarn = nearEdge ? Math.min(1, tracker.safeZoneWarn + 0.08) : Math.max(0, tracker.safeZoneWarn - 0.05);
  if (!GameState.isPlaying() && !isTutorialLevel(tracker.currentLevel)) return;
  const t = performance.now() / 1000;
  ctx.save();
  const glowAlpha = 0.35 + Math.sin(t * 1.8) * 0.15;
  ctx.strokeStyle = nearEdge ? safeZoneWarning : "rgba(125, 211, 252, " + glowAlpha + ")";
  ctx.lineWidth = 3;
  ctx.shadowColor = nearEdge ? "rgba(251, 191, 36, 0.55)" : safeZoneGlow;
  ctx.shadowBlur = 14;
  traceRoundedRect(ctx, arena.x, arena.y, arena.width, arena.height, arena.cornerRadius);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = nearEdge ? "rgba(251, 191, 36, 0.8)" : safeZoneRing;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 6]);
  traceRoundedRect(ctx, ix, iy, iw, ih, Math.max(4, arena.cornerRadius - 2));
  ctx.stroke();
  ctx.setLineDash([]);
  const tl = 14;
  ctx.strokeStyle = nearEdge ? "rgba(251, 191, 36, 0.95)" : "rgba(125, 211, 252, 0.85)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ix, iy + tl); ctx.lineTo(ix, iy); ctx.lineTo(ix + tl, iy);
  ctx.moveTo(ix + iw - tl, iy); ctx.lineTo(ix + iw, iy); ctx.lineTo(ix + iw, iy + tl);
  ctx.moveTo(ix, iy + ih - tl); ctx.lineTo(ix, iy + ih); ctx.lineTo(ix + tl, iy + ih);
  ctx.moveTo(ix + iw - tl, iy + ih); ctx.lineTo(ix + iw, iy + ih); ctx.lineTo(ix + iw, iy + ih - tl);
  ctx.stroke();
  ctx.restore();
}

function drawArena(ctx, arena) {
  const { arenaFill, arenaGrid, arenaCenterMark, arenaBorder, arenaGlow, arenaBracket } = GAME_CONFIG.colors;
  ctx.save();
  traceRoundedRect(ctx, arena.x, arena.y, arena.width, arena.height, arena.cornerRadius);
  ctx.fillStyle = arenaFill; ctx.fill(); ctx.clip();
  drawGridLines(ctx, arena, arena.gridSize, arenaGrid);
  ctx.strokeStyle = arenaCenterMark; ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(arena.centerX, arena.centerY, 28, 0, Math.PI * 2);
  ctx.moveTo(arena.centerX - 38, arena.centerY); ctx.lineTo(arena.centerX + 38, arena.centerY);
  ctx.moveTo(arena.centerX, arena.centerY - 38); ctx.lineTo(arena.centerX, arena.centerY + 38);
  ctx.stroke();
  ctx.restore();
  ctx.save();
  traceRoundedRect(ctx, arena.x, arena.y, arena.width, arena.height, arena.cornerRadius);
  ctx.shadowColor = arenaGlow; ctx.shadowBlur = 14;
  ctx.strokeStyle = arenaBorder; ctx.lineWidth = arena.borderWidth;
  ctx.stroke();
  ctx.restore();
  drawCornerBrackets(ctx, arena, 14, 8, arenaBracket);
  drawSafeZoneIndicator(ctx, arena);
  if (GameState.isPlaying() && gameState.shrink.baseRate > 0) drawShrinkArrows(ctx, arena);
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
  ctx.translate(x, y); ctx.rotate(dirAngle);
  ctx.beginPath();
  ctx.moveTo(sz, 0);
  ctx.lineTo(-sz * 0.6, -sz * 0.7);
  ctx.lineTo(-sz * 0.6, sz * 0.7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawObstacles(ctx) {
  const { obstacleFill, obstacleEdge, obstacleHighlight } = GAME_CONFIG.colors;
  for (const o of gameState.obstacles) {
    ctx.save();
    traceRoundedRect(ctx, o.x, o.y, o.width, o.height, 6);
    const g = ctx.createLinearGradient(o.x, o.y, o.x, o.y + o.height);
    g.addColorStop(0, obstacleFill); g.addColorStop(1, "#0f172a");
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

function drawSpikes(ctx) {
  const { spikeFill, spikeEdge, spikeGlow, spikeTip } = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  for (const sp of gameState.spikes) {
    const pulse = 0.6 + Math.sin(t * 3 + sp.pulse) * 0.4;
    ctx.save();
    traceRoundedRect(ctx, sp.x, sp.y + sp.height - 6, sp.width, 6, 2);
    ctx.fillStyle = spikeFill; ctx.fill();
    ctx.strokeStyle = spikeEdge; ctx.lineWidth = 1.5; ctx.stroke();
    const teethCount = Math.max(3, Math.floor(sp.width / 18));
    const toothWidth = sp.width / teethCount;
    ctx.beginPath();
    if (sp.orientation === "up") {
      for (let i = 0; i < teethCount; i++) {
        const bx = sp.x + i * toothWidth;
        ctx.moveTo(bx, sp.y + sp.height - 6);
        ctx.lineTo(bx + toothWidth / 2, sp.y);
        ctx.lineTo(bx + toothWidth, sp.y + sp.height - 6);
      }
    } else if (sp.orientation === "down") {
      for (let i = 0; i < teethCount; i++) {
        const bx = sp.x + i * toothWidth;
        ctx.moveTo(bx, sp.y + 6);
        ctx.lineTo(bx + toothWidth / 2, sp.y + sp.height);
        ctx.lineTo(bx + toothWidth, sp.y + 6);
      }
    } else if (sp.orientation === "left") {
      const teethV = Math.max(3, Math.floor(sp.height / 18));
      const toothH = sp.height / teethV;
      for (let i = 0; i < teethV; i++) {
        const by = sp.y + i * toothH;
        ctx.moveTo(sp.x + sp.width - 6, by);
        ctx.lineTo(sp.x, by + toothH / 2);
        ctx.lineTo(sp.x + sp.width - 6, by + toothH);
      }
    } else {
      const teethV = Math.max(3, Math.floor(sp.height / 18));
      const toothH = sp.height / teethV;
      for (let i = 0; i < teethV; i++) {
        const by = sp.y + i * toothH;
        ctx.moveTo(sp.x + 6, by);
        ctx.lineTo(sp.x + sp.width, by + toothH / 2);
        ctx.lineTo(sp.x + 6, by + toothH);
      }
    }
    ctx.closePath();
    const grad = ctx.createLinearGradient(sp.x, sp.y, sp.x, sp.y + sp.height);
    grad.addColorStop(0, spikeTip);
    grad.addColorStop(1, spikeFill);
    ctx.fillStyle = grad;
    ctx.shadowColor = spikeGlow;
    ctx.shadowBlur = 8 * pulse;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = spikeEdge;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
  }
}

function drawLasers(ctx) {
  const colors = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  for (const laser of gameState.lasers) {
    const isMagenta = laser.color === "magenta";
    const coreColor = isMagenta ? colors.laserMagentaCore : colors.laserBeamCore;
    const midColor = isMagenta ? colors.laserMagentaMid : colors.laserBeamMid;
    const edgeColor = isMagenta ? colors.laserMagentaEdge : colors.laserBeamEdge;
    const glowColor = isMagenta ? colors.laserMagentaGlow : colors.laserBeamGlow;
    ctx.save();
    if (laser.state === "rest") {
      ctx.globalAlpha = 0.18;
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 8]);
      if (laser.axis === "x") {
        ctx.beginPath();
        ctx.moveTo(laser.x + laser.width / 2, laser.y);
        ctx.lineTo(laser.x + laser.width / 2, laser.y + laser.height);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(laser.x, laser.y + laser.height / 2);
        ctx.lineTo(laser.x + laser.width, laser.y + laser.height / 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    } else if (laser.state === "charging") {
      const flash = 0.5 + Math.sin(t * 18) * 0.5;
      ctx.globalAlpha = 0.35 + flash * 0.35;
      ctx.strokeStyle = colors.laserChargeColor;
      ctx.lineWidth = laser.beamThickness * 0.7;
      ctx.setLineDash([10, 6]);
      if (laser.axis === "x") {
        ctx.beginPath();
        ctx.moveTo(laser.x + laser.width / 2, laser.y);
        ctx.lineTo(laser.x + laser.width / 2, laser.y + laser.height);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(laser.x, laser.y + laser.height / 2);
        ctx.lineTo(laser.x + laser.width, laser.y + laser.height / 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = colors.laserChargeColor;
      ctx.beginPath();
      ctx.arc(laser.x + laser.width / 2, laser.y + laser.height / 2, 6 + flash * 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (laser.state === "active") {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 20;
      const grad = ctx.createLinearGradient(laser.x, laser.y, laser.x + laser.width, laser.y + laser.height);
      grad.addColorStop(0, edgeColor);
      grad.addColorStop(0.3, midColor);
      grad.addColorStop(0.5, coreColor);
      grad.addColorStop(0.7, midColor);
      grad.addColorStop(1, edgeColor);
      ctx.fillStyle = grad;
      ctx.fillRect(laser.x, laser.y, laser.width, laser.height);
      ctx.shadowBlur = 8;
      ctx.fillStyle = coreColor;
      if (laser.axis === "x") {
        ctx.fillRect(laser.x + laser.width / 2 - 1.5, laser.y, 3, laser.height);
      } else {
        ctx.fillRect(laser.x, laser.y + laser.height / 2 - 1.5, laser.width, 3);
      }
    }
    ctx.restore();
  }
}

function drawFloorHazards(ctx) {
  const colors = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  for (const fh of gameState.floorHazards) {
    const isMagma = fh.color === "magma";
    const coreColor = isMagma ? colors.floorMagmaCore : colors.floorToxicCore;
    const midColor = isMagma ? colors.floorMagmaMid : colors.floorToxicMid;
    const edgeColor = isMagma ? colors.floorMagmaEdge : colors.floorToxicEdge;
    const glowColor = isMagma ? colors.floorMagmaGlow : colors.floorToxicGlow;
    ctx.save();
    const grad = ctx.createRadialGradient(fh.x, fh.y, fh.radius * 0.2, fh.x, fh.y, fh.radius);
    grad.addColorStop(0, coreColor);
    grad.addColorStop(0.6, midColor);
    grad.addColorStop(1, edgeColor);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fh.x, fh.y, fh.radius, 0, Math.PI * 2);
    ctx.fill();
    const pulse = 0.5 + Math.sin(t * 2 + fh.phase) * 0.3;
    ctx.strokeStyle = glowColor;
    ctx.lineWidth = 2 + pulse * 2;
    ctx.beginPath();
    ctx.arc(fh.x, fh.y, fh.radius, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + t * 0.5;
      const dist = fh.radius * 0.6 + Math.sin(t * 1.5 + i) * fh.radius * 0.3;
      const px = fh.x + Math.cos(angle) * dist;
      const py = fh.y + Math.sin(angle) * dist - (t * 12 + i * 5) % 20;
      const pAlpha = Math.max(0, 1 - ((t * 12 + i * 5) % 20) / 20);
      ctx.globalAlpha = pAlpha * 0.7;
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(px, py, 2 + Math.random() * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (isMagma) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
      ctx.font = "10px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("☠", fh.x, fh.y);
    }
    ctx.restore();
  }
}

function drawSafePads(ctx) {
  const colors = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  for (const pad of gameState.safePads) {
    const pulse = 0.5 + Math.sin(t * 2.5 + pad.pulse) * 0.3;
    ctx.save();
    const grad = ctx.createRadialGradient(pad.x, pad.y, 0, pad.x, pad.y, pad.radius);
    grad.addColorStop(0, pad.active ? "rgba(167, 243, 208, 0.4)" : colors.safePadFill);
    grad.addColorStop(1, "rgba(16, 185, 129, 0.02)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = pad.active ? colors.safePadActive : colors.safePadRing;
    ctx.lineWidth = pad.active ? 3 : 2;
    ctx.shadowColor = colors.safePadGlow;
    ctx.shadowBlur = pad.active ? 16 : 8 * pulse;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = pad.active ? "rgba(167, 243, 208, 0.9)" : "rgba(110, 231, 183, 0.5)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.lineDashOffset = -t * 15;
    ctx.beginPath();
    ctx.arc(pad.x, pad.y, pad.radius - 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = pad.active ? colors.safePadActive : "rgba(110, 231, 183, 0.7)";
    ctx.font = "14px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pad.active ? "🛡" : "◇", pad.x, pad.y);
    ctx.restore();
  }
}

function drawHealthPacks(ctx) {
  const colors = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  for (const pack of gameState.healthPacks) {
    if (!pack.active) {
      ctx.save();
      ctx.globalAlpha = 0.2;
      ctx.strokeStyle = colors.healthPackMid;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(pack.x, pack.y, pack.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      continue;
    }
    const pulse = 0.6 + Math.sin(t * 3.5 + pack.pulse) * 0.4;
    const bob = Math.sin(t * 3 + pack.pulse) * 2;
    const cx = pack.x;
    const cy = pack.y + bob;
    const r = pack.radius;
    ctx.save();
    ctx.shadowColor = colors.healthPackGlow;
    ctx.shadowBlur = 16 + pulse * 8;
    traceRoundedRect(ctx, cx - r, cy - r, r * 2, r * 2, 4);
    const grad = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    grad.addColorStop(0, colors.healthPackCore);
    grad.addColorStop(0.5, colors.healthPackMid);
    grad.addColorStop(1, colors.healthPackEdge);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(220, 252, 231, 0.9)";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = colors.healthPackCross;
    ctx.beginPath();
    ctx.rect(cx - r * 0.55, cy - r * 0.18, r * 1.1, r * 0.36);
    ctx.rect(cx - r * 0.18, cy - r * 0.55, r * 0.36, r * 1.1);
    ctx.fill();
    ctx.strokeStyle = "rgba(220, 252, 231, " + (0.4 + pulse * 0.4) + ")";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4 + pulse * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawMovingWalls(ctx) {
  const { movingWallFill, movingWallEdge, movingWallGlow, movingWallStripe } = GAME_CONFIG.colors;
  for (const w of gameState.movingWalls) {
    const t = performance.now() / 1000;
    const speed = Math.hypot(w.vx, w.vy);
    const glow = Math.min(1, speed / 260);
    ctx.save();
    if (Math.abs(w.x - w.lastX) > 0.5 || Math.abs(w.y - w.lastY) > 0.5) {
      const trailX = (w.lastX + w.x) / 2;
      const trailY = (w.lastY + w.y) / 2;
      ctx.globalAlpha = 0.25 + glow * 0.25;
      traceRoundedRect(ctx, trailX, trailY, w.width, w.height, 6);
      ctx.fillStyle = movingWallStripe;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    traceRoundedRect(ctx, w.x, w.y, w.width, w.height, 6);
    const g = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.height);
    g.addColorStop(0, movingWallFill);
    g.addColorStop(1, "#0b1020");
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowColor = movingWallGlow;
    ctx.shadowBlur = 8 + glow * 12;
    ctx.strokeStyle = movingWallEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.save();
    traceRoundedRect(ctx, w.x, w.y, w.width, w.height, 6);
    ctx.clip();
    ctx.strokeStyle = "rgba(165, 180, 252, 0.35)";
    ctx.lineWidth = 2;
    const offset = (t * 30) % 18;
    ctx.beginPath();
    if (w.width >= w.height) {
      for (let x = -w.height; x < w.width + w.height; x += 18) {
        ctx.moveTo(w.x + x + offset, w.y);
        ctx.lineTo(w.x + x + offset - w.height, w.y + w.height);
      }
    } else {
      for (let y = -w.width; y < w.height + w.width; y += 18) {
        ctx.moveTo(w.x, w.y + y + offset);
        ctx.lineTo(w.x + w.width, w.y + y + offset - w.width);
      }
    }
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
}

function drawRotators(ctx) {
  const colors = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  for (const rot of gameState.rotators) {
    const c = Math.cos(rot.angle);
    const s = Math.sin(rot.angle);
    const x1 = rot.centerX - c * rot.armLength;
    const y1 = rot.centerY - s * rot.armLength;
    const x2 = rot.centerX + c * rot.armLength;
    const y2 = rot.centerY + s * rot.armLength;
    ctx.save();
    ctx.strokeStyle = colors.rotatorEdge;
    ctx.lineWidth = rot.barThickness;
    ctx.lineCap = "round";
    ctx.shadowColor = colors.rotatorGlow;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "rgba(254, 205, 211, 0.5)";
    ctx.lineWidth = rot.barThickness * 0.4;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.fillStyle = colors.rotatorFill;
    ctx.strokeStyle = colors.rotatorEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(rot.centerX, rot.centerY, rot.barThickness * 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (const tip of [{ x: x1, y: y1 }, { x: x2, y: y2 }]) {
      const pulse = 0.7 + Math.sin(t * 6) * 0.3;
      ctx.shadowColor = colors.rotatorTipGlow;
      ctx.shadowBlur = 10 * pulse;
      ctx.fillStyle = colors.rotatorTip;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, rot.tipRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = colors.rotatorEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.strokeStyle = "rgba(239, 68, 68, 0.8)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tip.x - rot.tipRadius * 0.5, tip.y - rot.tipRadius * 0.5);
      ctx.lineTo(tip.x + rot.tipRadius * 0.5, tip.y + rot.tipRadius * 0.5);
      ctx.moveTo(tip.x + rot.tipRadius * 0.5, tip.y - rot.tipRadius * 0.5);
      ctx.lineTo(tip.x - rot.tipRadius * 0.5, tip.y + rot.tipRadius * 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPickups(ctx) {
  const { orbCore, orbMid, orbEdge, orbGlow, bonusOrbCore, bonusOrbMid, bonusOrbEdge, bonusOrbGlow } = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  const comboBoost = Math.min(1, (tracker.comboMultiplier - 1) / 4);
  for (const p of gameState.pickups) {
    if (!p.alive) continue;
    const bob = Math.sin(t * 3 + p.phase) * 3;
    const cx = p.x;
    const cy = p.y + bob;
    const r = p.radius;
    const isBonus = !!p.isBonus;
    ctx.save();
    ctx.shadowColor = isBonus ? bonusOrbGlow : orbGlow;
    ctx.shadowBlur = (isBonus ? 18 : 14) + comboBoost * 10;
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    grad.addColorStop(0, isBonus ? bonusOrbCore : orbCore);
    grad.addColorStop(0.5, isBonus ? bonusOrbMid : orbMid);
    grad.addColorStop(1, isBonus ? bonusOrbEdge : orbEdge);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = isBonus ? "rgba(252, 231, 243, 0.9)" : "rgba(254, 243, 199, 0.8)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
    ctx.stroke();
    if (isBonus) {
      ctx.strokeStyle = "rgba(244, 114, 182, 0.75)";
      ctx.lineWidth = 2;
      const spin = t * 3;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 5, spin, spin + Math.PI * 1.3);
      ctx.stroke();
    }
    if (comboBoost > 0.02) {
      ctx.strokeStyle = "rgba(168, 85, 247, " + (0.6 * comboBoost) + ")";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4 + Math.sin(t * 4) * 1.5, 0, Math.PI * 1.4);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.arc(cx - r * 0.35, cy - r * 0.35, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawPowerups(ctx) {
  if (gameState.powerups.length === 0) return;
  const t = performance.now() / 1000;
  for (const pu of gameState.powerups) {
    if (!pu.active) {
      ctx.save();
      ctx.globalAlpha = 0.15;
      ctx.strokeStyle = getPowerupColorForType(pu.type, "mid");
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.arc(pu.x, pu.y, pu.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      continue;
    }
    const spawnScale = pu.spawnAnim * pu.spawnAnim;
    const pulse = 0.7 + Math.sin(t * 4 + pu.pulse) * 0.3;
    const bob = Math.sin(t * 2.5 + pu.pulse) * 2.5;
    const cx = pu.x;
    const cy = pu.y + bob;
    const r = pu.radius * (0.4 + 0.6 * spawnScale);
    const coreColor = getPowerupColorForType(pu.type, "core");
    const midColor = getPowerupColorForType(pu.type, "mid");
    const edgeColor = getPowerupColorForType(pu.type, "edge");
    const glowColor = getPowerupColorForType(pu.type, "glow");
    ctx.save();
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 16 + pulse * 10;
    ctx.beginPath();
    const sides = 6;
    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * Math.PI * 2 - Math.PI / 2 + t * 0.6;
      const px = cx + Math.cos(ang) * r;
      const py = cy + Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, coreColor);
    grad.addColorStop(0.6, midColor);
    grad.addColorStop(1, edgeColor);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let icon = "?";
    if (pu.type === "health") icon = "+";
    else if (pu.type === "shield") icon = "🛡";
    else if (pu.type === "speed") icon = "⚡";
    else if (pu.type === "multiplier") icon = "×2";
    else if (pu.type === "slowShrink") icon = "⏳";
    if (pu.type === "multiplier") ctx.font = "bold 9px monospace";
    ctx.fillText(icon, cx, cy + 1);
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.lineDashOffset = -t * 20;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function getPowerupColorForType(type, which) {
  const c = GAME_CONFIG.colors;
  if (type === "health") {
    if (which === "core") return c.powerHealthCore;
    if (which === "mid") return c.powerHealthMid;
    if (which === "edge") return c.powerHealthEdge;
    return c.powerHealthGlow;
  }
  if (type === "shield") {
    if (which === "core") return c.powerShieldCore;
    if (which === "mid") return c.powerShieldMid;
    if (which === "edge") return c.powerShieldEdge;
    return c.powerShieldGlow;
  }
  if (type === "speed") {
    if (which === "core") return c.powerSpeedCore;
    if (which === "mid") return c.powerSpeedMid;
    if (which === "edge") return c.powerSpeedEdge;
    return c.powerSpeedGlow;
  }
  if (type === "multiplier") {
    if (which === "core") return c.powerMultiplierCore;
    if (which === "mid") return c.powerMultiplierMid;
    if (which === "edge") return c.powerMultiplierEdge;
    return c.powerMultiplierGlow;
  }
  if (type === "slowShrink") {
    if (which === "core") return c.powerSlowShrinkCore;
    if (which === "mid") return c.powerSlowShrinkMid;
    if (which === "edge") return c.powerSlowShrinkEdge;
    return c.powerSlowShrinkGlow;
  }
  return "#fff";
}

function drawEnemies(ctx) {
  const colors = GAME_CONFIG.colors;
  const t = performance.now() / 1000;
  for (const e of gameState.enemies) {
    if (!e.alive) continue;
    const alpha = e.spawnProgress;
    const cx = e.x + e.width / 2;
    const cy = e.y + e.height / 2;
    const r = e.width / 2;
    if (e.spawnProgress < 1) {
      ctx.save();
      ctx.globalAlpha = (1 - e.spawnProgress) * 0.9;
      ctx.strokeStyle = colors.spawnTelegraph;
      ctx.lineWidth = 2;
      ctx.shadowColor = colors.spawnTelegraphGlow;
      ctx.shadowBlur = 16;
      const ringR = r + 6 + e.spawnProgress * 22;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 8;
      ctx.strokeStyle = colors.spawnTelegraphGlow;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR * 0.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * e.spawnProgress);
      ctx.stroke();
      ctx.restore();
    }
    let fillColor, edgeColor, coreColor, glowColor;
    if (e.type === "drone") {
      fillColor = colors.droneFill; edgeColor = colors.droneEdge; coreColor = colors.droneCore; glowColor = colors.droneGlow;
    } else if (e.type === "sentry") {
      fillColor = colors.sentryFill; edgeColor = colors.sentryEdge; coreColor = colors.sentryCore; glowColor = colors.sentryGlow;
    } else if (e.type === "hunter") {
      fillColor = colors.hunterFill; edgeColor = colors.hunterEdge; coreColor = colors.hunterCore; glowColor = colors.hunterGlow;
    } else {
      fillColor = colors.wandererFill; edgeColor = colors.wandererEdge; coreColor = colors.wandererCore; glowColor = colors.wandererGlow;
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    if (e.type === "hunter") {
      ctx.globalAlpha = alpha * 0.4;
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(cx - Math.cos(e.facing) * 8, cy - Math.sin(e.facing) * 8, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha;
    }
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 14;
    const pulse = 0.85 + Math.sin(t * 4 + e.pulse) * 0.15;
    ctx.fillStyle = fillColor;
    if (e.type === "drone") {
      ctx.beginPath();
      ctx.arc(cx, cy, r * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(e.facing) * r * 0.3, cy + Math.sin(e.facing) * r * 0.3, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === "sentry") {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(e.facing + Math.PI / 4);
      ctx.fillRect(-r * 0.8 * pulse, -r * 0.8 * pulse, r * 1.6 * pulse, r * 1.6 * pulse);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(-r * 0.8 * pulse, -r * 0.8 * pulse, r * 1.6 * pulse, r * 1.6 * pulse);
      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (e.type === "hunter") {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(e.facing);
      ctx.beginPath();
      ctx.moveTo(r * 1.1 * pulse, 0);
      ctx.lineTo(-r * 0.8 * pulse, -r * 0.9 * pulse);
      ctx.lineTo(-r * 0.8 * pulse, r * 0.9 * pulse);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.arc(r * 0.3, 0, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      const wobble = 5;
      for (let i = 0; i <= wobble; i++) {
        const ang = (i / wobble) * Math.PI * 2;
        const rr = r * pulse * (1 + Math.sin(ang * 3 + t * 4 + e.pulse) * 0.15);
        const px = cx + Math.cos(ang) * rr;
        const py = cy + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = edgeColor;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    if (e.contactCooldownTimer > 0) {
      ctx.globalAlpha = alpha * 0.5;
      ctx.strokeStyle = "#f87171";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawPlayer(ctx, player) {
  const { playerFillTop, playerFillBottom, playerBorder, playerCore, playerGlow,
    thrusterInner, thrusterOuter, directionPointer } = GAME_CONFIG.colors;
  const cx = player.x + player.width / 2;
  const cy = player.y + player.height / 2;
  const half = player.width / 2;
  const animationOn = appState.playerAnimation;
  const pulse = animationOn ? 0.85 + Math.sin(player.animTime * 6) * 0.15 : 1;
  const dangerFlash = gameState.inDanger ? 0.65 + Math.sin(performance.now() * 0.02) * 0.35 : 0;
  const invulnBlink = player.invulnTimer > 0 ? (Math.floor(player.invulnTimer * 14) % 2 === 0 ? 0.5 : 1) : 1;
  if (hasEffect("shield")) {
    const t = performance.now() / 1000;
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = GAME_CONFIG.colors.powerShieldMid;
    ctx.lineWidth = 2;
    ctx.shadowColor = GAME_CONFIG.colors.powerShieldGlow;
    ctx.shadowBlur = 20;
    const shieldR = half + 10 + Math.sin(t * 4) * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, shieldR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = -t * 30;
    ctx.beginPath();
    ctx.arc(cx, cy, shieldR + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  if (hasEffect("speed")) {
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = GAME_CONFIG.colors.powerSpeedMid;
    const speed = Math.hypot(player.vx, player.vy);
    if (speed > 50) {
      const dx = -player.vx / speed;
      const dy = -player.vy / speed;
      for (let i = 1; i <= 3; i++) {
        ctx.globalAlpha = 0.4 / i;
        ctx.beginPath();
        ctx.arc(cx + dx * i * 8, cy + dy * i * 8, half * (1 - i * 0.2), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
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
  if (tracker.onSafePad) {
    ctx.strokeStyle = "rgba(167, 243, 208, 0.9)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, half + 6 + Math.sin(performance.now() * 0.01) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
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
  ctx.strokeStyle = "rgba(129, 140, 248, 1)";
  for (const w of gameState.movingWalls) ctx.strokeRect(w.x, w.y, w.width, w.height);
  ctx.strokeStyle = "rgba(239, 68, 68, 1)";
  for (const sp of gameState.spikes) ctx.strokeRect(sp.x, sp.y, sp.width, sp.height);
  ctx.strokeStyle = "rgba(244, 63, 94, 1)";
  for (const l of gameState.lasers) ctx.strokeRect(l.x, l.y, l.width, l.height);
  ctx.strokeStyle = "rgba(154, 52, 18, 1)";
  for (const fh of gameState.floorHazards) {
    ctx.beginPath(); ctx.arc(fh.x, fh.y, fh.radius, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(16, 185, 129, 1)";
  for (const sp of gameState.safePads) {
    ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.radius, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(34, 197, 94, 1)";
  for (const hp of gameState.healthPacks) {
    if (!hp.active) continue;
    ctx.beginPath(); ctx.arc(hp.x, hp.y, hp.radius, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(251, 191, 36, 0.9)";
  for (const pk of gameState.pickups) {
    if (!pk.alive) continue;
    ctx.beginPath(); ctx.arc(pk.x, pk.y, pk.radius, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(192, 38, 211, 1)";
  ctx.lineWidth = 2;
  for (const e of gameState.enemies) {
    if (!e.alive) continue;
    ctx.strokeRect(e.x, e.y, e.width, e.height);
  }
  ctx.strokeStyle = "rgba(251, 113, 133, 1)";
  for (const rot of gameState.rotators) {
    const c = Math.cos(rot.angle);
    const s = Math.sin(rot.angle);
    ctx.beginPath();
    ctx.moveTo(rot.centerX - c * rot.armLength, rot.centerY - s * rot.armLength);
    ctx.lineTo(rot.centerX + c * rot.armLength, rot.centerY + s * rot.armLength);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255, 255, 255, 1)";
  for (const pu of gameState.powerups) {
    if (!pu.active) continue;
    ctx.beginPath(); ctx.arc(pu.x, pu.y, pu.radius, 0, Math.PI * 2); ctx.stroke();
  }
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
  drawSafePads(ctx);
  drawFloorHazards(ctx);
  drawHazards(ctx);
  drawObstacles(ctx);
  drawMovingWalls(ctx);
  drawRotators(ctx);
  drawSpikes(ctx);
  drawPickups(ctx);
  drawHealthPacks(ctx);
  drawPowerups(ctx);
  drawLasers(ctx);
  drawEnemies(ctx);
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
   SHRINK
   ========================================================================== */

function getCurrentShrinkRate() {
  const s = gameState.shrink;
  if (isUltimateLevel(tracker.currentLevel)) return GAME_CONFIG.l5.baseShrinkRate;
  const effectiveBase = s.baseRate > 0 ? s.baseRate : 0;
  const bonus = s.stage * GAME_CONFIG.shrink.escalationBonus;
  const isL3 = isHazardZoneLevel(tracker.currentLevel);
  const isL4 = isSurvivalLevel(tracker.currentLevel);
  let maxRate = GAME_CONFIG.shrink.max;
  if (isL3) maxRate = GAME_CONFIG.l3.maxShrinkRate;
  else if (isL4) maxRate = GAME_CONFIG.l4.maxShrinkRate;
  return Math.min(maxRate, effectiveBase + bonus);
}

function updateShrinkEscalation(dt) {
  if (isUltimateLevel(tracker.currentLevel)) {
    gameState.shrink.warningActive = false;
    gameState.shrink.vignetteAlpha = 0;
    return;
  }
  const s = gameState.shrink;
  const isTut = isTutorialLevel(tracker.currentLevel);
  const isL2 = isShiftingLevel(tracker.currentLevel);
  const isL3 = isHazardZoneLevel(tracker.currentLevel);
  const isL4 = isSurvivalLevel(tracker.currentLevel);
  const cfg = GAME_CONFIG.shrink;
  if (s.baseRate <= 0) return;
  let interval = cfg.escalationInterval;
  let bonus = cfg.escalationBonus;
  let maxRate = cfg.max;
  if (isTut) {
    interval = GAME_CONFIG.tutorial.escalationInterval;
    bonus = GAME_CONFIG.tutorial.escalationBonus;
    maxRate = GAME_CONFIG.tutorial.maxShrinkRate;
  } else if (isL2) {
    interval = GAME_CONFIG.l2.escalationInterval;
    bonus = GAME_CONFIG.l2.escalationBonus;
    maxRate = GAME_CONFIG.l2.maxShrinkRate;
  } else if (isL3) {
    interval = GAME_CONFIG.l3.escalationInterval;
    bonus = GAME_CONFIG.l3.escalationBonus;
    maxRate = GAME_CONFIG.l3.maxShrinkRate;
  } else if (isL4) {
    interval = GAME_CONFIG.l4.escalationInterval;
    bonus = GAME_CONFIG.l4.escalationBonus;
    maxRate = GAME_CONFIG.l4.maxShrinkRate;
  }
  const maxStage = Math.ceil((maxRate - s.baseRate) / Math.max(0.01, bonus));
  if (s.stage >= maxStage) {
    s.warningActive = false;
    s.vignetteAlpha = lerp(s.vignetteAlpha, 0, Math.min(1, dt * 4));
    return;
  }
  s.stageTimer += dt;
  const timeLeft = interval - s.stageTimer;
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
  if (s.stageTimer >= interval) {
    s.stage += 1; s.stageTimer = 0;
    s.warningActive = false; s.warningTimer = 0;
    playShrinkAlarm();
  }
}

function lerp(a, b, t) { return a + (b - a) * t; }

function applyArenaShrink(dt) {
  const a = gameState.arena;
  const rate = getEffectiveShrinkRate();
  if (rate <= 0) return;
  const isTut = isTutorialLevel(tracker.currentLevel);
  const isL2 = isShiftingLevel(tracker.currentLevel);
  const isL3 = isHazardZoneLevel(tracker.currentLevel);
  const isL4 = isSurvivalLevel(tracker.currentLevel);
  const isL5 = isUltimateLevel(tracker.currentLevel);
  let minW = GAME_CONFIG.arena.minWidth;
  let minH = GAME_CONFIG.arena.minHeight;
  if (isTut) { minW = GAME_CONFIG.tutorial.minWidth; minH = GAME_CONFIG.tutorial.minHeight; }
  else if (isL2) { minW = GAME_CONFIG.l2.minWidth; minH = GAME_CONFIG.l2.minHeight; }
  else if (isL3) { minW = GAME_CONFIG.l3.minWidth; minH = GAME_CONFIG.l3.minHeight; }
  else if (isL4) { minW = GAME_CONFIG.l4.minWidth; minH = GAME_CONFIG.l4.minHeight; }
  else if (isL5) { minW = GAME_CONFIG.l5.minWidth; minH = GAME_CONFIG.l5.minHeight; }
  const amount = rate * dt;
  const newW = Math.max(minW, a.width - amount * 2);
  const newH = Math.max(minH, a.height - amount * 2);
  const dw = (a.width - newW) / 2;
  const dh = (a.height - newH) / 2;
  if (dw > 0) { a.width = newW; a.x += dw; }
  if (dh > 0) { a.height = newH; a.y += dh; }
  a.centerX = a.x + a.width / 2;
  a.centerY = a.y + a.height / 2;
}

function isPlayerInDanger() {
  const p = gameState.player;
  const a = gameState.arena;
  return (p.x + p.width <= a.x || p.x >= a.x + a.width || p.y + p.height <= a.y || p.y >= a.y + a.height);
}

function updateDangerState() {
  const was = gameState.inDanger;
  const now = isPlayerInDanger();
  gameState.inDanger = now;
  return now && !was;
}

/* ==========================================================================
   PICKUPS UPDATE
   ========================================================================== */

function updatePickups(dt) {
  const arena = gameState.arena;
  const player = gameState.player;
  const playerRect = { x: player.x - 2, y: player.y - 2, width: player.width + 4, height: player.height + 4 };
  const pcx = player.centerX;
  const pcy = player.centerY;
  const isTut = isTutorialLevel(tracker.currentLevel);
  const isL2 = isShiftingLevel(tracker.currentLevel);
  const isL3 = isHazardZoneLevel(tracker.currentLevel);
  const isL4 = isSurvivalLevel(tracker.currentLevel);
  const isL5 = isUltimateLevel(tracker.currentLevel);
  let bonusGrab = 6;
  if (isTut) bonusGrab = GAME_CONFIG.tutorial.pickupCollectRadiusBonus;
  else if (isL2) bonusGrab = GAME_CONFIG.l2.pickupCollectRadiusBonus;
  else if (isL3) bonusGrab = GAME_CONFIG.l3.pickupCollectRadiusBonus;
  else if (isL4) bonusGrab = GAME_CONFIG.l4.pickupCollectRadiusBonus;
  else if (isL5) bonusGrab = GAME_CONFIG.l5.pickupCollectRadiusBonus;
  const collectR = player.width / 2 + bonusGrab;
  for (const p of gameState.pickups) {
    if (!p.alive) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const margin = p.radius + 4;
    if (p.x < arena.x + margin) { p.x = arena.x + margin; p.vx = Math.abs(p.vx); }
    if (p.x > arena.x + arena.width - margin) { p.x = arena.x + arena.width - margin; p.vx = -Math.abs(p.vx); }
    if (p.y < arena.y + margin) { p.y = arena.y + margin; p.vy = Math.abs(p.vy); }
    if (p.y > arena.y + arena.height - margin) { p.y = arena.y + arena.height - margin; p.vy = -Math.abs(p.vy); }
    const colliders = gameState.obstacles.concat(gameState.movingWalls);
    for (const o of colliders) {
      if (circleRectOverlap(p.x, p.y, p.radius, o)) {
        const closestX = Math.max(o.x, Math.min(p.x, o.x + o.width));
        const closestY = Math.max(o.y, Math.min(p.y, o.y + o.height));
        const dx = p.x - closestX;
        const dy = p.y - closestY;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const nx = dx / d, ny = dy / d;
          const push = p.radius - d + 0.5;
          p.x += nx * push; p.y += ny * push;
          const dot = p.vx * nx + p.vy * ny;
          p.vx -= 2 * dot * nx; p.vy -= 2 * dot * ny;
        } else { p.vx = -p.vx; p.vy = -p.vy; }
      }
    }
    if (!gameState.collectedPickupIds.has(p.id)) {
      if (circleRectOverlap(p.x, p.y, p.radius, playerRect) || Math.hypot(p.x - pcx, p.y - pcy) <= collectR) {
        collectPickup(p);
      }
    }
  }
}

function collectPickup(pickup) {
  if (!pickup.alive) return;
  if (gameState.collectedPickupIds.has(pickup.id)) return;
  pickup.alive = false;
  gameState.collectedPickupIds.add(pickup.id);
  const cfg = GAME_CONFIG.scoring;
  if (tracker.streakTimer <= cfg.streakWindowSeconds) tracker.streak = Math.min(cfg.streakMax, tracker.streak + 1);
  else tracker.streak = 1;
  tracker.streakTimer = 0;
  tracker.comboMultiplier = Math.min(cfg.comboMaxMultiplier, 1 + (tracker.streak - 1) * cfg.orbComboStep);
  const base = pickup.isBonus ? GAME_CONFIG.scoring.l2BonusOrbPoints : cfg.orbBasePoints;
  const gained = Math.round(base * tracker.comboMultiplier);
  addScore(gained, "pickup", {
    x: pickup.x, y: pickup.y,
    label: (pickup.isBonus ? "BONUS " : "") + "+" + gained +
      (tracker.comboMultiplier > 1 ? " ×" + tracker.comboMultiplier.toFixed(1) : ""),
    skipMultiplierLabel: true,
  });
  if (tracker.streak > 0 && tracker.streak % cfg.streakBonusEvery === 0) {
    addScore(cfg.streakBonusPoints, "bonus", {
      x: pickup.x, y: pickup.y - 18, label: "STREAK +" + cfg.streakBonusPoints,
      skipMultiplierLabel: true,
    });
  }
  if (isTutorialLevel(tracker.currentLevel) && tracker.tutorialHintIndex < 2 && gameState.collectedPickupIds.size >= 1) {
    if (tracker.tutorialHintIndex < 3) {
      tracker.tutorialHintIndex = 3;
      tracker.tutorialHintTimer = 0;
    }
  }
  playPickupSound(tracker.streak);
}

function updateStreak(dt) {
  const cfg = GAME_CONFIG.scoring;
  if (tracker.streak <= 0) { tracker.comboMultiplier = 1; return; }
  tracker.streakTimer += dt;
  if (tracker.streakTimer > cfg.streakWindowSeconds) {
    const overshoot = tracker.streakTimer - cfg.streakWindowSeconds;
    if (overshoot >= cfg.streakDecayPerSecond) {
      tracker.streak = Math.max(0, tracker.streak - Math.floor(overshoot));
      tracker.streakTimer = cfg.streakWindowSeconds;
      tracker.comboMultiplier = Math.max(1, 1 + (tracker.streak - 1) * cfg.orbComboStep);
    }
  }
}

/* ==========================================================================
   TUTORIAL HINTS + INTRO CALLOUTS
   ========================================================================== */

function updateTutorialHints(dt) {
  if (!isTutorialLevel(tracker.currentLevel)) {
    tracker.tutorialVisible = false;
    return;
  }
  const hints = GAME_CONFIG.tutorial.hints;
  if (!hints || hints.length === 0) return;
  tracker.tutorialVisible = true;
  tracker.tutorialHintTimer += dt;
  const hint = hints[tracker.tutorialHintIndex];
  if (!hint) return;
  if (tracker.tutorialHintTimer >= hint.duration) {
    if (tracker.tutorialHintIndex < hints.length - 1) {
      tracker.tutorialHintIndex += 1;
      tracker.tutorialHintTimer = 0;
    }
  }
  if (dom.tutorialBanner) {
    dom.tutorialBanner.classList.remove("is-hidden");
    if (dom.tutorialIcon) dom.tutorialIcon.textContent = "🎓";
    if (dom.tutorialTitle) dom.tutorialTitle.textContent = hint.title;
    if (dom.tutorialHint) dom.tutorialHint.textContent = hint.text;
  }
}

function updateIntroCallout(dt) {
  if (!tracker.introActive) return;
  const isL2 = isShiftingLevel(tracker.currentLevel);
  const isL3 = isHazardZoneLevel(tracker.currentLevel);
  const isL4 = isSurvivalLevel(tracker.currentLevel);
  const isL5 = isUltimateLevel(tracker.currentLevel);
  if (!isL2 && !isL3 && !isL4 && !isL5) return;
  let intro; let icon;
  if (isL2) { intro = GAME_CONFIG.l2.intro; icon = "🧱"; }
  else if (isL3) { intro = GAME_CONFIG.l3.intro; icon = "☠"; }
  else if (isL4) { intro = GAME_CONFIG.l4.intro; icon = "💀"; }
  else { intro = GAME_CONFIG.l5.intro; icon = "👑"; }
  tracker.introTimer += dt;
  if (dom.tutorialBanner) {
    dom.tutorialBanner.classList.remove("is-hidden");
    if (dom.tutorialIcon) dom.tutorialIcon.textContent = icon;
    if (dom.tutorialTitle) dom.tutorialTitle.textContent = intro.title;
    if (dom.tutorialHint) dom.tutorialHint.textContent = intro.text;
  }
  if (tracker.introTimer >= intro.duration) {
    tracker.introActive = false;
    hideTutorialBanner();
  }
}

function hideTutorialBanner() {
  if (dom.tutorialBanner) dom.tutorialBanner.classList.add("is-hidden");
}

/* ==========================================================================
   UPDATE
   ========================================================================== */

function update(deltaTimeSeconds) {
  if (!GameState.isPlaying()) return;
  const dt = deltaTimeSeconds;
  tracker.elapsedSeconds += dt;
  tracker.levelElapsedSeconds += dt;
  tracker.remainingSeconds = Math.max(0, tracker.remainingSeconds - dt);

  // Phase 15: countdown tick in last 5s
  const sec = Math.ceil(tracker.remainingSeconds);
  if (sec <= 5 && sec > 0 && sec !== tracker.lastCountdownSecond) {
    tracker.lastCountdownSecond = sec;
    playCountdownSound(sec <= 3);
  }

  updatePowerupTimers(dt);
  gameState.scoreAccumulator += dt * GAME_CONFIG.scoring.perSecond;
  const whole = Math.floor(gameState.scoreAccumulator);
  if (whole > 0) {
    addScore(whole, "survival", { popup: false });
    gameState.scoreAccumulator -= whole;
  }
  tracker.survivalPopupTimer += dt;
  if (tracker.survivalPopupTimer >= GAME_CONFIG.scoring.survivalPopupInterval) {
    tracker.survivalPopupTimer = 0;
    const px = gameState.player ? gameState.player.centerX : GAME_CONFIG.canvas.width / 2;
    const py = gameState.player ? gameState.player.y - 12 : 120;
    const amount = GAME_CONFIG.scoring.perSecond * GAME_CONFIG.scoring.survivalPopupInterval;
    spawnScorePopup("+" + amount, px, py, "survival");
  }

  updateTutorialHints(dt);
  updateIntroCallout(dt);
  updateCollapseWaves(dt);
  updateEnemySpawning();
  updatePowerups(dt);

  const p = gameState.player;
  const a = gameState.arena;
  const cfg = GAME_CONFIG.player;

  if (gameState.hitStopTimer > 0) {
    gameState.hitStopTimer = Math.max(0, gameState.hitStopTimer - dt);
    updateFeedbackTimers(dt);
    updateStreak(dt);
    updatePickups(dt);
    updateMovingWalls(dt);
    updateLasers(dt);
    updateRotators(dt);
    updateSafePadsAndFloors(dt);
    updateEnemies(dt);
    recomputeTracker();
    renderHud();
    return;
  }

  const input = readMovementInput();
  const effectiveSpeed = getEffectivePlayerSpeed();
  const targetVX = input.dx * effectiveSpeed;
  const targetVY = input.dy * effectiveSpeed;
  const accelX = input.active ? cfg.acceleration : cfg.deceleration;
  const accelY = input.active ? cfg.acceleration : cfg.deceleration;
  const stepX = accelX * dt, stepY = accelY * dt;
  if (p.vx < targetVX) p.vx = Math.min(targetVX, p.vx + stepX);
  else if (p.vx > targetVX) p.vx = Math.max(targetVX, p.vx - stepX);
  if (p.vy < targetVY) p.vy = Math.min(targetVY, p.vy + stepY);
  else if (p.vy > targetVY) p.vy = Math.max(targetVY, p.vy - stepY);
  if (Math.abs(p.vx) < 4 && !input.active) p.vx = 0;
  if (Math.abs(p.vy) < 4 && !input.active) p.vy = 0;

  updateMovingWalls(dt);
  updateLasers(dt);
  updateRotators(dt);
  updateSafePadsAndFloors(dt);
  updateEnemies(dt);

  rebuildSpatialGrid();
  const dx = p.vx * dt, dy = p.vy * dt;
  const moveResult = movePlayerWithCollision(dx, dy);
  if (moveResult.obstacleHit) {
    const o = moveResult.obstacleHit;
    const hitX = Math.max(o.x, Math.min(p.centerX, o.x + o.width));
    const hitY = Math.max(o.y, Math.min(p.centerY, o.y + o.height));
    p.blockSparks.push({
      x: hitX, y: hitY,
      angle: Math.atan2(p.centerY - hitY, p.centerX - hitX), ttl: 0.35,
    });
    if (moveResult.blockedX || moveResult.blockedY) {
      gameState.shake.intensity = Math.min(1, gameState.shake.intensity + 0.15);
    }
  }

  const speed = Math.hypot(p.vx, p.vy);
  p.isMoving = speed > 8;
  if (p.isMoving && !tracker.playerWasMoving) {
    playMoveSound();
  }
  tracker.playerWasMoving = p.isMoving;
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

  updateShrinkEscalation(dt);
  applyArenaShrink(dt);

  const justEnteredDanger = updateDangerState();
  if (justEnteredDanger) {
    triggerGameOver("You were caught in the danger zone.");
    return;
  }

  gameState.lastHazardTick += dt;
  if (gameState.lastHazardTick >= cfg.contactCooldown) {
    const candidates = queryGrid(
      { x: p.x - 8, y: p.y - 8, width: p.width + 16, height: p.height + 16 }, "hazard"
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

  checkSpikeCollisions(dt);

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

  updatePickups(dt);
  updateStreak(dt);
  updateFeedbackTimers(dt);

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
   STATE TRANSITIONS
   ========================================================================== */

function onStateEnter(newState) {
  switch (newState) {
    case GameStateEnum.MENU:
      dom.hud.classList.add("is-hidden");
      dom.dangerBanner.classList.add("is-hidden");
      if (dom.finalSurgeBanner) dom.finalSurgeBanner.classList.add("is-hidden");
      if (dom.enemyWarning) dom.enemyWarning.classList.add("is-hidden");
      hideTutorialBanner();
      showMenu();
      AudioEngine.stopMusic();
      break;
    case GameStateEnum.PLAYING:
      hideMenu();
      dom.hud.classList.remove("is-hidden");
      if (appState.musicEnabled) AudioEngine.startMusic();
      break;
    case GameStateEnum.PAUSED:
      dom.hud.classList.add("is-hidden");
      dom.dangerBanner.classList.add("is-hidden");
      if (dom.finalSurgeBanner) dom.finalSurgeBanner.classList.add("is-hidden");
      if (dom.enemyWarning) dom.enemyWarning.classList.add("is-hidden");
      hideTutorialBanner();
      showMenu();
      break;
    case GameStateEnum.LEVEL_COMPLETE:
    case GameStateEnum.GAME_OVER:
    case GameStateEnum.VICTORY:
      dom.hud.classList.add("is-hidden");
      dom.dangerBanner.classList.add("is-hidden");
      if (dom.finalSurgeBanner) dom.finalSurgeBanner.classList.add("is-hidden");
      if (dom.enemyWarning) dom.enemyWarning.classList.add("is-hidden");
      hideTutorialBanner();
      showMenu();
      AudioEngine.stopMusic();
      break;
  }
}

function startSessionAtLevel(levelId) {
  tracker.currentLevel = levelId;
  resetTrackerForSession();
  resetTrackerForLevel(levelId);
  resetWorldForLevel(levelId);
  buildPickupsForLevel(levelId, gameState.arena);
  buildEnemySpawnEventsForLevel(levelId);
  buildPowerupsForLevel(levelId, gameState.arena);
  if (dom.finalSurgeBanner) dom.finalSurgeBanner.classList.add("is-hidden");
  if (dom.enemyWarning) dom.enemyWarning.classList.add("is-hidden");
  GameState.enter(GameStateEnum.PLAYING);
  const suffix = isTutorialLevel(levelId) ? " (Training)"
    : isShiftingLevel(levelId) ? " (Shifting Walls)"
    : isHazardZoneLevel(levelId) ? " (Hazard Zone)"
    : isSurvivalLevel(levelId) ? " (Survival)"
    : isUltimateLevel(levelId) ? " (ULTIMATE)" : "";
  updateStatus("Playing • Level " + levelId + suffix, "is-ready");
}

function resetWorldForLevel(levelId) {
  const arena = createArenaState(levelId);
  const player = createPlayerState(arena);
  gameState.arena = arena;
  gameState.player = player;
  gameState.keys.clear();
  gameState.inDanger = false;
  gameState.hitStopTimer = 0;
  gameState.damageFlashTimer = 0;
  gameState.shake.intensity = 0;
  gameState.lastHazardTick = 0;
  gameState.lastMovingWallTick = 0;
  gameState.scoreAccumulator = 0;
  gameState.collectedPickupIds.clear();
  gameState.pickups = [];
  gameState.movingWalls = [];
  gameState.spikes = [];
  gameState.lasers = [];
  gameState.floorHazards = [];
  gameState.safePads = [];
  gameState.healthPacks = [];
  gameState.rotators = [];
  gameState.enemies = [];
  gameState.powerups = [];
  gameState.safePadActiveTimer = 0;
  gameState.lastFloorHazardTick = 0;
  gameState.lastSpikeTick = 0;
  gameState.lastLaserTick = 0;
  gameState.lastHealthPackTick = 0;
  gameState.lastRotatorTick = 0;
  buildObstaclesForLevel(levelId, arena);
  buildMovingWallsForLevel(levelId, arena);
  buildRotatorsForLevel(levelId, arena);
  buildHazardZoneForLevel(levelId, arena);
  rebuildSpatialGrid();
  const level = LEVELS.find((l) => l.id === levelId);
  const isTut = isTutorialLevel(levelId);
  const isL2 = isShiftingLevel(levelId);
  const isL3 = isHazardZoneLevel(levelId);
  const isL4 = isSurvivalLevel(levelId);
  const isL5 = isUltimateLevel(levelId);
  let baseRate;
  if (isTut) baseRate = GAME_CONFIG.tutorial.baseShrinkRate;
  else if (isL2) baseRate = GAME_CONFIG.l2.baseShrinkRate;
  else if (isL3) baseRate = GAME_CONFIG.l3.baseShrinkRate;
  else if (isL4) baseRate = GAME_CONFIG.l4.baseShrinkRate;
  else if (isL5) baseRate = GAME_CONFIG.l5.baseShrinkRate;
  else {
    baseRate = appState.shrinkSpeed;
    if (level && level.shrinkRate > 0) baseRate = Math.max(level.shrinkRate, appState.shrinkSpeed);
  }
  gameState.shrink = {
    baseRate, stage: 0, stageTimer: 0, warningActive: false,
    warningTimer: 0, warningFlashOn: false, vignetteAlpha: 0,
  };
}

function triggerGameOver(reason) {
  if (GameState.is(GameStateEnum.GAME_OVER, GameStateEnum.VICTORY, GameStateEnum.LEVEL_COMPLETE)) return;
  if (gameState.player) { gameState.player.vx = 0; gameState.player.vy = 0; }
  const result = submitRunToHighScores();
  if (dom.gameoverReason) dom.gameoverReason.textContent = reason;
  if (dom.gameoverScore) dom.gameoverScore.textContent = String(tracker.score);
  if (dom.gameoverTime) dom.gameoverTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
  if (dom.gameoverLevel) dom.gameoverLevel.textContent = String(tracker.currentLevel);
  if (dom.gameoverNewRecord) dom.gameoverNewRecord.classList.toggle("is-hidden", !result.isNewRecord);
  refreshMenuHighscore();
  GameState.enter(GameStateEnum.GAME_OVER);
  showScreen("gameover", false);
  updateStatus("Game Over", "is-error");
  playGameOverSound();
}

function triggerLevelComplete() {
  if (!GameState.isPlaying()) return;
  if (gameState.player) { gameState.player.vx = 0; gameState.player.vy = 0; }
  const levelId = tracker.currentLevel;
  const isTut = isTutorialLevel(levelId);
  const isL2 = isShiftingLevel(levelId);
  const isL3 = isHazardZoneLevel(levelId);
  const isL4 = isSurvivalLevel(levelId);
  const isL5 = isUltimateLevel(levelId);
  if (!tracker.scoredLevels.has(levelId)) {
    const level = LEVELS.find((l) => l.id === levelId);
    const timeLeft = Math.max(0, tracker.remainingSeconds);
    const health = Math.max(0, Math.round(tracker.health));
    let clearBonus = level ? GAME_CONFIG.scoring.levelClearBonus : 0;
    if (isL5) clearBonus = GAME_CONFIG.scoring.ultimateClearBonus;
    const healthBonus = health * GAME_CONFIG.scoring.healthBonus;
    const timeBonus = Math.round(timeLeft * GAME_CONFIG.scoring.timeBonusPerSecond);
    const total = clearBonus + healthBonus + timeBonus;
    tracker.lastBreakdown = { clear: clearBonus, health: healthBonus, time: timeBonus };
    tracker.lastLevelBonus = total;
    addScore(total, "bonus", {
      x: GAME_CONFIG.canvas.width / 2, y: 120, label: "LEVEL +" + total,
      skipMultiplierLabel: true,
    });
    tracker.scoredLevels.add(levelId);
  }
  tracker.levelsCompleted = Math.max(tracker.levelsCompleted, levelId);
  const nextId = levelId + 1;
  if (LEVELS.find((l) => l.id === nextId)) appState.unlockedLevelIds.add(nextId);
  const health = Math.max(0, Math.round(tracker.health));
  if (isL5) { triggerVictory(); return; }
  if (dom.levelCompleteTitle) {
    dom.levelCompleteTitle.textContent = isTut ? "Training Complete!" : "Level Complete";
  }
  if (dom.levelCompleteSubtitle) {
    const level = LEVELS.find((l) => l.id === levelId);
    if (isTut) dom.levelCompleteSubtitle.textContent = "You mastered the shrinking mechanic. The arena awaits!";
    else if (isL2) dom.levelCompleteSubtitle.textContent = "You threaded the shifting walls. The arena tightens!";
    else if (isL3) dom.levelCompleteSubtitle.textContent = "You survived the Hazard Zone. Enemies included!";
    else if (isL4) dom.levelCompleteSubtitle.textContent = "You conquered the Survival Challenge! Health packs collected: " + tracker.healthPacksCollected;
    else dom.levelCompleteSubtitle.textContent = level ? "Level " + level.id + " — " + level.name + " cleared!" : "Level cleared!";
  }
  if (dom.tutorialCongrats) dom.tutorialCongrats.classList.toggle("is-hidden", !isTut);
  if (dom.levelCompleteScore) dom.levelCompleteScore.textContent = String(tracker.score);
  if (dom.levelCompleteTime) dom.levelCompleteTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
  if (dom.levelCompleteHealth) dom.levelCompleteHealth.textContent = String(health);
  if (dom.breakClear) dom.breakClear.textContent = "+" + tracker.lastBreakdown.clear;
  if (dom.breakHealth) dom.breakHealth.textContent = "+" + tracker.lastBreakdown.health;
  if (dom.breakTime) dom.breakTime.textContent = "+" + tracker.lastBreakdown.time;
  if (dom.bonusValue) dom.bonusValue.textContent = "+" + tracker.lastLevelBonus;
  recomputeTracker();
  renderHud();
  if (levelId >= LEVELS.length - 1) { triggerVictory(); return; }
  GameState.enter(GameStateEnum.LEVEL_COMPLETE);
  showScreen("levelcomplete", false);
  updateStatus(isTut ? "Training Complete" : "Level Complete", "is-ready");
  playVictorySound();
}

function triggerVictory() {
  if (!tracker.scoredLevels.has("victory")) {
    addScore(GAME_CONFIG.scoring.victoryBonus, "bonus", {
      x: GAME_CONFIG.canvas.width / 2, y: 140,
      label: "VICTORY +" + GAME_CONFIG.scoring.victoryBonus,
      skipMultiplierLabel: true,
    });
    tracker.scoredLevels.add("victory");
  }
  const result = submitRunToHighScores();
  if (dom.victoryScore) dom.victoryScore.textContent = String(tracker.score);
  if (dom.victoryTime) dom.victoryTime.textContent = tracker.elapsedSeconds.toFixed(1) + "s";
  if (dom.victoryHealth) dom.victoryHealth.textContent = String(Math.round(tracker.health));
  if (dom.victoryLevels) dom.victoryLevels.textContent = tracker.levelsCompleted + "/5";
  if (dom.victoryNewRecord) dom.victoryNewRecord.classList.toggle("is-hidden", !result.isNewRecord);
  if (dom.victorySubtitle) {
    dom.victorySubtitle.textContent = "You are the ARENA MASTER! All 5 arenas conquered, including enemies.";
  }
  refreshMenuHighscore();
  GameState.enter(GameStateEnum.VICTORY);
  showScreen("victory", false);
  updateStatus("ARENA MASTER — Victory!", "is-ready");
  playVictorySound();
  spawnVictoryParticles();
}

function spawnVictoryParticles() {
  if (!dom.victoryParticles) return;
  dom.victoryParticles.innerHTML = "";
  const colors = ["#fbbf24", "#f43f5e", "#38bdf8", "#34d399", "#a855f7", "#f472b6"];
  for (let i = 0; i < 42; i++) {
    const el = document.createElement("div");
    el.className = "victory-particle";
    el.style.left = Math.random() * 100 + "%";
    el.style.top = "-20px";
    el.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    el.style.animationDelay = (Math.random() * 2) + "s";
    el.style.animationDuration = (2 + Math.random() * 2) + "s";
    el.style.width = (4 + Math.random() * 6) + "px";
    el.style.height = el.style.width;
    el.style.boxShadow = "0 0 10px currentColor";
    dom.victoryParticles.appendChild(el);
  }
}

function submitRunToHighScores() {
  const result = HighScoreStorage.submit({
    score: tracker.score, level: tracker.currentLevel, seconds: tracker.elapsedSeconds,
  });
  tracker.highScores = result.entries;
  tracker.bestScore = result.entries.length > 0 ? result.entries[0].score : 0;
  return result;
}

/* ==========================================================================
   HUD RENDER
   ========================================================================== */

function renderHud() {
  if (!dom.hudLevel) return;
  dom.hudLevel.textContent = String(tracker.currentLevel);
  const isL3 = isHazardZoneLevel(tracker.currentLevel);
  const isL4 = isSurvivalLevel(tracker.currentLevel);
  const isL5 = isUltimateLevel(tracker.currentLevel);
  if (dom.hudLevelItem) {
    dom.hudLevelItem.classList.toggle("is-high", tracker.currentLevel >= 4);
    dom.hudLevelItem.classList.toggle("is-hazard", isL3);
    dom.hudLevelItem.classList.toggle("is-survival", isL4);
    dom.hudLevelItem.classList.toggle("is-ultimate", isL5);
  }
  const displayScore = Math.round(tracker.displayScore);
  if (dom.hudScore) dom.hudScore.textContent = String(displayScore);
  if (dom.hudScoreItem) dom.hudScoreItem.classList.toggle("is-popping", tracker.scorePopTimer > 0);
  if (dom.hudCombo) {
    dom.hudCombo.textContent = "×" + tracker.comboMultiplier.toFixed(tracker.comboMultiplier % 1 === 0 ? 0 : 1);
  }
  if (dom.hudComboItem) {
    const active = tracker.comboMultiplier > 1.01;
    const maxed = tracker.comboMultiplier >= GAME_CONFIG.scoring.comboMaxMultiplier - 0.01;
    dom.hudComboItem.classList.toggle("is-active", active && !maxed);
    dom.hudComboItem.classList.toggle("is-maxed", maxed);
  }
  if (dom.hudTimer) dom.hudTimer.textContent = tracker.remainingSeconds.toFixed(1) + "s";
  if (dom.hudTimerItem) {
    const pct = tracker.levelDuration > 0 ? tracker.remainingSeconds / tracker.levelDuration : 0;
    dom.hudTimerItem.classList.toggle("is-warning", pct <= 0.5 && pct > 0.2);
    dom.hudTimerItem.classList.toggle("is-critical", pct <= 0.2);
  }
  if (dom.hudHealth) dom.hudHealth.textContent = String(Math.round(tracker.health));
  if (dom.hudHealthItem) {
    const pct = tracker.maxHealth > 0 ? tracker.health / tracker.maxHealth : 0;
    dom.hudHealthItem.classList.toggle("is-mid", pct <= 0.6 && pct > 0.3);
    dom.hudHealthItem.classList.toggle("is-low", pct <= 0.3);
  }
  if (dom.hudFps) dom.hudFps.textContent = String(Math.round(tracker.fps));
  if (dom.hudSurvivalFill) {
    dom.hudSurvivalFill.style.width = (tracker.survival * 100).toFixed(1) + "%";
    dom.hudSurvivalFill.classList.toggle("is-warning", tracker.survivalTier === "warning");
    dom.hudSurvivalFill.classList.toggle("is-critical", tracker.survivalTier === "critical" || tracker.survivalTier === "dead");
  }
  if (dom.hudSurvivalPct) dom.hudSurvivalPct.textContent = Math.round(tracker.survival * 100) + "%";
  if (dom.hudSurvivalStatus) {
    dom.hudSurvivalStatus.textContent = tracker.survivalLabel;
    dom.hudSurvivalStatus.classList.remove("is-safe", "is-warning", "is-critical", "is-dead");
    dom.hudSurvivalStatus.classList.add("is-" + tracker.survivalTier);
  }
  if (dom.hudShrinkFill) dom.hudShrinkFill.style.width = (tracker.shrinkProgress * 100).toFixed(1) + "%";
  if (dom.hudShrinkPct) dom.hudShrinkPct.textContent = Math.round(tracker.shrinkProgress * 100) + "%";
  if (dom.hudArenaSize) {
    dom.hudArenaSize.textContent = Math.round(tracker.arenaWidth) + " × " + Math.round(tracker.arenaHeight);
  }
  if (dom.hudStreak) dom.hudStreak.textContent = String(tracker.streak);
  if (dom.hudStreakFill) {
    const fillPct = tracker.streak <= 0 ? 0
      : Math.max(0, Math.min(1, 1 - tracker.streakTimer / GAME_CONFIG.scoring.streakWindowSeconds));
    dom.hudStreakFill.style.width = (fillPct * 100).toFixed(1) + "%";
  }
  if (dom.hudStreakStatus) {
    if (tracker.streak <= 0) dom.hudStreakStatus.textContent = "No streak";
    else if (tracker.comboMultiplier >= GAME_CONFIG.scoring.comboMaxMultiplier - 0.01) dom.hudStreakStatus.textContent = "MAX COMBO";
    else dom.hudStreakStatus.textContent = "Streak ×" + tracker.streak;
  }
  if (dom.hudStreakBlock) {
    dom.hudStreakBlock.classList.toggle("is-hot", tracker.comboMultiplier >= GAME_CONFIG.scoring.comboMaxMultiplier - 0.01);
  }
  if (dom.dangerBanner) {
    const s = gameState.shrink;
    const show = GameState.isPlaying() && s.warningActive && !isTutorialLevel(tracker.currentLevel);
    dom.dangerBanner.classList.toggle("is-hidden", !show);
  }
  renderPowerupChips();
}

function renderPowerupChips() {
  if (!dom.hudPowerupsRow) return;
  const anyActive = tracker.effects.shield > 0 || tracker.effects.speed > 0 ||
    tracker.effects.multiplier > 0 || tracker.effects.slowShrink > 0;
  dom.hudPowerupsRow.classList.toggle("is-visible", anyActive);
  updateChip(dom.chipShield, dom.chipShieldTimer, dom.chipShieldFill, tracker.effects.shield, tracker.effectMax.shield);
  updateChip(dom.chipSpeed, dom.chipSpeedTimer, dom.chipSpeedFill, tracker.effects.speed, tracker.effectMax.speed);
  updateChip(dom.chipMultiplier, dom.chipMultiplierTimer, dom.chipMultiplierFill, tracker.effects.multiplier, tracker.effectMax.multiplier);
  updateChip(dom.chipSlowShrink, dom.chipSlowShrinkTimer, dom.chipSlowShrinkFill, tracker.effects.slowShrink, tracker.effectMax.slowShrink);
}

function updateChip(chipEl, timerEl, fillEl, remaining, maxDuration) {
  if (!chipEl || !timerEl || !fillEl) return;
  if (remaining > 0) {
    chipEl.classList.add("is-active");
    chipEl.classList.remove("is-expiring");
    if (remaining < 2) chipEl.classList.add("is-expiring");
    timerEl.textContent = remaining.toFixed(1) + "s";
    fillEl.style.width = ((remaining / maxDuration) * 100).toFixed(1) + "%";
  } else {
    chipEl.classList.remove("is-active");
    chipEl.classList.remove("is-expiring");
    timerEl.textContent = "—";
    fillEl.style.width = "0%";
  }
}

/* ==========================================================================
   LEADERBOARD
   ========================================================================== */

function renderLeaderboard() {
  if (!dom.leaderboardList) return;
  dom.leaderboardList.innerHTML = "";
  const entries = tracker.highScores || [];
  if (entries.length === 0) {
    const empty = document.createElement("div");
    empty.className = "leaderboard-row is-empty";
    empty.textContent = "No scores yet. Play a run to set your first record!";
    dom.leaderboardList.appendChild(empty);
    return;
  }
  entries.forEach((e, i) => {
    const row = document.createElement("div");
    row.className = "leaderboard-row" + (i === 0 ? " is-first" : "");
    const rank = document.createElement("span");
    rank.className = "leaderboard-rank";
    rank.textContent = "#" + (i + 1);
    const meta = document.createElement("div");
    meta.className = "leaderboard-meta";
    const lvl = document.createElement("span");
    lvl.className = "leaderboard-level";
    lvl.textContent = "Level " + e.level + " • " + e.seconds.toFixed(1) + "s";
    const date = document.createElement("span");
    date.className = "leaderboard-date";
    try {
      date.textContent = new Date(e.date).toLocaleDateString(undefined, {
        month: "short", day: "numeric", year: "numeric",
      });
    } catch (_) { date.textContent = ""; }
    meta.appendChild(lvl); meta.appendChild(date);
    const score = document.createElement("span");
    score.className = "leaderboard-score";
    score.textContent = String(e.score);
    row.appendChild(rank); row.appendChild(meta); row.appendChild(score);
    dom.leaderboardList.appendChild(row);
  });
}

/* ==========================================================================
   LEVEL GRID
   ========================================================================== */

function renderLevelGrid() {
  if (!dom.levelGrid) return;
  dom.levelGrid.innerHTML = "";
  for (const level of LEVELS) {
    const unlocked = appState.unlockedLevelIds.has(level.id);
    const card = document.createElement("button");
    let extra = "";
    if (isHazardZoneLevel(level.id)) extra = " is-hazard";
    if (isSurvivalLevel(level.id)) extra = " is-survival";
    if (isUltimateLevel(level.id)) extra = " is-ultimate";
    card.className = "level-card" + (unlocked ? "" : " is-locked") + extra;
    card.disabled = !unlocked;
    card.dataset.levelId = String(level.id);
    const num = document.createElement("span");
    num.className = "level-card-number";
    num.textContent = "LEVEL " + level.id;
    const name = document.createElement("span");
    name.className = "level-card-name";
    name.textContent = level.name;
    const meta = document.createElement("span");
    meta.className = "level-card-meta";
    let tag = "";
    if (level.isTutorial) tag = " • Tutorial";
    else if (level.isShifting) tag = " • Moving walls";
    else if (level.isHazardZone) tag = " • Hazards + Enemies";
    else if (level.isSurvival) tag = " • Survival + Enemies";
    else if (level.isUltimate) tag = " • FINAL + Enemies";
    meta.textContent = level.timeLimitSeconds + "s" + tag;
    card.appendChild(num); card.appendChild(name); card.appendChild(meta);
    if (unlocked) {
      card.addEventListener("click", () => {
        startSessionAtLevel(level.id);
      });
    }
    dom.levelGrid.appendChild(card);
  }
}

/* ==========================================================================
   MENU / SCREEN HELPERS
   ========================================================================== */

function showScreen(name, pushHistory = true) {
  const target = dom.screens[name];
  if (!target) return;
  if (pushHistory && appState.currentScreen !== name) {
    appState.screenHistory.push(appState.currentScreen);
  }
  for (const key of Object.keys(dom.screens)) {
    dom.screens[key].classList.toggle("is-active", key === name);
  }
  appState.currentScreen = name;
  if (name === "leaderboard") renderLeaderboard();
  if (name === "levels") renderLevelGrid();
  if (name === "victory") spawnVictoryParticles();
  const firstBtn = target.querySelector(".menu-btn, .level-card");
  if (firstBtn) window.setTimeout(() => firstBtn.focus({ preventScroll: true }), 80);
}

function showMenu() {
  if (dom.overlay) dom.overlay.classList.remove("is-hidden");
  showScreen(appState.currentScreen, false);
}

function hideMenu() {
  if (dom.overlay) dom.overlay.classList.add("is-hidden");
}

/* ==========================================================================
   MENU BACKGROUND
   ========================================================================== */

const menuBgState = { particles: [], animationId: null, width: 0, height: 0 };

function initMenuBackground() {
  const canvas = dom.menuBgCanvas;
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  dom.menuBgCtx = ctx;
  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    menuBgState.width = rect.width;
    menuBgState.height = rect.height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seedMenuParticles();
  };
  seedMenuParticles();
  window.addEventListener("resize", resize);
  resize();
  runMenuBackground();
}

function seedMenuParticles() {
  menuBgState.particles = [];
  const count = 42;
  for (let i = 0; i < count; i++) {
    menuBgState.particles.push({
      x: Math.random() * (menuBgState.width || 600),
      y: Math.random() * (menuBgState.height || 400),
      vx: (Math.random() - 0.5) * 18,
      vy: (Math.random() - 0.5) * 18,
      r: 1 + Math.random() * 2.4,
      hue: 195 + Math.random() * 40,
      alpha: 0.2 + Math.random() * 0.5,
    });
  }
}

function runMenuBackground() {
  const draw = () => {
    const ctx = dom.menuBgCtx;
    if (!ctx) return;
    const W = menuBgState.width, H = menuBgState.height;
    if (W === 0 || H === 0) { menuBgState.animationId = requestAnimationFrame(draw); return; }
    const t = performance.now() / 1000;
    const grad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, Math.max(W, H) * 0.7);
    grad.addColorStop(0, "#0f172a");
    grad.addColorStop(1, "#050811");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    for (const p of menuBgState.particles) {
      p.x += p.vx * 0.016;
      p.y += p.vy * 0.016;
      if (p.x < -10) p.x = W + 10;
      if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10;
      if (p.y > H + 10) p.y = -10;
    }
    for (const p of menuBgState.particles) {
      ctx.beginPath();
      ctx.fillStyle = "hsla(" + p.hue + ", 80%, 65%, " + p.alpha + ")";
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const ringR = Math.min(W, H) * 0.35 + Math.sin(t * 0.8) * 8;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, ringR, 0, Math.PI * 2);
    ctx.stroke();
    menuBgState.animationId = requestAnimationFrame(draw);
  };
  menuBgState.animationId = requestAnimationFrame(draw);
}

/* ==========================================================================
   DOM CACHING + EVENT WIRING
   ========================================================================== */

function cacheDom() {
  dom.overlay = document.getElementById("menuOverlay");
  dom.screens = {
    main: document.getElementById("screen-main"),
    levels: document.getElementById("screen-levels"),
    leaderboard: document.getElementById("screen-leaderboard"),
    instructions: document.getElementById("screen-instructions"),
    settings: document.getElementById("screen-settings"),
    pause: document.getElementById("screen-pause"),
    levelcomplete: document.getElementById("screen-levelcomplete"),
    gameover: document.getElementById("screen-gameover"),
    victory: document.getElementById("screen-victory"),
  };
  dom.menuBgCanvas = document.getElementById("menuBgCanvas");
  dom.hud = document.getElementById("gameHud");
  dom.hudLevel = document.getElementById("hudLevel");
  dom.hudLevelItem = document.getElementById("hudLevelItem");
  dom.hudScore = document.getElementById("hudScore");
  dom.hudScoreItem = document.getElementById("hudScoreItem");
  dom.hudCombo = document.getElementById("hudCombo");
  dom.hudComboItem = document.getElementById("hudComboItem");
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
  dom.hudStreak = document.getElementById("hudStreak");
  dom.hudStreakFill = document.getElementById("hudStreakFill");
  dom.hudStreakStatus = document.getElementById("hudStreakStatus");
  dom.hudStreakBlock = document.querySelector(".hud-bar-block--streak");
  dom.pauseBtn = document.getElementById("pauseBtn");
  dom.damageFlash = document.getElementById("damageFlash");
  dom.dangerBanner = document.getElementById("dangerBanner");
  dom.finalSurgeBanner = document.getElementById("finalSurgeBanner");
  dom.hudPowerupsRow = document.getElementById("hudPowerupsRow");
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
  dom.victorySubtitle = document.getElementById("victorySubtitle");
  dom.victoryParticles = document.getElementById("victoryParticles");
  dom.tutorialBanner = document.getElementById("tutorialBanner");
  dom.tutorialTitle = document.getElementById("tutorialTitle");
  dom.tutorialHint = document.getElementById("tutorialHint");
  dom.tutorialIcon = document.getElementById("tutorialIcon");
  const canvasFrame = document.querySelector(".canvas-frame");
  if (canvasFrame && !document.getElementById("popupLayer")) {
    dom.popupLayer = document.createElement("div");
    dom.popupLayer.id = "popupLayer";
    dom.popupLayer.style.cssText = "position:absolute;inset:0;pointer-events:none;z-index:9;";
    canvasFrame.appendChild(dom.popupLayer);
  } else {
    dom.popupLayer = document.getElementById("popupLayer");
  }
}

function syncToggles() {
  if (dom.soundToggleMain) dom.soundToggleMain.setAttribute("aria-pressed", String(appState.soundEnabled));
  if (dom.soundToggleSettings) dom.soundToggleSettings.setAttribute("aria-pressed", String(appState.soundEnabled));
  if (dom.musicToggleSettings) dom.musicToggleSettings.setAttribute("aria-pressed", String(appState.musicEnabled));
  if (dom.fpsToggleSettings) dom.fpsToggleSettings.setAttribute("aria-pressed", String(appState.fpsVisible));
  if (dom.animToggleSettings) dom.animToggleSettings.setAttribute("aria-pressed", String(appState.playerAnimation));
  if (dom.warnToggleSettings) dom.warnToggleSettings.setAttribute("aria-pressed", String(appState.shrinkWarnings));
  if (dom.debugToggleSettings) dom.debugToggleSettings.setAttribute("aria-pressed", String(appState.collisionDebug));
  if (dom.hudFpsItem) dom.hudFpsItem.classList.toggle("is-visible", appState.fpsVisible);
  if (dom.sfxVolumeSlider) dom.sfxVolumeSlider.value = String(Math.round(appState.sfxVolume * 100));
  if (dom.sfxVolumeLabel) dom.sfxVolumeLabel.textContent = Math.round(appState.sfxVolume * 100) + "%";
  if (dom.musicVolumeSlider) dom.musicVolumeSlider.value = String(Math.round(appState.musicVolume * 100));
  if (dom.musicVolumeLabel) dom.musicVolumeLabel.textContent = Math.round(appState.musicVolume * 100) + "%";
  AudioEngine.setSfxVolume(appState.soundEnabled ? appState.sfxVolume : 0);
  AudioEngine.setMusicVolume(appState.musicEnabled ? appState.musicVolume : 0);
  AudioEngine.setMuted(!appState.soundEnabled);
}

function wireEvents() {
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === "back") {
      playClickSound();
      if (appState.screenHistory.length > 0) {
        const prev = appState.screenHistory.pop();
        showScreen(prev, false);
      } else showScreen("main", false);
      return;
    }
    switch (action) {
      case "start": playClickSound(); appState.unlockedLevelIds.add(1); startSessionAtLevel(1); break;
      case "levels": playClickSound(); showScreen("levels"); break;
      case "leaderboard": playClickSound(); showScreen("leaderboard"); break;
      case "instructions": playClickSound(); showScreen("instructions"); break;
      case "settings": playClickSound(); showScreen("settings"); break;
      case "sound":
        appState.soundEnabled = !appState.soundEnabled;
        syncToggles();
        if (appState.soundEnabled) playClickSound();
        break;
      case "music":
        appState.musicEnabled = !appState.musicEnabled;
        syncToggles();
        if (appState.musicEnabled) AudioEngine.startMusic();
        else AudioEngine.stopMusic();
        break;
      case "fps": appState.fpsVisible = !appState.fpsVisible; syncToggles(); break;
      case "anim": appState.playerAnimation = !appState.playerAnimation; syncToggles(); break;
      case "warn": appState.shrinkWarnings = !appState.shrinkWarnings; syncToggles(); break;
      case "debug": appState.collisionDebug = !appState.collisionDebug; syncToggles(); break;
      case "resume": playClickSound(); GameState.enter(GameStateEnum.PLAYING); hideMenu(); break;
      case "restart": playClickSound(); startSessionAtLevel(tracker.currentLevel); break;
      case "mainmenu": playClickSound(); GameState.enter(GameStateEnum.MENU); showScreen("main", false); break;
      case "nextlevel":
        playClickSound();
        {
          const nextId = tracker.currentLevel + 1;
          if (LEVELS.find((l) => l.id === nextId)) {
            appState.unlockedLevelIds.add(nextId);
            startSessionAtLevel(nextId);
          } else {
            GameState.enter(GameStateEnum.MENU);
            showScreen("main", false);
          }
        }
        break;
    }
  });

  if (dom.pauseBtn) {
    dom.pauseBtn.addEventListener("click", () => {
      if (GameState.isPlaying()) GameState.enter(GameStateEnum.PAUSED);
    });
  }
  if (dom.clearHighscoresBtn) {
    dom.clearHighscoresBtn.addEventListener("click", () => {
      HighScoreStorage.clear();
      tracker.highScores = [];
      tracker.bestScore = 0;
      refreshMenuHighscore();
      renderLeaderboard();
    });
  }
  if (dom.speedSlider) {
    dom.speedSlider.addEventListener("input", () => {
      appState.playerSpeed = Number(dom.speedSlider.value);
      if (dom.speedValueLabel) dom.speedValueLabel.textContent = appState.playerSpeed + " px/s";
    });
  }
  if (dom.shrinkSlider) {
    dom.shrinkSlider.addEventListener("input", () => {
      appState.shrinkSpeed = Number(dom.shrinkSlider.value);
      if (dom.shrinkValueLabel) dom.shrinkValueLabel.textContent = appState.shrinkSpeed + " px/s per side";
    });
  }
  if (dom.sfxVolumeSlider) {
    dom.sfxVolumeSlider.addEventListener("input", () => {
      appState.sfxVolume = Number(dom.sfxVolumeSlider.value) / 100;
      if (dom.sfxVolumeLabel) dom.sfxVolumeLabel.textContent = Math.round(appState.sfxVolume * 100) + "%";
      AudioEngine.setSfxVolume(appState.soundEnabled ? appState.sfxVolume : 0);
      playClickSound();
    });
  }
  if (dom.musicVolumeSlider) {
    dom.musicVolumeSlider.addEventListener("input", () => {
      appState.musicVolume = Number(dom.musicVolumeSlider.value) / 100;
      if (dom.musicVolumeLabel) dom.musicVolumeLabel.textContent = Math.round(appState.musicVolume * 100) + "%";
      AudioEngine.setMusicVolume(appState.musicEnabled ? appState.musicVolume : 0);
    });
  }

  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      if (GameState.isPlaying()) { gameState.keys.add(key); e.preventDefault(); }
    }
    if (key === "escape") {
      if (GameState.isPlaying()) { GameState.enter(GameStateEnum.PAUSED); e.preventDefault(); }
    }
    if (key === "enter") {
      const active = document.activeElement;
      if (active && active.classList.contains("menu-btn")) active.click();
    }
  });
  window.addEventListener("keyup", (e) => { gameState.keys.delete(e.key.toLowerCase()); });
  window.addEventListener("blur", () => { gameState.keys.clear(); });

  // Phase 15: unlock audio on first user gesture
  const unlockAudio = () => {
    AudioEngine.init();
    if (appState.musicEnabled) AudioEngine.startMusic();
    window.removeEventListener("pointerdown", unlockAudio);
    window.removeEventListener("keydown", unlockAudio);
  };
  window.addEventListener("pointerdown", unlockAudio);
  window.addEventListener("keydown", unlockAudio);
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
    updateMovingWalls(deltaTimeSeconds);
    updateLasers(deltaTimeSeconds);
    updateRotators(deltaTimeSeconds);
    updateEnemies(deltaTimeSeconds);
    updatePowerupTimers(deltaTimeSeconds);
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
   INIT
   ========================================================================== */

function initGame() {
  try {
    gameState.statusElement = document.getElementById("gameStatus");
    cacheDom();
    setupCanvas();
    initializeGameState();
    wireEvents();
    syncToggles();
    initMenuBackground();
    renderLevelGrid();
    updateStatus("Ready — Select a level to begin", "is-ready");
    GameState.enter(GameStateEnum.MENU);
    startGameLoop();
    gameState.initialized = true;
  } catch (err) {
    console.error("Initialization failed:", err);
    updateStatus("Initialization error: " + err.message, "is-error");
  }
}

function initializeGameState() {
  const arena = createArenaState(tracker.currentLevel);
  const player = createPlayerState(arena);
  gameState.arena = arena;
  gameState.player = player;
  gameState.lastTimestamp = 0;
  gameState.initialized = true;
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
  buildObstaclesForLevel(tracker.currentLevel, arena);
  buildMovingWallsForLevel(tracker.currentLevel, arena);
  buildRotatorsForLevel(tracker.currentLevel, arena);
  buildHazardZoneForLevel(tracker.currentLevel, arena);
  buildEnemySpawnEventsForLevel(tracker.currentLevel);
  resetTrackerForSession();
  resetTrackerForLevel(tracker.currentLevel);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initGame);
} else {
  initGame();
}