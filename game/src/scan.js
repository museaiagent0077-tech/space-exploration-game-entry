// scan.js — scanning, surveying, refuelling and the survey log. These are
// the verbs that turn a flight into an exploration: a scan answers what a
// planet is, a survey banks its ore and writes the log.

import { addFuel } from './ship.js';
import { PLANET_KINDS, distanceBetween } from './chart.js';

export const SCAN_RANGE = 230; // edge-to-edge distance that allows a scan
export const SCAN_FUEL_COST = 2;
export const SURVEY_FUEL_COST = 4;
export const SURVEY_SECONDS = 2.2;
export const SURVEY_SCORE = 40;
export const ANOMALY_SCORE = 250;
export const REFUEL_RATE = 9; // fuel per second while docked at home
export const TANKER_FUEL = 40;

/** Append a line to the survey log, newest first, capped at 40 entries. */
export function addLog(state, text, kind = 'info') {
  state.log.unshift({ sol: state.sol, text, kind });
  if (state.log.length > 40) state.log.length = 40;
}

/** Score from ore, surveys and the anomaly. */
export function computeScore(state) {
  return state.ore * 2 + state.surveyedCount * SURVEY_SCORE + (state.anomalySurveyed ? ANOMALY_SCORE : 0);
}

/** The closest planet the ship can scan right now, or null. */
export function scannablePlanet(state) {
  for (const planet of state.chart.planets) {
    if (planet.scanned) continue;
    if (distanceBetween(state.ship.x, state.ship.y, planet.x, planet.y) - planet.radius <= SCAN_RANGE) {
      return planet;
    }
  }
  return null;
}

/** The closest planet the ship can survey right now, or null. */
export function surveyablePlanet(state) {
  for (const planet of state.chart.planets) {
    if (planet.surveyed) continue;
    if (distanceBetween(state.ship.x, state.ship.y, planet.x, planet.y) - planet.radius <= planet.radius + 30) {
      return planet;
    }
  }
  return null;
}

/** Scan a planet: reveal its kind, ore and hazard, for a little fuel. */
export function scanPlanet(state, planet) {
  if (planet.scanned || state.ship.fuel < SCAN_FUEL_COST) return false;
  planet.scanned = true;
  state.ship.fuel -= SCAN_FUEL_COST;
  state.scans += 1;
  state.scanPulse = { x: planet.x, y: planet.y, age: 0 };
  const kind = PLANET_KINDS[planet.kind];
  const hazardText = planet.hazard === 'storm'
    ? ' Storms will slow the survey.'
    : planet.hazard === 'radiation'
      ? ' Radiation raises the survey fuel cost.'
      : '';
  addLog(state, `Scan: ${planet.name} — ${kind.label}, ${planet.ore} ore.${hazardText}`, 'scan');
  return true;
}

/** Finish a survey: bank the ore, write the log, and maybe reveal the Ark. */
export function finishSurvey(state, planet) {
  planet.surveyed = true;
  planet.surveyProgress = 0;
  state.surveyedCount += 1;
  state.ore += planet.ore;
  state.score = computeScore(state);
  addLog(state, `Surveyed ${planet.name}: ${PLANET_KINDS[planet.kind].blurb} +${planet.ore} ore.`, 'survey');
  if (planet.kind === 'relic' && !state.chart.anomaly.revealed) {
    state.chart.anomaly.revealed = true;
    addLog(state, `The relic hums a coordinate — an anomaly, ${state.chart.anomaly.name}, now shows on the chart.`, 'discovery');
  }
  if (state.surveyedCount >= state.chart.planets.length) {
    state.phase = 'complete';
    state.score = computeScore(state);
    addLog(state, `Chart complete. Final score ${state.score} — the survey is filed.`, 'discovery');
  }
}

/** Step an in-progress survey channel; returns true when it completes. */
export function stepSurvey(state, planet, dt) {
  const hazardSlow = planet.hazard === 'storm' ? 1.6 : 1;
  planet.surveyProgress += dt / (SURVEY_SECONDS * hazardSlow);
  if (planet.surveyProgress >= 1) {
    const extraCost = planet.hazard === 'radiation' ? 4 : 0;
    state.ship.fuel = Math.max(0, state.ship.fuel - (SURVEY_FUEL_COST + extraCost));
    finishSurvey(state, planet);
    return true;
  }
  return false;
}

/** Survey the hidden anomaly when the ship reaches it. */
export function surveyAnomaly(state) {
  const anomaly = state.chart.anomaly;
  if (!anomaly.revealed || anomaly.surveyed) return false;
  if (distanceBetween(state.ship.x, state.ship.y, anomaly.x, anomaly.y) > anomaly.radius + 60) return false;
  anomaly.surveyed = true;
  state.anomalySurveyed = true;
  state.score = computeScore(state);
  addLog(state, `${anomaly.name} surveyed: a pre-collapse archive, intact. +${ANOMALY_SCORE} score.`, 'discovery');
  return true;
}

/** Docking: refuel at home, or drain a tanker once. Call every frame. */
export function handleDocking(state, dt) {
  const ship = state.ship;
  const home = state.chart.home;
  if (distanceBetween(ship.x, ship.y, home.x, home.y) <= home.radius + 40) {
    const gained = addFuel(ship, REFUEL_RATE * dt);
    if (gained > 0 && ship.fuel >= 100) {
      // Tank full; say so once per docking, not once per frame.
      if (!state.homeFullNoted) {
        state.homeFullNoted = true;
        addLog(state, 'Tank full at Beacon Station.', 'info');
      }
    }
    if (ship.fuel < 100) state.homeFullNoted = false;
  }
  for (const tanker of state.chart.tankers) {
    if (tanker.used) continue;
    if (distanceBetween(ship.x, ship.y, tanker.x, tanker.y) <= 70) {
      tanker.used = true;
      const gained = addFuel(ship, TANKER_FUEL);
      addLog(state, `${tanker.name} tapped: +${Math.round(gained)} fuel. Its tanks are dry now.`, 'info');
    }
  }
}

/** Asteroid bumps: a glancing hit costs a little fuel and a log line. */
export function handleAsteroids(state, dt) {
  const ship = state.ship;
  state.asteroidCooldown = Math.max(0, (state.asteroidCooldown || 0) - dt);
  for (const field of state.chart.fields) {
    for (const rock of field.rocks) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (distanceBetween(ship.x, ship.y, rock.x, rock.y) < rock.r + 12) {
        // Shove the ship away from the rock and slow it down.
        const dx = ship.x - rock.x;
        const dy = ship.y - rock.y;
        const d = Math.max(1, Math.hypot(dx, dy));
        ship.vx = (dx / d) * 120;
        ship.vy = (dy / d) * 120;
        if (state.asteroidCooldown <= 0) {
          state.asteroidCooldown = 1.5;
          ship.fuel = Math.max(0, ship.fuel - 1);
          addLog(state, 'Asteroid strike — hull holds, 1 fuel lost to the tumble.', 'warning');
        }
      }
    }
  }
}
