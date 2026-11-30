import { Style3DRenderer } from './style3d.js';
import { Style2DRenderer } from './style2d.js';
import { ProceduralSFX } from './sfx.js';

const DURATIONS = {
  dribble: 3.4,
  shot: 3.2,
  gk_dive: 3.6,
};

const ANIM_INFO = {
  dribble: {
    title: 'Бег с мячом от первого лица',
    desc: 'Спринт с финтом мимо защитника, покачивание камеры, работа бутс и спидлайны.',
  },
  shot: {
    title: 'Суперудар (Drive / Tiger Shot)',
    desc: 'Накопление ауры, аниме-врезка глаз, impact-фрейм удара и огненная траектория в девятку.',
  },
  gk_dive: {
    title: 'Прыжок вратаря в слоу-мо',
    desc: 'Вид на ворота, замедление времени, бросок вратаря в полный рост и касание кончиками перчаток.',
  },
};

const stageGrid = document.getElementById('stage-grid');
const slot3d = document.getElementById('slot-3d');
const slot2d = document.getElementById('slot-2d');
const viewport3d = document.getElementById('viewport-3d');
const viewport2d = document.getElementById('viewport-2d');

const animTitle = document.getElementById('anim-title');
const animDesc = document.getElementById('anim-desc');
const timeline = document.getElementById('timeline');
const timeReadout = document.getElementById('time-readout');

const btnPlay = document.getElementById('btn-play');
const btnSlow = document.getElementById('btn-slow');
const btnReplay = document.getElementById('btn-replay');
const btnSfx = document.getElementById('btn-sfx');

const renderer3d = new Style3DRenderer(viewport3d);
const renderer2d = new Style2DRenderer(viewport2d);
const sfx = new ProceduralSFX();

let currentAnim = 'dribble';
let viewMode = 'split';
let playing = true;
let slowMo = false;
let progress = 0;
let lastFrameTime = performance.now();
let prevProgress = 0;

function updateAnimInfo() {
  const info = ANIM_INFO[currentAnim];
  animTitle.textContent = info.title;
  animDesc.textContent = info.desc;
  document.querySelectorAll('[data-anim]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.anim === currentAnim);
  });
}

function setViewMode(mode) {
  viewMode = mode;
  stageGrid.dataset.mode = mode;
  slot3d.hidden = mode === '2d';
  slot2d.hidden = mode === '3d';
  document.querySelectorAll('[data-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === mode);
  });
  requestAnimationFrame(() => {
    renderer3d.resize();
    renderer2d.resize();
    renderBoth();
  });
}

function setAnim(anim) {
  currentAnim = anim;
  progress = 0;
  prevProgress = 0;
  playing = true;
  btnPlay.textContent = '⏸ Пауза';
  updateAnimInfo();
  renderBoth();
}

function renderBoth() {
  if (viewMode !== '2d') renderer3d.render(currentAnim, progress);
  if (viewMode !== '3d') renderer2d.render(currentAnim, progress);
  timeline.value = String(Math.round(progress * 1000));
  timeReadout.textContent = `${Math.round(progress * 100)}%`;
}

function triggerProceduralSFX(prevT, curT) {
  if (curT < prevT) return;
  if (currentAnim === 'shot' && prevT < 0.45 && curT >= 0.45) {
    sfx.playKick();
  } else if (currentAnim === 'gk_dive' && prevT < 0.74 && curT >= 0.74) {
    sfx.playSave();
  } else if (currentAnim === 'dribble') {
    const prevStep = Math.floor(prevT * 5);
    const curStep = Math.floor(curT * 5);
    if (curStep > prevStep) sfx.playTap();
  }
}

function tick(now) {
  const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
  lastFrameTime = now;

  if (playing) {
    const speed = slowMo ? 0.35 : 1.0;
    prevProgress = progress;
    progress += (dt * speed) / DURATIONS[currentAnim];
    if (progress >= 1) progress -= 1;
    triggerProceduralSFX(prevProgress, progress);
    renderBoth();
  }

  requestAnimationFrame(tick);
}

document.querySelectorAll('[data-anim]').forEach((btn) => {
  btn.addEventListener('click', () => setAnim(btn.dataset.anim));
});

document.querySelectorAll('[data-view]').forEach((btn) => {
  btn.addEventListener('click', () => setViewMode(btn.dataset.view));
});

btnPlay.addEventListener('click', () => {
  playing = !playing;
  btnPlay.textContent = playing ? '⏸ Пауза' : '▶ Играть';
});

btnSlow.addEventListener('click', () => {
  slowMo = !slowMo;
  btnSlow.classList.toggle('active', slowMo);
  btnSlow.textContent = slowMo ? '⚡ Слоу-мо: 0.35x' : '⚡ Слоу-мо: 1.0x';
});

btnReplay.addEventListener('click', () => {
  progress = 0;
  prevProgress = 0;
  playing = true;
  btnPlay.textContent = '⏸ Пауза';
  renderBoth();
});

btnSfx.addEventListener('click', () => {
  const on = sfx.toggle();
  btnSfx.classList.toggle('active', on);
  btnSfx.textContent = on ? '🔊 Звук: ВКЛ' : '🔇 Звук: ВЫКЛ';
});

timeline.addEventListener('input', () => {
  playing = false;
  btnPlay.textContent = '▶ Играть';
  progress = Number(timeline.value) / 1000;
  renderBoth();
});

window.addEventListener('resize', () => {
  renderer3d.resize();
  renderer2d.resize();
  renderBoth();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Digit1') setAnim('dribble');
  else if (e.code === 'Digit2') setAnim('shot');
  else if (e.code === 'Digit3') setAnim('gk_dive');
  else if (e.code === 'Space') {
    e.preventDefault();
    btnPlay.click();
  } else if (e.code === 'KeyS') {
    btnSlow.click();
  } else if (e.code === 'KeyR') {
    btnReplay.click();
  }
});

updateAnimInfo();
setViewMode('split');
requestAnimationFrame(tick);
