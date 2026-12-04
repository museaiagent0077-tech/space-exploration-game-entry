// ship.js — the survey skiff: Newtonian thrust, turning, drift and fuel.
// Fuel is the game's clock: every burn is a decision about where to go next.

export const SHIP_THRUST = 175; // px per second squared
export const SHIP_TURN = 3.4; // radians per second
export const SHIP_MAX_SPEED = 340;
export const SHIP_DRAG = 0.12; // gentle velocity decay per second
export const FUEL_BURN_PER_SECOND = 3.0;
export const FUEL_BRAKE_PER_SECOND = 1.0;
export const FUEL_START = 100;
export const FUEL_MAX = 100;

/** A fresh ship, docked at Beacon Station and pointed at open space. */
export function createShip(homeX, homeY) {
  return {
    x: homeX + 70,
    y: homeY,
    vx: 0,
    vy: 0,
    angle: 0,
    fuel: FUEL_START,
    thrusting: false,
    turning: 0,
  };
}

/**
 * Step the ship one frame. `controls` carries thrust (0..1), turn (-1..1)
 * and brake. Returns the fuel burned this step.
 */
export function updateShip(ship, controls, dt) {
  let burned = 0;
  ship.turning = controls.turn;
  ship.angle += controls.turn * SHIP_TURN * dt;
  ship.thrusting = controls.thrust > 0 && ship.fuel > 0;
  if (ship.thrusting) {
    const power = SHIP_THRUST * controls.thrust;
    ship.vx += Math.cos(ship.angle) * power * dt;
    ship.vy += Math.sin(ship.angle) * power * dt;
    burned = FUEL_BURN_PER_SECOND * controls.thrust * dt;
    ship.fuel = Math.max(0, ship.fuel - burned);
  }
  // Braking fires retro thrusters: strong drag for a little fuel.
  if (controls.brake && ship.fuel > 0) {
    const brakeFactor = Math.max(0, 1 - 2.2 * dt);
    ship.vx *= brakeFactor;
    ship.vy *= brakeFactor;
    burned += FUEL_BRAKE_PER_SECOND * dt;
    ship.fuel = Math.max(0, ship.fuel - FUEL_BRAKE_PER_SECOND * dt);
  }
  // Drag keeps the skiff from sliding forever; speed is capped, not clamped.
  const dragFactor = Math.max(0, 1 - SHIP_DRAG * dt);
  ship.vx *= dragFactor;
  ship.vy *= dragFactor;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP_MAX_SPEED) {
    ship.vx = (ship.vx / speed) * SHIP_MAX_SPEED;
    ship.vy = (ship.vy / speed) * SHIP_MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  return burned;
}

/** Keep the ship inside the chart; bouncing off the edge costs nothing. */
export function clampShipToChart(ship, width, height) {
  const margin = 24;
  if (ship.x < margin) {
    ship.x = margin;
    ship.vx = Math.abs(ship.vx) * 0.5;
  }
  if (ship.x > width - margin) {
    ship.x = width - margin;
    ship.vx = -Math.abs(ship.vx) * 0.5;
  }
  if (ship.y < margin) {
    ship.y = margin;
    ship.vy = Math.abs(ship.vy) * 0.5;
  }
  if (ship.y > height - margin) {
    ship.y = height - margin;
    ship.vy = -Math.abs(ship.vy) * 0.5;
  }
}

/** Current speed, for the HUD and the autopilot's braking. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/** Add fuel, never above the tank's cap. Returns how much actually went in. */
export function addFuel(ship, amount) {
  const before = ship.fuel;
  ship.fuel = Math.min(FUEL_MAX, ship.fuel + amount);
  return ship.fuel - before;
}
