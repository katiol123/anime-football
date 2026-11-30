import { Style3DRenderer } from './style3d.js';
import { ProceduralSFX } from './sfx.js';

const DURATIONS = {
  dribble: 3.0,
  clash: 3.4,
  shot: 3.2,
  gk_dive: 3.6,
};

const ANIM_INFO = {
  dribble: {
    title: 'Бег с мячом (вид спереди, универсальный)',
    desc: 'Камера спереди как в Captain Tsubasa Vol. II — бегущий газон без разметки, ворот и других игроков.',
  },
  clash: {
    title: 'Столкновение 1 на 1 (вид спереди + соперник со спины)',
    desc: 'Бегущий игрок с мячом лицом к камере встречает защитника #4 на переднем плане со спины.',
  },
  shot: {
    title: 'Суперудар (универсальный, вид спереди 3/4)',
    desc: 'Накопление ауры, аниме-врезка глаз, impact-фрейм и вылет огненного мяча мимо камеры.',
  },
  gk_dive: {
    title: 'Прыжок вратаря в слоу-мо (универсальный)',
    desc: 'Только рамка ворот, вратарь #1 и летящий в девятку мяч — можно показывать после любого удара.',
  },
};

const viewport3d = document.getElementById('viewport-3d');
const animTitle = document.getElementById('anim-title');
const animDesc = document.getElementById('anim-desc');
const timeline = document.getElementById('timeline');
const timeReadout = document.getElementById('time-readout');

const btnPlay = document.getElementById('btn-play');
const btnSlow = document.getElementById('btn-slow');
const btnReplay = document.getElementById('btn-replay');
const btnSfx = document.getElementById('btn-sfx');

const renderer3d = new Style3DRenderer(viewport3d);
const sfx = new ProceduralSFX();

let currentAnim = 'dribble';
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

function setAnim(anim) {
  currentAnim = anim;
  progress = 0;
  prevProgress = 0;
  playing = true;
  btnPlay.textContent = '⏸ Пауза';
  updateAnimInfo();
  renderScene();
}

function setHero(key) {
  renderer3d.setHeroPreset(key);
  document.querySelectorAll('[data-hero]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.hero === key);
  });
  renderScene();
}

function renderScene() {
  renderer3d.render(currentAnim, progress);
  timeline.value = String(Math.round(progress * 1000));
  timeReadout.textContent = `${Math.round(progress * 100)}%`;
}

function triggerProceduralSFX(prevT, curT) {
  if (curT < prevT) return;
  if (currentAnim === 'shot' && prevT < 0.46 && curT >= 0.46) {
    sfx.playKick();
  } else if (currentAnim === 'gk_dive' && prevT < 0.74 && curT >= 0.74) {
    sfx.playSave();
  } else if (currentAnim === 'clash' && prevT < 0.45 && curT >= 0.45) {
    sfx.playSave();
  } else if (currentAnim === 'dribble') {
    const prevStep = Math.floor(prevT * 4);
    const curStep = Math.floor(curT * 4);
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
    renderScene();
  }

  requestAnimationFrame(tick);
}

document.querySelectorAll('[data-anim]').forEach((btn) => {
  btn.addEventListener('click', () => setAnim(btn.dataset.anim));
});

document.querySelectorAll('[data-hero]').forEach((btn) => {
  btn.addEventListener('click', () => setHero(btn.dataset.hero));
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
  renderScene();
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
  renderScene();
});

window.addEventListener('resize', () => {
  renderer3d.resize();
  renderScene();
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Digit1') setAnim('dribble');
  else if (e.code === 'Digit2') setAnim('clash');
  else if (e.code === 'Digit3') setAnim('shot');
  else if (e.code === 'Digit4') setAnim('gk_dive');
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
renderScene();
requestAnimationFrame(tick);
