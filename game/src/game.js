// game.js — the game itself: phases, the update loop, autopilot, clicks,
// and the deterministic ?shot= presets the screenshots are taken from.

import { buildChart, nearestPlanet, distanceBetween, WORLD_WIDTH, WORLD_HEIGHT } from './chart.js';
import { createShip, updateShip, clampShipToChart, shipSpeed } from './ship.js';
import { createInput, keyDown, keyPressed, consumePresses, readFlightControls } from './input.js';
import {
  addLog, computeScore, scannablePlanet, surveyablePlanet,
  scanPlanet, stepSurvey, surveyAnomaly, handleDocking, handleAsteroids,
} from './scan.js';
import { drawFrame, cameraFor, VIEW_WIDTH, VIEW_HEIGHT } from './render.js';

/** A fresh run of the game for one seed. */
export function createGame(canvas, seed) {
  const chart = buildChart(makeSeededRng(seed));
  const state = {
    seed: String(seed),
    chart,
    ship: createShip(chart.home.x, chart.home.y),
    phase: 'title',
    elapsed: 0,
    sol: 1,
    ore: 0,
    score: 0,
    surveyedCount: 0,
    scans: 0,
    anomalySurveyed: false,
    log: [],
    particles: [],
    scanPulse: null,
    courseTarget: null,
    asteroidCooldown: 0,
    homeFullNoted: false,
    camera: { x: 0, y: 0 },
    uiButtons: [],
    input: createInput(canvas),
    titlePan: 0,
  };
  state.camera = cameraFor(state);
  addLog(state, 'Skiff Kestrel docked at Beacon Station. Chart loaded — 9 worlds, one tank of fuel.', 'info');
  addLog(state, 'Survey every world before the tank runs dry. Scans cost 2 fuel, surveys cost 4.', 'info');
  return state;
}

// The chart builder takes a rng stream; keep the import local so game.js
// stays the only place that knows how a seed becomes a chart.
import { makeRng } from './seed.js';
function makeSeededRng(seed) {
  return makeRng(seed);
}

/** Start flying: title -> playing. */
export function launchGame(state) {
  if (state.phase !== 'title') return;
  state.phase = 'playing';
  state.courseTarget = null;
  addLog(state, 'Launched. Engines warm, chart open — pick a world and go.', 'info');
}

/** Restart after a win or a loss. */
export function restartGame(state) {
  const seed = state.seed;
  const canvas = state.canvasRef;
  const fresh = createGame(canvas, seed);
  Object.assign(state, fresh);
  state.phase = 'playing';
  addLog(state, 'Fresh tank, fresh chart. The survey starts again.', 'info');
}

/** Steer toward the course target and brake as it gets close.
 * Velocity matching: the desired velocity points at the target and shrinks
 * with distance, so the skiff arrives slow and holds station near the
 * planet instead of blowing past it at full speed. */
function autopilotControls(state) {
  const target = state.courseTarget;
  if (!target) return null;
  const ship = state.ship;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const distance = Math.hypot(dx, dy);
  if (distance < target.radius + 46) {
    // Arrived: hold station by matching a near-zero velocity.
    const speed = shipSpeed(ship);
    if (speed < 25) {
      state.courseTarget = null;
      return { thrust: 0, turn: 0 };
    }
    const wantAngle = Math.atan2(-ship.vy, -ship.vx);
    let diff = wantAngle - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return { thrust: Math.abs(diff) < 0.5 ? 1 : 0, turn: Math.abs(diff) < 0.12 ? 0 : diff > 0 ? 1 : -1 };
  }
  const desiredSpeed = Math.min(220, 60 + distance * 0.45);
  const desiredVx = (dx / distance) * desiredSpeed - ship.vx;
  const desiredVy = (dy / distance) * desiredSpeed - ship.vy;
  const correction = Math.hypot(desiredVx, desiredVy);
  if (correction < 12) return { thrust: 0, turn: 0 };
  const wantAngle = Math.atan2(desiredVy, desiredVx);
  let diff = wantAngle - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = Math.abs(diff) < 0.12 ? 0 : diff > 0 ? 1 : -1;
  const thrust = Math.abs(diff) < 0.5 ? 1 : 0;
  return { thrust, turn };
}

/** Handle a mouse click: buttons first, then planets, then a course clear. */
function handleClick(state) {
  const input = state.input;
  const mx = input.clickX;
  const my = input.clickY;
  // HUD buttons live in screen space.
  for (const button of state.uiButtons) {
    if (mx >= button.x && mx <= button.x + button.w && my >= button.y && my <= button.y + button.h) {
      if (!button.enabled) return;
      if (button.id === 'scan') {
        const target = scannablePlanet(state);
        if (target) scanPlanet(state, target);
      } else if (button.id === 'survey') {
        const target = surveyablePlanet(state);
        if (target && target.surveyProgress === 0) target.surveyProgress = 0.0001;
      }
      return;
    }
  }
  // A click on a planet: scan it if close, otherwise set a course to it.
  const worldX = mx + state.camera.x;
  const worldY = my + state.camera.y;
  let clickedPlanet = null;
  for (const planet of state.chart.planets) {
    if (distanceBetween(worldX, worldY, planet.x, planet.y) <= planet.radius + 14) {
      clickedPlanet = planet;
      break;
    }
  }
  if (clickedPlanet) {
    const inScanRange = distanceBetween(state.ship.x, state.ship.y, clickedPlanet.x, clickedPlanet.y) - clickedPlanet.radius <= 230;
    if (inScanRange && !clickedPlanet.scanned) {
      scanPlanet(state, clickedPlanet);
    } else {
      state.courseTarget = clickedPlanet;
      addLog(state, `Course set: ${clickedPlanet.name}. Autopilot engaged.`, 'info');
    }
    return;
  }
  // A click on the anomaly works the same way.
  const anomaly = state.chart.anomaly;
  if (anomaly.revealed && distanceBetween(worldX, worldY, anomaly.x, anomaly.y) <= anomaly.radius + 16) {
    state.courseTarget = anomaly;
    addLog(state, 'Course set: The Hollow Ark. Autopilot engaged.', 'info');
    return;
  }
  // Anywhere else clears the course.
  state.courseTarget = null;
}

/** Spawn one engine-flame particle behind the skiff. */
function spawnTrailParticle(state) {
  const ship = state.ship;
  const backX = ship.x - Math.cos(ship.angle) * 14;
  const backY = ship.y - Math.sin(ship.angle) * 14;
  state.particles.push({
    x: backX,
    y: backY,
    vx: -ship.vx * 0.1 + (Math.random() - 0.5) * 20,
    vy: -ship.vy * 0.1 + (Math.random() - 0.5) * 20,
    age: 0,
    life: 0.5,
    color: Math.random() < 0.5 ? '#ffb347' : '#ff8a5c',
    size: 2 + Math.random() * 2,
  });
  if (state.particles.length > 120) state.particles.splice(0, state.particles.length - 120);
}

/** One frame of the game. `dt` is seconds, clamped so a slow tab cannot jump. */
export function updateGame(state, dt) {
  const clampedDt = Math.min(dt, 0.05);
  state.elapsed += clampedDt;
  state.sol = 1 + Math.floor(state.elapsed / 25);
  const input = state.input;

  if (state.phase === 'title') {
    // Slow pan across the chart behind the title card.
    state.titlePan += clampedDt * 14;
    state.camera.x = Math.max(0, Math.min(WORLD_WIDTH - VIEW_WIDTH, 120 + state.titlePan % 600));
    state.camera.y = Math.max(0, Math.min(WORLD_HEIGHT - VIEW_HEIGHT, 700));
    if (keyPressed(input, 'Enter', ' ') || input.clicked) launchGame(state);
    consumePresses(input);
    drawFrame(state.ctx, state);
    return;
  }

  if (state.phase === 'complete' || state.phase === 'failed') {
    if (keyPressed(input, 'r', 'R')) restartGame(state);
    consumePresses(input);
    drawFrame(state.ctx, state);
    return;
  }

  // --- playing ---
  if (input.clicked) handleClick(state);

  // Flight: manual keys win over the autopilot.
  const manual = readFlightControls(input);
  let controls = manual;
  if (manual.thrust === 0 && manual.turn === 0 && !manual.brake) {
    controls = autopilotControls(state) || { thrust: 0, turn: 0 };
  }
  updateShip(state.ship, controls, clampedDt);
  clampShipToChart(state.ship, WORLD_WIDTH, WORLD_HEIGHT);

  if (state.ship.thrusting) spawnTrailParticle(state);
  for (const p of state.particles) {
    p.age += clampedDt;
    p.x += p.vx * clampedDt;
    p.y += p.vy * clampedDt;
  }
  state.particles = state.particles.filter((p) => p.age < p.life);
  if (state.scanPulse) {
    state.scanPulse.age += clampedDt;
    if (state.scanPulse.age > 1.2) state.scanPulse = null;
  }

  // Scan key.
  if (keyPressed(input, 'e', 'E')) {
    const target = scannablePlanet(state);
    if (target) scanPlanet(state, target);
  }

  // Survey: hold SPACE near a planet (or click its SURVEY button).
  const surveyTarget = surveyablePlanet(state);
  if (surveyTarget) {
    if (keyDown(input, ' ') || surveyTarget.surveyProgress > 0) {
      if (surveyTarget.surveyProgress === 0) surveyTarget.surveyProgress = 0.0001;
      stepSurvey(state, surveyTarget, clampedDt);
    } else {
      surveyTarget.surveyProgress = 0;
    }
  }
  // The anomaly surveys on contact, no channel needed.
  surveyAnomaly(state);

  handleDocking(state, clampedDt);
  handleAsteroids(state, clampedDt);

  // Out of fuel with the chart unfinished: the mission ends.
  if (state.ship.fuel <= 0 && state.phase === 'playing') {
    state.ship.fuel = 0;
    state.phase = 'failed';
    state.score = computeScore(state);
    addLog(state, `Out of fuel, ${state.surveyedCount}/9 worlds surveyed. The skiff drifts home on inertia.`, 'warning');
  }

  state.camera = cameraFor(state);
  consumePresses(input);
  drawFrame(state.ctx, state);
}

// ------------------------------------------------------------ shot presets

/** Apply a deterministic screenshot preset: start, play or end. */
export function applyShotPreset(state, shot) {
  if (shot === 'start') {
    state.phase = 'title';
    state.camera.x = 0;
    state.camera.y = 620;
    return;
  }
  if (shot === 'play') {
    // Mid-flight: three worlds surveyed, two more scanned, fuel half spent,
    // the skiff burning toward a fourth world with a live log.
    state.phase = 'playing';
    const chart = state.chart;
    const [first, second, third, fourth, fifth] = chart.planets;
    for (const planet of [first, second, third]) {
      planet.scanned = true;
      planet.surveyed = true;
      state.surveyedCount += 1;
      state.ore += planet.ore;
    }
    for (const planet of [fourth, fifth]) planet.scanned = true;
    state.scans = 5;
    state.ship.fuel = 61;
    state.ship.x = (third.x + fourth.x) / 2;
    state.ship.y = (third.y + fourth.y) / 2;
    state.ship.vx = 120;
    state.ship.vy = 40;
    state.ship.angle = Math.atan2(fourth.y - state.ship.y, fourth.x - state.ship.x);
    state.ship.thrusting = true;
    state.courseTarget = fourth;
    state.score = computeScore(state);
    state.log = [];
    // Log lines are newest-first, so add them oldest first.
    addLog(state, 'Launched from Beacon Station. Nine worlds, one tank.', 'info');
    addLog(state, `Surveyed ${second.name}: ${second.ore} ore. Fuel at 61 — the route still works.`, 'survey');
    addLog(state, `Scan: ${fifth.name} — ${fifth.ore} ore ahead. Worth the burn.`, 'scan');
    addLog(state, `Surveyed ${third.name}: ${third.ore} ore banked. The chart is filling in.`, 'survey');
    state.camera = cameraFor(state);
    return;
  }
  if (shot === 'end') {
    // Survey complete: every world surveyed, the Ark found, score tallied.
    state.phase = 'complete';
    for (const planet of state.chart.planets) {
      planet.scanned = true;
      planet.surveyed = true;
    }
    state.chart.anomaly.revealed = true;
    state.chart.anomaly.surveyed = true;
    state.anomalySurveyed = true;
    state.surveyedCount = state.chart.planets.length;
    state.ore = state.chart.planets.reduce((sum, p) => sum + p.ore, 0);
    state.scans = state.chart.planets.length;
    state.ship.fuel = 18;
    state.ship.x = state.chart.home.x + 120;
    state.ship.y = state.chart.home.y - 40;
    state.score = computeScore(state);
    state.log = [];
    // Log lines are newest-first, so add them oldest first.
    addLog(state, 'Last world surveyed. Every beacon on the chart is lit.', 'survey');
    addLog(state, 'The Hollow Ark surveyed: a pre-collapse archive, intact.', 'discovery');
    addLog(state, 'Chart complete. Final score tallied — the survey is filed.', 'discovery');
    state.camera = cameraFor(state);
    return;
  }
}

// ------------------------------------------------------------ debug hooks

/** Read-only hooks the screenshot and playtest tools use. */
export function debugHooks(state) {
  return {
    phase: () => state.phase,
    fuel: () => state.ship.fuel,
    ore: () => state.ore,
    score: () => state.score,
    surveyed: () => state.surveyedCount,
    logCount: () => state.log.length,
    shipX: () => state.ship.x,
    shipY: () => state.ship.y,
    shipSpeed: () => shipSpeed(state.ship),
    shipAngle: () => state.ship.angle,
    courseTarget: () => (state.courseTarget ? state.courseTarget.name || 'anomaly' : null),
    /** Screen position of the nearest on-screen planet, for click tests. */
    nearestPlanetScreen: () => {
      let best = null;
      let bestDistance = Infinity;
      for (const planet of state.chart.planets) {
        const sx = planet.x - state.camera.x;
        const sy = planet.y - state.camera.y;
        if (sx < 30 || sx > VIEW_WIDTH - 30 || sy < 30 || sy > VIEW_HEIGHT - 30) continue;
        const d = distanceBetween(state.ship.x, state.ship.y, planet.x, planet.y);
        if (d < bestDistance) {
          bestDistance = d;
          best = { x: sx, y: sy, name: planet.name };
        }
      }
      if (best) return best;
      // No planet is on screen: fall back to the nearest one, wherever it is.
      let nearest = null;
      let nearestDistance = Infinity;
      for (const planet of state.chart.planets) {
        const d = distanceBetween(state.ship.x, state.ship.y, planet.x, planet.y);
        if (d < nearestDistance) {
          nearestDistance = d;
          nearest = planet;
        }
      }
      if (!nearest) return null;
      return { x: nearest.x - state.camera.x, y: nearest.y - state.camera.y, name: nearest.name };
    },
    /** Test-only fuel setter, so a playtest can reach game over quickly. */
    setFuel: (value) => {
      state.ship.fuel = Math.max(0, Math.min(100, value));
    },
  };
}
