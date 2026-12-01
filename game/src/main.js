// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and game over.
//
// ?seed=N fixes the spawn pattern. ?shot=start|play|wave|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_EMBER, EVENT_HIT, EVENT_OVER, EVENT_POP, EVENT_WAVE_CLEAR } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
const input = createInput(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.start();
    audio.wave(1);
    announce(`Playing. Wave 1, ${world.state.lives} lives.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.gameOver();
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Final score ${world.state.score}. Best ${best}.`);
  }

  function playEvents(events) {
    if (events & EVENT_POP) audio.pop();
    if (events & EVENT_EMBER) audio.ember(world.comboMultiplier());
    if (events & EVENT_WAVE_CLEAR) {
      audio.waveClear();
      audio.wave(world.state.wave);
      announce(`Wave ${world.state.wave}. Score ${world.state.score}.`);
    }
    if (events & EVENT_HIT) {
      audio.hit();
      announce(`Hit! ${world.state.lives} lives left.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (input.anyPressed()) audio.unlock();

    if (input.consume(ACTION_MUTE)) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }

    if (screen === SCREEN_TITLE) {
      // The title floats over a live demo: the autopilot plays behind it.
      // Hits and game-overs here are scenery, never the real game: only the
      // pop and ember sounds leak through, and a lost demo simply restarts.
      const demo = world.state;
      const target = demo.embers[0] ?? { x: 480, y: 300 };
      const dx = target.x - demo.player.x;
      const dy = target.y - demo.player.y;
      const len = Math.hypot(dx, dy) || 1;
      const events = world.step(STEP, {
        mx: dx / len, my: dy / len,
        aimX: 480, aimY: 120, firing: true,
      });
      if (events & EVENT_POP) audio.pop();
      if (events & EVENT_EMBER) audio.ember(world.comboMultiplier());
      if (world.state.over || world.state.wave > 1) world.reset();
      if (input.consume(ACTION_CONFIRM)) startGame();
    } else if (screen === SCREEN_PLAY) {
      if (input.consume(ACTION_PAUSE)) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (input.consume(ACTION_RESTART)) {
        startGame();
      } else {
        accumulator += dt;
        while (accumulator >= STEP) {
          accumulator -= STEP;
          playEvents(world.step(STEP, input.read()));
          if (screen !== SCREEN_PLAY) break;
        }
      }
    } else if (screen === SCREEN_PAUSED) {
      if (input.consume(ACTION_PAUSE) || input.consume(ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        last = performance.now();
        announce('Playing.');
      } else if (input.consume(ACTION_RESTART)) {
        startGame();
      }
    } else if (screen === SCREEN_OVER) {
      if (input.consume(ACTION_RESTART) || input.consume(ACTION_CONFIRM)) startGame();
    }

    renderer.draw(world.state, screen, best);
  }

  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
