// Studio-grade multi-state SVG artwork for Little Fridge foods & drink containers.
// Design guarantees:
// 1. Solid foods keep their stem/anchor FIXED across stage 0 -> 1 -> 2, revealing progressive lip-side bite marks (and pale inner flesh).
// 2. Milk uses a layered semi-transparent glass cup whose width NEVER shrinks, with a clipped white milk liquid that stays horizontal while tilting!
// 3. Orange juice uses an upright glass with a straw whose tip meets the lip while orange liquid drops smoothly.

let uidSeq = 1;
function uid(prefix) {
  return `${prefix}_${uidSeq++}`;
}

/**
 * Render an SVG string for any food item.
 * @param {string} foodId
 * @param {object} opts
 * @param {number} [opts.stage=0] - 0: whole/full, 1: first bite/half, 2: second bite/low, 3: empty/gone
 * @param {number} [opts.liquidLevel] - optional exact 0..0.85 liquid fill for smooth drinking animation
 * @param {number} [opts.liquidTiltComp=0] - counter-rotation degrees so milk surface stays horizontal while cup tilts
 * @param {boolean} [opts.mirrorBite=false] - flip bite to the right side when approaching from the left
 */
export function renderFoodSVG(foodId, opts = {}) {
  const stage = opts.stage ?? 0;
  const mirror = Boolean(opts.mirrorBite);

  if (foodId === 'milk') {
    const level = typeof opts.liquidLevel === 'number'
      ? opts.liquidLevel
      : (stage === 0 ? 0.80 : stage === 1 ? 0.44 : 0.0);
    return renderMilkGlassSVG(level, opts.liquidTiltComp || 0, Boolean(opts.pouring));
  }

  if (foodId === 'juice') {
    const level = typeof opts.liquidLevel === 'number'
      ? opts.liquidLevel
      : (stage === 0 ? 0.80 : stage === 1 ? 0.42 : 0.0);
    return renderJuiceGlassSVG(level);
  }

  if (foodId === 'apple') return renderAppleSVG(stage, mirror);
  if (foodId === 'pear') return renderPearSVG(stage, mirror);
  if (foodId === 'carrot') return renderCarrotSVG(stage, mirror);
  if (foodId === 'banana') return renderBananaSVG(stage, mirror);
  if (foodId === 'strawberry') return renderStrawberrySVG(stage, mirror);
  if (foodId === 'cheese') return renderCheeseSVG(stage, mirror);
  if (foodId === 'bamboo') return renderBambooSVG(stage, mirror);
  if (foodId === 'corn') return renderCornSVG(stage, mirror);
  if (foodId === 'blueberry') return renderBlueberrySVG(stage);
  if (foodId === 'broccoli') return renderBroccoliSVG(stage);

  return renderAppleSVG(stage, mirror);
}

// ============================================================
// SAMPLE A: APPLE (Fixed stem! Progressive lip-side bite marks!)
// ============================================================
function renderAppleSVG(stage, mirror) {
  if (stage >= 3) {
    // Only tiny crumbs left
    return `<svg viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="52" cy="84" r="3.2" fill="#f3e1b1"/>
      <circle cx="64" cy="88" r="2.3" fill="#e8cf94"/>
    </svg>`;
  }

  const mId = uid('appleMask');
  const fId = uid('appleFlesh');
  const flipAttr = mirror ? ' transform="translate(120 0) scale(-1 1)"' : '';

  // Stage 1: lip-side crescent bite on left (x ~ 22..46, y ~ 42..78)
  // Stage 2: deeper bite expanding further inward along the same mouth side (x ~ 20..64, y ~ 36..86)
  let maskCut = '';
  let fleshEdge = '';
  if (stage === 1) {
    maskCut = `
      <circle cx="24" cy="54" r="19" fill="black"/>
      <circle cx="28" cy="70" r="16" fill="black"/>
    `;
    fleshEdge = `
      <g clip-path="url(#${fId})">
        <circle cx="28" cy="54" r="22.5" fill="#faecc3"/>
        <circle cx="32" cy="70" r="19.5" fill="#faecc3"/>
      </g>
    `;
  } else if (stage === 2) {
    maskCut = `
      <circle cx="34" cy="52" r="24" fill="black"/>
      <circle cx="38" cy="72" r="23" fill="black"/>
      <circle cx="24" cy="62" r="22" fill="black"/>
    `;
    fleshEdge = `
      <g clip-path="url(#${fId})">
        <circle cx="40" cy="52" r="28" fill="#faecc3"/>
        <circle cx="44" cy="72" r="27" fill="#faecc3"/>
        <ellipse cx="56" cy="61" rx="2.6" ry="4.5" transform="rotate(-12 56 61)" fill="#6d4324"/>
      </g>
    `;
  }

  const applePath = `M60 32 C42 24, 20 38, 22 64 C24 90, 44 106, 56 102 C59 101, 61 101, 64 102 C76 106, 96 90, 98 64 C100 38, 78 24, 60 32 Z`;

  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <mask id="${mId}">
        <rect width="120" height="120" fill="white"/>
        <g${flipAttr}>${maskCut}</g>
      </mask>
      <clipPath id="${fId}">
        <path d="${applePath}"/>
      </clipPath>
    </defs>
    <!-- Fixed stem & leaf: NEVER moves across stage 0, 1, 2 -->
    <path d="M60 30 C58 15, 69 10, 74 14" stroke="#6b4423" stroke-width="5.5" stroke-linecap="round" fill="none"/>
    <path d="M62 24 C74 12, 92 16, 86 29 C78 33, 66 30, 62 24 Z" fill="#5da652"/>
    <g mask="url(#${mId})">
      <path d="${applePath}" fill="#dc463e"/>
      <path d="M60 34 C76 28, 93 40, 92 64 C91 84, 75 99, 64 98 C75 92, 85 78, 86 60 C87 44, 76 35, 60 34 Z" fill="#bf312b" opacity="0.4"/>
      <g${flipAttr}>${fleshEdge}</g>
      <ellipse cx="76" cy="52" rx="7" ry="13" transform="rotate(16 76 52)" fill="#ff9d96" opacity="0.45"/>
    </g>
  </svg>`;
}

// ============================================================
// SAMPLE B: MILK GLASS (Hydrostatic level surface reaching lip rim through last sip!)
// ============================================================
function renderMilkGlassSVG(level, tiltCompDeg, pouring = false) {
  const cId = uid('milkClip');
  const clamped = Math.max(0, Math.min(0.86, level));
  // Interior glass vertical bounds: rim y=26, bottom y=98 (height = 72)
  // Pouring lip rim is at top-left interior corner (35, 26).
  // When tilted CCW by alpha = tiltCompDeg (>0), rotating the horizontal milk line clockwise by +alpha
  // keeps it horizontal in screen space.
  // Its natural y at the left wall (x=35) is: naturalY - 25 * tan(alpha).
  // During active sipping (pouring=true), we ensure the horizontal milk surface stays right at the
  // pouring rim (35, 26.5) as the cup tilts steeper (-34 -> -56 -> -76deg), only releasing in the
  // final drain tail (clamped < 0.06) so the last sip flows cleanly out of the lip-side rim!
  const alphaRad = (Math.max(0, Math.min(84, tiltCompDeg)) * Math.PI) / 180;
  const tanA = Math.tan(alphaRad);
  const naturalCenterY = 98 - clamped * 72;
  const naturalLeftY = naturalCenterY - 25 * tanA;

  let pivotX = 60;
  let pivotY = naturalCenterY;
  let liquidOpacity = 1;
  if (pouring && clamped > 0.001) {
    // Round 3 Item 5: Keep horizontal milk surface glued to the pouring lip (35, 26.5),
    // then over the final 16% smoothly thin the remaining milk film along the left glass wall
    // (shifting pivotX 35 -> 20) so it drains gradually over 3-4 frames with ZERO 1-frame pop!
    const thinT = clamped < 0.16 ? (1 - clamped / 0.16) : 0;
    pivotX = 35 - thinT * 15;
    pivotY = 26.5;
    if (clamped < 0.05) {
      liquidOpacity = Math.max(0, clamped / 0.05);
    }
  }

  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <clipPath id="${cId}">
        <path d="M35 26 L85 26 L79 97 C78.5 101, 41.5 101, 41 97 Z"/>
      </clipPath>
    </defs>
    <!-- Back glass wall (cool pale tint so white milk contrasts sharply!) -->
    <path d="M32 23 L88 23 L81 99 C80 105, 40 105, 39 99 Z"
          fill="#d6e7ef" fill-opacity="0.72" stroke="#7da3b5" stroke-width="3.2" stroke-linejoin="round"/>
    <!-- Inner glass shadow base -->
    <ellipse cx="60" cy="98" rx="19" ry="4.5" fill="#b4cedb" opacity="0.75"/>

    <!-- White milk liquid (clipped to glass interior; stays horizontal and thins smoothly along left wall to 0!) -->
    ${clamped > 0.001 ? `
    <g clip-path="url(#${cId})" opacity="${liquidOpacity.toFixed(2)}">
      <g transform="rotate(${tiltCompDeg.toFixed(1)} ${pivotX.toFixed(1)} ${pivotY.toFixed(1)})">
        <rect x="-80" y="${pivotY.toFixed(1)}" width="280" height="220" fill="#fffdf8"/>
        <rect x="-80" y="${(pivotY + 3).toFixed(1)}" width="280" height="220" fill="#f5f0e4" opacity="0.45"/>
        <line x1="-80" y1="${pivotY.toFixed(1)}" x2="200" y2="${pivotY.toFixed(1)}" stroke="#e0e7ec" stroke-width="2"/>
      </g>
    </g>` : ''}

    <!-- Cute tiny blue star cup decal (keeps blue identity while making empty glass 100% unmistakably clear!) -->
    <path d="M56 64 L58.2 68.5 L63.2 69.2 L59.6 72.7 L60.4 77.6 L56 75.3 L51.6 77.6 L52.4 72.7 L48.8 69.2 L53.8 68.5 Z"
          fill="#4f94d4" fill-opacity="0.52"/>
    <g stroke="#6c9ab0" stroke-width="2" stroke-linecap="round" opacity="0.55">
      <line x1="74" y1="42" x2="80" y2="42"/>
      <line x1="73" y1="58" x2="79" y2="58"/>
      <line x1="72" y1="74" x2="78" y2="74"/>
    </g>

    <!-- Front glass gloss highlight -->
    <path d="M40 31 L44 92" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
    <path d="M48 33 L50 68" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.45"/>

    <!-- Front cup rim (always stays crisp & visible) -->
    <ellipse cx="60" cy="23" rx="28" ry="6.2" fill="none" stroke="#6c95a8" stroke-width="3.2"/>
    <ellipse cx="60" cy="23" rx="26.2" ry="4.8" fill="none" stroke="#ffffff" stroke-width="1.4" opacity="0.7"/>
  </svg>`;
}

// ============================================================
// ORANGE JUICE WITH STRAW (Glass stays upright, straw meets lip, orange level drops!)
// ============================================================
function renderJuiceGlassSVG(level) {
  const cId = uid('juiceClip');
  const clamped = Math.max(0, Math.min(0.86, level));
  const liquidTopY = 100 - clamped * 60;

  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <clipPath id="${cId}">
        <path d="M37 40 L83 40 L78 99 C77.5 103, 42.5 103, 42 99 Z"/>
      </clipPath>
    </defs>
    <!-- Bent red-and-white straw: tip at top-left (34, 14) aims toward animal lip -->
    <path d="M62 96 L56 26 L34 14" fill="none" stroke="#e25243" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M56 26 L38 16" fill="none" stroke="#fff7f0" stroke-width="2.2" stroke-dasharray="4 5" stroke-linecap="round"/>

    <!-- Back glass wall -->
    <path d="M34 38 L86 38 L80 101 C79 106, 41 106, 40 101 Z"
          fill="#f4ebe0" fill-opacity="0.65" stroke="#c8ab87" stroke-width="3" stroke-linejoin="round"/>

    <!-- Orange juice liquid -->
    ${clamped > 0.02 ? `
    <g clip-path="url(#${cId})">
      <rect x="28" y="${liquidTopY.toFixed(1)}" width="64" height="72" fill="#f59528"/>
      <ellipse cx="60" cy="${liquidTopY.toFixed(1)}" rx="24" ry="4.5" fill="#ffb854"/>
    </g>` : ''}

    <!-- Front glass gloss & rim -->
    <path d="M41 44 L45 94" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" opacity="0.6"/>
    <ellipse cx="60" cy="38" rx="26" ry="5.5" fill="none" stroke="#b99870" stroke-width="3"/>
  </svg>`;
}

// ============================================================
// OTHER CRUNCH FOODS: PEAR & CARROT
// ============================================================
function renderPearSVG(stage, mirror) {
  if (stage >= 3) return '';
  const mId = uid('pearMask');
  const fId = uid('pearFlesh');
  const flipAttr = mirror ? ' transform="translate(120 0) scale(-1 1)"' : '';
  const pearPath = `M60 25 C48 25, 44 40, 38 54 C28 70, 30 98, 60 102 C90 98, 92 70, 82 54 C76 40, 72 25, 60 25 Z`;
  let maskCut = '';
  let flesh = '';
  if (stage === 1) {
    maskCut = `<circle cx="32" cy="68" r="18" fill="black"/><circle cx="36" cy="82" r="14" fill="black"/>`;
    flesh = `<g clip-path="url(#${fId})"><circle cx="36" cy="68" r="21.5" fill="#f7f4d4"/><circle cx="40" cy="82" r="17.5" fill="#f7f4d4"/></g>`;
  } else if (stage === 2) {
    maskCut = `<circle cx="40" cy="66" r="24" fill="black"/><circle cx="44" cy="84" r="21" fill="black"/>`;
    flesh = `<g clip-path="url(#${fId})"><circle cx="45" cy="66" r="28" fill="#f7f4d4"/><circle cx="49" cy="84" r="25" fill="#f7f4d4"/></g>`;
  }
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <mask id="${mId}"><rect width="120" height="120" fill="white"/><g${flipAttr}>${maskCut}</g></mask>
      <clipPath id="${fId}"><path d="${pearPath}"/></clipPath>
    </defs>
    <path d="M60 24 C60 15, 67 10, 72 13" stroke="#6b4423" stroke-width="5.2" stroke-linecap="round" fill="none"/>
    <path d="M62 20 C74 12, 86 18, 80 28 C72 30, 65 26, 62 20 Z" fill="#599e47"/>
    <g mask="url(#${mId})">
      <path d="${pearPath}" fill="#97ca50"/>
      <g${flipAttr}>${flesh}</g>
      <ellipse cx="73" cy="70" rx="6.5" ry="12" transform="rotate(12 73 70)" fill="#d8f2a8" opacity="0.55"/>
    </g>
  </svg>`;
}

function renderCarrotSVG(stage, mirror) {
  if (stage >= 3) return '';
  const mId = uid('carrotMask');
  const flipAttr = mirror ? ' transform="translate(120 0) scale(-1 1)"' : '';
  const cut = stage === 1
    ? `<rect x="0" y="64" width="54" height="56" fill="black"/>`
    : stage === 2
      ? `<rect x="0" y="48" width="68" height="72" fill="black"/>`
      : '';
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs><mask id="${mId}"><rect width="120" height="120" fill="white"/><g${flipAttr}>${cut}</g></mask></defs>
    <g${flipAttr}>
      <path d="M74 28 C82 14, 96 14, 92 28 C102 24, 106 36, 92 40 C98 48, 86 54, 78 44 Z" fill="#549e47"/>
      <g mask="url(#${mId})">
        <path d="M72 32 C84 44, 60 84, 30 100 C24 103, 18 97, 21 91 C36 60, 60 22, 72 32 Z" fill="#f07e2b"/>
        <path d="M54 50 L65 58 M44 66 L54 73" stroke="#c95b12" stroke-width="4.2" stroke-linecap="round" opacity="0.58"/>
      </g>
    </g>
  </svg>`;
}

// ============================================================
// SOFT BITE FOODS: BANANA, STRAWBERRY, CHEESE
// ============================================================
function renderBananaSVG(stage, mirror) {
  if (stage >= 3) return '';
  const mId = uid('bananaMask');
  const flipAttr = mirror ? ' transform="translate(120 0) scale(-1 1)"' : '';
  const cut = stage === 1
    ? `<circle cx="28" cy="90" r="24" fill="black"/>`
    : stage === 2
      ? `<circle cx="38" cy="84" r="34" fill="black"/><circle cx="62" cy="76" r="18" fill="black"/>`
      : '';
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs><mask id="${mId}"><rect width="120" height="120" fill="white"/><g${flipAttr}>${cut}</g></mask></defs>
    <path d="M85 21 L92 14" stroke="#855a2c" stroke-width="6.5" stroke-linecap="round"/>
    <g mask="url(#${mId})">
      <path d="M84 22 C88 46, 72 78, 30 88 C22 90, 20 98, 28 101 C68 106, 102 74, 96 28 C95 20, 86 18, 84 22 Z" fill="#f7cb38"/>
      <path d="M40 91 C66 84, 84 64, 88 38" stroke="#fff2b0" stroke-width="5.5" stroke-linecap="round" fill="none" opacity="0.72"/>
    </g>
  </svg>`;
}

function renderStrawberrySVG(stage, mirror) {
  if (stage >= 3) return '';
  const mId = uid('berryMask');
  const fId = uid('berryFlesh');
  const flipAttr = mirror ? ' transform="translate(120 0) scale(-1 1)"' : '';
  const body = `M28 46 C26 30, 94 30, 92 46 C90 74, 72 104, 60 106 C48 104, 30 74, 28 46 Z`;
  const cut = stage === 1
    ? `<circle cx="38" cy="86" r="22" fill="black"/>`
    : stage === 2
      ? `<circle cx="48" cy="84" r="30" fill="black"/><circle cx="72" cy="88" r="22" fill="black"/>`
      : '';
  const flesh = stage === 1
    ? `<g clip-path="url(#${fId})"><circle cx="41" cy="84" r="25" fill="#ffd2d6"/></g>`
    : stage === 2
      ? `<g clip-path="url(#${fId})"><circle cx="51" cy="82" r="33" fill="#ffd2d6"/></g>`
      : '';
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <mask id="${mId}"><rect width="120" height="120" fill="white"/><g${flipAttr}>${cut}</g></mask>
      <clipPath id="${fId}"><path d="${body}"/></clipPath>
    </defs>
    <path d="M36 34 C46 22, 74 22, 84 34 L60 44 Z" fill="#5aa84f"/>
    <path d="M60 16 L60 34" stroke="#478a3e" stroke-width="5.5" stroke-linecap="round"/>
    <g mask="url(#${mId})">
      <path d="${body}" fill="#e64652"/>
      <g${flipAttr}>${flesh}</g>
      <g fill="#ffe184">
        <circle cx="46" cy="54" r="3.1"/><circle cx="60" cy="52" r="3.1"/><circle cx="74" cy="54" r="3.1"/>
        <circle cx="52" cy="70" r="3.1"/><circle cx="68" cy="70" r="3.1"/>
        <circle cx="60" cy="86" r="3.1"/>
      </g>
    </g>
  </svg>`;
}

function renderCheeseSVG(stage, mirror) {
  if (stage >= 3) return '';
  const mId = uid('cheeseMask');
  const flipAttr = mirror ? ' transform="translate(120 0) scale(-1 1)"' : '';
  const cut = stage === 1
    ? `<circle cx="24" cy="76" r="22" fill="black"/>`
    : stage === 2
      ? `<circle cx="34" cy="74" r="30" fill="black"/><circle cx="56" cy="56" r="20" fill="black"/>`
      : '';
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs><mask id="${mId}"><rect width="120" height="120" fill="white"/><g${flipAttr}>${cut}</g></mask></defs>
    <g mask="url(#${mId})">
      <path d="M20 78 L98 44 L98 88 L20 94 Z" fill="#f5bd33"/>
      <path d="M20 78 L58 28 L98 44 L20 78 Z" fill="#ffd966"/>
      <circle cx="46" cy="78" r="7" fill="#d99716"/>
      <circle cx="76" cy="68" r="9" fill="#d99716"/>
      <circle cx="62" cy="50" r="5" fill="#e6ac27"/>
      <circle cx="86" cy="82" r="4.5" fill="#d99716"/>
    </g>
  </svg>`;
}

// ============================================================
// STICK FOODS: BAMBOO & CORN (Longitudinal shortening along stem)
// ============================================================
function renderBambooSVG(stage) {
  if (stage >= 3) return '';
  const topY = stage === 0 ? 18 : stage === 1 ? 44 : 70;
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <rect x="49" y="${topY}" width="22" height="${104 - topY}" rx="7" fill="#65ab51"/>
    ${stage === 0 ? `<rect x="46" y="42" width="28" height="7" rx="3.5" fill="#9cd17b"/>
      <path d="M71 42 C88 28, 102 32, 98 44 C90 50, 78 48, 71 42 Z" fill="#4d913c"/>` : ''}
    ${stage <= 1 ? `<rect x="46" y="72" width="28" height="7" rx="3.5" fill="#9cd17b"/>
      <path d="M49 62 C30 50, 18 56, 24 68 C32 72, 42 70, 49 62 Z" fill="#4d913c"/>` : ''}
    ${stage > 0 ? `<ellipse cx="60" cy="${topY + 2}" rx="10" ry="3.5" fill="#cde8b1"/>` : ''}
  </svg>`;
}

function renderCornSVG(stage) {
  if (stage >= 3) return '';
  const mId = uid('cornMask');
  const cut = stage === 1 ? `<rect x="0" y="0" width="120" height="44" fill="black"/>`
    : stage === 2 ? `<rect x="0" y="0" width="120" height="66" fill="black"/>` : '';
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <defs><mask id="${mId}"><rect width="120" height="120" fill="white"/>${cut}</mask></defs>
    <g mask="url(#${mId})">
      <ellipse cx="60" cy="54" rx="22" ry="38" fill="#f7c831"/>
      <g fill="#e39d14" opacity="0.55">
        <circle cx="52" cy="34" r="4"/><circle cx="66" cy="34" r="4"/>
        <circle cx="48" cy="48" r="4"/><circle cx="60" cy="48" r="4"/><circle cx="72" cy="48" r="4"/>
        <circle cx="48" cy="62" r="4"/><circle cx="60" cy="62" r="4"/><circle cx="72" cy="62" r="4"/>
      </g>
    </g>
    <path d="M34 56 C26 80, 40 100, 60 106 C50 86, 46 70, 34 56 Z" fill="#63ab4f"/>
    <path d="M86 56 C94 80, 80 100, 60 106 C70 86, 74 70, 86 56 Z" fill="#4f9440"/>
  </svg>`;
}

// ============================================================
// PIECE-BY-PIECE FOODS: BLUEBERRY (3 -> 2 -> 1) & BROCCOLI FLORETS
// ============================================================
function renderBlueberrySVG(stage) {
  if (stage >= 3) return '';
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    ${stage === 0 ? `<circle cx="43" cy="68" r="22" fill="#447ec2"/>
      <ellipse cx="36" cy="62" rx="4.5" ry="8" transform="rotate(-18 36 62)" fill="#9ac4f5" opacity="0.55"/>` : ''}
    ${stage <= 1 ? `<circle cx="75" cy="70" r="22" fill="#3568a8"/>
      <ellipse cx="69" cy="64" rx="4.5" ry="7.5" transform="rotate(-15 69 64)" fill="#8ab8ee" opacity="0.5"/>` : ''}
    <circle cx="58" cy="48" r="23" fill="#4f8ed6"/>
    <path d="M52 29 L58 35 L64 29" stroke="#284c7d" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <ellipse cx="49" cy="44" rx="4.8" ry="8.5" transform="rotate(-20 49 44)" fill="#a5ccf8" opacity="0.6"/>
  </svg>`;
}

function renderBroccoliSVG(stage) {
  if (stage >= 3) return '';
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
    <path d="M48 64 L54 102 L68 102 L72 64 Z" fill="#82bd66"/>
    ${stage === 0 ? `<circle cx="40" cy="52" r="20" fill="#428743"/>` : ''}
    ${stage <= 1 ? `<circle cx="80" cy="52" r="20" fill="#3c7d3d"/>` : ''}
    <circle cx="60" cy="42" r="22" fill="#4f9c4e"/>
    <circle cx="58" cy="58" r="17" fill="#58a855"/>
    <circle cx="52" cy="37" r="5" fill="#8ad17e" opacity="0.6"/>
  </svg>`;
}
