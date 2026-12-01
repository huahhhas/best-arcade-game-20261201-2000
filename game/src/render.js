// Painting: the nebula field, every creature, the HUD and the four screens.
// The HUD is drawn on every screen, so the score, lives and wave are always
// in view — including on the title and game-over screens the screenshots show.
import { EMBER, ENEMIES, FIELD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

function makeBackground() {
  const bg = document.createElement('canvas');
  bg.width = FIELD.width;
  bg.height = FIELD.height;
  const c = bg.getContext('2d');
  const grad = c.createLinearGradient(0, 0, 0, FIELD.height);
  grad.addColorStop(0, '#0b1030');
  grad.addColorStop(0.55, '#141038');
  grad.addColorStop(1, '#0a0618');
  c.fillStyle = grad;
  c.fillRect(0, 0, FIELD.width, FIELD.height);
  // Nebula blobs: soft radial washes, fixed once so they cost nothing per frame.
  const blobs = [
    [180, 140, 260, 'rgba(64, 80, 200, 0.20)'],
    [760, 110, 220, 'rgba(150, 60, 180, 0.16)'],
    [820, 460, 280, 'rgba(30, 120, 160, 0.18)'],
    [120, 480, 220, 'rgba(90, 40, 140, 0.16)'],
    [480, 300, 320, 'rgba(40, 60, 140, 0.10)'],
  ];
  for (const [x, y, r, color] of blobs) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Stars, seeded by position so the field is stable.
  let seed = 1234567;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  for (let i = 0; i < 150; i += 1) {
    const x = rnd() * FIELD.width;
    const y = 44 + rnd() * (FIELD.height - 50);
    const r = 0.6 + rnd() * 1.4;
    c.globalAlpha = 0.25 + rnd() * 0.6;
    c.fillStyle = rnd() > 0.85 ? '#9fd8ff' : '#ffffff';
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }
  c.globalAlpha = 1;
  return bg;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const background = makeBackground();

  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    canvas.style.width = `${Math.floor(FIELD.width * scale)}px`;
    canvas.style.height = `${Math.floor(FIELD.height * scale)}px`;
  }
  window.addEventListener('resize', fit);
  fit();

  function drawGlow(x, y, radius, color, alpha = 0.5) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawShipIcon(x, y, scale, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawEnemy(e) {
    const def = ENEMIES[e.kind];
    ctx.save();
    ctx.translate(e.x, e.y);
    drawGlow(0, 0, e.radius * 2.2, def.color, 0.35);
    ctx.fillStyle = def.color;
    ctx.strokeStyle = def.dark;
    ctx.lineWidth = 2;
    if (e.kind === 'mite') {
      // Spiky drifting mine.
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + e.phase * 0.3;
        const r = i % 2 === 0 ? e.radius + 5 : e.radius - 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1a0e00';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.kind === 'darter') {
      // Dart: telegraphs its charge with a bright line at the player.
      const angle = Math.atan2(e.vy, e.vx);
      if (e.mode === 'aim') {
        ctx.save();
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = 'rgba(255, 95, 162, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(angle) * 260, Math.sin(angle) * 260);
        ctx.stroke();
        ctx.restore();
      }
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(e.radius + 6, 0);
      ctx.lineTo(-e.radius, -e.radius * 0.8);
      ctx.lineTo(-e.radius * 0.4, 0);
      ctx.lineTo(-e.radius, e.radius * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.kind === 'weaver') {
      // Twin rings spinning opposite ways.
      ctx.rotate(e.phase);
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.55, 0, Math.PI * 1.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.55, Math.PI, Math.PI * 2.2);
      ctx.stroke();
      ctx.fillStyle = '#06222b';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Spitter: hexagon with a pulsing core.
      const pulse = 1 + Math.sin(e.phase * 2) * 0.12;
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + e.phase * 0.2;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#12330a';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (e.flash > 0) {
      ctx.globalAlpha = Math.min(1, e.flash * 6);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (e.maxHp > 1 && e.hp < e.maxHp) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < e.hp; i += 1) {
        ctx.fillRect(e.x - 8 + i * 9, e.y - e.radius - 10, 7, 3);
      }
    }
  }

  function drawHud(state, best) {
    // Top strip so the numbers stay readable over any creature.
    ctx.fillStyle = 'rgba(5, 8, 24, 0.55)';
    ctx.fillRect(0, 0, FIELD.width, 46);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(0, 46, FIELD.width, 1);

    // Lives, top-left, as little ships.
    ctx.fillStyle = '#cdd7ff';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('LIVES', 16, 19);
    for (let i = 0; i < state.lives; i += 1) {
      drawShipIcon(30 + i * 26, 34, 0.9, '#7fe7ff');
    }
    for (let i = state.lives; i < 3; i += 1) {
      drawShipIcon(30 + i * 26, 34, 0.9, 'rgba(127,231,255,0.18)');
    }

    // Score, top-centre, large.
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText(String(state.score).padStart(6, '0'), FIELD.width / 2, 30);
    ctx.fillStyle = '#8fa3d9';
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillText('SCORE', FIELD.width / 2, 43);

    // Combo meter under the score while it lives.
    if (state.comboChain > 1) {
      const mult = Math.min(8, state.comboChain);
      ctx.fillStyle = '#ffd166';
      ctx.font = `bold 14px ${FONT}`;
      ctx.fillText(`COMBO x${mult}`, FIELD.width / 2, 64);
      ctx.fillStyle = 'rgba(255, 209, 102, 0.25)';
      ctx.fillRect(FIELD.width / 2 - 40, 70, 80, 4);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(FIELD.width / 2 - 40, 70, 80 * (state.comboTimer / 3), 4);
    }

    // Wave and best, top-right.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`WAVE ${state.wave}`, FIELD.width - 16, 27);
    ctx.fillStyle = '#8fa3d9';
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillText(`BEST ${Math.max(best, state.score)}`, FIELD.width - 16, 43);
  }

  function drawTitle(state, best) {
    ctx.fillStyle = 'rgba(4, 6, 18, 0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    drawGlow(FIELD.width / 2, 190, 150, '#4de3ff', 0.25);
    ctx.fillStyle = '#eaf6ff';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('LUMEN DRIFT', FIELD.width / 2, 200);
    ctx.fillStyle = '#7fe7ff';
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText('A tiny light against the hungry dark', FIELD.width / 2, 232);
    ctx.fillStyle = '#dfe8ff';
    ctx.font = `16px ${FONT}`;
    ctx.fillText('WASD or arrows to fly  ·  mouse to aim  ·  hold click or SPACE to fire', FIELD.width / 2, 300);
    ctx.fillText('Blast the creatures. Catch their embers — chained pickups pay up to x8.', FIELD.width / 2, 326);
    ctx.fillText('Embers fade fast, and the dark keeps coming. Three lives. Good luck.', FIELD.width / 2, 352);
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('PRESS ENTER OR CLICK TO PLAY', FIELD.width / 2, 420);
    if (best > 0) {
      ctx.fillStyle = '#8fa3d9';
      ctx.font = `bold 14px ${FONT}`;
      ctx.fillText(`BEST SCORE ${best}`, FIELD.width / 2, 462);
    }
    ctx.fillStyle = 'rgba(143, 163, 217, 0.8)';
    ctx.font = `12px ${FONT}`;
    ctx.fillText('P pause  ·  M mute  ·  R restart', FIELD.width / 2, 560);
  }

  function drawOver(state, best) {
    ctx.fillStyle = 'rgba(8, 4, 14, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5f7a';
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText('GAME OVER', FIELD.width / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`FINAL SCORE  ${state.score}`, FIELD.width / 2, 258);
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold 18px ${FONT}`;
    const bestLine = state.score >= best && state.score > 0
      ? `NEW BEST!  (was ${best})`
      : `BEST  ${best}`;
    ctx.fillText(bestLine, FIELD.width / 2, 296);
    ctx.fillStyle = '#dfe8ff';
    ctx.font = `17px ${FONT}`;
    ctx.fillText(`You reached WAVE ${state.wave} — taken down by ${state.cause}.`, FIELD.width / 2, 340);
    ctx.fillStyle = '#7fe7ff';
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText('PRESS R TO DRIFT AGAIN', FIELD.width / 2, 410);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(4, 6, 18, 0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText('PAUSED', FIELD.width / 2, 280);
    ctx.fillStyle = '#8fa3d9';
    ctx.font = `17px ${FONT}`;
    ctx.fillText('Press P to keep drifting', FIELD.width / 2, 320);
  }

  function draw(state, screen, best) {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * state.shake,
        (Math.random() - 0.5) * state.shake,
      );
    }
    ctx.drawImage(background, 0, 0);

    // Embers: golden diamonds that pulse, blinking as they fade.
    for (const em of state.embers) {
      const fade = em.age > em.life - 1.5 ? (Math.sin(em.age * 18) > 0 ? 1 : 0.25) : 1;
      ctx.globalAlpha = fade;
      drawGlow(em.x, em.y, 14, '#ffd166', 0.6);
      ctx.fillStyle = '#ffd166';
      ctx.save();
      ctx.translate(em.x, em.y);
      ctx.rotate(Math.PI / 4 + em.age);
      const s = 6 + Math.sin(em.age * 6) * 1.2;
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    for (const e of state.enemies) drawEnemy(e);

    // Enemy orbs.
    for (const o of state.orbs) {
      drawGlow(o.x, o.y, 14, '#9dff57', 0.5);
      ctx.fillStyle = '#9dff57';
      ctx.beginPath();
      ctx.arc(o.x, o.y, o.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#12330a';
      ctx.beginPath();
      ctx.arc(o.x, o.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bolts: bright streaks along their travel.
    ctx.strokeStyle = '#aef4ff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const b of state.bolts) {
      const len = Math.hypot(b.vx, b.vy) || 1;
      ctx.beginPath();
      ctx.moveTo(b.x - (b.vx / len) * 12, b.y - (b.vy / len) * 12);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // The player: a little wisp-ship, blinking while invulnerable.
    const p = state.player;
    const blinkOff = p.invuln > 0 && Math.floor(state.time * 12) % 2 === 0;
    if (!blinkOff && !state.over) {
      drawGlow(p.x, p.y, 34, '#7fe7ff', 0.45);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = '#eafcff';
      ctx.beginPath();
      ctx.moveTo(17, 0);
      ctx.lineTo(-11, -11);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-11, 11);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#19b8d8';
      ctx.beginPath();
      ctx.arc(-2, 0, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    state.particles.draw(ctx);
    ctx.restore();

    drawHud(state, best);

    // Wave banner, fading in the middle of the field.
    if (state.bannerTimer > 0 && screen === SCREEN_PLAY) {
      const a = Math.min(1, state.bannerTimer / 0.6);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 44px ${FONT}`;
      ctx.fillText(state.banner, FIELD.width / 2, FIELD.height / 2 - 60);
      ctx.globalAlpha = 1;
    }

    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
  }

  return { draw, fit };
}
