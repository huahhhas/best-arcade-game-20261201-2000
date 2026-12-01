// The game world: the player ship, enemies, bolts, orbs and embers, waves,
// collisions and scoring. It knows nothing about the screen or the keyboard:
// step() takes plain input ({mx, my, aimX, aimY, firing}) and returns events
// the caller turns into sound and announcements.
import { EMBER, ENEMIES, ENEMY_NAMES, FIELD, LIVES, PLAYER, STEP, waveKinds, waveSize, spawnInterval } from './config.js';
import { createParticles } from './particles.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE_CLEAR = 4;
export const EVENT_EMBER = 8;
export const EVENT_POP = 16;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(random) {
  const particles = createParticles();
  let state = null;

  function freshState() {
    return {
      player: {
        x: FIELD.width / 2, y: FIELD.height / 2 + 80,
        vx: 0, vy: 0, angle: -Math.PI / 2,
        radius: PLAYER.radius, invuln: 0, fireTimer: 0,
      },
      bolts: [],
      enemies: [],
      orbs: [],
      embers: [],
      score: 0,
      lives: LIVES,
      wave: 1,
      spawnQueue: [],
      spawnTimer: 0,
      comboChain: 0,
      comboTimer: 0,
      shake: 0,
      banner: 'WAVE 1',
      bannerTimer: 2.2,
      over: false,
      cause: '',
      time: 0,
      particles,
    };
  }

  function refillWave() {
    const kinds = waveKinds(state.wave);
    const count = waveSize(state.wave);
    state.spawnQueue = [];
    for (let i = 0; i < count; i += 1) {
      // Later waves weight the newer, nastier kinds a little heavier.
      const roll = random.next();
      let kind = 'mite';
      if (state.wave >= 4 && roll > 0.55) kind = random.pick(kinds);
      else if (state.wave >= 3 && roll > 0.7) kind = random.pick(kinds);
      else if (state.wave >= 2 && roll > 0.8) kind = random.pick(kinds);
      else kind = random.pick(kinds);
      state.spawnQueue.push(kind);
    }
    state.spawnTimer = 0.6;
  }

  function spawnEnemy(kind) {
    const def = ENEMIES[kind];
    // Pick an edge point well away from the player so nothing appears on top
    // of them: the player always sees what is coming.
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 12; tries += 1) {
      const edge = random.int(0, 3);
      if (edge === 0) { x = random.range(30, FIELD.width - 30); y = 24; }
      else if (edge === 1) { x = random.range(30, FIELD.width - 30); y = FIELD.height - 24; }
      else if (edge === 2) { x = 24; y = random.range(30, FIELD.height - 30); }
      else { x = FIELD.width - 24; y = random.range(30, FIELD.height - 30); }
      if (dist(x, y, state.player.x, state.player.y) > 230) break;
    }
    state.enemies.push({
      kind, x, y, vx: 0, vy: 0,
      hp: def.hp, maxHp: def.hp, radius: def.radius,
      phase: random.range(0, Math.PI * 2),
      mode: 'stalk', modeTimer: random.range(0.3, 0.8),
      fireTimer: random.range(1.2, 2.4),
      flash: 0,
    });
  }

  function dropEmbers(x, y, count) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.range(0, Math.PI * 2);
      const speed = random.range(20, 70);
      state.embers.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0, life: EMBER.lifeSeconds,
      });
    }
  }

  function comboMultiplier() {
    return Math.min(EMBER.comboMax, Math.max(1, state.comboChain));
  }

  function killEnemy(index, events) {
    const enemy = state.enemies[index];
    const def = ENEMIES[enemy.kind];
    state.enemies.splice(index, 1);
    state.score += def.score;
    particles.burst(enemy.x, enemy.y, def.color, 16, 200);
    particles.text(enemy.x, enemy.y - 10, `+${def.score}`, '#ffffff');
    dropEmbers(enemy.x, enemy.y, def.embers);
    return events | EVENT_POP;
  }

  function hurtPlayer(sourceKind, events) {
    const p = state.player;
    if (p.invuln > 0 || state.over) return events;
    state.lives -= 1;
    state.comboChain = 0;
    state.comboTimer = 0;
    state.shake = 16;
    p.invuln = PLAYER.invulnSeconds;
    particles.burst(p.x, p.y, '#ff4d6d', 26, 260);
    if (state.lives <= 0) {
      state.over = true;
      state.cause = ENEMY_NAMES[sourceKind] ?? 'the dark';
      return events | EVENT_HIT | EVENT_OVER;
    }
    return events | EVENT_HIT;
  }

  function stepPlayer(dt, input) {
    const p = state.player;
    const len = Math.hypot(input.mx, input.my) || 1;
    p.vx += (input.mx / len) * PLAYER.accel * dt * (input.mx || input.my ? 1 : 0);
    p.vy += (input.my / len) * PLAYER.accel * dt * (input.mx || input.my ? 1 : 0);
    p.vx *= Math.pow(PLAYER.drag, dt * 60);
    p.vy *= Math.pow(PLAYER.drag, dt * 60);
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > PLAYER.maxSpeed) {
      p.vx = (p.vx / speed) * PLAYER.maxSpeed;
      p.vy = (p.vy / speed) * PLAYER.maxSpeed;
    }
    p.x = Math.min(FIELD.width - p.radius, Math.max(p.radius, p.x + p.vx * dt));
    p.y = Math.min(FIELD.height - p.radius, Math.max(p.radius + 44, p.y + p.vy * dt));
    p.angle = Math.atan2(input.aimY - p.y, input.aimX - p.x);
    if (p.invuln > 0) p.invuln -= dt;
    p.fireTimer -= dt;
    if (input.firing && p.fireTimer <= 0 && state.bolts.length < 40) {
      p.fireTimer = PLAYER.fireCooldown;
      const nose = p.radius + 6;
      state.bolts.push({
        x: p.x + Math.cos(p.angle) * nose,
        y: p.y + Math.sin(p.angle) * nose,
        vx: Math.cos(p.angle) * PLAYER.boltSpeed + p.vx * 0.4,
        vy: Math.sin(p.angle) * PLAYER.boltSpeed + p.vy * 0.4,
        life: 1.1,
      });
    }
    if (speed > 120 && Math.random() < 0.5) {
      particles.trail(p.x - Math.cos(p.angle) * p.radius, p.y - Math.sin(p.angle) * p.radius, '#7fe7ff');
    }
  }

  function stepEnemies(dt) {
    const p = state.player;
    for (const e of state.enemies) {
      const def = ENEMIES[e.kind];
      const d = dist(e.x, e.y, p.x, p.y) || 1;
      const nx = (p.x - e.x) / d;
      const ny = (p.y - e.y) / d;
      if (e.flash > 0) e.flash -= dt;
      e.phase += dt * 4;
      if (e.kind === 'mite') {
        e.vx = nx * def.speed + Math.cos(e.phase) * 14;
        e.vy = ny * def.speed + Math.sin(e.phase) * 14;
      } else if (e.kind === 'weaver') {
        const px = -ny;
        const py = nx;
        const sway = Math.sin(e.phase) * 90;
        e.vx = nx * def.speed + px * sway;
        e.vy = ny * def.speed + py * sway;
      } else if (e.kind === 'darter') {
        e.modeTimer -= dt;
        if (e.mode === 'stalk') {
          e.vx = nx * def.speed * 0.7;
          e.vy = ny * def.speed * 0.7;
          if (e.modeTimer <= 0) { e.mode = 'aim'; e.modeTimer = 0.45; }
        } else if (e.mode === 'aim') {
          e.vx *= 0.9;
          e.vy *= 0.9;
          e.flash = 0.1;
          if (e.modeTimer <= 0) {
            e.mode = 'charge';
            e.modeTimer = 0.65;
            e.vx = nx * 340;
            e.vy = ny * 340;
          }
        } else if (e.mode === 'charge') {
          if (e.modeTimer <= 0) { e.mode = 'recover'; e.modeTimer = 0.6; }
        } else {
          e.vx *= 0.92;
          e.vy *= 0.92;
          if (e.modeTimer <= 0) { e.mode = 'stalk'; e.modeTimer = random.range(0.4, 0.9); }
        }
      } else if (e.kind === 'spitter') {
        const want = d > 250 ? 1 : d < 170 ? -1 : 0;
        e.vx = nx * def.speed * want + -ny * 26;
        e.vy = ny * def.speed * want + nx * 26;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && d < 520) {
          e.fireTimer = random.range(2.0, 2.8);
          state.orbs.push({
            x: e.x, y: e.y,
            vx: nx * 155, vy: ny * 155,
            life: 6, radius: 6,
          });
          particles.burst(e.x, e.y, def.color, 5, 60);
        }
      }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.x = Math.min(FIELD.width - e.radius, Math.max(e.radius, e.x));
      e.y = Math.min(FIELD.height - e.radius, Math.max(e.radius + 44, e.y));
    }
  }

  function stepBolts(dt) {
    let events = 0;
    for (let i = state.bolts.length - 1; i >= 0; i -= 1) {
      const b = state.bolts[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < 24 || b.y > FIELD.height + 20) {
        state.bolts.splice(i, 1);
        continue;
      }
      for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
        const e = state.enemies[j];
        if (dist(b.x, b.y, e.x, e.y) < e.radius + 5) {
          state.bolts.splice(i, 1);
          e.hp -= 1;
          e.flash = 0.12;
          particles.burst(b.x, b.y, '#ffffff', 4, 90);
          if (e.hp <= 0) events = killEnemy(j, events);
          break;
        }
      }
    }
    return events;
  }

  function stepOrbs(dt) {
    let events = 0;
    const p = state.player;
    for (let i = state.orbs.length - 1; i >= 0; i -= 1) {
      const o = state.orbs[i];
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.life -= dt;
      if (o.life <= 0 || o.x < 0 || o.x > FIELD.width || o.y < 40 || o.y > FIELD.height) {
        state.orbs.splice(i, 1);
        continue;
      }
      if (dist(o.x, o.y, p.x, p.y) < o.radius + p.radius - 2) {
        state.orbs.splice(i, 1);
        events = hurtPlayer('spitter', events);
      }
    }
    return events;
  }

  function stepEmbers(dt) {
    let events = 0;
    const p = state.player;
    for (let i = state.embers.length - 1; i >= 0; i -= 1) {
      const em = state.embers[i];
      em.age += dt;
      if (em.age >= em.life) {
        state.embers.splice(i, 1);
        continue;
      }
      const d = dist(em.x, em.y, p.x, p.y);
      if (d < EMBER.magnetRadius) {
        const pull = 640 * dt;
        em.vx += ((p.x - em.x) / (d || 1)) * pull;
        em.vy += ((p.y - em.y) / (d || 1)) * pull;
      }
      em.vx *= 0.96;
      em.vy *= 0.96;
      em.x += em.vx * dt;
      em.y += em.vy * dt;
      if (d < EMBER.pickupRadius) {
        state.embers.splice(i, 1);
        state.comboChain += 1;
        state.comboTimer = EMBER.comboWindow;
        const mult = comboMultiplier();
        const value = EMBER.value * mult;
        state.score += value;
        particles.text(em.x, em.y - 8, `+${value}${mult > 1 ? ` x${mult}` : ''}`, '#ffd166');
        particles.burst(em.x, em.y, '#ffd166', 6, 110);
        events |= EVENT_EMBER;
      }
    }
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.comboChain = 0;
    }
    return events;
  }

  function stepCollisions() {
    let events = 0;
    const p = state.player;
    if (p.invuln <= 0) {
      for (const e of state.enemies) {
        if (dist(e.x, e.y, p.x, p.y) < e.radius + p.radius - 3) {
          // Shove the player away so the hit reads as a knock, not a stick.
          const d = dist(e.x, e.y, p.x, p.y) || 1;
          p.vx += ((p.x - e.x) / d) * 260;
          p.vy += ((p.y - e.y) / d) * 260;
          events = hurtPlayer(e.kind, events);
          break;
        }
      }
    }
    return events;
  }

  function step(dt, input) {
    if (state.over) {
      particles.update(dt);
      if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
      return 0;
    }
    state.time += dt;
    let events = 0;
    if (state.bannerTimer > 0) state.bannerTimer -= dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);

    // Trickle the wave's queue in, then wait for the field to clear.
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        state.spawnTimer = spawnInterval(state.wave);
        spawnEnemy(state.spawnQueue.shift());
      }
    } else if (state.enemies.length === 0 && state.bannerTimer <= 0) {
      const bonus = 250 * state.wave;
      state.score += bonus;
      state.wave += 1;
      state.banner = `WAVE ${state.wave}`;
      state.bannerTimer = 2.2;
      particles.text(FIELD.width / 2, FIELD.height / 2 - 40, `WAVE BONUS +${bonus}`, '#7fe7ff');
      refillWave();
      events |= EVENT_WAVE_CLEAR;
    }

    stepPlayer(dt, input);
    stepEnemies(dt);
    events |= stepBolts(dt);
    events |= stepOrbs(dt);
    events |= stepEmbers(dt);
    events |= stepCollisions();
    particles.update(dt);
    return events;
  }

  function reset() {
    state = freshState();
    refillWave();
  }

  reset();
  return {
    get state() {
      return state;
    },
    particles,
    comboMultiplier,
    step,
    reset,
  };
}

// Re-exported so the screenshot autopilot can step a fixed slice of time.
export { STEP };
