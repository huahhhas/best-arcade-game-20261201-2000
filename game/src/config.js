// LUMEN DRIFT — configuration: field size, timing, player and enemy tuning.
// One place for every number the rest of the game balances against.
export const FIELD = { width: 960, height: 600 };
export const STEP = 1 / 60;
export const LIVES = 3;
export const BEST_KEY = 'lumen-drift-best';

export const PLAYER = {
  radius: 13,
  accel: 1500,
  maxSpeed: 310,
  drag: 0.86,
  fireCooldown: 0.13,
  boltSpeed: 640,
  invulnSeconds: 2,
};

export const EMBER = {
  value: 25,
  lifeSeconds: 6,
  magnetRadius: 90,
  pickupRadius: 20,
  comboWindow: 3,
  comboMax: 8,
};

// kind -> tuning. score is the base award; embers is how many embers it drops.
export const ENEMIES = {
  mite:    { hp: 1, speed: 46,  radius: 14, score: 100, embers: 1, color: '#ffb347', dark: '#c47a12' },
  darter:  { hp: 1, speed: 64,  radius: 12, score: 150, embers: 2, color: '#ff5fa2', dark: '#a11e5e' },
  weaver:  { hp: 2, speed: 74,  radius: 15, score: 200, embers: 2, color: '#4de3ff', dark: '#0e7d99' },
  spitter: { hp: 2, speed: 52,  radius: 16, score: 250, embers: 3, color: '#9dff57', dark: '#4d8f14' },
};

export const ENEMY_NAMES = {
  mite: 'a drifting mite',
  darter: 'a charging darter',
  weaver: 'a weaving stinger',
  spitter: 'a spitter orb',
};

/** Wave N spawns this many creatures, trickled in over the wave. */
export function waveSize(wave) {
  return 5 + wave * 3;
}

/** Which kinds a wave may spawn. New kinds join as the waves climb. */
export function waveKinds(wave) {
  const kinds = ['mite'];
  if (wave >= 2) kinds.push('darter');
  if (wave >= 3) kinds.push('weaver');
  if (wave >= 4) kinds.push('spitter');
  return kinds;
}

/** Seconds between spawns inside a wave: faster as waves climb. */
export function spawnInterval(wave) {
  return Math.max(0.32, 1.05 - wave * 0.07);
}
