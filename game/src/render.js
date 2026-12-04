// render.js — everything the player sees: the star chart, the skiff, the
// HUD (fuel, ore, score, surveyed count), the survey log, and the screens.
// All art is drawn on canvas; nothing is loaded from the network.

import { PLANET_KINDS, WORLD_WIDTH, WORLD_HEIGHT } from './chart.js';
import { shipSpeed } from './ship.js';
import { SURVEY_SCORE, ANOMALY_SCORE, scannablePlanet, surveyablePlanet } from './scan.js';

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;

const PANEL = 'rgba(8, 14, 28, 0.85)';
const PANEL_EDGE = '#2a4a6b';
const INK = '#dfe9f5';
const DIM = '#8fa8c4';
const ACCENT = '#ffd166';
const GOOD = '#7fe0a4';
const WARN = '#ff8a5c';

/** Round-rectangle path helper (works in every desktop Chrome). */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Camera: centre on the ship, clamped inside the chart. */
export function cameraFor(state) {
  const cx = state.ship.x - VIEW_WIDTH / 2;
  const cy = state.ship.y - VIEW_HEIGHT / 2;
  return {
    x: Math.max(0, Math.min(WORLD_WIDTH - VIEW_WIDTH, cx)),
    y: Math.max(0, Math.min(WORLD_HEIGHT - VIEW_HEIGHT, cy)),
  };
}

/** Draw the whole scene: space, chart, ship, particles, then the HUD. */
export function drawFrame(ctx, state) {
  const camera = state.camera;
  ctx.fillStyle = '#05070f';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);

  drawNebulae(ctx, state, camera);
  drawStars(ctx, state, camera);
  drawAsteroidFields(ctx, state, camera);
  drawTankers(ctx, state, camera);
  drawHomeBase(ctx, state, camera);
  drawAnomaly(ctx, state, camera);
  drawPlanets(ctx, state, camera);
  drawRouteLine(ctx, state, camera);
  drawParticles(ctx, state, camera);
  drawScanPulse(ctx, state, camera);
  drawShip(ctx, state, camera);

  drawHud(ctx, state);
  drawLogPanel(ctx, state);
  drawActionButtons(ctx, state);
  drawHintBar(ctx, state);
  if (state.phase === 'title') drawTitleScreen(ctx, state);
  if (state.phase === 'complete') drawEndScreen(ctx, state, true);
  if (state.phase === 'failed') drawEndScreen(ctx, state, false);
}

// ------------------------------------------------------------ the chart

function drawNebulae(ctx, state, camera) {
  for (const cloud of state.chart.nebulae) {
    const sx = cloud.x - camera.x;
    const sy = cloud.y - camera.y;
    if (sx < -cloud.r || sx > VIEW_WIDTH + cloud.r || sy < -cloud.r || sy > VIEW_HEIGHT + cloud.r) continue;
    const gradient = ctx.createRadialGradient(sx, sy, 0, sx, sy, cloud.r);
    gradient.addColorStop(0, cloud.color);
    gradient.addColorStop(1, 'rgba(5, 7, 15, 0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = gradient;
    ctx.fillRect(sx - cloud.r, sy - cloud.r, cloud.r * 2, cloud.r * 2);
  }
  ctx.globalAlpha = 1;
}

function drawStars(ctx, state, camera) {
  const time = state.elapsed;
  for (const star of state.chart.stars) {
    const sx = star.x - camera.x;
    const sy = star.y - camera.y;
    if (sx < 0 || sx > VIEW_WIDTH || sy < 0 || sy > VIEW_HEIGHT) continue;
    const twinkle = 0.55 + 0.45 * Math.sin(time * 1.4 + star.twinkle);
    ctx.globalAlpha = twinkle;
    ctx.fillStyle = star.warm ? '#ffe9c4' : '#dfe9f5';
    ctx.beginPath();
    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawAsteroidFields(ctx, state, camera) {
  ctx.fillStyle = '#8a8378';
  for (const field of state.chart.fields) {
    for (const rock of field.rocks) {
      const sx = rock.x - camera.x;
      const sy = rock.y - camera.y;
      if (sx < -20 || sx > VIEW_WIDTH + 20 || sy < -20 || sy > VIEW_HEIGHT + 20) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rock.angle);
      ctx.beginPath();
      ctx.moveTo(-rock.r, -rock.r * 0.4);
      ctx.lineTo(-rock.r * 0.3, -rock.r);
      ctx.lineTo(rock.r, -rock.r * 0.5);
      ctx.lineTo(rock.r * 0.7, rock.r * 0.7);
      ctx.lineTo(-rock.r * 0.6, rock.r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawTankers(ctx, state, camera) {
  for (const tanker of state.chart.tankers) {
    const sx = tanker.x - camera.x;
    const sy = tanker.y - camera.y;
    if (sx < -60 || sx > VIEW_WIDTH + 60 || sy < -60 || sy > VIEW_HEIGHT + 60) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(0.5);
    ctx.fillStyle = tanker.used ? '#4a5568' : '#c98a2e';
    roundRect(ctx, -26, -9, 52, 18, 6);
    ctx.fill();
    ctx.fillStyle = tanker.used ? '#334155' : '#e8b45a';
    ctx.beginPath();
    ctx.arc(16, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = tanker.used ? DIM : ACCENT;
    ctx.font = '12px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(tanker.used ? `${tanker.name} — dry` : `${tanker.name} — fuel`, sx, sy + 34);
  }
}

function drawHomeBase(ctx, state, camera) {
  const home = state.chart.home;
  const sx = home.x - camera.x;
  const sy = home.y - camera.y;
  const pulse = 0.6 + 0.4 * Math.sin(state.elapsed * 2);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.strokeStyle = `rgba(127, 224, 164, ${0.5 + 0.4 * pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, home.radius + 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1d5c36';
  ctx.beginPath();
  ctx.arc(0, 0, home.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7fe0a4';
  ctx.beginPath();
  ctx.arc(0, 0, home.radius * 0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#dfe9f5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-home.radius - 14, 0);
  ctx.lineTo(-home.radius + 6, 0);
  ctx.moveTo(home.radius - 6, 0);
  ctx.lineTo(home.radius + 14, 0);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = GOOD;
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('BEACON STATION — refuel here', sx, sy + home.radius + 30);
}

function drawAnomaly(ctx, state, camera) {
  const anomaly = state.chart.anomaly;
  if (!anomaly.revealed) return;
  const sx = anomaly.x - camera.x;
  const sy = anomaly.y - camera.y;
  if (sx < -80 || sx > VIEW_WIDTH + 80 || sy < -80 || sy > VIEW_HEIGHT + 80) return;
  const pulse = 0.5 + 0.5 * Math.sin(state.elapsed * 3);
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, anomaly.radius + 26);
  glow.addColorStop(0, `rgba(205, 180, 242, ${0.55 + 0.3 * pulse})`);
  glow.addColorStop(1, 'rgba(205, 180, 242, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, anomaly.radius + 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#cdb4f2';
  ctx.lineWidth = 2;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(state.elapsed * 0.4);
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.moveTo(anomaly.radius, 0);
    ctx.lineTo(anomaly.radius + 14, 0);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#cdb4f2';
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(anomaly.surveyed ? 'THE HOLLOW ARK — surveyed' : 'THE HOLLOW ARK — anomaly', sx, sy + anomaly.radius + 28);
}

function drawPlanets(ctx, state, camera) {
  for (const planet of state.chart.planets) {
    const sx = planet.x - camera.x;
    const sy = planet.y - camera.y;
    if (sx < -120 || sx > VIEW_WIDTH + 120 || sy < -120 || sy > VIEW_HEIGHT + 120) continue;
    const kind = PLANET_KINDS[planet.kind];
    const glow = ctx.createRadialGradient(sx, sy, planet.radius * 0.4, sx, sy, planet.radius * 1.9);
    glow.addColorStop(0, kind.glow + '55');
    glow.addColorStop(1, kind.glow + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius * 1.9, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createRadialGradient(
      sx - planet.radius * 0.35, sy - planet.radius * 0.35, planet.radius * 0.1,
      sx, sy, planet.radius,
    );
    body.addColorStop(0, kind.base);
    body.addColorStop(1, kind.deep);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, planet.radius, 0, Math.PI * 2);
    ctx.fill();

    // Surface marks, placed by planet id so they never wander.
    ctx.fillStyle = kind.deep;
    const marks = 3 + (planet.id % 3);
    for (let i = 0; i < marks; i++) {
      const angle = planet.id * 1.7 + i * 2.1;
      const mx = sx + Math.cos(angle) * planet.radius * 0.45;
      const my = sy + Math.sin(angle) * planet.radius * 0.4;
      ctx.beginPath();
      ctx.arc(mx, my, planet.radius * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    if (planet.kind === 'gas') {
      ctx.strokeStyle = 'rgba(242, 208, 154, 0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(sx, sy, planet.radius * 1.45, planet.radius * 0.32, -0.25, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (planet.kind === 'ice' || planet.kind === 'crystal') {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, planet.radius * 0.55, 0.6, 2.4);
      ctx.stroke();
    }

    // Surveyed planets wear a ring of green; the course target gets a marker.
    if (planet.surveyed) {
      ctx.strokeStyle = GOOD;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, planet.radius + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (state.courseTarget === planet) {
      ctx.strokeStyle = ACCENT;
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, planet.radius + 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Labels: name always; kind and ore once scanned.
    ctx.textAlign = 'center';
    ctx.fillStyle = INK;
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.fillText(planet.name.toUpperCase(), sx, sy - planet.radius - 22);
    ctx.font = '12px "Courier New", monospace';
    if (planet.surveyed) {
      ctx.fillStyle = GOOD;
      ctx.fillText(`✓ surveyed · +${planet.ore} ore`, sx, sy - planet.radius - 8);
    } else if (planet.scanned) {
      ctx.fillStyle = DIM;
      ctx.fillText(`${kind.label} · ${planet.ore} ore${planet.hazard ? ' · ' + planet.hazard : ''}`, sx, sy - planet.radius - 8);
    } else {
      ctx.fillStyle = DIM;
      ctx.fillText('unscanned world', sx, sy - planet.radius - 8);
    }

    // Survey channel progress ring.
    if (planet.surveyProgress > 0 && planet.surveyProgress < 1) {
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sx, sy, planet.radius + 20, -Math.PI / 2, -Math.PI / 2 + planet.surveyProgress * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = ACCENT;
      ctx.font = 'bold 12px "Courier New", monospace';
      ctx.fillText('SURVEYING…', sx, sy + planet.radius + 26);
    }
  }
}

function drawRouteLine(ctx, state, camera) {
  if (!state.courseTarget) return;
  const sx = state.ship.x - camera.x;
  const sy = state.ship.y - camera.y;
  const tx = state.courseTarget.x - camera.x;
  const ty = state.courseTarget.y - camera.y;
  ctx.strokeStyle = 'rgba(255, 209, 102, 0.85)';
  ctx.setLineDash([8, 7]);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawParticles(ctx, state, camera) {
  for (const p of state.particles) {
    const sx = p.x - camera.x;
    const sy = p.y - camera.y;
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(sx, sy, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawScanPulse(ctx, state, camera) {
  const pulse = state.scanPulse;
  if (!pulse) return;
  const age = pulse.age;
  if (age > 1.2) return;
  const sx = pulse.x - camera.x;
  const sy = pulse.y - camera.y;
  ctx.strokeStyle = `rgba(127, 196, 242, ${1 - age / 1.2})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, 20 + age * 320, 0, Math.PI * 2);
  ctx.stroke();
}

function drawShip(ctx, state, camera) {
  const ship = state.ship;
  const sx = ship.x - camera.x;
  const sy = ship.y - camera.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flicker = 12 + Math.random() * 8;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-12, 6);
    ctx.lineTo(-12 - flicker, 0);
    ctx.lineTo(-12, -6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#e8eef7';
  ctx.beginPath();
  ctx.moveTo(18, 0);
  ctx.lineTo(-12, -10);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2f7fc9';
  ctx.beginPath();
  ctx.arc(4, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Speed + fuel readout under the ship, small and out of the way.
  ctx.fillStyle = DIM;
  ctx.font = '11px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(shipSpeed(ship))} m/s`, sx, sy + 30);
}

// ------------------------------------------------------------ HUD

function drawHud(ctx, state) {
  const ship = state.ship;
  ctx.fillStyle = PANEL;
  roundRect(ctx, 12, 10, 940, 44, 8);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillStyle = INK;
  ctx.fillText('STARLIGHT SURVEY', 26, 28);
  ctx.fillStyle = DIM;
  ctx.font = '12px "Courier New", monospace';
  ctx.fillText(`SOL ${state.sol}`, 200, 28);

  // Fuel gauge.
  ctx.fillStyle = DIM;
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText('FUEL', 300, 28);
  const fuelLow = ship.fuel < 20;
  ctx.fillStyle = '#12283d';
  roundRect(ctx, 348, 17, 150, 14, 4);
  ctx.fill();
  ctx.fillStyle = fuelLow ? (Math.sin(state.elapsed * 6) > 0 ? '#ff5c5c' : '#c22') : '#ffb347';
  const fuelWidth = Math.max(0, (ship.fuel / 100) * 146);
  if (fuelWidth > 0) {
    roundRect(ctx, 350, 19, fuelWidth, 10, 3);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText(`${Math.ceil(ship.fuel)}`, 506, 28);

  ctx.fillStyle = DIM;
  ctx.fillText('ORE', 556, 28);
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText(`${state.ore}`, 592, 28);

  ctx.fillStyle = DIM;
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText('SCORE', 652, 28);
  ctx.fillStyle = INK;
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText(`${state.score}`, 706, 28);

  ctx.fillStyle = DIM;
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.fillText('SURVEYED', 782, 28);
  ctx.fillStyle = state.surveyedCount >= 9 ? GOOD : INK;
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText(`${state.surveyedCount}/9`, 856, 28);
}

function drawLogPanel(ctx, state) {
  const x = 972;
  const y = 64;
  const w = 296;
  const h = 430;
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('SURVEY LOG', x + 14, y + 22);
  ctx.fillStyle = DIM;
  ctx.font = '11px "Courier New", monospace';
  ctx.fillText(`${state.log.length} entries · newest first`, x + 14, y + 40);

  ctx.font = '12px "Courier New", monospace';
  let lineY = y + 62;
  const shown = state.log.slice(0, 12);
  for (const entry of shown) {
    ctx.fillStyle = entry.kind === 'discovery' ? ACCENT : entry.kind === 'warning' ? WARN : entry.kind === 'survey' ? GOOD : DIM;
    const wrapped = wrapLogLine(ctx, `SOL ${entry.sol} — ${entry.text}`, w - 28);
    for (const line of wrapped) {
      if (lineY > y + h - 12) break;
      ctx.fillText(line, x + 14, lineY);
      lineY += 15;
    }
    lineY += 4;
    if (lineY > y + h - 12) break;
  }
  if (state.log.length === 0) {
    ctx.fillStyle = DIM;
    ctx.fillText('No discoveries yet. Fly to a', x + 14, y + 62);
    ctx.fillText('planet and press E to scan.', x + 14, y + 77);
  }
}

/** Wrap a log line to the panel width, keeping words whole. */
function wrapLogLine(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current === '' ? word : `${current} ${word}`;
    if (ctx.measureText(test).width > maxWidth && current !== '') {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current !== '') lines.push(current);
  return lines;
}

/** SCAN / SURVEY buttons; their rects are stored on state for click handling. */
function drawActionButtons(ctx, state) {
  const buttons = [];
  const scanTarget = scannablePlanet(state);
  const surveyTarget = surveyablePlanet(state);
  let bx = 972;
  const by = 506;
  if (state.phase === 'playing') {
    if (scanTarget) {
      buttons.push({ id: 'scan', label: 'SCAN [E]', x: bx, y: by, w: 110, h: 34, enabled: state.ship.fuel >= 2 });
      bx += 120;
    }
    if (surveyTarget) {
      const busy = surveyTarget.surveyProgress > 0 && surveyTarget.surveyProgress < 1;
      buttons.push({ id: 'survey', label: busy ? 'SURVEYING…' : 'SURVEY [SPACE]', x: bx, y: by, w: 150, h: 34, enabled: true });
    }
  }
  for (const button of buttons) {
    ctx.fillStyle = button.enabled ? '#1d3a5c' : '#26313d';
    roundRect(ctx, button.x, button.y, button.w, button.h, 6);
    ctx.fill();
    ctx.strokeStyle = button.enabled ? ACCENT : DIM;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = button.enabled ? INK : DIM;
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(button.label, button.x + button.w / 2, button.y + 22);
  }
  state.uiButtons = buttons;
}

function drawHintBar(ctx, state) {
  if (state.phase !== 'playing') return;
  ctx.fillStyle = 'rgba(8, 14, 28, 0.7)';
  roundRect(ctx, 12, 676, 940, 32, 8);
  ctx.fill();
  ctx.fillStyle = DIM;
  ctx.font = '12px "Courier New", monospace';
  ctx.textAlign = 'left';
  const target = state.courseTarget ? `Course set: ${state.courseTarget.name}` : 'Click a planet to set a course';
  ctx.fillText(`W/↑ thrust · S/↓ brake · A/D turn · E scan · SPACE survey · ${target}`, 26, 696);
}

// ------------------------------------------------------------ screens

function drawTitleScreen(ctx, state) {
  ctx.fillStyle = 'rgba(3, 5, 10, 0.62)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.fillStyle = PANEL;
  roundRect(ctx, 290, 130, 700, 420, 12);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 46px "Courier New", monospace';
  ctx.fillText('STARLIGHT SURVEY', 640, 200);
  ctx.fillStyle = INK;
  ctx.font = '16px "Courier New", monospace';
  ctx.fillText('Pilot a survey skiff across a seeded star chart.', 640, 232);
  ctx.fillText('Scan nine worlds, bank their ore, mind your fuel.', 640, 256);

  ctx.fillStyle = DIM;
  ctx.font = '14px "Courier New", monospace';
  ctx.fillText('W / ↑ — thrust      S / ↓ — brake      A / D — turn      E — scan a world', 640, 306);
  ctx.fillText('SPACE — survey when close      Click a planet — set course', 640, 330);
  ctx.fillText('Dock at Beacon Station to refuel · tankers carry one top-up each', 640, 354);
  ctx.fillText('Survey the relic world and something answers from the dark.', 640, 378);

  ctx.fillStyle = GOOD;
  ctx.font = 'bold 18px "Courier New", monospace';
  const blink = Math.sin(state.elapsed * 2) > -0.7;
  if (blink) ctx.fillText('— PRESS ENTER OR CLICK TO LAUNCH —', 640, 442);
  ctx.fillStyle = DIM;
  ctx.font = '12px "Courier New", monospace';
  ctx.fillText('Survey all 9 worlds before the tank runs dry. Seed ' + state.seed, 640, 500);
}

function drawEndScreen(ctx, state, won) {
  ctx.fillStyle = 'rgba(3, 5, 10, 0.66)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.fillStyle = PANEL;
  roundRect(ctx, 340, 150, 600, 400, 12);
  ctx.fill();
  ctx.strokeStyle = won ? GOOD : WARN;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = won ? GOOD : WARN;
  ctx.font = 'bold 38px "Courier New", monospace';
  ctx.fillText(won ? 'CHART COMPLETE' : 'OUT OF FUEL', 640, 220);
  ctx.fillStyle = INK;
  ctx.font = '15px "Courier New", monospace';
  ctx.fillText(
    won ? 'Every world on the chart is surveyed. The survey is filed.' : 'The skiff drifts dark. The chart stays unfinished.',
    640, 252,
  );

  ctx.fillStyle = DIM;
  ctx.font = '14px "Courier New", monospace';
  ctx.fillText(`Ore banked: ${state.ore}  (×2 = ${state.ore * 2} score)`, 640, 300);
  ctx.fillText(`Worlds surveyed: ${state.surveyedCount}/9  (×${SURVEY_SCORE} = ${state.surveyedCount * SURVEY_SCORE} score)`, 640, 326);
  ctx.fillText(
    state.anomalySurveyed ? `The Hollow Ark: +${ANOMALY_SCORE} score` : 'The Hollow Ark: never found',
    640, 352,
  );
  ctx.fillStyle = ACCENT;
  ctx.font = 'bold 22px "Courier New", monospace';
  ctx.fillText(`FINAL SCORE  ${state.score}`, 640, 396);
  ctx.fillStyle = DIM;
  ctx.font = '13px "Courier New", monospace';
  ctx.fillText(`Scans ${state.scans} · ${state.sol} sols · fuel left ${Math.ceil(state.ship.fuel)}`, 640, 428);

  ctx.fillStyle = GOOD;
  ctx.font = 'bold 16px "Courier New", monospace';
  if (Math.sin(state.elapsed * 2) > -0.7) ctx.fillText('— PRESS R TO FLY AGAIN —', 640, 486);
}
