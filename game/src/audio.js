// All sound is synthesized with WebAudio oscillators: no audio files, no
// network, nothing to load. Created lazily on the first user gesture so the
// page never complains about autoplay.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let padNodes = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    try {
      const AC = window.AudioContext ?? window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      startPad();
    } catch {
      ctx = null;
    }
    return ctx;
  }

  // A very quiet two-note drone that sits under the game; its root rises a
  // semitone each wave so the mood tightens as the game does.
  function startPad() {
    if (!ctx || padNodes) return;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    gain.connect(ctx.destination);
    const oscs = [55, 82.41, 110].map((freq) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq;
      o.connect(gain);
      o.start();
      return o;
    });
    padNodes = { gain, oscs };
  }

  function setPadWave(wave) {
    if (!ctx || !padNodes) return;
    const roots = [55, 58.27, 61.74, 65.41, 69.3, 73.42, 77.78, 82.41];
    const root = roots[Math.min(wave - 1, roots.length - 1)];
    padNodes.oscs[0].frequency.setTargetAtTime(root, ctx.currentTime, 0.4);
    padNodes.oscs[1].frequency.setTargetAtTime(root * 1.5, ctx.currentTime, 0.4);
    padNodes.oscs[2].frequency.setTargetAtTime(root * 2, ctx.currentTime, 0.4);
  }

  function blip(freq, endFreq, seconds, type, volume, when = 0) {
    if (muted || !ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, endFreq), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  return {
    /** Call from any real input event: unlocks audio for the session. */
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (padNodes) padNodes.gain.gain.value = muted ? 0 : 0.035;
      return muted;
    },
    shoot() {
      blip(720, 240, 0.08, 'square', 0.05);
    },
    pop() {
      blip(320, 60, 0.16, 'sawtooth', 0.09);
    },
    ember(combo) {
      const base = 520 * Math.pow(1.059, Math.min(combo, 8));
      blip(base, base * 1.5, 0.12, 'sine', 0.1);
    },
    hit() {
      blip(180, 40, 0.4, 'sawtooth', 0.16);
      blip(90, 30, 0.5, 'triangle', 0.14, 0.02);
    },
    waveClear() {
      blip(523, 523, 0.12, 'sine', 0.09);
      blip(659, 659, 0.12, 'sine', 0.09, 0.1);
      blip(784, 784, 0.2, 'sine', 0.09, 0.2);
    },
    gameOver() {
      blip(392, 392, 0.25, 'triangle', 0.1);
      blip(311, 311, 0.25, 'triangle', 0.1, 0.22);
      blip(233, 110, 0.6, 'triangle', 0.1, 0.44);
    },
    start() {
      blip(440, 880, 0.18, 'sine', 0.09);
    },
    wave(wave) {
      setPadWave(wave);
    },
  };
}
