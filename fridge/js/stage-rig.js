// Unified Character Face Rig & Single-Timeline Eating/Drinking Engine (v2 Precision Polish)
// Fixes Review Items 1 & 2:
// 1. Authentic feathered wool-felt nose+upper-lip PNG occlusion (unbroken black nose contour; lower-jaw-only movement!)
// 2. Dedicated closed-rim 'sip' mouth shape while drinking; milk tilts until liquid physically meets lip rim BEFORE sip SFX & level drop!
// 3. Empty cup hands off seamlessly onto stationary #tablePropLayer (outside #characterCanvas) so cup base stays 0px motionless during full-belly celebration dance!

import { renderFoodSVG } from './food-art.js';
import { audioEngine } from './audio.js';

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

export class StageRig {
  constructor(dom) {
    this.sceneEl = dom.sceneEl;
    this.actorBoxEl = dom.actorBoxEl;
    this.imgEl = dom.imgEl;
    this.mouthClosedImg = dom.mouthClosedImg;
    this.mouthUpperImg = dom.mouthUpperImg;
    this.canvasEl = dom.canvasEl;
    this.faceBackSvg = dom.faceBackSvg;
    this.activeFoodEl = dom.activeFoodEl;
    this.tablePropLayerEl = dom.tablePropLayerEl;
    this.fxLayerEl = dom.fxLayerEl;
    this.debugSvg = dom.debugSvg;
    this.plateEl = dom.plateEl;

    this.guest = null;
    this.paintedRect = { left: 0, top: 0, width: 300, height: 300 };
    this.debugMode = new URLSearchParams(window.location.search).has('debug');

    this.runId = 0;
    this.rafId = 0;
    this.cleanupTimers = new Set();

    // Expression states: 'idle' | 'slight' | 'open' | 'chew' | 'sip' | 'smile'
    this.expression = 'idle';
    this.blinkAmount = 0;
    this.cheekPuff = 0;
    this.frontLipActive = false;
    this.showTargetHalo = false;
    this.haloPulse = false;

    this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this._ro = new ResizeObserver(() => this.syncLayout());
    this._ro.observe(this.sceneEl);
    this._ro.observe(this.actorBoxEl);
    this.imgEl.addEventListener('load', () => this.syncLayout());
  }

  setGuest(guest) {
    this.cancelAnimation();
    this.guest = guest;
    this.imgEl.src = guest.image;
    this.imgEl.alt = guest.nameEn;

    if (guest.upperLipImg) {
      this.mouthUpperImg.src = guest.upperLipImg;
    } else {
      this.mouthUpperImg.removeAttribute('src');
    }

    if (guest.closedMouthImg) {
      this.mouthClosedImg.src = guest.closedMouthImg;
    } else {
      this.mouthClosedImg.removeAttribute('src');
    }

    this.mouthUpperImg.hidden = true;
    this.mouthClosedImg.hidden = true;

    this.expression = 'idle';
    this.blinkAmount = 0;
    this.cheekPuff = 0;
    this.frontLipActive = false;
    this.showTargetHalo = false;
    this.haloPulse = false;
    this.setBodyMotion(0, 0, 1);
    this.syncLayout();
    this.renderFace();
  }

  syncLayout() {
    if (!this.guest) return;
    const boxW = this.actorBoxEl.clientWidth;
    const boxH = this.actorBoxEl.clientHeight;
    if (!boxW || !boxH) return;

    const natW = this.imgEl.naturalWidth || this.guest.naturalW;
    const natH = this.imgEl.naturalHeight || this.guest.naturalH;
    const scale = Math.min(boxW / natW, boxH / natH);
    const drawW = natW * scale;
    const drawH = natH * scale;
    const left = (boxW - drawW) / 2;
    const top = boxH - drawH;

    this.paintedRect = { left, top, width: drawW, height: drawH, natW, natH, scale };
    this.canvasEl.style.left = `${left.toFixed(2)}px`;
    this.canvasEl.style.top = `${top.toFixed(2)}px`;
    this.canvasEl.style.width = `${drawW.toFixed(2)}px`;
    this.canvasEl.style.height = `${drawH.toFixed(2)}px`;

    const vb = `0 0 ${natW} ${natH}`;
    this.faceBackSvg.setAttribute('viewBox', vb);
    if (this.debugSvg) this.debugSvg.setAttribute('viewBox', vb);

    this.renderFace();
    if (this.debugMode) this.renderDebugMarkers();
  }

  uvToCanvasPx(u, v) {
    return {
      x: (u / 100) * this.paintedRect.width,
      y: (v / 100) * this.paintedRect.height,
    };
  }

  uvToViewport(u, v) {
    const rect = this.canvasEl.getBoundingClientRect();
    return {
      x: rect.left + (u / 100) * rect.width,
      y: rect.top + (v / 100) * rect.height,
    };
  }

  viewportToCanvasPx(clientX, clientY) {
    const rect = this.canvasEl.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  /** Compute exact resting coordinates for an empty glass centered on the ceramic plate (in both scene & canvas coordinates) */
  getPlateLandingCoords(cupSize) {
    const sceneRect = this.sceneEl.getBoundingClientRect();
    const plateRect = this.plateEl.getBoundingClientRect();
    // Cup base sits cleanly at ~55% down the oval plate (exact SVG base is at 101/120 = 0.842 of cupSize)
    const targetViewportX = plateRect.left + plateRect.width * 0.56;
    const targetBaseViewportY = plateRect.top + plateRect.height * 0.56;
    const targetCenterViewportY = targetBaseViewportY - (0.842 - 0.5) * cupSize;

    const canvasPx = this.viewportToCanvasPx(targetViewportX, targetCenterViewportY);
    const scenePx = {
      x: targetViewportX - sceneRect.left,
      y: targetCenterViewportY - sceneRect.top,
    };
    return { canvasPx, scenePx };
  }

  getMouthViewportCenter() {
    if (!this.guest) return { x: 0, y: 0 };
    return this.uvToViewport(this.guest.mouth.x, this.guest.mouth.y);
  }

  isHitOnAnimal(clientX, clientY, mouthRadius = 120) {
    if (!this.guest) return false;
    const m = this.getMouthViewportCenter();
    if (Math.hypot(clientX - m.x, clientY - m.y) <= mouthRadius) return true;
    const r = this.canvasEl.getBoundingClientRect();
    return (
      clientX >= r.left - 12 &&
      clientX <= r.right + 12 &&
      clientY >= r.top &&
      clientY <= r.bottom + 14
    );
  }

  isNearMouth(clientX, clientY, radius = 145) {
    if (!this.guest) return false;
    const m = this.getMouthViewportCenter();
    return Math.hypot(clientX - m.x, clientY - m.y) <= radius;
  }

  setDragFeedback({ active = false, near = false, tiltDeg = 0 }) {
    this.showTargetHalo = active;
    this.haloPulse = near;
    if (near) {
      this.expression = 'open';
      this.setBodyMotion(tiltDeg, -2, 1.02);
    } else {
      this.expression = 'idle';
      this.setBodyMotion(0, 0, 1);
    }
    this.renderFace();
  }

  setBodyMotion(rotateDeg = 0, translateYPx = 0, scale = 1) {
    if (this.reducedMotion) {
      this.canvasEl.style.transform = '';
      return;
    }
    this.canvasEl.style.transform =
      `translate3d(0, ${translateYPx.toFixed(2)}px, 0) rotate(${rotateDeg.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
  }

  clearTableProp() {
    this.tablePropLayerEl.hidden = true;
    this.tablePropLayerEl.innerHTML = '';
    this.tablePropLayerEl.style.transition = '';
    this.tablePropLayerEl.style.opacity = '1';
  }

  // ==========================================================
  // Authentic Wool-Felt Upper-Lip PNG + Lower-Jaw-Only SVG Rig
  // ==========================================================
  renderFace() {
    const g = this.guest;
    if (!g) return;
    const W = this.paintedRect.natW || g.naturalW;
    const H = this.paintedRect.natH || g.naturalH;

    const mx = (g.mouth.x / 100) * W;
    const my = (g.mouth.y / 100) * H;
    const mw = (g.mouth.w / 100) * W;
    const mh = (g.mouth.h / 100) * H;
    const lipY = (g.mouth.lipY / 100) * H;
    const pal = g.palette;

    // Layer 2: Show authentic wool-felt closed-mouth patch whenever covering painted open mouth
    const needClosedBase = Boolean(g.closedMouthImg) && (
      this.expression === 'chew' ||
      this.expression === 'sip' ||
      this.expression === 'smile' ||
      this.expression === 'slight' ||
      this.expression === 'open'
    );
    this.mouthClosedImg.hidden = !needClosedBase;

    // Layer 5: Show real feathered nose+upper-lip PNG ONLY when food is in front of mouth
    // (preserves 100% original fur texture and unbroken black nose!)
    this.mouthUpperImg.hidden = !(this.frontLipActive && Boolean(g.upperLipImg));

    const backParts = [];

    // 1. Subtle golden target halo during drag
    if (this.showTargetHalo) {
      const rHalo = Math.max(mw, mh) * (this.haloPulse ? 1.55 : 1.25);
      backParts.push(`
        <circle cx="${mx}" cy="${my}" r="${rHalo}"
          fill="rgba(255, 224, 130, ${this.haloPulse ? 0.24 : 0.12})"
          stroke="rgba(240, 174, 48, ${this.haloPulse ? 0.85 : 0.45})"
          stroke-width="${W * 0.008}" stroke-dasharray="${W * 0.025} ${W * 0.018}"/>
      `);
    }

    // 2. Eyelid blink / subtle happy lower-lid lift
    if (this.blinkAmount > 0.05 || this.expression === 'smile') {
      const lx = (g.eyes.lx / 100) * W;
      const ly = (g.eyes.ly / 100) * H;
      const rx = (g.eyes.rx / 100) * W;
      const ry = (g.eyes.ry / 100) * H;
      const er = (g.eyes.r / 100) * W;

      if (this.expression === 'smile' && this.blinkAmount < 0.2) {
        backParts.push(`
          <path d="M${lx - er * 1.15} ${ly + er * 0.85} Q${lx} ${ly + er * 0.25} ${lx + er * 1.15} ${ly + er * 0.85}"
                fill="${pal.eyelid}" opacity="0.62"/>
          <path d="M${rx - er * 1.15} ${ry + er * 0.85} Q${rx} ${ry + er * 0.25} ${rx + er * 1.15} ${ry + er * 0.85}"
                fill="${pal.eyelid}" opacity="0.62"/>
        `);
      } else if (this.blinkAmount >= 0.2) {
        const b = clamp01(this.blinkAmount);
        const arcH = er * (1.25 * b);
        const sw = Math.max(2.6, W * 0.007);
        for (const [ex, ey] of [[lx, ly], [rx, ry]]) {
          backParts.push(`
            <ellipse cx="${ex}" cy="${ey}" rx="${er * 1.38}" ry="${er * 1.35 * b}" fill="${pal.eyelid}" opacity="${(0.95 * b).toFixed(2)}"/>
            <path d="M${ex - er * 1.1} ${ey + er * 0.15} Q${ex} ${ey - arcH * 0.45} ${ex + er * 1.1} ${ey + er * 0.15}"
                  fill="none" stroke="${pal.lip}" stroke-width="${sw}" stroke-linecap="round" opacity="${b.toFixed(2)}"/>
          `);
        }
      }
    }

    // 3. Rosy cheek puff when chewing / smiling
    if (this.cheekPuff > 0.02) {
      const clx = (g.cheeks.lx / 100) * W;
      const cly = (g.cheeks.ly / 100) * H;
      const crx = (g.cheeks.rx / 100) * W;
      const cry = (g.cheeks.ry / 100) * H;
      const cr = (g.cheeks.r / 100) * W * (1 + this.cheekPuff * 0.28);
      const op = (0.45 * this.cheekPuff).toFixed(2);
      backParts.push(`
        <circle cx="${clx}" cy="${cly}" r="${cr}" fill="${pal.blush}" opacity="${op}"/>
        <circle cx="${crx}" cy="${cry}" r="${cr}" fill="${pal.blush}" opacity="${op}"/>
      `);
    }

    // 4. Lower-Jaw-Only Mouth Cavity / Sip Seal (NEVER touches nose or upper lip!)
    const lowerPart = this._buildLowerJawSvg(g, W, H, mx, my, mw, mh, lipY);
    if (lowerPart) backParts.push(lowerPart);

    this.faceBackSvg.innerHTML = backParts.join('');
  }

  _buildLowerJawSvg(g, W, H, mx, my, mw, mh, lipY) {
    // idle / chew / smile rely on the authentic wool-felt artwork + closedMouthImg (zero synthetic upper bar!)
    if (this.expression === 'idle' || this.expression === 'chew' || this.expression === 'smile') {
      return '';
    }

    const pal = g.palette;
    const sw = Math.max(2.4, W * 0.0058);

    // Review Item 2: Dedicated closed-rim 'sip' mouth shape (mouth gently pursed around cup rim, NO open tongue!)
    if (this.expression === 'sip') {
      const swRim = mw * 0.26;
      const shRim = mh * 0.28;
      const sipY = lipY + mh * 0.34;
      return `
        <ellipse cx="${mx + swRim * 0.15}" cy="${sipY}" rx="${swRim}" ry="${shRim}"
                 fill="#542224" opacity="0.72"/>
        <path d="M${mx - swRim * 1.05} ${sipY + shRim * 0.55} Q${mx + swRim * 0.15} ${sipY + shRim * 1.45} ${mx + swRim * 1.15} ${sipY + shRim * 0.45}"
              fill="none" stroke="${pal.lip}" stroke-width="${sw * 0.9}" stroke-linecap="round" opacity="0.78"/>
      `;
    }

    // Only lower jaw opens downward beneath the original upper lip for 'slight' & 'open'!
    // Review Item 5: Clip tongue STRICTLY inside the exact oral cavity path (zero overflow past lower lip!)
    const clipId = `oralClip_${g.id}`;

    if (g.mouthStyle === 'beak') {
      const bw = mw * 0.54;
      const bh = mh * 0.52;
      const openFactor = this.expression === 'open' ? 1.32 : 0.85;
      const cavD = `M${mx - bw * 0.90} ${lipY + bh * 0.14}
                    Q${mx} ${lipY + bh * 2.15 * openFactor} ${mx + bw * 0.90} ${lipY + bh * 0.04} Z`;
      return `
        <defs><clipPath id="${clipId}"><path d="${cavD}"/></clipPath></defs>
        <path d="${cavD}" fill="#5a1c20"/>
        <ellipse cx="${mx}" cy="${lipY + bh * 0.96 * openFactor}" rx="${bw * 0.44}" ry="${bh * 0.34 * openFactor}"
                 fill="#e27a74" clip-path="url(#${clipId})"/>
        <path d="${cavD}" fill="none" stroke="${pal.beakBottom}" stroke-width="${sw * 1.45}" stroke-linejoin="round"/>
      `;
    }

    if (g.mouthStyle === 'frog') {
      const fw = mw * 0.50;
      const fh = mh * 0.54;
      const openF = this.expression === 'open' ? 1.28 : 0.82;
      const cavD = `M${mx - fw * 0.92} ${lipY + fh * 0.12}
                    Q${mx} ${lipY + fh * 2.35 * openF} ${mx + fw * 0.92} ${lipY + fh * 0.12} Z`;
      return `
        <defs><clipPath id="${clipId}"><path d="${cavD}"/></clipPath></defs>
        <path d="${cavD}" fill="#612124"/>
        <ellipse cx="${mx}" cy="${lipY + fh * 1.04 * openF}" rx="${fw * 0.46}" ry="${fh * 0.42 * openF}"
                 fill="#e2817e" clip-path="url(#${clipId})"/>
        <path d="${cavD}" fill="none" stroke="${pal.lip}" stroke-width="${sw}" stroke-linejoin="round"/>
      `;
    }

    // Bear, Panda, Rabbit, Fox: lower jaw cavity cleanly tucked under real painted W-lip, tongue clipped inside!
    const hw = mw * 0.46;
    const hh = mh * 0.50;
    const openScale = this.expression === 'open' ? 1.38 : 0.78;
    const cavH = hh * 1.65 * openScale;
    const cavW = hw * (this.expression === 'open' ? 0.94 : 0.76);
    const cavD = `M${mx - cavW} ${lipY + hh * 0.18}
                  Q${mx} ${lipY + hh * 0.48} ${mx + cavW} ${lipY + hh * 0.18}
                  Q${mx + cavW * 0.90} ${lipY + cavH} ${mx} ${lipY + cavH * 1.08}
                  Q${mx - cavW * 0.90} ${lipY + cavH} ${mx - cavW} ${lipY + hh * 0.18} Z`;
    return `
      <defs><clipPath id="${clipId}"><path d="${cavD}"/></clipPath></defs>
      <path d="${cavD}" fill="#5a1c20"/>
      <ellipse cx="${mx}" cy="${lipY + cavH * 0.74}" rx="${cavW * 0.55}" ry="${cavH * 0.28}"
               fill="#e27f81" clip-path="url(#${clipId})"/>
      <path d="${cavD}" fill="none" stroke="${pal.lip}" stroke-width="${sw * 0.85}" stroke-linejoin="round"/>
    `;
  }

  renderDebugMarkers() {
    if (!this.debugSvg || !this.guest) return;
    const g = this.guest;
    const W = this.paintedRect.natW || g.naturalW;
    const H = this.paintedRect.natH || g.naturalH;
    const mx = (g.mouth.x / 100) * W;
    const my = (g.mouth.y / 100) * H;
    const lipY = (g.mouth.lipY / 100) * H;
    const lowY = (g.mouth.lowerLipY / 100) * H;
    this.debugSvg.removeAttribute('hidden');
    this.debugSvg.innerHTML = `
      <rect x="2" y="2" width="${W - 4}" height="${H - 4}" fill="none" stroke="#22a559" stroke-width="3" stroke-dasharray="8 6"/>
      <line x1="${mx - 45}" y1="${lipY}" x2="${mx + 45}" y2="${lipY}" stroke="#2b7cff" stroke-width="2.5"/>
      <line x1="${mx - 45}" y1="${lowY}" x2="${mx + 45}" y2="${lowY}" stroke="#ff9900" stroke-width="2.5"/>
      <circle cx="${mx}" cy="${my}" r="7" fill="none" stroke="#ff2a2a" stroke-width="3"/>
      <circle cx="${mx}" cy="${my}" r="2" fill="#ff2a2a"/>
    `;
  }

  // ==========================================================
  // Unified Single-Timeline Animation Runners
  // ==========================================================
  cancelAnimation() {
    this.runId++;
    cancelAnimationFrame(this.rafId);
    for (const id of this.cleanupTimers) clearTimeout(id);
    this.cleanupTimers.clear();
    this.activeFoodEl.hidden = true;
    this.activeFoodEl.innerHTML = '';
    this.activeFoodEl.style.transform = '';
    this.activeFoodEl.style.opacity = '1';
    this.clearTableProp();
    this.expression = 'idle';
    this.blinkAmount = 0;
    this.cheekPuff = 0;
    this.frontLipActive = false;
    this.showTargetHalo = false;
    this.haloPulse = false;
    this.setBodyMotion(0, 0, 1);
    this.renderFace();
  }

  _positionFoodAt(xPx, yPx, sizePx, rotateDeg = 0, origin = '50% 50%', opacity = 1) {
    const el = this.activeFoodEl;
    const cw = Math.max(1, this.paintedRect.width);
    const ch = Math.max(1, this.paintedRect.height);
    el.style.width = `${((sizePx / cw) * 100).toFixed(3)}%`;
    el.style.height = `${((sizePx / ch) * 100).toFixed(3)}%`;
    el.style.left = `${(((xPx - sizePx / 2) / cw) * 100).toFixed(3)}%`;
    el.style.top = `${(((yPx - sizePx / 2) / ch) * 100).toFixed(3)}%`;
    el.style.transformOrigin = origin;
    el.style.transform = `rotate(${rotateDeg.toFixed(2)}deg)`;
    el.style.opacity = String(opacity);
    el.hidden = false;
  }

  _placeEmptyCupOnTable(foodId, cupSize) {
    const { scenePx } = this.getPlateLandingCoords(cupSize);
    const el = this.tablePropLayerEl;
    el.innerHTML = renderFoodSVG(foodId, { liquidLevel: 0.0, liquidTiltComp: 0 });
    el.style.width = `${cupSize.toFixed(1)}px`;
    el.style.height = `${cupSize.toFixed(1)}px`;
    el.style.left = `${(scenePx.x - cupSize / 2).toFixed(1)}px`;
    el.style.top = `${(scenePx.y - cupSize / 2).toFixed(1)}px`;
    el.style.transition = '';
    el.style.opacity = '1';
    el.hidden = false;
    this.activeFoodEl.hidden = true;
  }

  spawnCrumbs(count, colorHex) {
    if (!this.guest || this.reducedMotion) return;
    const sceneRect = this.sceneEl.getBoundingClientRect();
    const m = this.getMouthViewportCenter();
    const xPct = ((m.x - sceneRect.left) / sceneRect.width) * 100;
    const yPct = ((m.y - sceneRect.top) / sceneRect.height) * 100 + 2;

    for (let i = 0; i < count; i++) {
      const dot = document.createElement('span');
      dot.className = 'fx-crumb';
      dot.style.left = `${xPct + (Math.random() - 0.5) * 3}%`;
      dot.style.top = `${yPct}%`;
      dot.style.setProperty('--c', colorHex);
      dot.style.setProperty('--dx', `${(Math.random() - 0.5) * 44}px`);
      dot.style.setProperty('--dy', `${30 + Math.random() * 28}px`);
      this.fxLayerEl.append(dot);
      const id = setTimeout(() => {
        this.cleanupTimers.delete(id);
        dot.remove();
      }, 650);
      this.cleanupTimers.add(id);
    }
  }

  spawnChestHeart() {
    if (!this.guest) return;
    const sceneRect = this.sceneEl.getBoundingClientRect();
    const chest = this.uvToViewport(this.guest.mouth.x, Math.min(82, this.guest.mouth.y + 18));
    const h = document.createElement('span');
    h.className = 'fx-heart';
    h.style.left = `${((chest.x - sceneRect.left) / sceneRect.width) * 100}%`;
    h.style.top = `${((chest.y - sceneRect.top) / sceneRect.height) * 100}%`;
    h.textContent = '💖';
    this.fxLayerEl.append(h);
    const id = setTimeout(() => {
      this.cleanupTimers.delete(id);
      h.remove();
    }, 1150);
    this.cleanupTimers.add(id);
  }

  spawnConfetti(count = 22) {
    if (this.reducedMotion) return;
    const colors = ['#e56b5d', '#f5c451', '#67b26f', '#5ca0d3', '#f29544'];
    for (let i = 0; i < count; i++) {
      const c = document.createElement('span');
      c.className = 'fx-confetti';
      c.style.left = `${22 + Math.random() * 56}%`;
      c.style.top = `${22 + Math.random() * 26}%`;
      c.style.setProperty('--c', colors[i % colors.length]);
      c.style.setProperty('--dx', `${(Math.random() - 0.5) * 200}px`);
      c.style.setProperty('--dy', `${(Math.random() - 0.65) * 165}px`);
      c.style.setProperty('--rot', `${Math.random() * 360}deg`);
      this.fxLayerEl.append(c);
      const id = setTimeout(() => {
        this.cleanupTimers.delete(id);
        c.remove();
      }, 1100);
      this.cleanupTimers.add(id);
    }
  }

  /**
   * SAMPLE A + ALL SOLID FOODS (0 -> 180 -> 320 -> 720 -> 1250ms)
   */
  playEatTimeline(food, startViewportPos) {
    this.cancelAnimation();
    this.syncLayout();
    const myRun = ++this.runId;
    const g = this.guest;

    const startPx = this.viewportToCanvasPx(startViewportPos.x, startViewportPos.y);
    const mouthPx = this.uvToCanvasPx(g.mouth.x, g.mouth.y + 0.8);
    const fromLeft = startPx.x < mouthPx.x;
    const mirrorBite = fromLeft;
    const foodSize = Math.max(46, Math.min(104, this.paintedRect.width * 0.27));

    const contactX = mouthPx.x + (fromLeft ? -foodSize * 0.24 : foodSize * 0.24);
    const contactY = mouthPx.y + foodSize * 0.14;
    const headLeanSign = fromLeft ? -1 : 1;
    const isSoft = food.behavior === 'soft';

    if (this.reducedMotion) {
      return new Promise(resolve => {
        this.activeFoodEl.innerHTML = renderFoodSVG(food.id, { stage: 0, mirrorBite });
        this._positionFoodAt(contactX, contactY, foodSize);
        this.expression = 'open';
        this.frontLipActive = true;
        this.renderFace();

        const t1 = setTimeout(() => {
          if (myRun !== this.runId) return resolve(false);
          this.activeFoodEl.innerHTML = renderFoodSVG(food.id, { stage: 1, mirrorBite });
          this.expression = 'chew';
          if (isSoft) audioEngine.playSoftBite(false);
          else audioEngine.playCrunch(false);
          this.renderFace();
        }, 320);

        const t2 = setTimeout(() => {
          if (myRun !== this.runId) return resolve(false);
          this.activeFoodEl.hidden = true;
          this.frontLipActive = false;
          this.expression = 'smile';
          this.renderFace();
          resolve(true);
        }, 900);
        this.cleanupTimers.add(t1);
        this.cleanupTimers.add(t2);
      });
    }

    let firedBite1 = false;
    let firedBite2 = false;
    let firedSwallow = false;

    this.activeFoodEl.innerHTML = renderFoodSVG(food.id, { stage: 0, mirrorBite });
    const t0 = performance.now();

    return new Promise(resolve => {
      const tick = now => {
        if (myRun !== this.runId) return resolve(false);
        const dt = now - t0;

        if (dt < 180) {
          const p = easeOutCubic(dt / 180);
          const x = startPx.x + (contactX - startPx.x) * p;
          const y = startPx.y + (contactY - startPx.y) * p - Math.sin(p * Math.PI) * 14;
          this._positionFoodAt(x, y, foodSize, 0);
          this.expression = p > 0.35 ? 'slight' : 'idle';
          this.frontLipActive = false;
          this.cheekPuff = 0;
          this.blinkAmount = 0;
          this.setBodyMotion(headLeanSign * 3.0 * p, 0, 1);
          this.renderFace();
        } else if (dt < 320) {
          const p = easeOutCubic((dt - 180) / 140);
          const tuckX = contactX + (fromLeft ? foodSize * 0.08 : -foodSize * 0.08) * p;
          this._positionFoodAt(tuckX, contactY, foodSize, 0);
          this.expression = 'open';
          this.frontLipActive = true;
          this.setBodyMotion(headLeanSign * 3.0, 0, 1);
          this.renderFace();
        } else if (dt < 720) {
          if (!firedBite1) {
            firedBite1 = true;
            this.activeFoodEl.innerHTML = renderFoodSVG(food.id, { stage: 1, mirrorBite });
            if (isSoft) audioEngine.playSoftBite(false);
            else audioEngine.playCrunch(false);
            this.spawnCrumbs(2, food.crumbColor);
          }
          const tuckX = contactX + (fromLeft ? foodSize * 0.08 : -foodSize * 0.08);
          this._positionFoodAt(tuckX, contactY, foodSize, 0);

          if (dt < 540) {
            const cp = Math.sin(((dt - 320) / 220) * Math.PI);
            this.expression = 'chew';
            this.cheekPuff = cp;
            const nodY = dt < 410 ? Math.sin(((dt - 320) / 90) * Math.PI) * 3.5 : 0;
            this.setBodyMotion(headLeanSign * 2.5, nodY, 1);
          } else {
            this.expression = 'slight';
            this.cheekPuff = 0;
            this.setBodyMotion(headLeanSign * 2.8, 0, 1);
          }
          this.frontLipActive = true;
          this.renderFace();
        } else if (dt < 1250) {
          if (!firedBite2) {
            firedBite2 = true;
            this.activeFoodEl.innerHTML = renderFoodSVG(food.id, { stage: 2, mirrorBite });
            if (isSoft) audioEngine.playSoftBite(true);
            else audioEngine.playCrunch(true);
            this.spawnCrumbs(1, food.crumbColor);
          }

          if (dt < 940) {
            const tuckX = contactX + (fromLeft ? foodSize * 0.14 : -foodSize * 0.14);
            this._positionFoodAt(tuckX, contactY, foodSize, 0);
            const cp = Math.sin(((dt - 720) / 220) * Math.PI);
            this.expression = 'chew';
            this.cheekPuff = cp * 0.85;
            this.frontLipActive = true;
            const nodY = dt < 810 ? Math.sin(((dt - 720) / 90) * Math.PI) * 3.0 : 0;
            this.setBodyMotion(headLeanSign * 1.8, nodY, 1);
          } else if (dt < 1100) {
            if (!firedSwallow) {
              firedSwallow = true;
              audioEngine.playSwallow();
            }
            const p = easeInOutQuad((dt - 940) / 160);
            const x = contactX + (mouthPx.x - contactX) * p;
            this._positionFoodAt(x, contactY, foodSize, 0, '50% 50%', Math.max(0, 1 - p * 1.4));
            this.expression = 'chew';
            this.cheekPuff = 0;
            this.frontLipActive = true;
            const swallowDip = Math.sin(p * Math.PI) * 3.5;
            this.setBodyMotion(headLeanSign * (1 - p) * 1.8, swallowDip, 1);
          } else {
            this.activeFoodEl.hidden = true;
            this.frontLipActive = false;
            this.expression = 'smile';
            this.cheekPuff = 0.25;
            const p = (dt - 1100) / 150;
            this.blinkAmount = Math.sin(p * Math.PI) * 0.65;
            this.setBodyMotion(0, -Math.sin(p * Math.PI) * 3, 1);
          }
          this.renderFace();
        } else {
          this.activeFoodEl.hidden = true;
          this.frontLipActive = false;
          this.expression = 'smile';
          this.blinkAmount = 0;
          this.cheekPuff = 0.2;
          this.setBodyMotion(0, 0, 1);
          this.renderFace();
          return resolve(true);
        }

        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
    });
  }

  /**
   * SAMPLE B: MILK GLASS & STRAW JUICE (Review Item 2 precision physics!)
   * - Closed 'sip' lip seal (no open mouth/tongue!)
   * - Pre-tilts cup to -36deg so white milk physically touches lip rim BEFORE sip SFX & level drop!
   * - Hands off empty cup seamlessly onto stationary #tablePropLayer so celebration jump NEVER moves the cup!
   */
  playDrinkTimeline(food, startViewportPos) {
    this.cancelAnimation();
    this.syncLayout();
    const myRun = ++this.runId;
    const g = this.guest;

    const isStraw = food.behavior === 'straw-juice';
    const startPx = this.viewportToCanvasPx(startViewportPos.x, startViewportPos.y);
    const lowLipPx = this.uvToCanvasPx(g.mouth.x, g.mouth.lowerLipY);
    const cupSize = Math.max(54, Math.min(116, this.paintedRect.width * 0.32));

    const rimFracX = 0.28;
    const rimFracY = isStraw ? 0.13 : 0.19;
    const holdCenterX = lowLipPx.x + (0.5 - rimFracX) * cupSize;
    const holdCenterY = lowLipPx.y + (0.5 - rimFracY) * cupSize;
    const pivotOrigin = `${(rimFracX * 100).toFixed(0)}% ${(rimFracY * 100).toFixed(0)}%`;

    const { canvasPx: tableCanvasPx } = this.getPlateLandingCoords(cupSize);

    if (this.reducedMotion) {
      return new Promise(resolve => {
        this.activeFoodEl.innerHTML = renderFoodSVG(food.id, { liquidLevel: 0.82, liquidTiltComp: 0 });
        this._positionFoodAt(holdCenterX, holdCenterY, cupSize, 0, pivotOrigin);
        this.expression = 'sip';
        this.frontLipActive = true;
        this.renderFace();

        const t1 = setTimeout(() => {
          if (myRun !== this.runId) return resolve(false);
          this.activeFoodEl.innerHTML = renderFoodSVG(food.id, { liquidLevel: 0.0, liquidTiltComp: 0 });
          audioEngine.playSip(false);
        }, 440);

        const t2 = setTimeout(() => {
          if (myRun !== this.runId) return resolve(false);
          this.frontLipActive = false;
          this._placeEmptyCupOnTable(food.id, cupSize);
          audioEngine.playTableClink();
          this.expression = 'smile';
          this.renderFace();
          resolve(true);
        }, 1050);
        this.cleanupTimers.add(t1);
        this.cleanupTimers.add(t2);
      });
    }

    let firedSip1 = false;
    let firedSip2 = false;
    let firedSwallow = false;
    let firedClink = false;
    let lastRenderedBucket = '';

    const updateLiquidSvg = (level, tiltDeg, pouring = false) => {
      const lKey = `${Math.round(level * 100)}_${Math.round(tiltDeg * 2)}_${pouring ? 1 : 0}`;
      if (lKey === lastRenderedBucket) return;
      lastRenderedBucket = lKey;
      this.activeFoodEl.innerHTML = renderFoodSVG(food.id, {
        liquidLevel: level,
        liquidTiltComp: isStraw ? 0 : -tiltDeg,
        pouring: !isStraw && pouring,
      });
    };

    updateLiquidSvg(0.82, 0, false);
    const t0 = performance.now();

    return new Promise(resolve => {
      const tick = now => {
        if (myRun !== this.runId) return resolve(false);
        const dt = now - t0;

        if (dt < 240) {
          // 0-240ms: Lift cup smoothly to lower lip; adopt closed 'sip' mouth (NO open tongue!)
          const p = easeOutCubic(dt / 240);
          const x = startPx.x + (holdCenterX - startPx.x) * p;
          const y = startPx.y + (holdCenterY - startPx.y) * p;
          updateLiquidSvg(0.82, 0, false);
          this._positionFoodAt(x, y, cupSize, 0, pivotOrigin);
          this.expression = p > 0.45 ? 'sip' : 'idle';
          this.frontLipActive = p > 0.72;
          this.blinkAmount = 0;
          this.setBodyMotion(-1.5 * p, -1.0 * p, 1);
          this.renderFace();
        } else if (dt < 440) {
          // 240-440ms: PRE-TILT until white milk physically touches the lip-side rim (-34deg), level stays 0.82!
          const p = easeInOutQuad((dt - 240) / 200);
          const tilt = isStraw ? 0 : -34 * p;
          updateLiquidSvg(0.82, tilt, false);
          this._positionFoodAt(holdCenterX, holdCenterY, cupSize, tilt, pivotOrigin);
          this.expression = 'sip';
          this.frontLipActive = true;
          this.setBodyMotion(-1.5 - 1.2 * p, -1.5, 1);
          this.renderFace();
        } else if (dt < 820) {
          // 440-820ms: Sip 1 — milk is NOW touching lip! Fire sip sound, blink naturally, tilt -34 -> -56deg as level 0.82 -> 0.44
          if (!firedSip1) {
            firedSip1 = true;
            audioEngine.playSip(false);
          }
          const p = easeInOutQuad((dt - 440) / 380);
          const tilt = isStraw ? 0 : (-34 - 22 * p); // -34 -> -56deg
          const level = 0.82 - 0.38 * p; // 0.82 -> 0.44
          updateLiquidSvg(level, tilt, true);
          this._positionFoodAt(holdCenterX, holdCenterY, cupSize, tilt, pivotOrigin);
          this.expression = 'sip';
          this.frontLipActive = true;
          if (dt >= 460 && dt <= 640) {
            this.blinkAmount = Math.sin(((dt - 460) / 180) * Math.PI);
          } else {
            this.blinkAmount = 0;
          }
          this.setBodyMotion(-2.7, -1.8, 1);
          this.renderFace();
        } else if (dt < 1220) {
          // 820-1220ms: Brief 60ms breath, then Sip 2 tilts steeper (-56 -> -82deg) & smoothly thins last drops to 0!
          const holdPause = 60;
          const sipDur = 270;
          const sub = dt - 820;
          let tilt = isStraw ? 0 : -56;
          let level = 0.44;
          if (sub >= holdPause) {
            if (!firedSip2) {
              firedSip2 = true;
              audioEngine.playSip(true);
            }
            const p = easeInOutQuad(Math.min(1, (sub - holdPause) / sipDur));
            tilt = isStraw ? 0 : (-56 - 26 * p); // -56 -> -82deg so last milk thins smoothly along left wall!
            level = Math.max(0, 0.44 * (1 - p));
          }
          if (sub >= holdPause + sipDur && !firedSwallow) {
            firedSwallow = true;
            audioEngine.playSwallow();
          }
          updateLiquidSvg(level, tilt, level > 0.001);
          this._positionFoodAt(holdCenterX, holdCenterY, cupSize, tilt, pivotOrigin);
          this.expression = sub >= holdPause + sipDur ? 'chew' : 'sip';
          this.frontLipActive = true;
          this.blinkAmount = 0;
          const swallowDip = firedSwallow ? Math.sin(Math.min(1, (sub - holdPause - sipDur) / 70) * Math.PI) * 3 : 0;
          this.setBodyMotion(-2.8, -1.4 + swallowDip, 1);
          this.renderFace();
        } else if (dt < 1540) {
          // 1220-1540ms: Lower EMPTY glass cleanly down onto ceramic plate!
          const p = easeInOutQuad((dt - 1220) / 320);
          const tilt = isStraw ? 0 : -82 * (1 - p);
          const x = holdCenterX + (tableCanvasPx.x - holdCenterX) * p;
          const y = holdCenterY + (tableCanvasPx.y - holdCenterY) * p;
          updateLiquidSvg(0.0, tilt, false);
          this._positionFoodAt(x, y, cupSize, tilt, pivotOrigin);
          this.frontLipActive = false;
          this.expression = p > 0.55 ? 'smile' : 'chew';
          this.cheekPuff = p > 0.55 ? 0.22 : 0;
          this.setBodyMotion(-2.8 * (1 - p), 0, 1);
          this.renderFace();
        } else {
          // >= 1540ms: Exact handoff to STATIONARY #tablePropLayer (0px jump during celebration!)
          if (!firedClink) {
            firedClink = true;
            audioEngine.playTableClink();
          }
          this.frontLipActive = false;
          this.expression = 'smile';
          this.cheekPuff = 0.2;
          this.blinkAmount = 0;
          this.setBodyMotion(0, 0, 1);
          this.renderFace();
          this._placeEmptyCupOnTable(food.id, cupSize);

          // Fade out stationary empty cup after celebration completes
          const fadeTimer = setTimeout(() => {
            this.cleanupTimers.delete(fadeTimer);
            if (myRun !== this.runId) return;
            this.tablePropLayerEl.style.transition = 'opacity 0.35s ease';
            this.tablePropLayerEl.style.opacity = '0';
            const hideTimer = setTimeout(() => {
              this.cleanupTimers.delete(hideTimer);
              if (myRun !== this.runId) return;
              this.clearTableProp();
            }, 360);
            this.cleanupTimers.add(hideTimer);
          }, 1500);
          this.cleanupTimers.add(fadeTimer);

          return resolve(true);
        }

        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
    });
  }

  /** Render exact static poses for visual QA keyframe inspection (?demo=...) */
  renderPreviewPose(pose) {
    this.cancelAnimation();
    this.syncLayout();
    const g = this.guest;
    if (!g) return;
    const mouthPx = this.uvToCanvasPx(g.mouth.x, g.mouth.y + 0.8);
    const lowLipPx = this.uvToCanvasPx(g.mouth.x, g.mouth.lowerLipY);
    const foodSize = Math.max(46, Math.min(104, this.paintedRect.width * 0.27));
    const cupSize = Math.max(54, Math.min(116, this.paintedRect.width * 0.32));

    if (pose === 'open') {
      this.expression = 'open';
      this.showTargetHalo = true;
      this.haloPulse = true;
      this.renderFace();
    } else if (pose === 'apple-bite1' || pose === 'apple-bite2') {
      const stage = pose === 'apple-bite1' ? 1 : 2;
      const contactX = mouthPx.x + foodSize * 0.18;
      const contactY = mouthPx.y + foodSize * 0.14;
      this.activeFoodEl.innerHTML = renderFoodSVG('apple', { stage, mirrorBite: false });
      this._positionFoodAt(contactX, contactY, foodSize, 0);
      this.expression = 'chew';
      this.cheekPuff = 0.85;
      this.frontLipActive = true;
      this.setBodyMotion(2.5, 2, 1);
      this.renderFace();
    } else if (pose === 'milk-sip1' || pose === 'milk-sip2') {
      const isSecond = pose === 'milk-sip2';
      const tilt = isSecond ? -68 : -44;
      const level = isSecond ? 0.16 : 0.62;
      const holdX = lowLipPx.x + (0.5 - 0.28) * cupSize;
      const holdY = lowLipPx.y + (0.5 - 0.19) * cupSize;
      this.activeFoodEl.innerHTML = renderFoodSVG('milk', {
        liquidLevel: level,
        liquidTiltComp: -tilt,
        pouring: true,
      });
      this._positionFoodAt(holdX, holdY, cupSize, tilt, '28% 19%');
      this.expression = 'sip';
      this.frontLipActive = true;
      this.blinkAmount = isSecond ? 0 : 0.88;
      this.setBodyMotion(-2.5, -1.5, 1);
      this.renderFace();
    } else if (pose === 'milk-table' || pose === 'milk-table-jump') {
      this._placeEmptyCupOnTable('milk', cupSize);
      this.expression = 'smile';
      this.cheekPuff = 0.25;
      this.frontLipActive = false;
      if (pose === 'milk-table-jump') {
        // Demonstrates Bear jumping -14px while empty glass on #tablePropLayer stays 0px rock-solid!
        this.setBodyMotion(4, -14, 1);
      }
      this.renderFace();
    }
  }

  playPostMealReaction(isFull) {
    if (this.reducedMotion) return;
    const myRun = this.runId;
    const t0 = performance.now();
    const dur = isFull ? 1150 : 420;

    if (isFull) {
      this.spawnConfetti(24);
    } else {
      this.spawnChestHeart();
    }

    const tick = now => {
      if (myRun !== this.runId) return;
      const p = clamp01((now - t0) / dur);
      if (isFull) {
        const sway = Math.sin(p * Math.PI * 4) * 4.5 * (1 - p * 0.4);
        const hop = -Math.abs(Math.sin(p * Math.PI * 3)) * 12 * (1 - p * 0.3);
        this.setBodyMotion(sway, hop, 1);
      } else {
        const nod = Math.sin(p * Math.PI) * 5;
        this.setBodyMotion(0, nod, 1);
      }
      if (p < 1) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.setBodyMotion(0, 0, 1);
        this.expression = 'idle';
        this.cheekPuff = 0;
        this.renderFace();
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
