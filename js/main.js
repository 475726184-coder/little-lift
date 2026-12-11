import {
  ALL_FEATURED_LIST,
  ALL_FLOORS,
  BASEMENT_FEATURED_LIST,
  FEATURED_ROOMS,
  GROUND_FEATURED_LIST,
  TOTAL_FLOORS,
  floorAudioKey,
  floorToDecade,
  floorToIndex,
  formatFloor,
  formatFloorZh,
  getDecadeFloors,
  getDecadeLabel,
  getFloorInfo,
  indexToFloor,
  isValidFloor,
} from './data.js';
import { audioEngine } from './audio.js';
import { registerPWA } from './pwa.js';

const el = id => document.getElementById(id);

const STORAGE_KEY = 'little_lift_progress_v2';
const TOTAL_STAMPS = ALL_FEATURED_LIST.length; // 13

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const visited = Array.isArray(parsed.visited)
        ? [...new Set(parsed.visited.map(Number).filter(isValidFloor))]
        : [1];
      const stamps = Array.isArray(parsed.stamps)
        ? [...new Set(parsed.stamps.map(Number).filter(f => Boolean(FEATURED_ROOMS[f])))]
        : [];
      return { visited: visited.length ? visited : [1], stamps };
    }
  } catch {}
  return { visited: [1], stamps: [] };
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {}
}

let progress = loadProgress();
let currentFloor = 1;
let currentDecade = 0; // -1 (B1-B10) .. 9 (91-100)
let phase = 'choose'; // 'choose' | 'moving' | 'arrived' | 'open'
let soundOn = true;
let inputMode = 'grid'; // 'grid' | 'keypad'
let keypadBuffer = '';
let keypadBasement = false;
let questFloor = null;

// Interactive room round state
let roundCount = 0;
let roundDone = false;
let litIds = new Set();
let roundToken = 0;
let neighborActionIdx = 0;

// Motion atlas & video cache
const atlasCache = new Map();
const videoSupportCache = new Map();
let roomHasVideo = false;
let motionRaf = 0;
let motionPlaybackId = 0;
let drumClips = [];
let activeDrum = null;

function initUI() {
  renderStops();
  renderDecade();
  renderKeypad();
  updateHeaderBadges();
  loadFloorScene(1);
  bindEvents();
  registerPWA();
}

function buildStopCard(room) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'stop-card' + (room.isBasement ? ' basement-card' : '');
  btn.dataset.floor = room.floor;
  const label = formatFloor(room.floor);
  btn.setAttribute('aria-label', `${formatFloorZh(room.floor)} ${room.nameZh}`);
  const hasStamp = progress.stamps.includes(room.floor);
  btn.innerHTML = `
    <img src="${room.image}" alt="" loading="lazy">
    <span class="stop-num">${label}</span>
    ${hasStamp ? '<span class="stop-stamp" aria-hidden="true">⭐</span>' : ''}
    <span class="stop-title">${room.nameZh}</span>
  `;
  btn.onclick = () => {
    audioEngine.unlock();
    audioEngine.playKeypad(Math.abs(room.floor) % 10);
    rideTo(room.floor);
  };
  return btn;
}

function renderStops() {
  el('stopsGrid').replaceChildren(...GROUND_FEATURED_LIST.map(buildStopCard));
  el('basementStopsGrid').replaceChildren(...BASEMENT_FEATURED_LIST.map(buildStopCard));
  updateStopHighlights();
}

function renderDecade() {
  const floors = getDecadeFloors(currentDecade);
  const decadeLabel = el('decadeLabel');
  decadeLabel.textContent = getDecadeLabel(currentDecade);
  decadeLabel.classList.toggle('is-basement', currentDecade < 0);

  const btns = floors.map(n => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'floor-btn'
      + (n < 0 ? ' basement-btn' : '')
      + (FEATURED_ROOMS[n] ? ' featured-dot' : '');
    if (questFloor === n) b.classList.add('quest-target');
    b.textContent = formatFloor(n);
    b.disabled = phase === 'moving';
    b.setAttribute('aria-pressed', String(currentFloor === n && phase !== 'choose'));
    b.setAttribute('aria-label', formatFloorZh(n));
    b.onclick = () => {
      audioEngine.unlock();
      audioEngine.playKeypad(Math.abs(n) % 10);
      rideTo(n);
    };
    return b;
  });

  el('floorsView').replaceChildren(...btns);
  el('prevDecade').disabled = phase === 'moving' || currentDecade <= -1;
  el('nextDecade').disabled = phase === 'moving' || currentDecade >= 9;
  updateStopHighlights();
}

function updateStopHighlights() {
  document.querySelectorAll('.stop-card').forEach(card => {
    const f = Number(card.dataset.floor);
    card.disabled = phase === 'moving';
    card.setAttribute('aria-current', String(currentFloor === f && phase !== 'choose'));
    card.classList.toggle('quest-target', questFloor === f);
  });
}

function updateKeypadScreen(flashMessage = '') {
  const screen = el('keypadView').querySelector('.keypad-screen');
  screen.classList.toggle('basement-mode', keypadBasement);
  el('keypadHint').textContent = keypadBasement ? '地下 B1–B10' : 'B1–B10 / 1–100';
  if (flashMessage) {
    el('keypadInput').textContent = flashMessage;
  } else {
    el('keypadInput').textContent = (keypadBasement ? 'B' : '') + (keypadBuffer || '_');
  }
  const bKey = el('keypadGrid').querySelector('[data-key="B"]');
  if (bKey) {
    bKey.classList.toggle('active', keypadBasement);
    bKey.setAttribute('aria-pressed', String(keypadBasement));
  }
}

function renderKeypad() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'B', '0', 'C', 'GO'];
  el('keypadGrid').replaceChildren(...keys.map(k => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = k;
    const isBottom = ['B', '0', 'C', 'GO'].includes(k);
    b.className = 'key-btn'
      + (isBottom ? ' bottom-key' : '')
      + (k === 'B' ? ' basement-toggle' : '')
      + (k === 'GO' ? ' go-btn' : '')
      + (k === 'C' ? ' clear-btn' : '');
    b.textContent = k === 'C' ? '⌫' : k;
    if (k === 'B') {
      b.setAttribute('aria-label', '地下负楼层切换 B');
      b.setAttribute('aria-pressed', String(keypadBasement));
    }
    b.onclick = () => handleKeypadKey(k);
    return b;
  }));
  updateKeypadScreen();
}

function handleKeypadKey(key) {
  if (phase === 'moving') return;
  audioEngine.unlock();

  if (key === 'B') {
    audioEngine.playKeypad(2);
    keypadBasement = !keypadBasement;
    if (keypadBasement && keypadBuffer) {
      const val = Number(keypadBuffer);
      if (val > 10) keypadBuffer = '';
    }
    updateKeypadScreen();
    return;
  }

  if (key === 'C') {
    audioEngine.playKeypad(0);
    if (keypadBuffer.length > 0) {
      keypadBuffer = keypadBuffer.slice(0, -1);
    } else if (keypadBasement) {
      keypadBasement = false;
    }
    updateKeypadScreen();
    return;
  }

  if (key === 'GO') {
    const num = Number(keypadBuffer);
    const maxAllowed = keypadBasement ? 10 : 100;
    if (num >= 1 && num <= maxAllowed) {
      const target = keypadBasement ? -num : num;
      keypadBuffer = '';
      keypadBasement = false;
      updateKeypadScreen();
      rideTo(target);
    } else {
      audioEngine.playKeypad(1);
      keypadBuffer = '';
      updateKeypadScreen(keypadBasement ? 'B1–B10' : '1–100');
      setTimeout(() => updateKeypadScreen(), 720);
    }
    return;
  }

  const next = keypadBuffer + key;
  const val = Number(next);
  const maxAllowed = keypadBasement ? 10 : 100;
  const maxLen = keypadBasement ? 2 : 3;
  if (val >= 1 && val <= maxAllowed && next.length <= maxLen) {
    keypadBuffer = next;
    updateKeypadScreen();
    audioEngine.playKeypad(Number(key));
  }
}

function updateHeaderBadges() {
  el('stampCount').textContent = `${progress.stamps.length}/${TOTAL_STAMPS}`;
}

function stopMotion() {
  motionPlaybackId++;
  cancelAnimationFrame(motionRaf);
  el('motionCanvas').hidden = true;
  const vid = el('roomVideo');
  vid.pause();
  vid.hidden = true;
  vid.classList.remove('video-react');
  roomHasVideo = false;
  if (activeDrum) {
    activeDrum.pause();
    activeDrum.hidden = true;
    activeDrum = null;
  }
}

function pulseRoomVideo() {
  if (!roomHasVideo) return;
  const vid = el('roomVideo');
  vid.classList.remove('video-react');
  void vid.offsetWidth;
  vid.classList.add('video-react');
}

function prepareDrumVideos() {
  if (drumClips.length) return;
  for (let i = 1; i <= 3; i++) {
    const v = document.createElement('video');
    v.playsInline = true;
    v.muted = true; // Audio handled synchronously via Web Audio API for iOS Safari reliability
    v.preload = 'auto';
    v.hidden = true;
    v.src = `assets/rooms/drum/${i}.mp4`;
    v.onended = () => {
      if (activeDrum === v) {
        v.hidden = true;
        activeDrum = null;
      }
    };
    el('drumClips').append(v);
    drumClips.push(v);
  }
}

let availableVideosPromise = null;
async function getAvailableVideos() {
  if (!availableVideosPromise) {
    availableVideosPromise = fetch('assets/videos/manifest.json')
      .then(r => (r.ok ? r.json() : { videos: [] }))
      .then(d => new Set(Array.isArray(d.videos) ? d.videos : []))
      .catch(() => new Set());
  }
  return availableVideosPromise;
}

async function checkRoomVideo(videoUrl) {
  if (!videoUrl) return false;
  if (videoSupportCache.has(videoUrl)) return videoSupportCache.get(videoUrl);
  const filename = videoUrl.split('/').pop();
  const set = await getAvailableVideos();
  const ok = set.has(filename);
  videoSupportCache.set(videoUrl, ok);
  return ok;
}

function loadAtlas(friend) {
  if (!atlasCache.has(friend)) {
    const img = new Image();
    img.src = `assets/rooms/motion/${friend}.webp`;
    img.decode().catch(() => {});
    atlasCache.set(friend, img);
  }
  return atlasCache.get(friend);
}

async function playMotionAtlas(room) {
  if (!room.motionAtlas || !room.patch) return;
  const id = ++motionPlaybackId;
  const canvas = el('motionCanvas');
  const ctx = canvas.getContext('2d');
  const atlas = loadAtlas(room.id);
  try {
    await atlas.decode();
    if (id !== motionPlaybackId) return;
    const [x, y, w, h] = room.patch;
    const start = performance.now();
    let prev = -1;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const draw = now => {
      if (id !== motionPlaybackId) return;
      const f = Math.floor((now - start) * 30 / 1000);
      if (f >= 72) {
        canvas.hidden = true;
        return;
      }
      if (f !== prev) {
        ctx.clearRect(x, y, w, h);
        ctx.drawImage(atlas, (f % 8) * w, Math.floor(f / 8) * h, w, h, x, y, w, h);
        prev = f;
      }
      canvas.hidden = false;
      motionRaf = requestAnimationFrame(draw);
    };
    draw(start);
  } catch {
    canvas.hidden = true;
  }
}

function loadFloorScene(floor) {
  stopMotion();
  roundToken++;
  roundCount = 0;
  roundDone = false;
  litIds.clear();
  neighborActionIdx = 0;
  el('fxLayer').replaceChildren();
  el('hotspots').replaceChildren();
  el('stageHud').hidden = true;
  el('lift').classList.toggle('in-basement', floor < 0);
  el('display').textContent = formatFloor(floor);

  const info = getFloorInfo(floor);
  const floorLabel = formatFloor(floor);
  const bg = el('roomBg');
  const neighborBtn = el('neighborBtn');

  if (info.isFeatured) {
    el('roomTag').textContent = `${info.nameEn} · ${floorLabel}`;
    bg.src = info.image;
    bg.classList.remove('ambient-breathe');
    neighborBtn.hidden = true;
    // Preload room, halfway, vehicle/creature, and easter egg audio clips
    const eggClips = (info.easterEggs || []).map(e => e.audio);
    const spotClips = (info.hotspots || []).map(s => s.wordAudio).filter(Boolean);
    audioEngine.preload(
      info.inviteAudio,
      info.actionAudio,
      info.praiseAudio,
      'words/halfway',
      'mom/ten-praise',
      ...eggClips,
      ...spotClips,
    );
    // Load seamless AI loop video if available in manifest.json
    checkRoomVideo(info.video).then(hasVid => {
      if (currentFloor !== floor) return;
      if (hasVid) {
        roomHasVideo = true;
        const vid = el('roomVideo');
        vid.poster = info.image;
        vid.muted = true;
        vid.playsInline = true;
        vid.loop = true;
        if (!vid.src.endsWith(info.video)) {
          vid.src = info.video;
        }
        vid.hidden = false;
        vid.play().catch(() => {});
      } else {
        if (info.mode === 'drum') prepareDrumVideos();
        if (info.motionAtlas) loadAtlas(info.id);
      }
    });
  } else {
    el('roomTag').textContent = `${info.theme.titleEn} · ${floorLabel}`;
    bg.src = info.theme.bg;
    bg.classList.add('ambient-breathe');
    neighborBtn.hidden = false;
    neighborBtn.classList.remove('hopping', 'wiggling', 'spinning');
    el('neighborImg').src = `assets/rooms/characters/${info.neighbor.id}.png`;
    el('floorPillow').textContent = floorLabel;
    audioEngine.preload(
      info.neighbor.greetingAudio,
      'words/jump',
      'words/wave',
      'words/wiggle',
      'words/spin',
      'words/halfway',
      'mom/ten-praise',
    );
  }
}

function rideTo(target) {
  if (phase === 'moving' || !isValidFloor(target)) return;
  audioEngine.unlock();
  const start = currentFloor;
  const startIdx = floorToIndex(start);
  const targetIdx = floorToIndex(target);
  const closingDelay = phase === 'open' ? 680 : 0;

  roundToken++;
  phase = 'moving';
  currentFloor = target;
  currentDecade = floorToDecade(target);

  if (!progress.visited.includes(target)) {
    progress.visited.push(target);
    saveProgress();
  }

  stopMotion();
  el('stageHud').hidden = true;
  el('hotspots').replaceChildren();
  el('lift').classList.remove('opened');
  el('lift').classList.toggle('down', targetIdx < startIdx);
  el('doorTap').disabled = true;

  renderDecade();

  const clips = [floorAudioKey(target)];
  if (targetIdx !== startIdx) {
    clips.push(targetIdx > startIdx ? 'words/up' : 'words/down');
  }
  audioEngine.playSequence(clips, 0.08);

  setTimeout(() => {
    el('lift').classList.add('moving');
    const steps = 8;
    let step = 0;
    const stepMs = startIdx === targetIdx ? 55 : 190;
    const timer = setInterval(() => {
      step++;
      const shownFloor = indexToFloor(startIdx + ((targetIdx - startIdx) * step) / steps);
      el('display').textContent = formatFloor(shownFloor);
      el('lift').classList.toggle('in-basement', shownFloor < 0);
      if (step < steps) return;
      clearInterval(timer);
      el('lift').classList.remove('moving');
      loadFloorScene(target);
      phase = 'arrived';
      el('doorTap').disabled = false;
      audioEngine.playDingDong();
      renderDecade();
    }, stepMs);
  }, closingDelay);
}

function openElevatorDoors() {
  if (phase !== 'arrived') return;
  audioEngine.unlock();
  phase = 'open';
  el('doorTap').disabled = true;
  el('lift').classList.add('opened');
  audioEngine.playDoorWhoosh();

  const info = getFloorInfo(currentFloor);
  if (info.isFeatured) {
    if (roomHasVideo) {
      const vid = el('roomVideo');
      vid.hidden = false;
      vid.play().catch(() => {});
    }
    audioEngine.playSequence([info.inviteAudio], 0.08);
    setupFeaturedGame(info);
  } else {
    audioEngine.playSequence(['words/open', info.neighbor.greetingAudio], 0.12);
    setupThemedRoomGame(info);
  }

  // Check if this completed a Quest!
  if (questFloor === currentFloor) {
    questFloor = null;
    el('questBtn').classList.remove('active');
    el('questLabel').textContent = '找楼层';
    setTimeout(() => {
      audioEngine.playCelebration();
      spawnConfetti(20);
      audioEngine.playSequence(['mom/quest-praise'], 0.08);
    }, 850);
    renderDecade();
  }
}

function renderProgressHud(count, total, text, isHalfway = false) {
  el('stageHud').hidden = false;
  el('englishBanner').textContent = text;
  const holder = el('progressDots');
  holder.classList.remove('halfway-pop');

  if (total > 5) {
    holder.classList.add('has-bar');
    const pct = Math.min(100, Math.round((count / total) * 100));
    holder.innerHTML = `
      <span class="progress-count-pill">⭐ ${count} / ${total}</span>
      <span class="progress-track" aria-hidden="true">
        <i class="progress-fill" style="width:${pct}%"></i>
        <b class="progress-mid"></b>
      </span>
    `;
    if (isHalfway) {
      void holder.offsetWidth;
      holder.classList.add('halfway-pop');
    }
  } else {
    holder.classList.remove('has-bar');
    const dots = Array.from({ length: total }, (_, i) => {
      const d = document.createElement('span');
      d.className = 'dot' + (i < count ? ' filled' : '');
      return d;
    });
    holder.replaceChildren(...dots);
  }
}

function createEasterEggNode(egg) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hotspot egg-target';
  btn.dataset.eggId = egg.id;
  btn.style.left = `${egg.x}%`;
  btn.style.top = `${egg.y}%`;
  btn.style.width = `${egg.w}%`;
  btn.style.height = `${egg.h}%`;
  btn.setAttribute('aria-label', `${egg.wordEn} ${egg.wordZh}`);
  btn.innerHTML = `<span class="egg-glint" aria-hidden="true">✨</span>`;
  btn.onclick = ev => {
    ev.stopPropagation();
    if (phase !== 'open') return;
    handleEasterEggTap(egg, btn);
  };
  return btn;
}

function handleEasterEggTap(egg, btn) {
  audioEngine.unlock();
  btn.classList.remove('egg-pop');
  void btn.offsetWidth;
  btn.classList.add('egg-pop');
  audioEngine.playAnimalSfx(egg.sfx || 'sparkle');
  audioEngine.playSequence([egg.audio], 0.05);
  const cx = egg.x + egg.w / 2;
  const cy = egg.y + egg.h / 2;
  spawnWordCard(cx, cy, egg.emoji, egg.wordEn, egg.wordZh);
}

function createFeaturedSpotNode(room, spot, idx, animateIn = false) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.dataset.spotId = spot.id;
  btn.dataset.role = 'main';
  btn.style.left = `${spot.x}%`;
  btn.style.top = `${spot.y}%`;
  btn.style.width = `${spot.w}%`;
  btn.style.height = `${spot.h}%`;

  if (room.mode === 'pop-bubbles' || room.mode === 'blow-bubbles') {
    btn.className = 'hotspot bubble-target';
    btn.style.setProperty('--delay', `${idx * 0.35}s`);
  } else if (room.mode === 'star-count') {
    btn.className = 'hotspot star-target';
    btn.style.setProperty('--delay', `${idx * 0.32}s`);
    btn.textContent = spot.label;
  } else if (room.mode === 'dig-gems') {
    btn.className = 'hotspot gem-target';
    btn.style.setProperty('--delay', `${idx * 0.32}s`);
    btn.textContent = spot.label;
  } else if (room.mode === 'sea-creatures') {
    btn.className = 'hotspot sea-target';
    btn.style.setProperty('--delay', `${idx * 0.38}s`);
    btn.textContent = spot.label;
  } else {
    btn.className = 'hotspot ring-cue';
    btn.innerHTML = `<span>${spot.label}</span>`;
  }

  if (animateIn) btn.classList.add('wave-in');
  btn.onclick = () => handleFeaturedTap(room, spot, btn, idx);
  return btn;
}

function renderFeaturedWave(room, spots, animateIn = false) {
  const container = el('hotspots');
  // Preserve easter egg buttons, replace only main counting hotspots
  container.querySelectorAll('[data-role="main"]').forEach(n => n.remove());
  spots.forEach((spot, idx) => {
    container.append(createFeaturedSpotNode(room, spot, idx, animateIn));
  });
}

function setupFeaturedGame(room) {
  roundToken++;
  roundCount = 0;
  roundDone = false;
  litIds.clear();
  renderProgressHud(0, room.targetCount, room.promptEn);

  const container = el('hotspots');
  const eggNodes = (room.easterEggs || []).map(createEasterEggNode);
  container.replaceChildren(...eggNodes);
  renderFeaturedWave(room, room.hotspots, false);
}

function handleFeaturedTap(room, spot, btn, idx) {
  if (phase !== 'open') return;
  audioEngine.unlock();

  const isWaveRoom = Boolean(room.waveSize && room.wave2Hotspots);
  if (isWaveRoom && litIds.has(spot.id)) return;

  if (roundDone && !isWaveRoom) {
    roundCount = 0;
    roundDone = false;
  }
  if (roundDone && isWaveRoom) return;

  if (isWaveRoom) litIds.add(spot.id);
  roundCount++;
  const stepNum = Math.min(roundCount, room.targetCount);
  const isHalfway = room.targetCount > 5 && stepNum === 5;
  const cx = spot.x + spot.w / 2;
  const cy = spot.y + spot.h / 2;
  const tokenAtTap = roundToken;

  pulseRoomVideo();

  // Trigger mode-specific visuals, SFX & voice — every tapped item disappears cleanly!
  if (room.mode === 'drum') {
    btn.classList.add('popped-out');
    if (!roomHasVideo) {
      const v = drumClips[(stepNum - 1) % 3];
      if (v) {
        if (activeDrum) { activeDrum.pause(); activeDrum.hidden = true; }
        activeDrum = v;
        v.currentTime = 0;
        v.hidden = false;
        v.play().catch(() => {});
      }
    }
    audioEngine.playAnimalSfx('drum');
    const seq = ['words/tap.wav', `numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.04);
    spawnNumberPop(cx, cy - 8, stepNum);
  } else if (room.mode === 'garage-cars') {
    btn.classList.add('drove-away');
    audioEngine.playHonk(idx);
    spawnVehicleZoom(cx, cy - 6, spot.label);
    spawnNumberPop(cx, cy - 12, stepNum);
    const seq = [];
    if (stepNum === 1 || stepNum === 6 || spot.wordAudio) {
      seq.push(stepNum === 1 ? 'words/honk' : (spot.wordAudio || 'words/honk'));
    }
    seq.push(`numbers/${stepNum}`);
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
  } else if (room.mode === 'dig-gems') {
    btn.classList.add('popped-out');
    audioEngine.playDig(idx);
    spawnGemSparkles(cx, cy);
    spawnNumberPop(cx, cy - 6, stepNum);
    const seq = stepNum === 1 ? ['words/dig', 'numbers/1'] : [`numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
  } else if (room.mode === 'sea-creatures') {
    btn.classList.add('swam-away');
    audioEngine.playSwim(idx);
    spawnRisingBubbles(cx, cy);
    spawnNumberPop(cx, cy - 6, stepNum);
    const seq = spot.wordAudio && stepNum % 2 === 1
      ? [spot.wordAudio, `numbers/${stepNum}`]
      : (stepNum === 2 ? ['words/swim', 'numbers/2'] : [`numbers/${stepNum}`]);
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
  } else if (room.mode === 'pop-bubbles') {
    btn.classList.add('popped-out');
    audioEngine.playPop(stepNum);
    const seq = [`numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
    spawnNumberPop(cx, cy, stepNum);
    if (!roomHasVideo) playMotionAtlas(room);
  } else if (room.mode === 'star-count') {
    btn.classList.add('popped-out');
    audioEngine.playStar(idx);
    const seq = [`numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
    spawnNumberPop(cx, cy - 5, stepNum);
  } else if (room.mode === 'water-flowers') {
    btn.classList.add('popped-out');
    audioEngine.playSplash();
    spawnWaterDrops(cx, cy - 10);
    spawnNumberPop(cx, cy - 8, stepNum);
    if (!roomHasVideo) playMotionAtlas(room);
    const seq = stepNum === 1 ? [room.actionAudio, 'numbers/1'] : [`numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
  } else if (room.mode === 'count-items') {
    btn.classList.add('popped-out');
    audioEngine.playAnimalSfx('chomp');
    spawnNumberPop(cx, cy, stepNum);
    if (!roomHasVideo) playMotionAtlas(room);
    const seq = stepNum === 1 ? [room.actionAudio, 'numbers/1'] : [`numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
  } else if (room.mode === 'bird-notes') {
    btn.classList.add('swam-away');
    audioEngine.playNote(stepNum - 1);
    spawnNumberPop(cx, cy, stepNum);
    const seq = stepNum === 1 ? [room.actionAudio, 'numbers/1'] : [`numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
  } else if (room.mode === 'blow-bubbles') {
    btn.classList.add('popped-out');
    audioEngine.playPop(stepNum);
    spawnRisingBubbles(cx, cy);
    spawnNumberPop(cx, cy - 6, stepNum);
    const seq = (stepNum === 1 || stepNum === 6) ? [room.actionAudio, `numbers/${stepNum}`] : [`numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
  } else if (room.mode === 'ball-roll' || room.mode === 'ball-catch') {
    btn.classList.add('popped-out');
    audioEngine.playKeypad(stepNum + 1);
    spawnBallArc(cx, cy, room.mode === 'ball-catch' ? 28 : 16, -8, spot.label);
    spawnNumberPop(cx, cy - 10, stepNum);
    const seq = (stepNum === 1 || stepNum === 6) ? [room.actionAudio, `numbers/${stepNum}`] : [`numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
  } else if (room.mode === 'bell-ring') {
    btn.classList.add('popped-out');
    audioEngine.playBell();
    spawnGemSparkles(cx, cy);
    spawnNumberPop(cx, cy, stepNum);
    const seq = (stepNum === 1 || stepNum === 6) ? [room.actionAudio, `numbers/${stepNum}`] : [`numbers/${stepNum}`];
    if (isHalfway) seq.push('words/halfway');
    audioEngine.playSequence(seq, 0.05);
  }

  // Midway 5/10 encouragement & Wave 2 refresh
  if (isHalfway) {
    audioEngine.playHalfway();
    spawnConfetti(10);
    renderProgressHud(stepNum, room.targetCount, 'Five! Keep going!', true);
    if (isWaveRoom) {
      setTimeout(() => {
        if (roundToken !== tokenAtTap || currentFloor !== room.floor || phase !== 'open') return;
        renderFeaturedWave(room, room.wave2Hotspots, true);
        renderProgressHud(stepNum, room.targetCount, room.promptEn);
      }, 900);
    }
  } else {
    renderProgressHud(stepNum, room.targetCount, room.promptEn);
  }

  // Full 10/10 completion celebration
  if (stepNum >= room.targetCount && !roundDone) {
    roundDone = true;
    earnStamp(room.floor);
    setTimeout(() => {
      if (roundToken !== tokenAtTap || currentFloor !== room.floor || phase !== 'open') return;
      renderProgressHud(room.targetCount, room.targetCount, room.praiseEn);
      audioEngine.playCelebration();
      spawnConfetti(26);
      audioEngine.playSequence([room.praiseAudio], 0.08);
      setTimeout(() => {
        if (roundToken === tokenAtTap && currentFloor === room.floor && phase === 'open') {
          setupFeaturedGame(room);
        }
      }, 3000);
    }, 650);
  }
}

function getThemedWaveSpots(wave, isBalloon) {
  const emojis = isBalloon ? ['🎈', '🎈', '🎈', '🎈', '🎈'] : ['⭐', '🌟', '⭐', '🌟', '⭐'];
  const coords = wave === 1
    ? [
      { id: 't1', x: 14, y: 22 },
      { id: 't2', x: 75, y: 20 },
      { id: 't3', x: 45, y: 12 },
      { id: 't4', x: 12, y: 52 },
      { id: 't5', x: 78, y: 52 },
    ]
    : [
      { id: 't6', x: 18, y: 18 },
      { id: 't7', x: 72, y: 24 },
      { id: 't8', x: 46, y: 14 },
      { id: 't9', x: 15, y: 56 },
      { id: 't10', x: 76, y: 56 },
    ];
  return coords.map((p, idx) => ({ ...p, emoji: emojis[idx] }));
}

function renderThemedWave(info, wave, animateIn = false) {
  const isBalloon = Math.abs(info.floor) % 2 === 0;
  const spots = getThemedWaveSpots(wave, isBalloon);
  const floorLabel = formatFloor(info.floor);
  const tokenAtRender = roundToken;

  el('hotspots').replaceChildren(...spots.map((pos, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hotspot ' + (isBalloon ? 'balloon-target' : 'star-target') + (animateIn ? ' wave-in' : '');
    b.style.left = `${pos.x}%`;
    b.style.top = `${pos.y}%`;
    b.style.width = '12%';
    b.style.height = '16%';
    b.style.setProperty('--delay', `${idx * 0.35}s`);
    b.textContent = pos.emoji;
    b.onclick = () => {
      if (litIds.has(pos.id) || phase !== 'open') return;
      audioEngine.unlock();
      litIds.add(pos.id);
      b.classList.add('popped-out');
      roundCount++;
      const isHalfway = roundCount === 5;
      if (isBalloon) {
        audioEngine.playPop(roundCount);
      } else {
        audioEngine.playStar(idx);
      }
      const seq = [`numbers/${roundCount}`];
      if (isHalfway) seq.push('words/halfway');
      audioEngine.playSequence(seq, 0.05);
      spawnNumberPop(pos.x + 6, pos.y + 6, roundCount);

      if (isHalfway) {
        audioEngine.playHalfway();
        spawnConfetti(10);
        renderProgressHud(roundCount, 10, 'Five! Keep going!', true);
        setTimeout(() => {
          if (roundToken !== tokenAtRender || currentFloor !== info.floor || phase !== 'open') return;
          renderThemedWave(info, 2, true);
          renderProgressHud(roundCount, 10, `${info.neighbor.lineEn} · ${floorLabel}`);
        }, 880);
      } else {
        renderProgressHud(roundCount, 10, `${info.neighbor.lineEn} · ${floorLabel}`);
      }

      if (roundCount >= 10) {
        setTimeout(() => {
          if (roundToken !== tokenAtRender || currentFloor !== info.floor || phase !== 'open') return;
          renderProgressHud(10, 10, 'Woohoo! 10! Super star!');
          audioEngine.playCelebration();
          spawnConfetti(22);
          audioEngine.playSequence(['mom/ten-praise'], 0.08);
          setTimeout(() => {
            if (roundToken === tokenAtRender && currentFloor === info.floor && phase === 'open') {
              setupThemedRoomGame(info);
            }
          }, 2800);
        }, 600);
      }
    };
    return b;
  }));
}

function setupThemedRoomGame(info) {
  roundToken++;
  roundCount = 0;
  litIds.clear();
  const floorLabel = formatFloor(info.floor);
  renderProgressHud(0, 10, `${info.neighbor.lineEn} · ${floorLabel}`);
  renderThemedWave(info, 1, false);
}

function earnStamp(floor) {
  if (!progress.stamps.includes(floor)) {
    progress.stamps.push(floor);
    saveProgress();
    updateHeaderBadges();
    renderStops();
  }
}

function spawnNumberPop(xPct, yPct, num) {
  const n = document.createElement('span');
  n.className = 'fx-pop';
  n.style.left = `${xPct}%`;
  n.style.top = `${yPct}%`;
  n.textContent = num;
  el('fxLayer').append(n);
  setTimeout(() => n.remove(), 1000);
}

function spawnWordCard(xPct, yPct, emoji, wordEn, wordZh) {
  const clampedX = Math.max(20, Math.min(80, xPct));
  const clampedY = Math.max(22, Math.min(80, yPct));
  const card = document.createElement('div');
  card.className = 'fx-word-card';
  card.style.left = `${clampedX}%`;
  card.style.top = `${clampedY}%`;
  card.innerHTML = `
    <span class="wc-emoji" aria-hidden="true">${emoji}</span>
    <span class="wc-text">
      <strong class="wc-en">${wordEn}</strong>
      <small class="wc-zh">${wordZh}</small>
    </span>
  `;
  el('fxLayer').append(card);
  setTimeout(() => card.remove(), 1900);
}

function spawnVehicleZoom(xPct, yPct, emoji) {
  const v = document.createElement('span');
  v.className = 'fx-zoom';
  v.style.left = `${xPct}%`;
  v.style.top = `${yPct}%`;
  v.textContent = emoji;
  el('fxLayer').append(v);
  setTimeout(() => v.remove(), 920);
}

function spawnGemSparkles(xPct, yPct) {
  const icons = ['✨', '💎', '⭐', '✨'];
  icons.forEach((icon, i) => {
    const s = document.createElement('span');
    s.className = 'fx-sparkle';
    s.style.left = `${xPct}%`;
    s.style.top = `${yPct}%`;
    s.style.setProperty('--dx', `${(i - 1.5) * 34}px`);
    s.style.setProperty('--dy', `${-30 - (i % 2) * 28}px`);
    s.style.setProperty('--rot', `${(i - 1) * 40}deg`);
    s.textContent = icon;
    el('fxLayer').append(s);
    setTimeout(() => s.remove(), 880);
  });
}

function spawnRisingBubbles(xPct, yPct) {
  for (let i = 0; i < 5; i++) {
    const b = document.createElement('span');
    b.className = 'fx-bubble';
    b.style.left = `${xPct + (i - 2) * 3}%`;
    b.style.top = `${yPct + (i % 2) * 2}%`;
    b.style.setProperty('--bx', `${(Math.random() - 0.5) * 36}px`);
    el('fxLayer').append(b);
    setTimeout(() => b.remove(), 920);
  }
}

function spawnWaterDrops(xPct, yPct) {
  for (let i = 0; i < 6; i++) {
    const d = document.createElement('span');
    d.className = 'fx-drop';
    d.style.left = `${xPct + (i - 2.5) * 3}%`;
    d.style.top = `${yPct + (i % 2) * 3}%`;
    el('fxLayer').append(d);
    setTimeout(() => d.remove(), 700);
  }
}

function spawnBallArc(xPct, yPct, txPct, tyPct, emoji = '⚽') {
  const b = document.createElement('span');
  b.className = 'fx-ball';
  b.style.left = `${xPct}%`;
  b.style.top = `${yPct}%`;
  b.style.setProperty('--tx', `${txPct * 6}px`);
  b.style.setProperty('--ty', `${tyPct * 4}px`);
  b.textContent = emoji;
  el('fxLayer').append(b);
  setTimeout(() => b.remove(), 950);
}

function spawnInteractiveSoapBubble(room, stepNum) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'hotspot bubble-target';
  b.style.left = `${62 + (stepNum % 3) * 8}%`;
  b.style.top = `${16 + (stepNum % 2) * 14}%`;
  b.style.width = '12%';
  b.style.height = '18%';
  b.onclick = () => {
    audioEngine.playPop(stepNum);
    b.classList.add('popped-out');
    setTimeout(() => b.remove(), 300);
  };
  el('hotspots').append(b);
  setTimeout(() => { if (b.isConnected) b.remove(); }, 3500);
}

function spawnConfetti(count = 16) {
  const colors = ['#ff6b6b', '#ffd166', '#6bcb77', '#4d96ff', '#ff9f1c'];
  for (let i = 0; i < count; i++) {
    const c = document.createElement('span');
    c.className = 'fx-confetti';
    c.style.left = `${20 + Math.random() * 60}%`;
    c.style.top = `${30 + Math.random() * 30}%`;
    c.style.setProperty('--c', colors[i % colors.length]);
    c.style.setProperty('--dx', `${(Math.random() - 0.5) * 220}px`);
    c.style.setProperty('--dy', `${(Math.random() - 0.7) * 180}px`);
    c.style.setProperty('--rot', `${Math.random() * 360}deg`);
    el('fxLayer').append(c);
    setTimeout(() => c.remove(), 1100);
  }
}

function startQuest() {
  audioEngine.unlock();
  const featuredFloors = ALL_FEATURED_LIST.map(r => r.floor);
  // 70% chance pick any of the 13 featured rooms (including B1-B3), 30% chance any of the 110 floors!
  const pool = Math.random() < 0.7 ? featuredFloors : ALL_FLOORS;
  let pick = pool[Math.floor(Math.random() * pool.length)];
  if (pick === currentFloor) {
    const alt = pool.filter(f => f !== currentFloor);
    pick = alt[Math.floor(Math.random() * alt.length)];
  }
  questFloor = pick;
  el('questBtn').classList.add('active');
  el('questLabel').textContent = `找 ${formatFloor(pick)}`;
  audioEngine.playKeypad(8);
  audioEngine.playSequence(['words/quest-prefix', floorAudioKey(pick)], 0.08);
  renderDecade();
}

function renderPassportDialog() {
  el('passportSummary').textContent = `已探索楼层：${progress.visited.length} / ${TOTAL_FLOORS} · 已点亮贴纸：${progress.stamps.length} / ${TOTAL_STAMPS}`;
  el('stampGrid').replaceChildren(...ALL_FEATURED_LIST.map(room => {
    const earned = progress.stamps.includes(room.floor);
    const div = document.createElement('div');
    div.className = 'stamp-tile' + (room.isBasement ? ' basement-tile' : '') + (earned ? ' earned' : '');
    div.innerHTML = `
      <img src="${room.image}" alt="">
      <span>${earned ? '⭐ ' : ''}${formatFloor(room.floor)} · ${room.nameZh}</span>
    `;
    return div;
  }));
}

function switchToGridMode() {
  inputMode = 'grid';
  el('modeGridBtn').classList.add('active');
  el('modeKeypadBtn').classList.remove('active');
  el('modeGridBtn').setAttribute('aria-selected', 'true');
  el('modeKeypadBtn').setAttribute('aria-selected', 'false');
  el('floorsView').hidden = false;
  el('decadeNav').hidden = false;
  el('keypadView').hidden = true;
}

function switchToKeypadMode() {
  inputMode = 'keypad';
  el('modeKeypadBtn').classList.add('active');
  el('modeGridBtn').classList.remove('active');
  el('modeKeypadBtn').setAttribute('aria-selected', 'true');
  el('modeGridBtn').setAttribute('aria-selected', 'false');
  el('floorsView').hidden = true;
  el('decadeNav').hidden = true;
  el('keypadView').hidden = false;
}

function bindEvents() {
  el('doorTap').onclick = openElevatorDoors;

  el('neighborBtn').onclick = () => {
    if (phase !== 'open') return;
    audioEngine.unlock();
    const info = getFloorInfo(currentFloor);
    if (info.isFeatured) return;
    const btn = el('neighborBtn');
    const action = neighborActionIdx % 3;
    neighborActionIdx++;
    btn.classList.remove('hopping', 'wiggling', 'spinning');
    void btn.offsetWidth;

    if (action === 0) {
      btn.classList.add('hopping');
      audioEngine.playAnimalSfx(info.neighbor.sfx);
      audioEngine.playSequence([info.neighbor.greetingAudio, 'words/jump'], 0.06);
      spawnWordCard(50, 32, '🦘', 'Jump!', '跳一跳');
    } else if (action === 1) {
      btn.classList.add('wiggling');
      audioEngine.playWiggle();
      audioEngine.playSequence(['words/wiggle', 'words/wave'], 0.06);
      spawnWordCard(50, 32, '👋', 'Wiggle & Wave!', '摇一摇');
    } else {
      btn.classList.add('spinning');
      audioEngine.playSpin();
      audioEngine.playSequence(['words/spin'], 0.06);
      spawnWordCard(50, 32, '🌀', 'Spin around!', '转个圈');
    }
    spawnNumberPop(50, 48, formatFloor(currentFloor));
  };

  el('goBasementGridBtn').onclick = () => {
    if (phase === 'moving') return;
    audioEngine.unlock();
    audioEngine.playKeypad(2);
    switchToGridMode();
    currentDecade = -1;
    renderDecade();
  };

  el('prevDecade').onclick = () => {
    if (currentDecade > -1) {
      audioEngine.unlock();
      audioEngine.playKeypad(3);
      currentDecade--;
      renderDecade();
    }
  };

  el('nextDecade').onclick = () => {
    if (currentDecade < 9) {
      audioEngine.unlock();
      audioEngine.playKeypad(5);
      currentDecade++;
      renderDecade();
    }
  };

  el('modeGridBtn').onclick = switchToGridMode;
  el('modeKeypadBtn').onclick = switchToKeypadMode;

  el('soundBtn').onclick = () => {
    soundOn = !soundOn;
    audioEngine.setEnabled(soundOn);
    el('soundBtn').textContent = soundOn ? '🔊' : '🔇';
    el('soundBtn').setAttribute('aria-pressed', String(soundOn));
    if (soundOn) audioEngine.playDingDong();
  };

  el('questBtn').onclick = startQuest;

  el('passportBtn').onclick = () => {
    renderPassportDialog();
    el('passportDialog').showModal();
  };
  el('closePassport').onclick = () => el('passportDialog').close();

  el('parentBtn').onclick = () => el('parentDialog').showModal();
  el('closeParent').onclick = () => el('parentDialog').close();

  el('resetProgressBtn').onclick = () => {
    progress = { visited: [currentFloor], stamps: [] };
    saveProgress();
    updateHeaderBadges();
    renderStops();
    el('parentDialog').close();
  };
}

initUI();
