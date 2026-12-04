// main.js — bootstrap: read the seed and shot from the URL, build the
// game, and run the frame loop. Nothing here touches the network.

import { createGame, updateGame, applyShotPreset, debugHooks } from './game.js';
import { VIEW_WIDTH, VIEW_HEIGHT } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// Keep the canvas at its 1280x720 design size; CSS scales it to the window.
canvas.width = VIEW_WIDTH;
canvas.height = VIEW_HEIGHT;

const params = new URLSearchParams(window.location.search);
const seed = params.get('seed') || '1';
const shot = params.get('shot') || '';

const state = createGame(canvas, seed);
state.ctx = ctx;
state.canvasRef = canvas;

if (shot === 'start' || shot === 'play' || shot === 'end') {
  applyShotPreset(state, shot);
}

// Debug hooks for screenshots and playtests: read-only snapshots of state.
const hooks = debugHooks(state);
window.__gameState = hooks.phase;
window.__shipFuel = hooks.fuel;
window.__shipOre = hooks.ore;
window.__gameScore = hooks.score;
window.__surveyedCount = hooks.surveyed;
window.__logCount = hooks.logCount;
window.__shipSpeed = hooks.shipSpeed;
window.__shipX = hooks.shipX;
window.__shipY = hooks.shipY;
window.__shipAngle = hooks.shipAngle;
window.__courseTarget = hooks.courseTarget;
window.__nearestPlanetScreen = hooks.nearestPlanetScreen;
window.__setFuel = hooks.setFuel;
window.__gameReady = false;

let lastTime = performance.now();
let readyMarked = false;

function frame(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;
  updateGame(state, dt);
  if (!readyMarked) {
    readyMarked = true;
    window.__gameReady = true;
  }
  requestAnimationFrame(frame);
}

// One frame up front so the first paint is real, then the loop takes over.
updateGame(state, 1 / 60);
window.__gameReady = true;
requestAnimationFrame(frame);
