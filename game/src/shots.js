// Screenshot scenes behind ?shot=start|play|wave|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (keep clear of what is coming, chase the nearest ember,
// fire at the nearest creature), so the frame is what a real game looks like
// and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 24;
const WAVE_SECONDS = 75;
const END_LIMIT_SECONDS = 600;
const SAMPLE = 1 / 30;

/** Where the pilot wants to be: the nearest ember, else the centre. */
function wantedPoint(state) {
  let ember = null;
  let best = Infinity;
  for (const em of state.embers) {
    const d = Math.hypot(em.x - state.player.x, em.y - state.player.y);
    if (d < best) {
      best = d;
      ember = em;
    }
  }
  if (ember) return { x: ember.x, y: ember.y };
  return { x: FIELD.width / 2, y: FIELD.height / 2 };
}

/** Seconds until the player, drifting in `direction`, is hit; Infinity if safe. */
function timeToHit(state, dx, dy, horizon) {
  const p = state.player;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - p.radius, Math.max(p.radius, p.x + dx * 260 * t));
    const y = Math.min(FIELD.height - p.radius, Math.max(p.radius + 44, p.y + dy * 260 * t));
    for (const e of state.enemies) {
      const ex = e.x + (e.vx || 0) * t;
      const ey = e.y + (e.vy || 0) * t;
      if (Math.hypot(ex - x, ey - y) < e.radius + p.radius + 6) return t;
    }
    for (const o of state.orbs) {
      const ox = o.x + o.vx * t;
      const oy = o.y + o.vy * t;
      if (Math.hypot(ox - x, oy - y) < o.radius + p.radius + 4) return t;
    }
  }
  return Infinity;
}

const MOVES = [
  [0, 0], [1, 0], [-1, 0], [0, 1], [0, -1],
  [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7],
];

/** Pick a move: the safest direction that still heads for the wanted point. */
function autopilot(state, horizon) {
  const target = wantedPoint(state);
  let bestMove = MOVES[0];
  let bestScore = -Infinity;
  for (const [dx, dy] of MOVES) {
    const safe = timeToHit(state, dx, dy, horizon);
    if (safe === Infinity) {
      const nx = state.player.x + dx * 60;
      const ny = state.player.y + dy * 60;
      const toward = -Math.hypot(target.x - nx, target.y - ny);
      const score = 1000 + toward;
      if (score > bestScore) {
        bestScore = score;
        bestMove = [dx, dy];
      }
    } else if (safe > bestScore && bestScore < 1000) {
      bestScore = safe;
      bestMove = [dx, dy];
    }
  }
  return bestMove;
}

function aimAtNearest(state) {
  let enemy = null;
  let best = Infinity;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - state.player.x, e.y - state.player.y);
    if (d < best) {
      best = d;
      enemy = e;
    }
  }
  if (!enemy) return { x: FIELD.width / 2, y: 120 };
  return { x: enemy.x, y: enemy.y };
}

/** Step forward in small slices until at least `count` creatures are on the
 * field (or `seconds` pass): a screenshot wants a busy field, not the lull
 * between waves. The pilot holds fire while the field fills, then fires one
 * short burst so bolts are in flight in the final frame; a wave banner, if
 * one is up, is waited out the same way. */
function topUp(world, count, seconds, horizon) {
  for (let i = 0; i < seconds / SAMPLE; i += 1) {
    const state = world.state;
    if (state.over) break;
    if (state.enemies.length >= count && state.bannerTimer <= 0) break;
    const [mx, my] = autopilot(state, horizon);
    const aim = aimAtNearest(state);
    const events = world.step(SAMPLE, { mx, my, aimX: aim.x, aimY: aim.y, firing: false });
    if (events & EVENT_OVER) break;
  }
  for (let i = 0; i < 0.6 / STEP; i += 1) {
    const state = world.state;
    const [mx, my] = autopilot(state, horizon);
    const aim = aimAtNearest(state);
    const events = world.step(STEP, { mx, my, aimX: aim.x, aimY: aim.y, firing: true });
    if (events & EVENT_OVER) break;
  }
}
function playForward(world, seconds, horizon) {
  for (let i = 0; i < seconds / STEP; i += 1) {
    const state = world.state;
    const [mx, my] = autopilot(state, horizon);
    const aim = aimAtNearest(state);
    const events = world.step(STEP, { mx, my, aimX: aim.x, aimY: aim.y, firing: true });
    if (events & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene (start, play, wave or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'wave' && name !== 'end') {
    playForward(world, START_SECONDS, 0.7);
    // The demo behind the title keeps its creatures and embers, but the
    // score it ran up is not the player's: show a clean 000000.
    world.state.score = 0;
    world.state.comboChain = 0;
    world.state.comboTimer = 0;
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    playForward(world, PLAY_SECONDS, 0.7);
    topUp(world, 5, 12, 0.7);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'wave') {
    playForward(world, WAVE_SECONDS, 0.9);
    topUp(world, 6, 12, 0.9);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // end: a careless pilot with a short horizon, caught out as waves speed up.
  playForward(world, END_LIMIT_SECONDS, 0.22);
  const over = world.state.over;
  // The previous best the game-over screen compares against: a real run's
  // best would sit below this run's final score.
  const best = over ? Math.floor(world.state.score * 0.55) : world.state.score;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best };
}
