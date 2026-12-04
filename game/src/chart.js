// chart.js — the star chart: home base, planets, fuel tankers, asteroid
// fields and the hidden anomaly. Everything is placed from the seeded rng,
// so a seed always draws the same map.

import { pickInt, pickOne, shuffleList } from './seed.js';

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1800;
export const PLANET_COUNT = 9;

/** What each planet kind looks like and what a survey finds there. */
export const PLANET_KINDS = {
  garden: { label: 'Garden world', base: '#3fae6a', deep: '#1d5c36', glow: '#7fe0a4', blurb: 'Breathable air, open water, and soil that smells of rain.' },
  ice: { label: 'Ice world', base: '#bfe3f2', deep: '#5d8fb0', glow: '#dff4ff', blurb: 'Glaciers over a black ocean. Something glints under the floes.' },
  lava: { label: 'Lava world', base: '#e06428', deep: '#7a1e08', glow: '#ffb347', blurb: 'Rivers of melt rock. The survey drone comes back scorched.' },
  gas: { label: 'Gas giant', base: '#d9a05b', deep: '#8a5a28', glow: '#f2d09a', blurb: 'Banded clouds a thousand kilometres deep. Ore rides the storms.' },
  desert: { label: 'Desert world', base: '#d8b06a', deep: '#8a6a33', glow: '#f2d9a0', blurb: 'Dune seas and a ruined causeway nobody admits building.' },
  ocean: { label: 'Ocean world', base: '#2f7fc9', deep: '#123a6b', glow: '#7fc4f2', blurb: 'One ocean, no shore. The sonar keeps finding structures.' },
  relic: { label: 'Relic world', base: '#9a7fd0', deep: '#4a2f7a', glow: '#cdb4f2', blurb: 'A dead machine the size of a city, humming one note.' },
  barren: { label: 'Barren rock', base: '#9a938a', deep: '#57504a', glow: '#cfc8bd', blurb: 'Cratered, airless, honest. The ore here is easy to lift.' },
  crystal: { label: 'Crystal world', base: '#6fd6d0', deep: '#2a7a78', glow: '#a8f2ee', blurb: 'Spires that sing when the wind crosses them. Worth a fortune.' },
};

const PLANET_NAMES = ['Auralis', 'Brindle', 'Cindral', 'Duskmoor', 'Emberline', 'Farrow', 'Glint', 'Halcyon', 'Ivoire'];
const KIND_ORDER = ['garden', 'ice', 'lava', 'gas', 'desert', 'ocean', 'relic', 'barren', 'crystal'];
const HAZARDS = [null, null, null, 'storm', 'radiation', 'storm'];

/** Distance between two points. */
export function distanceBetween(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Build one chart from a rng stream. */
export function buildChart(rng) {
  const kinds = shuffleList(rng, KIND_ORDER);
  const planets = [];
  const placed = [{ x: 240, y: 900, r: 90 }]; // home base keeps its clearing

  for (let i = 0; i < PLANET_COUNT; i++) {
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = 420 + rng() * (WORLD_WIDTH - 840);
      y = 180 + rng() * (WORLD_HEIGHT - 360);
      tries++;
    } while (
      tries < 400 &&
      placed.some((p) => distanceBetween(x, y, p.x, p.y) < p.r + 260)
    );
    const kind = kinds[i];
    const radius = kind === 'gas' ? pickInt(rng, 46, 56) : pickInt(rng, 26, 40);
    const hazard = pickOne(rng, HAZARDS);
    planets.push({
      id: i,
      name: PLANET_NAMES[i],
      kind,
      x,
      y,
      radius,
      ore: pickInt(rng, 12, 58),
      hazard,
      scanned: false,
      surveyed: false,
      surveyProgress: 0,
    });
    placed.push({ x, y, r: radius });
  }

  // Two derelict tankers, parked far apart, each good for one refuel.
  const tankers = [];
  for (let i = 0; i < 2; i++) {
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = 500 + rng() * (WORLD_WIDTH - 1000);
      y = 220 + rng() * (WORLD_HEIGHT - 440);
      tries++;
    } while (tries < 200 && placed.some((p) => distanceBetween(x, y, p.x, p.y) < 220));
    tankers.push({ id: i, name: i === 0 ? 'Tanker Marrow' : 'Tanker Lantern', x, y, used: false });
    placed.push({ x, y, r: 60 });
  }

  // Drifting asteroid fields the pilot has to thread through.
  const fields = [];
  for (let i = 0; i < 2; i++) {
    const cx = 700 + rng() * (WORLD_WIDTH - 1400);
    const cy = 300 + rng() * (WORLD_HEIGHT - 600);
    const rocks = [];
    for (let j = 0; j < 14; j++) {
      rocks.push({
        x: cx + (rng() - 0.5) * 420,
        y: cy + (rng() - 0.5) * 300,
        r: pickInt(rng, 5, 13),
        vx: (rng() - 0.5) * 14,
        vy: (rng() - 0.5) * 14,
        spin: (rng() - 0.5) * 1.2,
        angle: rng() * Math.PI * 2,
      });
    }
    fields.push({ cx, cy, rocks });
  }

  // The anomaly stays hidden until the relic world is surveyed, and it
  // keeps its distance from every planet so it is always reachable.
  let anomalyX = 0;
  let anomalyY = 0;
  let anomalyTries = 0;
  do {
    anomalyX = 300 + rng() * (WORLD_WIDTH - 600);
    anomalyY = 240 + rng() * (WORLD_HEIGHT - 480);
    anomalyTries++;
  } while (
    anomalyTries < 200 &&
    planets.some((p) => distanceBetween(anomalyX, anomalyY, p.x, p.y) < p.radius + 180)
  );
  const anomaly = {
    name: 'The Hollow Ark',
    x: anomalyX,
    y: anomalyY,
    radius: 34,
    revealed: false,
    surveyed: false,
  };

  return {
    home: { x: 240, y: 900, radius: 46, name: 'Beacon Station' },
    planets,
    tankers,
    fields,
    anomaly,
    stars: buildStarfield(rng),
    nebulae: buildNebulae(rng),
  };
}

/** 240 background stars, fixed by the seed. */
function buildStarfield(rng) {
  const stars = [];
  for (let i = 0; i < 240; i++) {
    stars.push({
      x: rng() * WORLD_WIDTH,
      y: rng() * WORLD_HEIGHT,
      r: 0.6 + rng() * 1.7,
      twinkle: rng() * Math.PI * 2,
      warm: rng() < 0.25,
    });
  }
  return stars;
}

/** Five soft nebula clouds, fixed by the seed. */
function buildNebulae(rng) {
  const palette = ['#1d2f66', '#3d1d5e', '#0e4a4a', '#5e1d2f', '#243a6e'];
  const clouds = [];
  for (let i = 0; i < 5; i++) {
    clouds.push({
      x: rng() * WORLD_WIDTH,
      y: rng() * WORLD_HEIGHT,
      r: 320 + rng() * 260,
      color: palette[i % palette.length],
    });
  }
  return clouds;
}

/** The nearest unscanned-or-unsurveyed planet to a point, within range, or null. */
export function nearestPlanet(chart, x, y, maxDistance) {
  let best = null;
  let bestDistance = maxDistance;
  for (const planet of chart.planets) {
    const d = distanceBetween(x, y, planet.x, planet.y) - planet.radius;
    if (d < bestDistance) {
      bestDistance = d;
      best = planet;
    }
  }
  return best;
}
