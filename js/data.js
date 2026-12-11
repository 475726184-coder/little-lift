export const MIN_FLOOR = -10;
export const MAX_FLOOR = 100;
export const TOTAL_FLOORS = 110;

export const ALL_FLOORS = [
  ...Array.from({ length: 10 }, (_, i) => -(10 - i)), // -10..-1 (B10..B1)
  ...Array.from({ length: 100 }, (_, i) => i + 1),   // 1..100
];

export function isValidFloor(floor) {
  return Number.isInteger(floor) && floor !== 0 && floor >= MIN_FLOOR && floor <= MAX_FLOOR;
}

export function formatFloor(floor) {
  if (floor < 0) return `B${Math.abs(floor)}`;
  return String(floor);
}

export function formatFloorZh(floor) {
  if (floor < 0) return `地下 ${formatFloor(floor)} 层`;
  return `${floor} 楼`;
}

export function floorAudioKey(floor) {
  if (floor < 0) return `numbers/b${Math.abs(floor)}`;
  return `numbers/${floor}`;
}

// Continuous index skipping floor 0: ... -2 -> -2, -1 -> -1, 1 -> 0, 2 -> 1 ...
export function floorToIndex(floor) {
  return floor > 0 ? floor - 1 : floor;
}

export function indexToFloor(idx) {
  const rounded = Math.round(idx);
  const clamped = Math.max(-10, Math.min(99, rounded));
  return clamped >= 0 ? clamped + 1 : clamped;
}

// Decade index: -1 for B1..B10, 0..9 for 1..10 through 91..100
export function floorToDecade(floor) {
  return floor < 0 ? -1 : Math.floor((floor - 1) / 10);
}

export function getDecadeFloors(decade) {
  if (decade < 0) {
    return Array.from({ length: 10 }, (_, i) => -(i + 1)); // B1..B10 (-1..-10)
  }
  const start = decade * 10 + 1;
  return Array.from({ length: 10 }, (_, i) => start + i);
}

export function getDecadeLabel(decade) {
  if (decade < 0) return 'B1–B10';
  const start = decade * 10 + 1;
  return `${start}–${start + 9}`;
}

export const CHARACTERS = [
  { id: 'bear', nameEn: 'Bear', nameZh: '小熊', greetingAudio: 'words/bear', sfx: 'drum', lineEn: 'Hello, Bear!' },
  { id: 'rabbit', nameEn: 'Rabbit', nameZh: '小兔', greetingAudio: 'words/rabbit', sfx: 'hop', lineEn: 'Hello, Bunny!' },
  { id: 'frog', nameEn: 'Frog', nameZh: '青蛙', greetingAudio: 'words/frog', sfx: 'ribbit', lineEn: 'Hello, Frog!' },
  { id: 'fox', nameEn: 'Fox', nameZh: '小狐狸', greetingAudio: 'words/fox', sfx: 'sparkle', lineEn: 'Hello, Fox!' },
  { id: 'panda', nameEn: 'Panda', nameZh: '熊猫', greetingAudio: 'words/panda', sfx: 'chomp', lineEn: 'Hello, Panda!' },
  { id: 'duck', nameEn: 'Duck', nameZh: '小鸭', greetingAudio: 'words/duck', sfx: 'quack', lineEn: 'Hello, Duck!' },
];

export const BASEMENT_THEME = {
  range: [-10, -1],
  id: 'theme-basement',
  titleEn: 'Cozy Basement Den',
  titleZh: '温馨地下小屋',
  bg: 'assets/rooms/themes/theme-basement.jpg',
  accent: '#c57b42',
};

export const DECADE_THEMES = [
  { range: [1, 10], id: 'theme-1', titleEn: 'Forest Cabin', titleZh: '森林木屋', bg: 'assets/rooms/themes/theme-1.jpg', accent: '#c96f4b' },
  { range: [11, 20], id: 'theme-2', titleEn: 'Bamboo Sunroom', titleZh: '竹影暖居', bg: 'assets/rooms/themes/theme-2.jpg', accent: '#629457' },
  { range: [21, 30], id: 'theme-3', titleEn: 'Sunny Meadow', titleZh: '阳光草坪', bg: 'assets/rooms/themes/theme-3.jpg', accent: '#75a446' },
  { range: [31, 40], id: 'theme-4', titleEn: 'Pinecone Loft', titleZh: '松果树屋', bg: 'assets/rooms/themes/theme-4.jpg', accent: '#b8763e' },
  { range: [41, 50], id: 'theme-5', titleEn: 'Apple Orchard', titleZh: '苹果果园', bg: 'assets/rooms/themes/theme-5.jpg', accent: '#d15a4f' },
  { range: [51, 60], id: 'theme-6', titleEn: 'Bubble Bath', titleZh: '泡泡浴室', bg: 'assets/rooms/themes/theme-6.jpg', accent: '#4f9ec4' },
  { range: [61, 70], id: 'theme-7', titleEn: 'Cloud Playroom', titleZh: '云朵游乐房', bg: 'assets/rooms/themes/theme-7.jpg', accent: '#e3983b' },
  { range: [71, 80], id: 'theme-8', titleEn: 'Seaside Cottage', titleZh: '海边小屋', bg: 'assets/rooms/themes/theme-8.jpg', accent: '#3d8ea6' },
  { range: [81, 90], id: 'theme-9', titleEn: 'Starlight Attic', titleZh: '星空阁楼', bg: 'assets/rooms/themes/theme-9.jpg', accent: '#5a63a8' },
  { range: [91, 100], id: 'theme-10', titleEn: 'Rooftop Garden', titleZh: '屋顶花园', bg: 'assets/rooms/themes/theme-10.jpg', accent: '#d97e48' },
];

export const FEATURED_ROOMS = {
  [-1]: {
    floor: -1,
    id: 'garage',
    isBasement: true,
    nameEn: 'Bear Garage',
    nameZh: '小熊车库',
    image: 'assets/rooms/featured/garage.jpg',
    video: 'assets/videos/garage.mp4',
    mode: 'garage-cars',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/garage-invite',
    actionAudio: 'words/honk',
    praiseAudio: 'mom/garage-praise',
    promptEn: 'Tap the cars and count to 10!',
    praiseEn: 'Beep beep! 10 cool cars!',
    hotspots: [
      { id: 'car-1', x: 46, y: 71, w: 14, h: 17, label: '🚗', kind: 'car', wordAudio: 'words/car' },
      { id: 'car-2', x: 63, y: 50, w: 15, h: 19, label: '🚒', kind: 'car', wordAudio: 'words/firetruck' },
      { id: 'car-3', x: 75, y: 72, w: 15, h: 18, label: '🚌', kind: 'car', wordAudio: 'words/bus' },
      { id: 'car-4', x: 8, y: 70, w: 14, h: 17, label: '🚕', kind: 'car', wordAudio: 'words/car' },
      { id: 'car-5', x: 52, y: 42, w: 13, h: 16, label: '🚙', kind: 'car', wordAudio: 'words/car' },
    ],
    wave2Hotspots: [
      { id: 'car-6', x: 10, y: 68, w: 14, h: 17, label: '🚒', kind: 'car', wordAudio: 'words/firetruck' },
      { id: 'car-7', x: 44, y: 72, w: 14, h: 17, label: '🚙', kind: 'car', wordAudio: 'words/car' },
      { id: 'car-8', x: 62, y: 52, w: 15, h: 19, label: '🚌', kind: 'car', wordAudio: 'words/bus' },
      { id: 'car-9', x: 77, y: 71, w: 15, h: 18, label: '🚗', kind: 'car', wordAudio: 'words/car' },
      { id: 'car-10', x: 53, y: 41, w: 13, h: 16, label: '🚕', kind: 'car', wordAudio: 'words/car' },
    ],
    easterEggs: [
      { id: 'egg-garage-lantern', x: 15, y: 7, w: 14, h: 21, emoji: '🏮', wordEn: 'Lantern', wordZh: '灯笼', audio: 'words/lantern', sfx: 'bell' },
      { id: 'egg-garage-horse', x: 17, y: 40, w: 11, h: 15, emoji: '🐴', wordEn: 'Horse', wordZh: '木马', audio: 'words/horse', sfx: 'hop' },
      { id: 'egg-garage-window', x: 71, y: 15, w: 16, h: 24, emoji: '🪟', wordEn: 'Window', wordZh: '窗户', audio: 'words/window', sfx: 'sparkle' },
    ],
  },
  [-2]: {
    floor: -2,
    id: 'cave',
    isBasement: true,
    nameEn: 'Gem Cave',
    nameZh: '宝石洞',
    image: 'assets/rooms/featured/cave.jpg',
    video: 'assets/videos/cave.mp4',
    mode: 'dig-gems',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/cave-invite',
    actionAudio: 'words/dig',
    praiseAudio: 'mom/cave-praise',
    promptEn: 'Dig and count 10 sparkling gems!',
    praiseEn: 'Wow! 10 shiny gems!',
    hotspots: [
      { id: 'gem-1', x: 21, y: 12, w: 12, h: 16, label: '💎', kind: 'gem' },
      { id: 'gem-2', x: 61, y: 11, w: 14, h: 17, label: '💎', kind: 'gem' },
      { id: 'gem-3', x: 55, y: 32, w: 13, h: 18, label: '💎', kind: 'gem' },
      { id: 'gem-4', x: 67, y: 45, w: 16, h: 16, label: '💎', kind: 'gem' },
      { id: 'gem-5', x: 82, y: 70, w: 15, h: 21, label: '💎', kind: 'gem' },
    ],
    wave2Hotspots: [
      { id: 'gem-6', x: 23, y: 14, w: 12, h: 16, label: '💎', kind: 'gem' },
      { id: 'gem-7', x: 52, y: 16, w: 13, h: 16, label: '💎', kind: 'gem' },
      { id: 'gem-8', x: 65, y: 14, w: 13, h: 16, label: '💎', kind: 'gem' },
      { id: 'gem-9', x: 57, y: 34, w: 13, h: 17, label: '💎', kind: 'gem' },
      { id: 'gem-10', x: 80, y: 68, w: 15, h: 21, label: '💎', kind: 'gem' },
    ],
    easterEggs: [
      { id: 'egg-cave-lantern', x: 11, y: 18, w: 11, h: 28, emoji: '🏮', wordEn: 'Lantern', wordZh: '提灯', audio: 'words/lantern', sfx: 'bell' },
      { id: 'egg-cave-flower', x: 4, y: 55, w: 14, h: 23, emoji: '🌼', wordEn: 'Flower', wordZh: '小花', audio: 'words/flower', sfx: 'sparkle' },
      { id: 'egg-cave-gem', x: 66, y: 61, w: 15, h: 14, emoji: '💎', wordEn: 'Gem', wordZh: '宝石车', audio: 'words/gem', sfx: 'dig' },
    ],
  },
  [-3]: {
    floor: -3,
    id: 'aquarium',
    isBasement: true,
    nameEn: 'Sea Aquarium',
    nameZh: '水族馆',
    image: 'assets/rooms/featured/aquarium.jpg',
    video: 'assets/videos/aquarium.mp4',
    mode: 'sea-creatures',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/aquarium-invite',
    actionAudio: 'words/swim',
    praiseAudio: 'mom/aquarium-praise',
    promptEn: 'Tap the sea friends and count to 10!',
    praiseEn: 'Splish splash! 10 sea friends!',
    hotspots: [
      { id: 'sea-1', x: 41, y: 24, w: 13, h: 20, label: '🪼', kind: 'sea', wordAudio: 'words/jellyfish' },
      { id: 'sea-2', x: 65, y: 27, w: 18, h: 17, label: '🐢', kind: 'sea', wordAudio: 'words/turtle' },
      { id: 'sea-3', x: 50, y: 42, w: 11, h: 12, label: '🐠', kind: 'sea', wordAudio: 'words/fish' },
      { id: 'sea-4', x: 71, y: 45, w: 11, h: 12, label: '🐡', kind: 'sea', wordAudio: 'words/fish' },
      { id: 'sea-5', x: 73, y: 56, w: 12, h: 12, label: '🐟', kind: 'sea', wordAudio: 'words/fish' },
    ],
    wave2Hotspots: [
      { id: 'sea-6', x: 35, y: 28, w: 12, h: 16, label: '🐠', kind: 'sea', wordAudio: 'words/fish' },
      { id: 'sea-7', x: 49, y: 26, w: 13, h: 18, label: '🪼', kind: 'sea', wordAudio: 'words/jellyfish' },
      { id: 'sea-8', x: 66, y: 29, w: 16, h: 16, label: '🐢', kind: 'sea', wordAudio: 'words/turtle' },
      { id: 'sea-9', x: 57, y: 50, w: 12, h: 13, label: '🐟', kind: 'sea', wordAudio: 'words/fish' },
      { id: 'sea-10', x: 78, y: 46, w: 12, h: 14, label: '🐠', kind: 'sea', wordAudio: 'words/fish' },
    ],
    easterEggs: [
      { id: 'egg-aqua-lantern', x: 5, y: 15, w: 11, h: 25, emoji: '🏮', wordEn: 'Lantern', wordZh: '提灯', audio: 'words/lantern', sfx: 'bell' },
      { id: 'egg-aqua-flower', x: 4, y: 44, w: 12, h: 23, emoji: '🌼', wordEn: 'Flower', wordZh: '小花', audio: 'words/flower', sfx: 'sparkle' },
      { id: 'egg-aqua-water', x: 54, y: 15, w: 13, h: 13, emoji: '💧', wordEn: 'Water', wordZh: '海水', audio: 'words/water', sfx: 'splash' },
    ],
  },
  3: {
    floor: 3,
    id: 'bear',
    nameEn: 'Bear Drum',
    nameZh: '小熊敲鼓',
    image: 'assets/rooms/featured/bear.jpg',
    video: 'assets/videos/bear.mp4',
    mode: 'drum',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/bear-invite',
    actionAudio: 'words/tap.wav',
    praiseAudio: 'mom/ten-praise',
    promptEn: 'Tap the drum and count to 10!',
    praiseEn: 'Yay! One to ten! Great drumming!',
    hotspots: [
      { id: 'drum-1', x: 52, y: 53, w: 13, h: 17, label: '🥁', kind: 'drum' },
      { id: 'drum-2', x: 67, y: 53, w: 13, h: 17, label: '🥁', kind: 'drum' },
      { id: 'drum-3', x: 60, y: 71, w: 13, h: 17, label: '🥁', kind: 'drum' },
      { id: 'drum-4', x: 48, y: 31, w: 12, h: 16, label: '🥁', kind: 'drum' },
      { id: 'drum-5', x: 78, y: 69, w: 13, h: 17, label: '🥁', kind: 'drum' },
    ],
    wave2Hotspots: [
      { id: 'drum-6', x: 54, y: 51, w: 13, h: 17, label: '🥁', kind: 'drum' },
      { id: 'drum-7', x: 69, y: 54, w: 13, h: 17, label: '🥁', kind: 'drum' },
      { id: 'drum-8', x: 58, y: 70, w: 13, h: 17, label: '🥁', kind: 'drum' },
      { id: 'drum-9', x: 46, y: 33, w: 12, h: 16, label: '🥁', kind: 'drum' },
      { id: 'drum-10', x: 75, y: 71, w: 13, h: 17, label: '🥁', kind: 'drum' },
    ],
    easterEggs: [
      { id: 'egg-bear-horse', x: 7, y: 15, w: 13, h: 18, emoji: '🐴', wordEn: 'Horse', wordZh: '木马', audio: 'words/horse', sfx: 'hop' },
      { id: 'egg-bear-window', x: 68, y: 2, w: 22, h: 30, emoji: '🪟', wordEn: 'Window', wordZh: '窗户', audio: 'words/window', sfx: 'sparkle' },
      { id: 'egg-bear-flower', x: 80, y: 28, w: 13, h: 22, emoji: '🌼', wordEn: 'Flower', wordZh: '花朵', audio: 'words/flower', sfx: 'sparkle' },
    ],
  },
  8: {
    floor: 8,
    id: 'panda',
    nameEn: 'Panda Bamboo',
    nameZh: '熊猫竹屋',
    image: 'assets/rooms/featured/panda.jpg',
    video: 'assets/videos/panda.mp4',
    mode: 'count-items',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/panda-invite',
    actionAudio: 'words/nibble',
    praiseAudio: 'mom/panda-praise',
    promptEn: 'Feed the panda 10 bamboos!',
    praiseEn: 'Yummy! 10 bamboos! Great job!',
    hotspots: [
      { id: 'bamboo-1', x: 4, y: 58, w: 13, h: 20, label: '🎍', kind: 'bamboo' },
      { id: 'bamboo-2', x: 42, y: 46, w: 17, h: 24, label: '🎍', kind: 'bamboo' },
      { id: 'bamboo-3', x: 3, y: 31, w: 12, h: 21, label: '🎍', kind: 'bamboo' },
      { id: 'bamboo-4', x: 26, y: 56, w: 13, h: 18, label: '🎍', kind: 'bamboo' },
      { id: 'bamboo-5', x: 62, y: 60, w: 13, h: 18, label: '🎍', kind: 'bamboo' },
    ],
    wave2Hotspots: [
      { id: 'bamboo-6', x: 6, y: 59, w: 13, h: 20, label: '🎍', kind: 'bamboo' },
      { id: 'bamboo-7', x: 43, y: 45, w: 17, h: 24, label: '🎍', kind: 'bamboo' },
      { id: 'bamboo-8', x: 5, y: 33, w: 12, h: 20, label: '🎍', kind: 'bamboo' },
      { id: 'bamboo-9', x: 30, y: 68, w: 13, h: 18, label: '🎍', kind: 'bamboo' },
      { id: 'bamboo-10', x: 60, y: 52, w: 13, h: 18, label: '🎍', kind: 'bamboo' },
    ],
    easterEggs: [
      { id: 'egg-panda-lantern', x: 16, y: 2, w: 17, h: 22, emoji: '🏮', wordEn: 'Lantern', wordZh: '灯笼', audio: 'words/lantern', sfx: 'bell' },
      { id: 'egg-panda-teapot', x: 76, y: 45, w: 13, h: 18, emoji: '🫖', wordEn: 'Teapot', wordZh: '茶壶', audio: 'words/teapot', sfx: 'splash' },
      { id: 'egg-panda-window', x: 67, y: 4, w: 29, h: 36, emoji: '🪟', wordEn: 'Window', wordZh: '窗户', audio: 'words/window', sfx: 'sparkle' },
    ],
  },
  12: {
    floor: 12,
    id: 'cat',
    nameEn: 'Kitty Ball',
    nameZh: '小猫滚球',
    image: 'assets/rooms/featured/cat.jpg',
    video: 'assets/videos/cat.mp4',
    mode: 'ball-roll',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/cat-invite',
    actionAudio: 'words/roll',
    praiseAudio: 'mom/cat-praise',
    promptEn: 'Roll 10 yarn balls!',
    praiseEn: 'Woohoo! 10 great rolls!',
    hotspots: [
      { id: 'ball-1', x: 53, y: 61, w: 13, h: 17, label: '🧶', kind: 'ball' },
      { id: 'ball-2', x: 69, y: 64, w: 13, h: 17, label: '🧶', kind: 'ball' },
      { id: 'ball-3', x: 81, y: 74, w: 13, h: 17, label: '🧶', kind: 'ball' },
      { id: 'ball-4', x: 46, y: 79, w: 13, h: 17, label: '🧶', kind: 'ball' },
      { id: 'ball-5', x: 14, y: 75, w: 13, h: 17, label: '🧶', kind: 'ball' },
    ],
    wave2Hotspots: [
      { id: 'ball-6', x: 55, y: 59, w: 13, h: 17, label: '🧶', kind: 'ball' },
      { id: 'ball-7', x: 71, y: 62, w: 13, h: 17, label: '🧶', kind: 'ball' },
      { id: 'ball-8', x: 64, y: 79, w: 13, h: 17, label: '🧶', kind: 'ball' },
      { id: 'ball-9', x: 24, y: 78, w: 13, h: 17, label: '🧶', kind: 'ball' },
      { id: 'ball-10', x: 80, y: 75, w: 13, h: 17, label: '🧶', kind: 'ball' },
    ],
    easterEggs: [
      { id: 'egg-cat-lantern', x: 19, y: 2, w: 15, h: 20, emoji: '🏮', wordEn: 'Lantern', wordZh: '灯笼', audio: 'words/lantern', sfx: 'bell' },
      { id: 'egg-cat-horse', x: 13, y: 17, w: 9, h: 13, emoji: '🐴', wordEn: 'Horse', wordZh: '木马', audio: 'words/horse', sfx: 'hop' },
      { id: 'egg-cat-teapot', x: 82, y: 39, w: 11, h: 16, emoji: '🫖', wordEn: 'Teapot', wordZh: '茶壶', audio: 'words/teapot', sfx: 'splash' },
    ],
  },
  16: {
    floor: 16,
    id: 'elephant',
    nameEn: 'Elephant Bubbles',
    nameZh: '小象泡泡',
    image: 'assets/rooms/featured/elephant.jpg',
    video: 'assets/videos/elephant.mp4',
    mode: 'blow-bubbles',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/elephant-invite',
    actionAudio: 'words/blow',
    praiseAudio: 'mom/elephant-praise',
    promptEn: 'Pop 10 elephant bubbles!',
    praiseEn: 'Awesome! 10 big bubbles!',
    hotspots: [
      { id: 'eb-1', x: 57, y: 12, w: 12, h: 17, label: '🫧', kind: 'bubble' },
      { id: 'eb-2', x: 72, y: 10, w: 13, h: 18, label: '🫧', kind: 'bubble' },
      { id: 'eb-3', x: 82, y: 25, w: 12, h: 17, label: '🫧', kind: 'bubble' },
      { id: 'eb-4', x: 65, y: 31, w: 12, h: 17, label: '🫧', kind: 'bubble' },
      { id: 'eb-5', x: 54, y: 48, w: 12, h: 17, label: '🫧', kind: 'bubble' },
    ],
    wave2Hotspots: [
      { id: 'eb-6', x: 59, y: 10, w: 12, h: 17, label: '🫧', kind: 'bubble' },
      { id: 'eb-7', x: 75, y: 14, w: 13, h: 18, label: '🫧', kind: 'bubble' },
      { id: 'eb-8', x: 69, y: 33, w: 12, h: 17, label: '🫧', kind: 'bubble' },
      { id: 'eb-9', x: 83, y: 34, w: 12, h: 17, label: '🫧', kind: 'bubble' },
      { id: 'eb-10', x: 56, y: 50, w: 12, h: 17, label: '🫧', kind: 'bubble' },
    ],
    easterEggs: [
      { id: 'egg-ele-flower', x: 1, y: 28, w: 11, h: 25, emoji: '💐', wordEn: 'Flower', wordZh: '花朵', audio: 'words/flower', sfx: 'sparkle' },
      { id: 'egg-ele-horse', x: 11, y: 40, w: 9, h: 14, emoji: '🐴', wordEn: 'Horse', wordZh: '木马', audio: 'words/horse', sfx: 'hop' },
      { id: 'egg-ele-towel', x: 1, y: 61, w: 14, h: 27, emoji: '🧺', wordEn: 'Towel', wordZh: '毛巾', audio: 'words/towel', sfx: 'pop' },
    ],
  },
  24: {
    floor: 24,
    id: 'dog',
    nameEn: 'Puppy Catch',
    nameZh: '小狗接球',
    image: 'assets/rooms/featured/dog.jpg',
    video: 'assets/videos/dog.mp4',
    mode: 'ball-catch',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/dog-invite',
    actionAudio: 'words/catch',
    praiseAudio: 'mom/dog-praise',
    promptEn: 'Throw 10 balls to puppy!',
    praiseEn: 'Good catch, puppy! 10 throws!',
    hotspots: [
      { id: 'db-1', x: 19, y: 65, w: 13, h: 17, label: '⚽', kind: 'ball' },
      { id: 'db-2', x: 6, y: 74, w: 13, h: 17, label: '🏀', kind: 'ball' },
      { id: 'db-3', x: 34, y: 75, w: 13, h: 17, label: '🎾', kind: 'ball' },
      { id: 'db-4', x: 75, y: 70, w: 13, h: 17, label: '⚽', kind: 'ball' },
      { id: 'db-5', x: 30, y: 45, w: 13, h: 17, label: '⚾', kind: 'ball' },
    ],
    wave2Hotspots: [
      { id: 'db-6', x: 18, y: 64, w: 13, h: 17, label: '🎾', kind: 'ball' },
      { id: 'db-7', x: 8, y: 76, w: 13, h: 17, label: '⚽', kind: 'ball' },
      { id: 'db-8', x: 33, y: 74, w: 13, h: 17, label: '🏀', kind: 'ball' },
      { id: 'db-9', x: 76, y: 68, w: 13, h: 17, label: '⚾', kind: 'ball' },
      { id: 'db-10', x: 72, y: 44, w: 13, h: 17, label: '⚽', kind: 'ball' },
    ],
    easterEggs: [
      { id: 'egg-dog-sun', x: 70, y: 4, w: 12, h: 15, emoji: '☀️', wordEn: 'Sun', wordZh: '太阳', audio: 'words/sun', sfx: 'star' },
      { id: 'egg-dog-window', x: 4, y: 12, w: 13, h: 18, emoji: '🪟', wordEn: 'Window', wordZh: '窗户', audio: 'words/window', sfx: 'sparkle' },
      { id: 'egg-dog-flower', x: 16, y: 30, w: 10, h: 20, emoji: '🌼', wordEn: 'Flower', wordZh: '小花', audio: 'words/flower', sfx: 'sparkle' },
    ],
  },
  32: {
    floor: 32,
    id: 'squirrel',
    nameEn: 'Squirrel Bell',
    nameZh: '松鼠摇铃',
    image: 'assets/rooms/featured/squirrel.jpg',
    video: 'assets/videos/squirrel.mp4',
    mode: 'bell-ring',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/squirrel-invite',
    actionAudio: 'words/ring',
    praiseAudio: 'mom/ten-praise',
    promptEn: 'Ring 10 golden bells!',
    praiseEn: 'Ding-dong! 10 golden rings!',
    hotspots: [
      { id: 'bell-1', x: 64, y: 36, w: 13, h: 18, label: '🔔', kind: 'bell' },
      { id: 'bell-2', x: 79, y: 40, w: 13, h: 18, label: '🔔', kind: 'bell' },
      { id: 'bell-3', x: 56, y: 16, w: 13, h: 18, label: '🔔', kind: 'bell' },
      { id: 'bell-4', x: 72, y: 60, w: 13, h: 18, label: '🔔', kind: 'bell' },
      { id: 'bell-5', x: 21, y: 46, w: 13, h: 18, label: '🔔', kind: 'bell' },
    ],
    wave2Hotspots: [
      { id: 'bell-6', x: 65, y: 35, w: 13, h: 18, label: '🔔', kind: 'bell' },
      { id: 'bell-7', x: 81, y: 42, w: 13, h: 18, label: '🔔', kind: 'bell' },
      { id: 'bell-8', x: 55, y: 14, w: 13, h: 18, label: '🔔', kind: 'bell' },
      { id: 'bell-9', x: 74, y: 63, w: 13, h: 18, label: '🔔', kind: 'bell' },
      { id: 'bell-10', x: 22, y: 42, w: 13, h: 18, label: '🔔', kind: 'bell' },
    ],
    easterEggs: [
      { id: 'egg-sq-lantern', x: 18, y: 2, w: 16, h: 20, emoji: '🏮', wordEn: 'Lantern', wordZh: '灯笼', audio: 'words/lantern', sfx: 'bell' },
      { id: 'egg-sq-drum', x: 2, y: 65, w: 17, h: 24, emoji: '🥁', wordEn: 'Drum', wordZh: '小鼓', audio: 'words/drum', sfx: 'drum' },
      { id: 'egg-sq-window', x: 72, y: 2, w: 24, h: 32, emoji: '🪟', wordEn: 'Window', wordZh: '窗户', audio: 'words/window', sfx: 'sparkle' },
    ],
  },
  50: {
    floor: 50,
    id: 'bird',
    nameEn: 'Bird Song',
    nameZh: '小鸟唱歌',
    image: 'assets/rooms/featured/bird.jpg',
    video: 'assets/videos/bird.mp4',
    mode: 'bird-notes',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/bird-invite',
    actionAudio: 'words/sing',
    praiseAudio: 'mom/bird-praise',
    promptEn: 'Tap 10 music notes to sing!',
    praiseEn: 'What a lovely song! 10 notes!',
    hotspots: [
      { id: 'note-1', x: 58, y: 16, w: 11, h: 16, label: '🎵', kind: 'note' },
      { id: 'note-2', x: 74, y: 26, w: 11, h: 16, label: '🎶', kind: 'note' },
      { id: 'note-3', x: 62, y: 39, w: 11, h: 16, label: '🎵', kind: 'note' },
      { id: 'note-4', x: 84, y: 38, w: 11, h: 16, label: '🎶', kind: 'note' },
      { id: 'note-5', x: 29, y: 23, w: 11, h: 16, label: '🎵', kind: 'note' },
    ],
    wave2Hotspots: [
      { id: 'note-6', x: 56, y: 19, w: 11, h: 16, label: '🎶', kind: 'note' },
      { id: 'note-7', x: 70, y: 24, w: 11, h: 16, label: '🎵', kind: 'note' },
      { id: 'note-8', x: 82, y: 28, w: 11, h: 16, label: '🎶', kind: 'note' },
      { id: 'note-9', x: 66, y: 42, w: 11, h: 16, label: '🎵', kind: 'note' },
      { id: 'note-10', x: 26, y: 30, w: 11, h: 16, label: '🎶', kind: 'note' },
    ],
    easterEggs: [
      { id: 'egg-bird-apple', x: 16, y: 2, w: 13, h: 18, emoji: '🍎', wordEn: 'Apple', wordZh: '苹果', audio: 'words/apple', sfx: 'chomp' },
      { id: 'egg-bird-sun', x: 70, y: 3, w: 12, h: 16, emoji: '☀️', wordEn: 'Sun', wordZh: '太阳', audio: 'words/sun', sfx: 'star' },
      { id: 'egg-bird-flower', x: 11, y: 67, w: 14, h: 20, emoji: '🌸', wordEn: 'Flower', wordZh: '苹果花', audio: 'words/flower', sfx: 'sparkle' },
    ],
  },
  66: {
    floor: 66,
    id: 'duck',
    nameEn: 'Duck Bath',
    nameZh: '小鸭浴室',
    image: 'assets/rooms/featured/duck.jpg',
    video: 'assets/videos/duck.mp4',
    mode: 'pop-bubbles',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/duck-invite',
    actionAudio: 'words/splash',
    praiseAudio: 'mom/duck-pop',
    promptEn: 'Pop 10 bubbles!',
    praiseEn: 'Pop! 10 bubbles! Yay!',
    hotspots: [
      { id: 'b-1', x: 24, y: 22, w: 12, h: 16, label: '🫧', kind: 'bubble' },
      { id: 'b-2', x: 35, y: 11, w: 12, h: 16, label: '🫧', kind: 'bubble' },
      { id: 'b-3', x: 58, y: 10, w: 13, h: 17, label: '🫧', kind: 'bubble' },
      { id: 'b-4', x: 58, y: 30, w: 12, h: 16, label: '🫧', kind: 'bubble' },
      { id: 'b-5', x: 21, y: 42, w: 12, h: 16, label: '🫧', kind: 'bubble' },
    ],
    wave2Hotspots: [
      { id: 'b-6', x: 26, y: 16, w: 12, h: 16, label: '🫧', kind: 'bubble' },
      { id: 'b-7', x: 45, y: 8, w: 12, h: 16, label: '🫧', kind: 'bubble' },
      { id: 'b-8', x: 61, y: 13, w: 13, h: 17, label: '🫧', kind: 'bubble' },
      { id: 'b-9', x: 28, y: 39, w: 12, h: 16, label: '🫧', kind: 'bubble' },
      { id: 'b-10', x: 60, y: 36, w: 12, h: 16, label: '🫧', kind: 'bubble' },
    ],
    easterEggs: [
      { id: 'egg-duck-towel', x: 88, y: 4, w: 11, h: 43, emoji: '🧖', wordEn: 'Towel', wordZh: '毛巾', audio: 'words/towel', sfx: 'pop' },
      { id: 'egg-duck-water', x: 70, y: 18, w: 16, h: 24, emoji: '💧', wordEn: 'Water', wordZh: '水流', audio: 'words/water', sfx: 'splash' },
      { id: 'egg-duck-horse', x: 12, y: 23, w: 10, h: 16, emoji: '🐴', wordEn: 'Horse', wordZh: '木马', audio: 'words/horse', sfx: 'hop' },
    ],
  },
  88: {
    floor: 88,
    id: 'fox',
    nameEn: 'Fox Stars',
    nameZh: '狐狸看星',
    image: 'assets/rooms/featured/fox.jpg',
    video: 'assets/videos/fox.mp4',
    mode: 'star-count',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/fox-invite',
    actionAudio: 'words/look',
    praiseAudio: 'mom/ten-praise',
    promptEn: 'Tap and count 10 stars!',
    praiseEn: 'Twinkle, twinkle! 10 bright stars!',
    hotspots: [
      { id: 'star-1', x: 67, y: 14, w: 10, h: 14, label: '⭐', kind: 'star' },
      { id: 'star-2', x: 77, y: 8, w: 10, h: 14, label: '⭐', kind: 'star' },
      { id: 'star-3', x: 86, y: 11, w: 11, h: 15, label: '🌟', kind: 'star' },
      { id: 'star-4', x: 73, y: 21, w: 10, h: 13, label: '⭐', kind: 'star' },
      { id: 'star-5', x: 84, y: 22, w: 10, h: 13, label: '⭐', kind: 'star' },
    ],
    wave2Hotspots: [
      { id: 'star-6', x: 65, y: 12, w: 10, h: 14, label: '🌟', kind: 'star' },
      { id: 'star-7', x: 75, y: 7, w: 10, h: 14, label: '⭐', kind: 'star' },
      { id: 'star-8', x: 87, y: 10, w: 10, h: 14, label: '⭐', kind: 'star' },
      { id: 'star-9', x: 78, y: 19, w: 10, h: 13, label: '🌟', kind: 'star' },
      { id: 'star-10', x: 88, y: 21, w: 10, h: 13, label: '⭐', kind: 'star' },
    ],
    easterEggs: [
      { id: 'egg-fox-lantern', x: 4, y: 22, w: 11, h: 28, emoji: '🏮', wordEn: 'Lantern', wordZh: '提灯', audio: 'words/lantern', sfx: 'bell' },
      { id: 'egg-fox-telescope', x: 60, y: 33, w: 20, h: 24, emoji: '🔭', wordEn: 'Telescope', wordZh: '望远镜', audio: 'words/telescope', sfx: 'sparkle' },
      { id: 'egg-fox-flower', x: 89, y: 58, w: 11, h: 33, emoji: '🌼', wordEn: 'Flower', wordZh: '小花', audio: 'words/flower', sfx: 'sparkle' },
    ],
  },
  100: {
    floor: 100,
    id: 'rabbit',
    nameEn: 'Rooftop Garden',
    nameZh: '屋顶花园',
    image: 'assets/rooms/featured/rabbit.jpg',
    video: 'assets/videos/rabbit.mp4',
    mode: 'water-flowers',
    targetCount: 10,
    waveSize: 5,
    inviteAudio: 'mom/rabbit-invite',
    actionAudio: 'words/grow',
    praiseAudio: 'mom/rabbit-praise',
    promptEn: 'Water 10 flowers!',
    praiseEn: 'You watered 10 flowers! Great job!',
    hotspots: [
      { id: 'flower-1', x: 61, y: 66, w: 16, h: 20, label: '🌼', kind: 'flower' },
      { id: 'flower-2', x: 4, y: 55, w: 15, h: 20, label: '🌸', kind: 'flower' },
      { id: 'flower-3', x: 82, y: 38, w: 14, h: 20, label: '🌷', kind: 'flower' },
      { id: 'flower-4', x: 74, y: 63, w: 14, h: 19, label: '🌼', kind: 'flower' },
      { id: 'flower-5', x: 4, y: 78, w: 15, h: 18, label: '🌸', kind: 'flower' },
    ],
    wave2Hotspots: [
      { id: 'flower-6', x: 60, y: 68, w: 16, h: 20, label: '🌻', kind: 'flower' },
      { id: 'flower-7', x: 6, y: 54, w: 15, h: 20, label: '🌺', kind: 'flower' },
      { id: 'flower-8', x: 83, y: 35, w: 14, h: 20, label: '🌷', kind: 'flower' },
      { id: 'flower-9', x: 75, y: 61, w: 14, h: 19, label: '🌼', kind: 'flower' },
      { id: 'flower-10', x: 8, y: 78, w: 15, h: 18, label: '🌸', kind: 'flower' },
    ],
    easterEggs: [
      { id: 'egg-rab-strawberry', x: 88, y: 69, w: 11, h: 16, emoji: '🍓', wordEn: 'Strawberry', wordZh: '草莓', audio: 'words/strawberry', sfx: 'chomp' },
      { id: 'egg-rab-water', x: 56, y: 50, w: 14, h: 18, emoji: '💧', wordEn: 'Water', wordZh: '浇水壶', audio: 'words/water', sfx: 'splash' },
      { id: 'egg-rab-flower', x: 15, y: 23, w: 12, h: 23, emoji: '🌼', wordEn: 'Flower', wordZh: '雏菊', audio: 'words/flower', sfx: 'sparkle' },
    ],
  },
};

export const GROUND_FEATURED_LIST = Object.values(FEATURED_ROOMS)
  .filter(r => r.floor > 0)
  .sort((a, b) => a.floor - b.floor);

export const BASEMENT_FEATURED_LIST = Object.values(FEATURED_ROOMS)
  .filter(r => r.floor < 0)
  .sort((a, b) => b.floor - a.floor); // -1 (B1), -2 (B2), -3 (B3)

export const ALL_FEATURED_LIST = [
  ...BASEMENT_FEATURED_LIST,
  ...GROUND_FEATURED_LIST,
];

export function getFloorInfo(floor) {
  const featured = FEATURED_ROOMS[floor];
  if (featured) return { isFeatured: true, ...featured };
  const isBasement = floor < 0;
  const theme = isBasement
    ? BASEMENT_THEME
    : (DECADE_THEMES.find(t => floor >= t.range[0] && floor <= t.range[1]) || DECADE_THEMES[0]);
  const charIndex = isBasement
    ? (Math.abs(floor) + 2) % CHARACTERS.length
    : (floor - 1) % CHARACTERS.length;
  const neighbor = CHARACTERS[charIndex];
  return {
    isFeatured: false,
    isBasement,
    floor,
    theme,
    neighbor,
    targetCount: 10,
  };
}
