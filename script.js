"use strict";

/**
 * Shrinking Arena — Phase 1: Project Setup and Game Foundation
 *
 * This file sets up the 900x600 HTML5 Canvas, initializes the game state,
 * draws the dark arcade background, renders the centered rectangular arena,
 * and places the blue player placeholder sprite in the center.
 */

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

const gameState = {
  initialized: false,
  isRunning: false,
  animationFrameId: null,
  lastTimestamp: 0,
  canvas: null,
  ctx: null,
  statusElement: null,
  arena: null,
  player: null,
};

/**
 * Updates the status badge in the header to reflect initialization progress.
 * @param {string} message
 * @param {"is-ready" | "is-error" | ""} stateClass
 */
function updateStatus(message, stateClass = "") {
  if (!gameState.statusElement) {
    return;
  }

  gameState.statusElement.textContent = message;
  gameState.statusElement.classList.remove("is-ready", "is-error");
  if (stateClass) {
    gameState.statusElement.classList.add(stateClass);
  }
}

/**
 * Traces a rounded rectangle path using standard curve commands for broad
 * Chrome and Edge compatibility.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {number} radius
 */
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

/**
 * Draws crisp 1px vertical and horizontal grid lines inside a rectangular region.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, width: number, height: number }} bounds
 * @param {number} spacing
 * @param {string} strokeStyle
 */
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

/**
 * Draws subtle arcade corner brackets around a rectangle.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ x: number, y: number, width: number, height: number }} rect
 * @param {number} legLength
 * @param {number} offset
 * @param {string} strokeStyle
 */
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

/**
 * Acquires the HTML5 canvas element and prepares its 900x600 2D context.
 */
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

/**
 * Creates the initial centered rectangular arena dimensions.
 */
function createArenaState() {
  const { width, height, cornerRadius, borderWidth, gridSize } = GAME_CONFIG.arena;
  const x = (GAME_CONFIG.canvas.width - width) / 2;
  const y = (GAME_CONFIG.canvas.height - height) / 2;

  return {
    x,
    y,
    width,
    height,
    centerX: x + width / 2,
    centerY: y + height / 2,
    cornerRadius,
    borderWidth,
    gridSize,
  };
}

/**
 * Creates the blue player placeholder sprite centered inside the arena.
 * @param {ReturnType<typeof createArenaState>} arena
 */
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

/**
 * Initializes the core Phase 1 game objects and flags.
 */
function initializeGameState() {
  const arena = createArenaState();
  const player = createPlayerState(arena);

  gameState.arena = arena;
  gameState.player = player;
  gameState.lastTimestamp = 0;
  gameState.initialized = true;
}

/**
 * Renders the dark arcade background across the full 900x600 canvas.
 * @param {CanvasRenderingContext2D} ctx
 */
function drawBackground(ctx) {
  const { width, height } = GAME_CONFIG.canvas;
  const { bgCenter, bgEdge, bgGrid } = GAME_CONFIG.colors;

  const gradient = ctx.createRadialGradient(
    width / 2,
    height / 2,
    40,
    width / 2,
    height / 2,
    width * 0.65
  );
  gradient.addColorStop(0, bgCenter);
  gradient.addColorStop(1, bgEdge);

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);

  drawGridLines(ctx, { x: 0, y: 0, width, height }, 45, bgGrid);
}

/**
 * Renders the centered rectangular arena and its subtle interior grid.
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof createArenaState>} arena
 */
function drawArena(ctx, arena) {
  const { arenaFill, arenaGrid, arenaCenterMark, arenaBorder, arenaGlow, arenaBracket } =
    GAME_CONFIG.colors;

  ctx.save();
  traceRoundedRect(ctx, arena.x, arena.y, arena.width, arena.height, arena.cornerRadius);
  ctx.fillStyle = arenaFill;
  ctx.fill();

  // Clip interior grid lines cleanly to the rounded arena floor.
  ctx.clip();
  drawGridLines(ctx, arena, arena.gridSize, arenaGrid);

  // Subtle center crosshair mark beneath the player placeholder.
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

  // Outer glowing border around the arena perimeter.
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

/**
 * Renders the blue player placeholder sprite at its current position.
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof createPlayerState>} player
 */
function drawPlayer(ctx, player) {
  const { playerFillTop, playerFillBottom, playerBorder, playerCore, playerGlow } =
    GAME_CONFIG.colors;

  const bodyGradient = ctx.createLinearGradient(
    player.x,
    player.y,
    player.x,
    player.y + player.height
  );
  bodyGradient.addColorStop(0, playerFillTop);
  bodyGradient.addColorStop(1, playerFillBottom);

  ctx.save();
  traceRoundedRect(ctx, player.x, player.y, player.width, player.height, player.cornerRadius);
  ctx.shadowColor = playerGlow;
  ctx.shadowBlur = 16;
  ctx.fillStyle = bodyGradient;
  ctx.fill();

  // Crisp light-blue outline drawn without blur.
  ctx.shadowBlur = 0;
  ctx.strokeStyle = playerBorder;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Center core marker so the placeholder clearly reads as the player unit.
  ctx.fillStyle = playerCore;
  ctx.beginPath();
  ctx.arc(player.centerX, player.centerY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Clears and renders the entire Phase 1 scene in painter's order.
 */
function render() {
  if (!gameState.initialized || !gameState.ctx) {
    return;
  }

  const { ctx, arena, player } = gameState;
  const { width, height } = GAME_CONFIG.canvas;

  ctx.clearRect(0, 0, width, height);
  drawBackground(ctx);
  drawArena(ctx, arena);
  drawPlayer(ctx, player);
}

/**
 * Updates game state for the elapsed frame time.
 * Phase 1 keeps gameplay static; future phases will add movement and shrinking here.
 * @param {number} _deltaTimeSeconds
 */
function update(_deltaTimeSeconds) {
  // Reserved for Phase 2+: player controls, shrinking arena logic, and collisions.
}

/**
 * Core requestAnimationFrame loop driving update and render passes.
 * @param {number} timestamp
 */
function gameLoop(timestamp) {
  if (!gameState.isRunning) {
    return;
  }

  if (gameState.lastTimestamp === 0) {
    gameState.lastTimestamp = timestamp;
  }

  // Clamp delta time to avoid huge jumps after switching browser tabs.
  const deltaTimeSeconds = Math.min((timestamp - gameState.lastTimestamp) / 1000, 0.1);
  gameState.lastTimestamp = timestamp;

  update(deltaTimeSeconds);
  render();

  gameState.animationFrameId = window.requestAnimationFrame(gameLoop);
}

/**
 * Starts the game loop cleanly, canceling any previously active animation frame.
 */
function startGameLoop() {
  if (gameState.animationFrameId !== null) {
    window.cancelAnimationFrame(gameState.animationFrameId);
    gameState.animationFrameId = null;
  }

  gameState.isRunning = true;
  gameState.lastTimestamp = 0;
  gameState.animationFrameId = window.requestAnimationFrame(gameLoop);
}

/**
 * Re-renders immediately on window resize so scaled display stays crisp.
 */
function handleResize() {
  render();
}

/**
 * Initializes the Shrinking Arena Phase 1 foundation.
 */
function initGame() {
  gameState.statusElement = document.getElementById("gameStatus");

  try {
    setupCanvas();
    initializeGameState();
    render();

    window.removeEventListener("resize", handleResize);
    window.addEventListener("resize", handleResize);

    updateStatus("Phase 1 • Ready (900×600)", "is-ready");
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
