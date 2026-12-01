// Sparks, trails and floating score text: short-lived decoration that makes
// every hit and pickup read at a glance. No game logic lives here.
export function createParticles() {
  const sparks = [];
  const texts = [];

  return {
    burst(x, y, color, count, speed = 160) {
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const v = speed * (0.3 + Math.random() * 0.7);
        sparks.push({
          x, y,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          life: 0.45 + Math.random() * 0.35,
          age: 0,
          size: 2 + Math.random() * 3,
          color,
        });
      }
    },
    trail(x, y, color) {
      sparks.push({
        x, y,
        vx: (Math.random() - 0.5) * 20,
        vy: (Math.random() - 0.5) * 20,
        life: 0.3,
        age: 0,
        size: 2.5,
        color,
      });
    },
    text(x, y, message, color) {
      texts.push({ x, y, message, color, life: 0.9, age: 0 });
    },
    update(dt) {
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const s = sparks[i];
        s.age += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.98;
        s.vy *= 0.98;
        if (s.age >= s.life) sparks.splice(i, 1);
      }
      for (let i = texts.length - 1; i >= 0; i -= 1) {
        const t = texts[i];
        t.age += dt;
        t.y -= 34 * dt;
        if (t.age >= t.life) texts.splice(i, 1);
      }
    },
    draw(ctx) {
      for (const s of sparks) {
        const a = 1 - s.age / s.life;
        ctx.globalAlpha = a;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * a + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'center';
      ctx.font = 'bold 15px system-ui, sans-serif';
      for (const t of texts) {
        ctx.globalAlpha = 1 - t.age / t.life;
        ctx.fillStyle = t.color;
        ctx.fillText(t.message, t.x, t.y);
      }
      ctx.globalAlpha = 1;
    },
  };
}
