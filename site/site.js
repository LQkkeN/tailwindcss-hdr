const root = document.documentElement;
try {
  if (localStorage.glow === 'off') root.classList.add('glow-off');
} catch {}

const announce = (text) => {
  const region = document.getElementById('announce');
  region.textContent = '';
  setTimeout(() => (region.textContent = text), 50);
};

function setGlow(on) {
  root.classList.toggle('glow-off', !on);
  try {
    localStorage.glow = on ? 'on' : 'off';
  } catch {}
  syncSwitch();
  announce(on ? 'HDR on' : 'HDR off');
}

function syncSwitch() {
  for (const button of document.querySelectorAll('[data-toggle="glow"]')) {
    button.setAttribute('aria-pressed', String(!root.classList.contains('glow-off')));
  }
}

const REFERENCE_WHITE = 203;

const number = (value, digits = 1) =>
  value.toLocaleString('de-DE', { maximumFractionDigits: digits });
const stops = (value) => (Math.abs(value - 1) < 0.005 ? '1 stop' : `${number(value, 2)} stops`);

function setUpRoom() {
  const input = /** @type {HTMLInputElement} */ (document.getElementById('room-level'));
  const swatch = document.getElementById('room-swatch');
  const show = () => {
    const level = Number(input.value);
    swatch.style.setProperty('--room-tile', `var(--room-${Math.round(level * 100)})`);
    swatch.textContent = `${number(level, 2)}x`;
    document.getElementById('room-out').textContent =
      level === 1
        ? 'white, 203 nits in the file'
        : `${stops(Math.log2(level))} above white, ${number(level * REFERENCE_WHITE, 0)} nits in the file`;
  };
  input.addEventListener('input', show);
  show();
}

document.addEventListener('DOMContentLoaded', () => {
  /** @type {NodeListOf<HTMLElement>} */
  const toggles = document.querySelectorAll('[data-toggle]');
  for (const toggle of toggles) {
    toggle.hidden = false;
  }
  for (const button of document.querySelectorAll('[data-toggle="glow"]')) {
    button.addEventListener('click', () => setGlow(root.classList.contains('glow-off')));
  }
  syncSwitch();
  setUpRoom();
});
