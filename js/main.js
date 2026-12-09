import { CHARACTERS, DECADE_THEMES, FEATURED_ROOMS, getFloorInfo } from './data.js';
import { audioEngine } from './audio.js';
import { registerPWA } from './pwa.js';

const el = id => document.getElementById(id);

const STORAGE_KEY = 'little_lift_progress_v2';
function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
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
let currentDecade = 0; // 0..9
let phase = 'choose'; // 'choose' | 'moving' | 'arrived' | 'open'
let soundOn = true;
let inputMode = 'grid'; // 'grid' | 'keypad'
let keypadBuffer = '';
let questFloor = null;

// Interactive room round state
let roundCount = 0;
let roundDone = false;
let litIds = new Set();

// Motion atlas & video cache
const atlasCache = new Map();
const videoSupportCache = new Map();
let roomHasVideo = false;
let motionRaf = 0;
let motionPlaybackId = 0;
let drumClips = [];
let activeDrum = null;
let drumCount = 0;

function initUI() {
  renderStops();
  renderDecade();
  renderKeypad();
  updateHeaderBadges();
  loadFloorScene(1);
  bindEvents();
  registerPWA();
}

function renderStops() {
  const list = Object.values(FEATURED_ROOMS).sort((a, b) => a.floor - b.floor);
  el('stopsGrid').replaceChildren(...list.map(room => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'stop-card';
    btn.dataset.floor = room.floor;
    btn.setAttribute('aria-label', `${room.floor}楼 ${room.nameZh}`);
    const hasStamp = progress.stamps.includes(room.floor);
    btn.innerHTML = `
      <img src="${room.image}" alt="" loading="lazy">
      <span class="stop-num">${room.floor}</span>
      ${hasStamp ? '<span class="stop-stamp" aria-hidden="true">⭐</span>' : ''}
      <span class="stop-title">${room.nameZh}</span>
    `;
    btn.onclick = () => {
      audioEngine.unlock();
      audioEngine.playKeypad(room.floor % 10);
      rideTo(room.floor);
    };
    return btn;
  }));
}

function renderDecade() {
  const start = currentDecade * 10 + 1;
  const end = start + 9;
  el('decadeLabel').textContent = `${start}–${end}`;
  const btns = [];
  for (let n = start; n <= end; n++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'floor-btn' + (FEATURED_ROOMS[n] ? ' featured-dot' : '');
    if (questFloor === n) b.classList.add('quest-target');
    b.textContent = n;
    b.disabled = phase === 'moving';
    b.setAttribute('aria-pressed', String(currentFloor === n && phase !== 'choose'));
    b.onclick = () => {
      audioEngine.unlock();
      audioEngine.playKeypad(n % 10);
      rideTo(n);
    };
    btns.push(b);
  }
  el('floorsView').replaceChildren(...btns);
  el('prevDecade').disabled = phase === 'moving' || currentDecade === 0;
  el('nextDecade').disabled = phase === 'moving' || currentDecade === 9;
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

function renderKeypad() {
  const keys = ['1','2','3','4','5','6','7','8','9','C','0','GO'];
  el('keypadGrid').replaceChildren(...keys.map(k => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'key-btn' + (k === 'GO' ? ' go-btn' : k === 'C' ? ' clear-btn' : '');
    b.textContent = k === 'C' ? '⌫' : k;
    b.onclick = () => handleKeypadKey(k);
    return b;
  }));
}

function handleKeypadKey(key) {
  if (phase === 'moving') return;
  audioEngine.unlock();
  if (key === 'C') {
    audioEngine.playKeypad(0);
    keypadBuffer = keypadBuffer.slice(0, -1);
    el('keypadInput').textContent = keypadBuffer || '_';
    return;
  }
  if (key === 'GO') {
    const num = Number(keypadBuffer);
    if (num >= 1 && num <= 100) {
      keypadBuffer = '';
      el('keypadInput').textContent = '_';
      rideTo(num);
    } else {
      audioEngine.playKeypad(1);
      keypadBuffer = '';
      el('keypadInput').textContent = '1–100';
      setTimeout(() => { el('keypadInput').textContent = keypadBuffer || '_'; }, 700);
    }
    return;
  }
  const next = keypadBuffer + key;
  const val = Number(next);
  if (val >= 1 && val <= 100 && next.length <= 3) {
    keypadBuffer = next;
    el('keypadInput').textContent = keypadBuffer;
    audioEngine.playKeypad(Number(key));
  }
}

function updateHeaderBadges() {
  el('stampCount').textContent = `${progress.stamps.length}/10`;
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
  roundCount = 0;
  roundDone = false;
  litIds.clear();
  el('fxLayer').replaceChildren();
  el('hotspots').replaceChildren();
  el('stageHud').hidden = true;

  const info = getFloorInfo(floor);
  const bg = el('roomBg');
  const neighborBtn = el('neighborBtn');

  if (info.isFeatured) {
    el('roomTag').textContent = `${info.nameEn} · ${floor}`;
    bg.src = info.image;
    bg.classList.remove('ambient-breathe');
    neighborBtn.hidden = true;
    // Preload room audio clips
    audioEngine.preload(info.inviteAudio, info.actionAudio, info.praiseAudio);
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
    el('roomTag').textContent = `${info.theme.titleEn} · ${floor}`;
    bg.src = info.theme.bg;
    bg.classList.add('ambient-breathe');
    neighborBtn.hidden = false;
    el('neighborImg').src = `assets/rooms/characters/${info.neighbor.id}.png`;
    el('floorPillow').textContent = floor;
    audioEngine.preload(info.neighbor.greetingAudio);
  }
}

function rideTo(target) {
  if (phase === 'moving') return;
  audioEngine.unlock();
  const start = currentFloor;
  const closingDelay = phase === 'open' ? 680 : 0;
  phase = 'moving';
  currentFloor = target;
  currentDecade = Math.floor((target - 1) / 10);

  if (!progress.visited.includes(target)) {
    progress.visited.push(target);
    saveProgress();
  }

  stopMotion();
  el('stageHud').hidden = true;
  el('hotspots').replaceChildren();
  el('lift').classList.remove('opened');
  el('lift').classList.toggle('down', target < start);
  el('doorTap').disabled = true;

  renderDecade();

  const clips = [`numbers/${target}`];
  if (target !== start) clips.push(target > start ? 'words/up' : 'words/down');
  audioEngine.playSequence(clips, 0.08);

  setTimeout(() => {
    el('lift').classList.add('moving');
    const steps = 8;
    let step = 0;
    const stepMs = start === target ? 55 : 190;
    const timer = setInterval(() => {
      step++;
      el('display').textContent = Math.round(start + ((target - start) * step) / steps);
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
      spawnConfetti(18);
      audioEngine.playSequence(['mom/quest-praise'], 0.08);
    }, 850);
    renderDecade();
  }
}

function renderProgressHud(count, total, text) {
  el('stageHud').hidden = false;
  el('englishBanner').textContent = text;
  const dots = Array.from({ length: total }, (_, i) => {
    const d = document.createElement('span');
    d.className = 'dot' + (i < count ? ' filled' : '');
    return d;
  });
  el('progressDots').replaceChildren(...dots);
}

function setupFeaturedGame(room) {
  roundCount = 0;
  roundDone = false;
  litIds.clear();
  renderProgressHud(0, room.targetCount, room.promptEn);

  const container = el('hotspots');
  const nodes = room.hotspots.map((spot, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.spotId = spot.id;
    btn.style.left = `${spot.x}%`;
    btn.style.top = `${spot.y}%`;
    btn.style.width = `${spot.w}%`;
    btn.style.height = `${spot.h}%`;

    if (room.mode === 'pop-bubbles') {
      btn.className = 'hotspot bubble-target';
      btn.style.setProperty('--delay', `${idx * 0.4}s`);
    } else if (room.mode === 'star-count') {
      btn.className = 'hotspot star-target';
      btn.style.setProperty('--delay', `${idx * 0.35}s`);
      btn.textContent = spot.label;
    } else {
      btn.className = 'hotspot ring-cue';
      btn.innerHTML = `<span>${spot.label}</span>`;
    }

    btn.onclick = () => handleFeaturedTap(room, spot, btn, idx);
    return btn;
  });
  container.replaceChildren(...nodes);
}

function handleFeaturedTap(room, spot, btn, idx) {
  if (phase !== 'open') return;
  audioEngine.unlock();

  // Multi-item distinct targets (bubbles, stars, bamboos, flowers, notes)
  const isDistinctTarget = ['pop-bubbles', 'star-count', 'count-items', 'water-flowers', 'bird-notes'].includes(room.mode);
  if (isDistinctTarget && litIds.has(spot.id)) return;

  if (roundDone && !isDistinctTarget) {
    roundCount = 0;
    roundDone = false;
  }

  if (isDistinctTarget) litIds.add(spot.id);
  roundCount++;
  const stepNum = Math.min(roundCount, room.targetCount);
  const cx = spot.x + spot.w / 2;
  const cy = spot.y + spot.h / 2;

  // Trigger mode-specific visuals & SFX
  pulseRoomVideo();
  if (room.mode === 'drum') {
    drumCount = (drumCount % 3) + 1;
    if (!roomHasVideo) {
      const v = drumClips[drumCount - 1];
      if (v) {
        if (activeDrum) { activeDrum.pause(); activeDrum.hidden = true; }
        activeDrum = v;
        v.currentTime = 0;
        v.hidden = false;
        v.play().catch(() => {});
      }
    }
    audioEngine.playSequence(['words/tap.wav', `numbers/${drumCount}`], 0.04);
    spawnNumberPop(cx, cy - 8, drumCount);
  } else if (room.mode === 'pop-bubbles') {
    btn.classList.add('popped-out');
    audioEngine.playPop(stepNum);
    audioEngine.playSequence([`numbers/${stepNum}`], 0.04);
    spawnNumberPop(cx, cy, stepNum);
    if (!roomHasVideo) playMotionAtlas(room);
  } else if (room.mode === 'star-count') {
    btn.classList.add('lit');
    audioEngine.playStar(idx);
    audioEngine.playSequence([`numbers/${stepNum}`], 0.04);
    spawnNumberPop(cx, cy - 5, stepNum);
  } else if (room.mode === 'water-flowers') {
    btn.classList.add('done-item');
    audioEngine.playSplash();
    spawnWaterDrops(cx, cy - 10);
    spawnNumberPop(cx, cy - 8, stepNum);
    if (!roomHasVideo) playMotionAtlas(room);
    if (stepNum < room.targetCount) audioEngine.playSequence([room.actionAudio], 0.06);
  } else if (room.mode === 'count-items') {
    btn.classList.add('done-item');
    audioEngine.playAnimalSfx('chomp');
    spawnNumberPop(cx, cy, stepNum);
    if (!roomHasVideo) playMotionAtlas(room);
    if (stepNum < room.targetCount) audioEngine.playSequence([room.actionAudio], 0.06);
  } else if (room.mode === 'bird-notes') {
    btn.classList.add('done-item');
    audioEngine.playNote(idx);
    spawnNumberPop(cx, cy, stepNum);
    if (stepNum < room.targetCount) audioEngine.playSequence([room.actionAudio], 0.06);
  } else if (room.mode === 'blow-bubbles') {
    audioEngine.playPop(stepNum);
    spawnInteractiveSoapBubble(room, stepNum);
    audioEngine.playSequence([room.actionAudio, `numbers/${stepNum}`], 0.06);
  } else if (room.mode === 'ball-roll' || room.mode === 'ball-catch') {
    audioEngine.playKeypad(stepNum + 2);
    spawnBallArc(cx, cy, room.mode === 'ball-catch' ? 28 : 16, -8);
    spawnNumberPop(cx, cy - 10, stepNum);
    audioEngine.playSequence([room.actionAudio, `numbers/${stepNum}`], 0.06);
  } else if (room.mode === 'bell-ring') {
    audioEngine.playBell();
    spawnNumberPop(cx, cy, stepNum);
    audioEngine.playSequence([room.actionAudio, `numbers/${stepNum}`], 0.06);
  }

  renderProgressHud(stepNum, room.targetCount, room.promptEn);

  // Check completion of the round
  if (stepNum >= room.targetCount && !roundDone) {
    roundDone = true;
    earnStamp(room.floor);
    setTimeout(() => {
      if (currentFloor !== room.floor || phase !== 'open') return;
      renderProgressHud(room.targetCount, room.targetCount, room.praiseEn);
      audioEngine.playCelebration();
      spawnConfetti(22);
      audioEngine.playSequence([room.praiseAudio], 0.08);
      // Auto-reset interactive props after celebration so baby can replay endlessly
      setTimeout(() => {
        if (currentFloor === room.floor && phase === 'open') {
          setupFeaturedGame(room);
        }
      }, 2800);
    }, 650);
  }
}

function setupThemedRoomGame(info) {
  roundCount = 0;
  litIds.clear();
  renderProgressHud(0, 3, `${info.neighbor.lineEn} · Floor ${info.floor}`);
  const starPositions = [
    { id: 's1', x: 18, y: 24 },
    { id: 's2', x: 74, y: 22 },
    { id: 's3', x: 78, y: 54 },
  ];
  el('hotspots').replaceChildren(...starPositions.map((pos, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hotspot star-target';
    b.style.left = `${pos.x}%`;
    b.style.top = `${pos.y}%`;
    b.style.width = '11%';
    b.style.height = '15%';
    b.style.setProperty('--delay', `${idx * 0.4}s`);
    b.textContent = '⭐';
    b.onclick = () => {
      if (litIds.has(pos.id) || phase !== 'open') return;
      litIds.add(pos.id);
      b.classList.add('lit');
      roundCount++;
      audioEngine.playStar(idx);
      audioEngine.playSequence([`numbers/${roundCount}`], 0.05);
      spawnNumberPop(pos.x + 5, pos.y + 5, roundCount);
      renderProgressHud(roundCount, 3, `${info.neighbor.lineEn} · ${roundCount}/3`);
      if (roundCount >= 3) {
        setTimeout(() => {
          if (currentFloor !== info.floor || phase !== 'open') return;
          audioEngine.playCelebration();
          spawnConfetti(14);
          setTimeout(() => {
            if (currentFloor === info.floor && phase === 'open') setupThemedRoomGame(info);
          }, 2200);
        }, 550);
      }
    };
    return b;
  }));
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

function spawnBallArc(xPct, yPct, txPct, tyPct) {
  const b = document.createElement('span');
  b.className = 'fx-ball';
  b.style.left = `${xPct}%`;
  b.style.top = `${yPct}%`;
  b.style.setProperty('--tx', `${txPct * 6}px`);
  b.style.setProperty('--ty', `${tyPct * 4}px`);
  b.textContent = '⚽';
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
  const featured = Object.keys(FEATURED_ROOMS).map(Number);
  // 70% chance pick a featured room, 30% chance pick any floor 1..100 for number practice!
  const pool = Math.random() < 0.7 ? featured : Array.from({ length: 100 }, (_, i) => i + 1);
  let pick = pool[Math.floor(Math.random() * pool.length)];
  if (pick === currentFloor) pick = (pick % 100) + 1;
  questFloor = pick;
  el('questBtn').classList.add('active');
  el('questLabel').textContent = `找 ${pick} 楼`;
  audioEngine.playKeypad(8);
  audioEngine.playSequence(['words/quest-prefix', `numbers/${pick}`], 0.08);
  renderDecade();
}

function renderPassportDialog() {
  el('passportSummary').textContent = `已探索楼层：${progress.visited.length} / 100 · 已点亮贴纸：${progress.stamps.length} / 10`;
  const list = Object.values(FEATURED_ROOMS).sort((a, b) => a.floor - b.floor);
  el('stampGrid').replaceChildren(...list.map(room => {
    const earned = progress.stamps.includes(room.floor);
    const div = document.createElement('div');
    div.className = 'stamp-tile' + (earned ? ' earned' : '');
    div.innerHTML = `
      <img src="${room.image}" alt="">
      <span>${earned ? '⭐ ' : ''}${room.floor} · ${room.nameZh}</span>
    `;
    return div;
  }));
}

function bindEvents() {
  el('doorTap').onclick = openElevatorDoors;

  el('neighborBtn').onclick = () => {
    if (phase !== 'open') return;
    audioEngine.unlock();
    const info = getFloorInfo(currentFloor);
    if (info.isFeatured) return;
    const btn = el('neighborBtn');
    btn.classList.remove('hopping');
    void btn.offsetWidth;
    btn.classList.add('hopping');
    audioEngine.playAnimalSfx(info.neighbor.sfx);
    audioEngine.playSequence([info.neighbor.greetingAudio], 0.08);
    spawnNumberPop(50, 42, currentFloor);
  };

  el('prevDecade').onclick = () => {
    if (currentDecade > 0) {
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

  el('modeGridBtn').onclick = () => {
    inputMode = 'grid';
    el('modeGridBtn').classList.add('active');
    el('modeKeypadBtn').classList.remove('active');
    el('modeGridBtn').setAttribute('aria-selected', 'true');
    el('modeKeypadBtn').setAttribute('aria-selected', 'false');
    el('floorsView').hidden = false;
    el('decadeNav').hidden = false;
    el('keypadView').hidden = true;
  };

  el('modeKeypadBtn').onclick = () => {
    inputMode = 'keypad';
    el('modeKeypadBtn').classList.add('active');
    el('modeGridBtn').classList.remove('active');
    el('modeKeypadBtn').setAttribute('aria-selected', 'true');
    el('modeGridBtn').setAttribute('aria-selected', 'false');
    el('floorsView').hidden = true;
    el('decadeNav').hidden = true;
    el('keypadView').hidden = false;
  };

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
