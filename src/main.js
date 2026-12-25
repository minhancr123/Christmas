import './fonts.css';
import './styles.css';
import { CONFIG, fill } from './config.js';
import { ChristmasWorld } from './world.js';
import { MusicBox } from './audio.js';

/* ───────────────────────── tiny DOM helpers ─────────────────────── */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rand = (a, b) => a + Math.random() * (b - a);

/* ───────────────────────────── elements ─────────────────────────── */

const canvas = $('#scene');
const intro = $('#intro');
const openBtn = $('#openBtn');
const openBtnLabel = $('.btn-gift__label', openBtn);
const introError = $('#introError');
const fallbackLetterBtn = $('#fallbackLetterBtn');
const ui = $('#ui');
const musicBtn = $('#musicBtn');
const letterBtn = $('#letterBtn');
const bubbleEl = $('#bubble');
const bubbleTextEl = $('#bubbleText');
const heartsLayer = $('#hearts');
const letterModal = $('#letterModal');
const letterCard = $('.letter-card', letterModal);

/* ───────────────────────────── state ────────────────────────────── */

const music = new MusicBox();
let world = null;
let entered = false;
let musicAvailable = true;
let letterOpen = false;
let lastFocus = null;
let bubbleIndex = -1;
let bubbleTimer = null;
let bubbleDelayTimer = null;
let autoBubbleTimer = null;
let resizeRaf = 0;

/* ─────────────────────── fill text from config ──────────────────── */

function bindContent() {
  const map = {
    herName: CONFIG.herName,
    brandSub: CONFIG.ui.brandSub,
    letterButton: CONFIG.ui.letterButton,
    letterButtonShort: CONFIG.ui.letterButtonShort,
    hintDesktop: CONFIG.ui.hintDesktop,
    hintMobile: CONFIG.ui.hintMobile,
    introEyebrow: CONFIG.intro.eyebrow,
    introDescription: CONFIG.intro.description,
    introNote: CONFIG.intro.note,
    letterEyebrow: CONFIG.letter.eyebrow,
    letterTitleLead: CONFIG.letter.titleLead,
    letterTitleItalic: CONFIG.letter.titleItalic,
    letterSalutation: CONFIG.letter.salutation,
    letterSignoff: CONFIG.letter.signoff,
    letterSignature: CONFIG.letter.signature,
    letterFooterNote: CONFIG.letter.footerNote,
    letterCloseButton: CONFIG.letter.closeButton,
  };

  $$('[data-bind]').forEach((el) => {
    const key = el.dataset.bind;
    if (key in map) el.textContent = fill(map[key]);
  });

  const paragraphs = $('#letterParagraphs');
  paragraphs.replaceChildren(
    ...CONFIG.letter.paragraphs.map((text) => {
      const p = document.createElement('p');
      p.textContent = fill(text);
      return p;
    })
  );

  document.title = `Merry Christmas, ${CONFIG.herName} ✦`;
}

/* ───────────────────────────── intro ────────────────────────────── */

async function init() {
  bindContent();
  openBtn.disabled = true;
  openBtnLabel.textContent = 'Đang chuẩn bị…';
  syncMusicUI();

  // let the Vietnamese webfonts arrive before we start drawing type/textures
  await Promise.race([document.fonts.ready.catch(() => {}), wait(2200)]);

  try {
    world = new ChristmasWorld(canvas, {
      onCharacterClick: handleCharacterClick,
      onStarClick: openLetter,
      onHoverChange: () => {},
    });
    world.start();
    startTick();
    openBtn.disabled = false;
    openBtnLabel.textContent = CONFIG.intro.button;
  } catch (err) {
    console.error('[Christmas gift] Không thể khởi tạo cảnh 3D:', err);
    world = null;
    canvas.style.display = 'none';
    openBtnLabel.textContent = 'Không thể mở 3D';
    introError.hidden = false;
  }
}

function enterGift() {
  if (entered || !world) return;
  entered = true;

  // start the music box inside the user gesture
  music
    .start()
    .then(() => {
      musicAvailable = true;
      syncMusicUI();
    })
    .catch((err) => {
      console.warn('[Christmas gift] Không bật được nhạc:', err);
      musicAvailable = false;
      syncMusicUI();
    });

  intro.classList.add('is-leaving');
  intro.setAttribute('aria-hidden', 'true');
  intro.setAttribute('inert', '');
  ui.removeAttribute('inert');
  document.body.classList.add('is-entered');

  world.enter();
  world.setInteractive(true);

  setTimeout(() => {
    intro.style.display = 'none';
    letterBtn.focus({ preventScroll: true });
  }, 1050);

  autoBubbleTimer = setTimeout(() => {
    autoBubbleTimer = null;
    if (letterOpen) return;
    bubbleIndex = 0;
    showBubble(CONFIG.bubbles[0], 6600, 0);
  }, 2400);
}

/* ──────────────────────────── music UI ──────────────────────────── */

function syncMusicUI() {
  const off = !musicAvailable || !music.started || music.muted;
  musicBtn.classList.toggle('is-muted', off);
  musicBtn.setAttribute('aria-pressed', String(!off));
  if (!musicAvailable) {
    musicBtn.disabled = true;
    musicBtn.setAttribute('aria-label', 'Không có âm thanh');
    musicBtn.title = 'Trình duyệt không hỗ trợ âm thanh';
  } else {
    musicBtn.disabled = false;
    musicBtn.setAttribute('aria-label', off ? 'Bật nhạc' : 'Tắt nhạc');
    musicBtn.title = off ? 'Bật nhạc' : 'Tắt nhạc';
  }
}

async function toggleMusic() {
  if (!entered || !musicAvailable) return;
  try {
    await music.toggle();
  } catch (err) {
    console.warn('[Christmas gift] Lỗi âm thanh:', err);
    musicAvailable = false;
  }
  syncMusicUI();
}

/* ──────────────────────────── speech bubble ─────────────────────── */

function updateBubblePosition() {
  if (!world || !entered) return;
  const a = world.getBubbleAnchor();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const bw = bubbleEl.offsetWidth || 280;
  const bh = bubbleEl.offsetHeight || 56;
  const x = clamp(a.x, bw / 2 + 12, vw - bw / 2 - 12);
  // The bubble is anchored by its bottom-centre (translate(-50%, -100%) translateY(-22px)).
  // Make sure its top edge always clears the header, even on short landscape screens.
  const headerBottom = $('.topbar')?.getBoundingClientRect().bottom ?? 72;
  const minAnchor = Math.min(vh - 64, headerBottom + bh + 32);
  const top = clamp(a.y - 8, minAnchor, vh - 56);
  bubbleEl.style.left = `${x.toFixed(1)}px`;
  bubbleEl.style.top = `${top.toFixed(1)}px`;
}

function showBubble(text, duration = 5200, delay = 0) {
  clearTimeout(bubbleTimer);
  clearTimeout(bubbleDelayTimer);
  bubbleEl.classList.remove('is-visible');
  bubbleDelayTimer = setTimeout(() => {
    if (letterOpen) return;
    bubbleTextEl.textContent = text;
    updateBubblePosition();
    // force a style flush so retriggering the pop animation always replays
    void bubbleEl.offsetWidth;
    bubbleEl.classList.add('is-visible');
    if (duration > 0) {
      bubbleTimer = setTimeout(() => bubbleEl.classList.remove('is-visible'), duration);
    }
  }, delay);
}

function hideBubble() {
  clearTimeout(bubbleTimer);
  clearTimeout(bubbleDelayTimer);
  bubbleEl.classList.remove('is-visible');
}

function handleCharacterClick() {
  if (letterOpen || !entered) return;
  clearTimeout(autoBubbleTimer);
  autoBubbleTimer = null;
  bubbleIndex = (bubbleIndex + 1) % CONFIG.bubbles.length;
  showBubble(CONFIG.bubbles[bubbleIndex], 5400, 0);
  spawnHearts();
  world?.spawnShootingStar?.(true);
  music.chime?.();
}

/* ───────────────────────────── hearts ───────────────────────────── */

const HEART_PATH =
  'M12 20.6s-7-4.2-9.4-8.1C.9 9.4 2.1 6.1 5.2 5.3 7.4 4.8 9.6 6 12 8.7c2.4-2.7 4.6-3.9 6.8-3.4C22 6.1 23.1 9.4 21.4 12.5 19 16.4 12 20.6 12 20.6z';
const HEART_COLORS = ['#ff9eb2', '#ffcf8c', '#ff7f9a', '#ffe3ac', '#f5b5cc', '#ffb3a3'];

function spawnHearts() {
  if (!world) return;
  const origin = world.getHeartOrigin();
  for (let i = 0; i < 14; i++) {
    const el = document.createElement('span');
    el.className = 'heart-pop';
    const size = rand(11, 27);
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    const color = HEART_COLORS[i % HEART_COLORS.length];
    el.innerHTML = `<svg viewBox="0 0 24 22" aria-hidden="true"><path d="${HEART_PATH}" fill="${color}"/></svg>`;
    heartsLayer.appendChild(el);

    const dx = rand(-150, 150);
    const dy = rand(-220, -70);
    const rot = rand(-46, 46);
    const dur = rand(1150, 2000);
    const delay = rand(0, 180);
    const peak = rand(0.82, 1.15);
    const x0 = origin.x + rand(-30, 30);
    const y0 = origin.y + rand(-26, 26);

    const anim = el.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(0.15) rotate(0deg)`, opacity: 0, offset: 0 },
        {
          transform: `translate(${x0 + dx * 0.38}px, ${y0 + dy * 0.42}px) scale(${peak}) rotate(${rot * 0.35}deg)`,
          opacity: 1,
          offset: 0.28,
        },
        {
          transform: `translate(${x0 + dx * 0.8}px, ${y0 + dy * 0.82}px) scale(${peak * 0.82}) rotate(${rot * 0.8}deg)`,
          opacity: 0.78,
          offset: 0.62,
        },
        { transform: `translate(${x0 + dx}px, ${y0 + dy}px) scale(0.45) rotate(${rot}deg)`, opacity: 0, offset: 1 },
      ],
      { duration: dur, delay, easing: 'cubic-bezier(0.2, 0.65, 0.3, 1)', fill: 'forwards' }
    );
    anim.onfinish = () => el.remove();
  }
}

/* ──────────────────────────── the letter ────────────────────────── */

function getFocusable() {
  return $$('button, [href], [tabindex]:not([tabindex="-1"])', letterModal).filter(
    (el) => !el.disabled && el.offsetParent !== null
  );
}

function openLetter() {
  if (letterOpen) return;
  letterOpen = true;
  lastFocus = document.activeElement;
  clearTimeout(autoBubbleTimer);
  autoBubbleTimer = null;
  hideBubble();

  letterModal.classList.add('is-open');
  letterModal.setAttribute('aria-hidden', 'false');
  letterCard.scrollTop = 0;
  document.body.classList.add('modal-open');
  if (world) world.setInteractive(false);
  if (entered) ui.setAttribute('inert', '');
  world?.wish?.();

  setTimeout(() => {
    // focus the card itself so arrow keys can scroll the letter, and Tab reaches the close buttons
    letterCard.focus({ preventScroll: true });
  }, 80);
}

function closeLetter() {
  if (!letterOpen) return;
  letterOpen = false;
  letterModal.classList.remove('is-open');
  letterModal.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
  if (entered) ui.removeAttribute('inert');
  if (world) world.setInteractive(true);

  const canRestore =
    lastFocus &&
    lastFocus !== document.body &&
    document.contains(lastFocus) &&
    lastFocus.offsetParent !== null;
  const target = canRestore ? lastFocus : letterBtn;
  target?.focus?.({ preventScroll: true });
}

function onKeydown(e) {
  if (!letterOpen) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    closeLetter();
    return;
  }
  if (e.key === 'Tab') {
    const focusables = getFocusable();
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    } else if (!letterModal.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
    }
  }
}

/* ────────────────────────── positioning loop ────────────────────── */

function startTick() {
  const tick = () => {
    if (world && entered && !letterOpen) updateBubblePosition();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ───────────────────────────── events ───────────────────────────── */

openBtn.addEventListener('click', enterGift);
fallbackLetterBtn.addEventListener('click', openLetter);
letterBtn.addEventListener('click', openLetter);
musicBtn.addEventListener('click', toggleMusic);
$$('[data-close]', letterModal).forEach((el) => el.addEventListener('click', closeLetter));
document.addEventListener('keydown', onKeydown);

window.addEventListener(
  'resize',
  () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      world?.resize();
      if (entered && !letterOpen) updateBubblePosition();
    });
  },
  { passive: true }
);

window.addEventListener('orientationchange', () => {
  setTimeout(() => {
    world?.resize();
    if (entered && !letterOpen) updateBubblePosition();
  }, 240);
});

// A tiny handle for debugging / tinkering from the console.
window.__gift = {
  get world() { return world; },
  music,
  openGift: enterGift,
  openLetter,
  closeLetter,
  config: CONFIG,
};

/* ───────────────────────────── go! ──────────────────────────────── */

init();
