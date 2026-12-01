// Keyboard and mouse, read as plain state each frame. The canvas reports
// mouse aim in field coordinates, so the game never cares how big the page is.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';

export function createInput(canvas) {
  const keys = new Set();
  let mouseX = 480;
  let mouseY = 240;
  let mouseDown = false;
  const pressed = new Set();

  function fieldPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 960,
      y: ((event.clientY - rect.top) / rect.height) * 600,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (!event.repeat) pressed.add(event.key.toLowerCase());
    keys.add(event.key.toLowerCase());
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.key.toLowerCase());
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = fieldPoint(event);
    mouseX = p.x;
    mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = fieldPoint(event);
    mouseX = p.x;
    mouseY = p.y;
    mouseDown = true;
    pressed.add('mouse');
  });
  window.addEventListener('mouseup', () => {
    mouseDown = false;
  });
  window.addEventListener('blur', () => {
    keys.clear();
    mouseDown = false;
  });

  function consume(action) {
    if (action === ACTION_CONFIRM) {
      if (pressed.has('enter') || pressed.has(' ') || pressed.has('mouse')) {
        pressed.clear();
        return true;
      }
    }
    if (action === ACTION_PAUSE && (pressed.has('p') || pressed.has('escape'))) {
      pressed.delete('p');
      pressed.delete('escape');
      return true;
    }
    if (action === ACTION_RESTART && pressed.has('r')) {
      pressed.delete('r');
      return true;
    }
    if (action === ACTION_MUTE && pressed.has('m')) {
      pressed.delete('m');
      return true;
    }
    return false;
  }

  return {
    /** Movement axes in -1..1, aim in field coordinates, firing held or not. */
    read() {
      const left = keys.has('a') || keys.has('arrowleft') ? 1 : 0;
      const right = keys.has('d') || keys.has('arrowright') ? 1 : 0;
      const up = keys.has('w') || keys.has('arrowup') ? 1 : 0;
      const down = keys.has('s') || keys.has('arrowdown') ? 1 : 0;
      return {
        mx: right - left,
        my: down - up,
        aimX: mouseX,
        aimY: mouseY,
        firing: mouseDown || keys.has(' ') || keys.has('j'),
      };
    },
    consume,
    /** Any fresh key or click this frame: used to unlock audio. */
    anyPressed() {
      return pressed.size > 0;
    },
  };
}
