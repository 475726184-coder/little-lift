import {
  COLORS,
  FOODS,
  GUESTS,
  GUIDED_ROUNDS,
  RESPONSES,
  getFoodById,
  getGuestById,
} from './data.js';
import { renderFoodSVG } from './food-art.js';
import { audioEngine } from './audio.js';
import { StageRig } from './stage-rig.js';

const el = id => document.getElementById(id);

const STORAGE_KEY_V1 = 'little_fridge_progress_v1';
const STORAGE_KEY_V2 = 'little_fridge_progress_v2';
const SESSION_KEY = 'little_fridge_session_v1';
const VALID_FOOD_IDS = new Set(FOODS.map(f => f.id));
const VALID_GUEST_IDS = new Set(GUESTS.map(g => g.id));

function sanitizeStamps(arr) {
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const out = [];
  for (const id of arr) {
    if (VALID_FOOD_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

// Review Item 6: One-time merge when BOTH v1 and independent v2 (without migratedFromV1 flag) have progress!
// Preserves all valid deduplicated stamps, sums independently accumulated meals, keeps existing bellyByGuest,
// and stays stable across subsequent reloads or explicit user resets.
function loadProgress() {
  let v2 = null;
  let v1 = null;
  try {
    const rawV2 = localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) v2 = JSON.parse(rawV2);
  } catch {}
  try {
    const rawV1 = localStorage.getItem(STORAGE_KEY_V1);
    if (rawV1) v1 = JSON.parse(rawV1);
  } catch {}

  const v2Stamps = v2 ? sanitizeStamps(v2.stamps) : [];
  const v2Meals = v2 ? Math.max(0, Number(v2.meals) || 0) : 0;
  const v2Belly = v2 && v2.bellyByGuest && typeof v2.bellyByGuest === 'object' ? { ...v2.bellyByGuest } : {};
  const alreadyMigrated = Boolean(v2 && v2.migratedFromV1);

  const v1Stamps = v1 ? sanitizeStamps(v1.stamps) : [];
  const v1Meals = v1 ? Math.max(0, Number(v1.meals) || 0) : 0;
  const hasV1Data = v1Stamps.length > 0 || v1Meals > 0;

  if (!alreadyMigrated && hasV1Data) {
    const merged = {
      stamps: sanitizeStamps([...v1Stamps, ...v2Stamps]),
      meals: v1Meals + v2Meals,
      bellyByGuest: v2Belly,
      migratedFromV1: true,
    };
    try {
      localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(merged));
    } catch {}
    return merged;
  }

  return {
    stamps: v2Stamps,
    meals: v2Meals,
    bellyByGuest: v2Belly,
    migratedFromV1: alreadyMigrated || !hasV1Data,
  };
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(progress));
  } catch {}
}

// Review Item 4b: Preserve committed round & current guest on same-tab refresh!
function loadSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return {
        mode: s.mode === 'free' ? 'free' : 'order',
        roundIndex: Math.max(0, Number(s.roundIndex) || 0),
        guestId: VALID_GUEST_IDS.has(s.guestId) ? s.guestId : null,
        freeShelfFoodIds: Array.isArray(s.freeShelfFoodIds) && s.freeShelfFoodIds.length
          ? s.freeShelfFoodIds.filter(id => VALID_FOOD_IDS.has(id)).slice(0, 2)
          : null,
      };
    }
  } catch {}
  return null;
}

function saveSession() {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
      mode,
      roundIndex,
      guestId: currentGuestId,
      freeShelfFoodIds,
    }));
  } catch {}
}

function clearSession() {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {}
}

let progress = loadProgress();
let mode = 'order'; // 'order' | 'free'
let roundIndex = 0;
let currentOrder = null;
let currentGuestId = 'bear';
let activeColor = 'all';
let freeShelfFoodIds = ['apple', 'milk'];
let soundOn = true;
let isBusy = false;
let fridgeClosed = false;
let wrongCount = 0;
let showHintGlow = false;
let orderHeard = false;
let orderAudioCompleted = false; // Round 3 Item 1: true ONLY after current order finishes speaking completely!
let needsOrderAudioOnVisible = false;
let dragState = null;
let orderTimers = new Set();
let queueToken = 0;

// Review Item 3 & 4: Atomic post-swallow commit tracker
let pendingPostSwallow = null; // { resetBellyGuestId: string | null, nextMode: 'order' | 'free' }

const stageRig = new StageRig({
  sceneEl: el('diningScene'),
  actorBoxEl: el('actorBox'),
  imgEl: el('guestImg'),
  mouthClosedImg: el('mouthClosedImg'),
  mouthUpperImg: el('mouthUpperImg'),
  canvasEl: el('characterCanvas'),
  faceBackSvg: el('faceBackSvg'),
  activeFoodEl: el('activeFoodItem'),
  tablePropLayerEl: el('tablePropLayer'),
  fxLayerEl: el('fxLayer'),
  debugSvg: el('debugSvg'),
  plateEl: el('diningPlate'),
});

// ============================================================
// ITEM 7: DIRECT ROOT SERVICE WORKER REGISTRATION FROM /fridge/
// ============================================================
function registerRootServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    return;
  }
  navigator.serviceWorker.register('../sw.js', { scope: '../' }).then(() => {
    navigator.serviceWorker.ready.then(() => warmFridgeOfflineAssets());
  }).catch(() => {});
}

let warmedFridge = false;
function warmFridgeOfflineAssets() {
  if (warmedFridge) return;
  warmedFridge = true;
  const urls = [];
  FOODS.forEach(f => {
    urls.push(f.nameAudio, f.orderAudio);
  });
  COLORS.forEach(c => {
    if (c.audio) urls.push(c.audio);
  });
  Object.values(RESPONSES).forEach(r => urls.push(r.audio));
  GUESTS.forEach(g => {
    urls.push(g.image);
    if (g.upperLipImg) urls.push(g.upperLipImg);
    if (g.closedMouthImg) urls.push(g.closedMouthImg);
  });

  let idx = 0;
  function pump() {
    if (idx >= urls.length) return;
    const batch = urls.slice(idx, idx + 8);
    idx += 8;
    Promise.all(batch.map(u => fetch(u).catch(() => {}))).finally(() => {
      setTimeout(pump, 140);
    });
  }
  setTimeout(pump, 600);
}

// ============================================================
// INITIALIZATION & PRELOADING
// ============================================================
function initUI() {
  bindEvents();
  registerRootServiceWorker();

  const params = new URLSearchParams(window.location.search);
  const demoParam = params.get('demo');
  const guestParam = params.get('guest');
  const savedSession = !demoParam ? loadSession() : null;

  orderHeard = Boolean(demoParam);

  if (savedSession && savedSession.mode === 'free') {
    currentGuestId = savedSession.guestId || 'bear';
    if (savedSession.freeShelfFoodIds && savedSession.freeShelfFoodIds.length) {
      freeShelfFoodIds = savedSession.freeShelfFoodIds;
    }
    enterFreeMode(freeShelfFoodIds, false);
  } else {
    const startIdx = savedSession ? savedSession.roundIndex : 0;
    startGuidedRound(startIdx, false, savedSession ? savedSession.guestId : null);
  }

  updateHeaderBadges();
  preloadCoreAudio();

  if (guestParam && GUESTS.some(g => g.id === guestParam)) {
    currentGuestId = guestParam;
    stageRig.setGuest(getGuestById(guestParam));
    renderAllGuestBars();
  }
  if (demoParam) {
    setTimeout(() => stageRig.renderPreviewPose(demoParam), 200);
  }
}

function preloadCoreAudio() {
  const urls = [
    './assets/audio/names/apple.m4a',
    './assets/audio/names/banana.m4a',
    './assets/audio/names/strawberry.m4a',
    './assets/audio/names/milk.m4a',
    './assets/audio/orders/apple.m4a',
    './assets/audio/orders/banana.m4a',
    './assets/audio/orders/strawberry.m4a',
    './assets/audio/orders/milk.m4a',
    './assets/audio/responses/yum.m4a',
    './assets/audio/responses/thank-you.m4a',
    './assets/audio/responses/full.m4a',
  ];
  audioEngine.preload(...urls);
}

function scheduleTimer(fn, ms) {
  const id = setTimeout(() => {
    orderTimers.delete(id);
    fn();
  }, ms);
  orderTimers.add(id);
  return id;
}

function clearPendingTimers() {
  for (const id of orderTimers) clearTimeout(id);
  orderTimers.clear();
}

/**
 * Review Item 3 & 4: ALWAYS settle full-belly reset when leaving celebration,
 * even when switching mode to Free Feeding or starting a new round!
 */
function settleFullBellyIfPending() {
  if (pendingPostSwallow && pendingPostSwallow.resetBellyGuestId) {
    const gid = pendingPostSwallow.resetBellyGuestId;
    pendingPostSwallow.resetBellyGuestId = null;
    setBelly(gid, 0);
  }
}

function flushPendingPostSwallow(renderNow = true, hiddenBackground = false) {
  if (!pendingPostSwallow) return false;
  const { nextMode } = pendingPostSwallow;
  settleFullBellyIfPending();
  pendingPostSwallow = null;
  isBusy = false;

  if (renderNow) {
    if (nextMode === 'order' && currentOrder) {
      if (hiddenBackground) {
        // Review Item 4a + Round 3 Item 1: Advanced while tab was hidden -> must speak fresh order on return!
        needsOrderAudioOnVisible = true;
        orderHeard = false;
        orderAudioCompleted = false;
      }
      applyCommittedOrderToUI(false);
    } else {
      const guest = getGuestById(currentGuestId);
      setRequestBanner(`${guest.nameEn} is hungry!`, false);
      renderMainShelf();
    }
  }
  return true;
}

function interruptAll({ preserveCommittedOrder = true, hiddenBackground = false } = {}) {
  queueToken++;
  clearPendingTimers();
  abortActiveDrag();
  stageRig.cancelAnimation();

  // Round 3 Item 1: Check BEFORE stopSpeech() whether an order was cut off mid-sentence while backgrounding!
  const wasUnfinishedOrder = hiddenBackground && mode === 'order' && currentOrder && (
    audioEngine.isOrderSpeechActive() || (orderHeard && !orderAudioCompleted && soundOn)
  );

  audioEngine.stopSpeech();

  // Review Item 3: Always settle a completed 3-meal full belly before switching modes!
  settleFullBellyIfPending();

  if (preserveCommittedOrder && pendingPostSwallow) {
    flushPendingPostSwallow(true, hiddenBackground);
  } else {
    pendingPostSwallow = null;
    isBusy = false;
    if (wasUnfinishedOrder) {
      needsOrderAudioOnVisible = true;
      orderHeard = false;
      orderAudioCompleted = false;
      applyCommittedOrderToUI(false);
    }
  }
}

// ============================================================
// PER-ANIMAL BELLY & HEADER BADGES
// ============================================================
function getBelly(guestId) {
  return Math.max(0, Math.min(3, Number(progress.bellyByGuest[guestId]) || 0));
}

function setBelly(guestId, val) {
  progress.bellyByGuest[guestId] = Math.max(0, Math.min(3, val));
  saveProgress();
  renderBellyHearts();
}

function renderBellyHearts() {
  const n = getBelly(currentGuestId);
  el('bellyHearts').textContent = [0, 1, 2].map(i => (i < n ? '💛' : '🤍')).join('');
}

function updateHeaderBadges() {
  el('stampCount').textContent = `${progress.stamps.length}/${FOODS.length}`;
}

function setRequestBanner(text, isPromptListen = false) {
  el('requestText').textContent = text;
  el('requestBubble').classList.toggle('prompt-listen', isPromptListen);
  el('actorBox').classList.toggle('prompt-listen', isPromptListen);
}

// ============================================================
// 3-ROUND GUIDED ORDERING + FREE MODE MANAGEMENT
// ============================================================
function buildOrderForIndex(idx, guestOverride = null) {
  if (idx < GUIDED_ROUNDS.length) {
    const base = { ...GUIDED_ROUNDS[idx] };
    if (guestOverride && VALID_GUEST_IDS.has(guestOverride)) {
      base.guestId = guestOverride;
      const g = getGuestById(guestOverride);
      if (guestOverride !== GUIDED_ROUNDS[idx].guestId) {
        base.goalZh = `第 ${idx + 1} 轮 · ${g.nameZh}点餐`;
      }
    }
    return base;
  }
  const guest = guestOverride && VALID_GUEST_IDS.has(guestOverride)
    ? getGuestById(guestOverride)
    : GUESTS[(idx - GUIDED_ROUNDS.length + 1) % GUESTS.length];
  const target = FOODS[(idx * 5 + 3) % FOODS.length];
  const others = FOODS.filter(f => f.id !== target.id);
  const distractor = others[(idx * 3 + 1) % others.length];
  const shelfFoodIds = idx % 2 === 0 ? [target.id, distractor.id] : [distractor.id, target.id];
  return {
    round: idx + 1,
    guestId: guest.id,
    targetFoodId: target.id,
    shelfFoodIds,
    goalZh: `第 ${idx + 1} 轮 · ${guest.nameZh}点餐`,
  };
}

function applyCommittedOrderToUI(speakOrder) {
  if (!currentOrder) return;
  const guest = getGuestById(currentOrder.guestId);
  const targetFood = getFoodById(currentOrder.targetFoodId);

  currentGuestId = guest.id;
  stageRig.setGuest(guest);

  el('modeToggleBtn').classList.add('active');
  el('modeLabel').textContent = '点单';
  el('roundBadge').textContent = currentOrder.goalZh;
  el('desktopColorTabs').hidden = true;
  el('moreFoodsLabel').textContent = '更多食物 ›';

  if (!orderHeard) {
    setRequestBanner(`点${guest.nameZh}，听它想吃什么`, true);
  } else {
    setRequestBanner(targetFood.orderText, false);
  }

  renderBellyHearts();
  renderAllGuestBars();
  renderMainShelf();
  saveSession();

  if (speakOrder) {
    orderHeard = true;
    needsOrderAudioOnVisible = false;
    setRequestBanner(targetFood.orderText, false);
    renderMainShelf();
    speakCurrentOrder();
  }
}

function startGuidedRound(idx, speakOrder = true, guestOverride = null) {
  interruptAll({ preserveCommittedOrder: false });
  mode = 'order';
  roundIndex = idx;
  wrongCount = 0;
  showHintGlow = false;
  orderAudioCompleted = false;
  needsOrderAudioOnVisible = false;
  currentOrder = buildOrderForIndex(idx, guestOverride);
  applyCommittedOrderToUI(speakOrder);
}

function enterFreeMode(focusFoodIds = null, speakGuest = false) {
  interruptAll({ preserveCommittedOrder: false });
  mode = 'free';
  orderHeard = true;
  needsOrderAudioOnVisible = false;
  wrongCount = 0;
  showHintGlow = false;
  currentOrder = null;

  if (Array.isArray(focusFoodIds) && focusFoodIds.length) {
    freeShelfFoodIds = focusFoodIds.slice(0, 2);
  }

  const guest = getGuestById(currentGuestId);
  stageRig.setGuest(guest);

  el('modeToggleBtn').classList.remove('active');
  el('modeLabel').textContent = '自由';
  el('roundBadge').textContent = '自由喂食';
  el('desktopColorTabs').hidden = false;
  el('moreFoodsLabel').textContent = '挑食物 ›';
  setRequestBanner(`${guest.nameEn} is hungry!`, false);

  renderBellyHearts();
  renderAllGuestBars();
  renderColorTabs(el('desktopColorTabs'));
  renderMainShelf();
  saveSession();

  if (speakGuest) {
    audioEngine.playTap(2);
  }
}

function speakCurrentOrder() {
  if (mode === 'order' && currentOrder) {
    const food = getFoodById(currentOrder.targetFoodId);
    const targetRound = roundIndex;
    const targetFoodId = food.id;
    const wasUnheard = !orderHeard;
    orderHeard = true;
    orderAudioCompleted = false;
    needsOrderAudioOnVisible = false;
    setRequestBanner(food.orderText, false);
    if (wasUnheard) renderMainShelf();
    audioEngine.playVoice([{ url: food.orderAudio, text: food.orderText }], {
      dedupeKey: `order:${food.id}`,
    }).then(done => {
      if (done && mode === 'order' && roundIndex === targetRound && currentOrder && currentOrder.targetFoodId === targetFoodId) {
        orderAudioCompleted = true;
      }
    });
  } else {
    const guest = getGuestById(currentGuestId);
    setRequestBanner(`${guest.nameEn} is hungry!`, false);
    audioEngine.playTap(3);
  }
}

// ============================================================
// RENDERING: GUESTS, COLORS, MAIN SHELF, DRAWER & PASSPORT
// ============================================================
function renderAllGuestBars() {
  renderGuestBarInto(el('desktopGuestBar'), false);
  renderGuestBarInto(el('drawerGuestBar'), true);
}

function renderGuestBarInto(container, closeDrawerOnPick) {
  if (!container) return;
  container.replaceChildren(...GUESTS.map((guest, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'guest-chip' + (guest.id === currentGuestId ? ' active' : '');
    btn.setAttribute('aria-pressed', String(guest.id === currentGuestId));
    btn.setAttribute('aria-label', `切换食客 ${guest.nameZh}`);
    btn.innerHTML = `
      <img src="${guest.image}" alt="" loading="lazy">
      <span>${guest.nameEn}</span>
    `;
    btn.onclick = () => {
      audioEngine.unlock();
      audioEngine.playTap(idx);
      interruptAll({ preserveCommittedOrder: true });
      currentGuestId = guest.id;
      stageRig.setGuest(guest);
      if (mode === 'order' && currentOrder) {
        currentOrder = { ...currentOrder, guestId: guest.id };
        el('roundBadge').textContent = `第 ${roundIndex + 1} 轮 · ${guest.nameZh}点餐`;
      } else {
        setRequestBanner(`${guest.nameEn} is hungry!`, false);
      }
      renderBellyHearts();
      renderAllGuestBars();
      renderMainShelf();
      saveSession();
      if (closeDrawerOnPick) el('drawerDialog').close();
      if (mode === 'order') speakCurrentOrder();
    };
    return btn;
  }));
}

function renderColorTabs(container) {
  if (!container) return;
  container.replaceChildren(...COLORS.map((c, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'color-tab' + (activeColor === c.id ? ' active' : '');
    btn.style.setProperty('--tab-hex', c.hex);
    btn.style.setProperty('--tab-soft', c.soft);
    btn.setAttribute('aria-selected', String(activeColor === c.id));
    btn.innerHTML = `<span aria-hidden="true">${c.emoji}</span><span>${c.id === 'all' ? c.nameZh : c.nameEn}</span>`;
    btn.onclick = () => {
      audioEngine.unlock();
      audioEngine.playTap(idx);
      activeColor = c.id;
      renderColorTabs(el('desktopColorTabs'));
      renderColorTabs(el('drawerColorTabs'));
      renderMainShelf();
      renderDrawerFoods();
      // Review Item 1: Keep first-order voice discipline consistent!
      // Only announce color names when in Free Mode (or once initial order has been heard).
      if (c.id !== 'all' && mode === 'free') {
        audioEngine.playVoice([{ url: c.audio, text: `${c.nameEn}!` }], { dedupeKey: `color:${c.id}` });
      }
    };
    return btn;
  }));
}

function isCompactViewport() {
  return window.innerWidth < 900 || window.innerHeight <= 520;
}

function renderMainShelf() {
  const grid = el('foodsGrid');
  let foodsToShow;
  let useTwoUp = true;

  if (mode === 'order' && currentOrder) {
    foodsToShow = currentOrder.shelfFoodIds.map(id => getFoodById(id));
    useTwoUp = true;
  } else if (isCompactViewport()) {
    foodsToShow = freeShelfFoodIds.map(id => getFoodById(id));
    useTwoUp = true;
  } else {
    foodsToShow = activeColor === 'all' ? FOODS : FOODS.filter(f => f.color === activeColor);
    useTwoUp = false;
  }

  grid.classList.toggle('two-up', useTwoUp);
  grid.classList.toggle('awaiting-listen', mode === 'order' && !orderHeard);
  grid.replaceChildren(...foodsToShow.map((food, idx) => createShelfFoodCard(food, idx)));
}

function createShelfFoodCard(food, idx) {
  const hasStamp = progress.stamps.includes(food.id);
  const isHint = mode === 'order' && orderHeard && showHintGlow && currentOrder && currentOrder.targetFoodId === food.id;

  const card = document.createElement('div');
  card.role = 'button';
  card.tabIndex = 0;
  card.className = 'food-card' + (isHint ? ' hint-glow' : '');
  card.dataset.foodId = food.id;
  card.setAttribute('aria-label', `${food.nameEn} ${food.nameZh}`);
  card.innerHTML = `
    ${hasStamp ? '<span class="food-stamp" aria-hidden="true">⭐</span>' : ''}
    <span class="food-card-svg">${renderFoodSVG(food.id, { stage: 0 })}</span>
    <span class="food-name-en">${food.nameEn}</span>
    <span class="food-name-zh">${food.nameZh}</span>
  `;

  card.addEventListener('pointerdown', e => onFoodPointerDown(e, food, idx, card));
  card.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      audioEngine.unlock();
      if (mode === 'order' && !orderHeard) {
        speakCurrentOrder();
        return;
      }
      triggerFeedFromCard(food, card);
    }
  });
  return card;
}

function renderDrawerFoods() {
  const list = activeColor === 'all' ? FOODS : FOODS.filter(f => f.color === activeColor);
  el('drawerFoodsGrid').replaceChildren(...list.map((food, idx) => {
    const hasStamp = progress.stamps.includes(food.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'food-card';
    btn.dataset.foodId = food.id;
    btn.innerHTML = `
      ${hasStamp ? '<span class="food-stamp" aria-hidden="true">⭐</span>' : ''}
      <span class="food-card-svg">${renderFoodSVG(food.id, { stage: 0 })}</span>
      <span class="food-name-en">${food.nameEn}</span>
      <span class="food-name-zh">${food.nameZh}</span>
    `;
    btn.onclick = () => {
      audioEngine.unlock();
      audioEngine.playTap(idx);
      const partnerId = food.id === 'milk' ? 'apple' : 'milk';
      el('drawerDialog').close();
      // Review Item 2②: Complete Free Mode transition FIRST, THEN play the chosen food's word audio!
      enterFreeMode([food.id, partnerId], false);
      audioEngine.playVoice([{ url: food.nameAudio, text: food.nameText }], { dedupeKey: `name:${food.id}` });
    };
    return btn;
  }));
}

function renderPassportDialog() {
  el('passportSummary').textContent =
    `已点亮美食贴纸：${progress.stamps.length} / ${FOODS.length} · 累计喂食：${progress.meals} 次`;
  el('stampGrid').replaceChildren(...FOODS.map(food => {
    const earned = progress.stamps.includes(food.id);
    const tile = document.createElement('div');
    tile.className = 'stamp-tile' + (earned ? ' earned' : '');
    tile.innerHTML = `
      <span class="stamp-svg">${renderFoodSVG(food.id, { stage: 0 })}</span>
      <span>${earned ? '⭐ ' : ''}${food.nameEn}</span>
      <small>${food.nameZh}</small>
    `;
    return tile;
  }));
}

function pulseCardFeedback(cardEl) {
  if (!cardEl) return;
  cardEl.classList.remove('tap-pulse');
  void cardEl.offsetWidth;
  cardEl.classList.add('tap-pulse');
}

// ============================================================
// POINTER GESTURES: ORDER-PROTECTED TAP + CONTINUOUS DRAG (Items 1 & 2)
// ============================================================
function onFoodPointerDown(e, food, idx, cardEl) {
  if (isBusy || fridgeClosed || dragState) return;
  if (e.button && e.button !== 0) return;

  e.preventDefault();
  audioEngine.unlock();

  // Review Item 1: Before Round 1's order has been heard, first tap plays full order instead of food name!
  if (mode === 'order' && !orderHeard) {
    pulseCardFeedback(cardEl);
    speakCurrentOrder();
    return;
  }

  // Immediate tactile touch feedback regardless of whether order audio is still playing
  pulseCardFeedback(cardEl);
  audioEngine.playTap(idx);

  // Review Item 1 + Round 3 Item 2: If EITHER the initial order OR an error-correction order replay is speaking,
  // do NOT cut it off! Defer food name + submission until the order sentence finishes cleanly!
  const orderStillPlaying = mode === 'order' && audioEngine.isOrderSpeechActive();
  let spokeNameOnDown = false;
  if (!orderStillPlaying) {
    spokeNameOnDown = true;
    audioEngine.playVoice([{ url: food.nameAudio, text: food.nameText }], {
      dedupeKey: `name:${food.id}`,
    });
  }

  const cardRect = cardEl.getBoundingClientRect();
  dragState = {
    pointerId: e.pointerId,
    food,
    cardEl,
    cardRect,
    startX: e.clientX,
    startY: e.clientY,
    isDragging: false,
    wasNear: false,
    spokeNameOnDown,
  };

  window.addEventListener('pointermove', onFoodPointerMove, { passive: false });
  window.addEventListener('pointerup', onFoodPointerUp);
  window.addEventListener('pointercancel', abortActiveDrag);
}

function onFoodPointerMove(e) {
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  e.preventDefault();

  const { food, cardEl, cardRect, startX, startY } = dragState;
  const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
  const leftCard =
    e.clientX < cardRect.left - 8 ||
    e.clientX > cardRect.right + 8 ||
    e.clientY < cardRect.top - 8 ||
    e.clientY > cardRect.bottom + 8;

  if (!dragState.isDragging && (leftCard || dist > 20)) {
    dragState.isDragging = true;
    cardEl.classList.add('dragging-source');
    const ghost = el('dragGhost');
    ghost.classList.remove('springing');
    ghost.innerHTML = renderFoodSVG(food.id, { stage: 0 });
    ghost.hidden = false;
    stageRig.setDragFeedback({ active: true, near: false });
  }

  if (!dragState.isDragging) return;

  const ghost = el('dragGhost');
  ghost.style.left = `${e.clientX}px`;
  ghost.style.top = `${e.clientY}px`;

  const near = stageRig.isNearMouth(e.clientX, e.clientY, 155);
  if (near !== dragState.wasNear) {
    dragState.wasNear = near;
    const m = stageRig.getMouthViewportCenter();
    const tiltDeg = e.clientX < m.x ? -2.8 : 2.8;
    stageRig.setDragFeedback({ active: true, near, tiltDeg });
  }
}

function cleanupDragListeners() {
  window.removeEventListener('pointermove', onFoodPointerMove);
  window.removeEventListener('pointerup', onFoodPointerUp);
  window.removeEventListener('pointercancel', abortActiveDrag);
}

// Round 3 Item 3: Unconditionally hide & reset dragGhost even when pointer was already released (mid-spring-back!)
function abortActiveDrag() {
  const ghost = el('dragGhost');
  if (ghost) {
    ghost.hidden = true;
    ghost.classList.remove('springing');
    ghost.innerHTML = '';
  }
  document.querySelectorAll('.food-card.dragging-source').forEach(c => c.classList.remove('dragging-source'));
  stageRig.setDragFeedback({ active: false, near: false });
  if (!dragState) return;
  cleanupDragListeners();
  dragState = null;
}

function onFoodPointerUp(e) {
  if (!dragState || e.pointerId !== dragState.pointerId) return;
  cleanupDragListeners();

  const { food, cardEl, cardRect, isDragging, spokeNameOnDown } = dragState;
  cardEl.classList.remove('dragging-source');
  stageRig.setDragFeedback({ active: false, near: false });
  dragState = null;

  if (!isDragging) {
    el('dragGhost').hidden = true;
    const startPos = {
      x: cardRect.left + cardRect.width / 2,
      y: cardRect.top + cardRect.height / 2,
    };
    submitAfterOrderIfNeeded(food, cardEl, startPos, spokeNameOnDown);
    return;
  }

  if (stageRig.isHitOnAnimal(e.clientX, e.clientY, 130)) {
    el('dragGhost').hidden = true;
    submitAfterOrderIfNeeded(food, cardEl, { x: e.clientX, y: e.clientY }, spokeNameOnDown);
    return;
  }

  audioEngine.playSpringBack();
  const ghost = el('dragGhost');
  ghost.classList.add('springing');
  ghost.style.left = `${cardRect.left + cardRect.width / 2}px`;
  ghost.style.top = `${cardRect.top + cardRect.height / 2}px`;
  scheduleTimer(() => {
    ghost.hidden = true;
    ghost.classList.remove('springing');
  }, 350);
}

function triggerFeedFromCard(food, cardEl) {
  if (isBusy || fridgeClosed) return;
  pulseCardFeedback(cardEl);
  const r = cardEl.getBoundingClientRect();
  submitAfterOrderIfNeeded(food, cardEl, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, false);
}

/**
 * Review Item 1: If the full order sentence is currently playing, lock input so rapid taps
 * only count ONE meal, wait cleanly for the order sentence to finish, then speak food name & feed!
 */
async function submitAfterOrderIfNeeded(food, cardEl, startViewportPos, spokeNameOnDown) {
  if (isBusy) return;

  if (mode === 'order' && audioEngine.isOrderSpeechActive()) {
    isBusy = true;
    const myQueue = ++queueToken;
    await audioEngine.whenCurrentDone();
    if (myQueue !== queueToken) return;
    isBusy = false;
    handleFoodSubmission(food, cardEl, startViewportPos, false);
    return;
  }

  handleFoodSubmission(food, cardEl, startViewportPos, spokeNameOnDown);
}

// ============================================================
// ORDER CHECKING + ATOMIC SWALLOW COMMIT
// ============================================================
async function handleFoodSubmission(food, cardEl, startViewportPos, spokeNameOnDown = false) {
  if (isBusy) return;

  // Guided Order Mode: Wrong Food
  if (mode === 'order' && currentOrder && currentOrder.targetFoodId !== food.id) {
    wrongCount++;
    if (cardEl) {
      cardEl.classList.remove('gentle-wobble');
      void cardEl.offsetWidth;
      cardEl.classList.add('gentle-wobble');
    }
    if (wrongCount >= 2 && !showHintGlow) {
      showHintGlow = true;
      renderMainShelf();
    }
    const targetFood = getFoodById(currentOrder.targetFoodId);
    const targetRound = roundIndex;
    setRequestBanner(targetFood.orderText, false);
    orderAudioCompleted = false;

    const markOrderDone = done => {
      if (done && mode === 'order' && roundIndex === targetRound && currentOrder && currentOrder.targetFoodId === targetFood.id) {
        orderAudioCompleted = true;
      }
    };

    // Review Item 2① + Round 3 Item 2: Play wrong word ONCE (never repeat if already spoken on down) + replay order cleanly,
    // keeping audioEngine.isOrderSpeechActive() true across the whole error-correction order replay!
    if (spokeNameOnDown) {
      audioEngine.playVoice([{ url: targetFood.orderAudio, text: targetFood.orderText }], {
        waitForCurrent: true,
        leadDelayMs: 460,
        dedupeKey: `order:${targetFood.id}`,
      }).then(markOrderDone);
    } else {
      audioEngine.playVoice([
        { url: food.nameAudio, text: food.nameText, gapAfterMs: 460 },
        { url: targetFood.orderAudio, text: targetFood.orderText },
      ], {
        dedupeKey: `wrong:${food.id}:${targetFood.id}`,
      }).then(markOrderDone);
    }
    return;
  }

  // Lock input for eat/drink performance
  isBusy = true;
  if (!spokeNameOnDown) {
    audioEngine.playVoice([{ url: food.nameAudio, text: food.nameText }], {
      dedupeKey: `name:${food.id}`,
    });
  }

  const guest = getGuestById(currentGuestId);
  let completed = false;
  if (food.kind === 'drink') {
    completed = await stageRig.playDrinkTimeline(food, startViewportPos);
  } else {
    completed = await stageRig.playEatTimeline(food, startViewportPos);
  }

  if (!completed) {
    isBusy = false;
    return;
  }

  // ATOMIC COMMIT AT SWALLOW COMPLETION
  progress.meals++;
  if (!progress.stamps.includes(food.id)) {
    progress.stamps.push(food.id);
  }
  const nextBelly = getBelly(guest.id) + 1;
  setBelly(guest.id, nextBelly);
  saveProgress();
  updateHeaderBadges();

  const isFull = nextBelly >= 3;
  const response = isFull
    ? RESPONSES.full
    : mode === 'order'
      ? RESPONSES.thankYou
      : RESPONSES.yum;

  if (mode === 'order') {
    roundIndex = roundIndex + 1;
    wrongCount = 0;
    showHintGlow = false;
    orderAudioCompleted = false;
    currentOrder = buildOrderForIndex(roundIndex);
    // Persist newly committed round immediately for same-tab reload recovery!
    saveSession();
  }

  pendingPostSwallow = {
    resetBellyGuestId: isFull ? guest.id : null,
    nextMode: mode,
  };

  setRequestBanner(response.text, false);
  stageRig.playPostMealReaction(isFull);

  if (isFull) {
    audioEngine.playFullCelebration();
  } else {
    audioEngine.playGentleChime();
  }

  audioEngine.playVoice([{ url: response.audio, text: response.text }], {
    waitForCurrent: true,
    dedupeKey: `resp:${response.text}`,
  });

  const settleDelay = isFull ? 1750 : 1150;
  scheduleTimer(() => {
    const flushed = flushPendingPostSwallow(false, false);
    if (!flushed) return;
    if (mode === 'order') {
      applyCommittedOrderToUI(true);
    } else {
      setRequestBanner(`${getGuestById(currentGuestId).nameEn} is hungry!`, false);
      renderMainShelf();
    }
  }, settleDelay);
}

// ============================================================
// EVENT BINDINGS & LIFECYCLE CLEANUP
// ============================================================
function toggleFridgeDoor(forceClose) {
  fridgeClosed = typeof forceClose === 'boolean' ? forceClose : !fridgeClosed;
  el('fridgeClosedCover').hidden = !fridgeClosed;
  el('doorPeekBtn').textContent = fridgeClosed ? '🚪 开门' : '🚪 关门';
  if (fridgeClosed) {
    audioEngine.playFridgeClose();
  } else {
    audioEngine.playFridgePop();
  }
}

function openMoreDrawer() {
  audioEngine.unlock();
  renderGuestBarInto(el('drawerGuestBar'), true);
  renderColorTabs(el('drawerColorTabs'));
  renderDrawerFoods();
  el('drawerDialog').showModal();
}

function bindEvents() {
  const replayHandler = () => {
    if (isBusy) return;
    audioEngine.unlock();
    speakCurrentOrder();
  };
  el('requestBubble').onclick = replayHandler;
  el('guestTapBtn').onclick = replayHandler;
  el('replayBtn').onclick = replayHandler;

  el('modeToggleBtn').onclick = () => {
    audioEngine.unlock();
    if (mode === 'order') {
      enterFreeMode(null, true);
    } else {
      orderHeard = true;
      startGuidedRound(0, true);
    }
  };

  el('moreFoodsBtn').onclick = openMoreDrawer;
  el('openGuestsBtn').onclick = openMoreDrawer;
  el('closeDrawerBtn').onclick = () => el('drawerDialog').close();
  el('drawerFreeBtn').onclick = () => {
    audioEngine.unlock();
    el('drawerDialog').close();
    enterFreeMode(null, true);
  };

  el('doorPeekBtn').onclick = () => {
    audioEngine.unlock();
    toggleFridgeDoor();
  };
  el('fridgeClosedCover').onclick = () => {
    audioEngine.unlock();
    toggleFridgeDoor(false);
  };

  el('soundBtn').onclick = () => {
    soundOn = !soundOn;
    audioEngine.setEnabled(soundOn);
    el('soundBtn').textContent = soundOn ? '🔊' : '🔇';
    el('soundBtn').setAttribute('aria-pressed', String(soundOn));
    if (soundOn) audioEngine.playTap(4);
  };

  el('passportBtn').onclick = () => {
    renderPassportDialog();
    el('passportDialog').showModal();
  };
  el('closePassport').onclick = () => el('passportDialog').close();

  el('parentBtn').onclick = () => el('parentDialog').showModal();
  el('closeParent').onclick = () => el('parentDialog').close();

  el('resetProgressBtn').onclick = () => {
    interruptAll({ preserveCommittedOrder: false });
    progress = { stamps: [], meals: 0, bellyByGuest: {}, migratedFromV1: true };
    saveProgress();
    clearSession();
    try { localStorage.removeItem(STORAGE_KEY_V1); } catch {}
    updateHeaderBadges();
    renderBellyHearts();
    renderMainShelf();
    el('parentDialog').close();
  };

  let lastCompact = isCompactViewport();
  window.addEventListener('resize', () => {
    stageRig.syncLayout();
    const nowCompact = isCompactViewport();
    if (nowCompact !== lastCompact) {
      lastCompact = nowCompact;
      renderMainShelf();
    }
  });

  // Review Item 4a: On backgrounding, flush committed round quietly & mark for voice on return;
  // on returning visible, automatically speak the new order (if AudioContext unlocked) or keep listen prompt!
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      interruptAll({ preserveCommittedOrder: true, hiddenBackground: true });
    } else if (needsOrderAudioOnVisible && mode === 'order' && currentOrder) {
      needsOrderAudioOnVisible = false;
      if (audioEngine.canAutoPlay()) {
        speakCurrentOrder();
      } else {
        orderHeard = false;
        applyCommittedOrderToUI(false);
      }
    }
  });

  window.addEventListener('blur', () => {
    abortActiveDrag();
  });
}

initUI();
