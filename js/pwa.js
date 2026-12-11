let deferredPrompt = null;

export function registerPWA() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    return;
  }
  navigator.serviceWorker.register('./sw.js').then(reg => {
    // Gently pre-warm numbers, words, mom lines, and room videos in the background
    if (reg.active) warmOfflineAudio();
    navigator.serviceWorker.ready.then(() => warmOfflineAudio());
  }).catch(() => {});

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredPrompt = event;
    const row = document.getElementById('installRow');
    const btn = document.getElementById('installBtn');
    if (row && btn) {
      row.hidden = false;
      btn.onclick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        await deferredPrompt.userChoice;
        deferredPrompt = null;
        row.hidden = true;
      };
    }
  });
}

let warmed = false;
function warmOfflineAudio() {
  if (warmed) return;
  warmed = true;
  // Background-fetch audio and video files in small batches so offline play works across all 110 floors
  const urls = [];
  for (let i = 1; i <= 10; i++) urls.push(`./assets/audio/numbers/b${i}.m4a`);
  for (let i = 1; i <= 100; i++) urls.push(`./assets/audio/numbers/${i}.m4a`);
  [
    'up', 'down', 'open', 'quest-prefix', 'bear', 'rabbit', 'frog', 'fox', 'panda', 'duck',
    'nibble', 'roll', 'blow', 'catch', 'ring', 'sing', 'splash', 'look', 'grow', 'pop',
    'honk', 'dig', 'swim', 'halfway', 'jump', 'wave', 'wiggle', 'spin',
    'window', 'lantern', 'teapot', 'flower', 'horse', 'apple', 'sun', 'moon',
    'telescope', 'water', 'towel', 'strawberry', 'car', 'firetruck', 'bus',
    'gem', 'fish', 'turtle', 'jellyfish', 'drum',
  ].forEach(w => urls.push(`./assets/audio/words/${w}.m4a`));
  urls.push('./assets/audio/words/tap.wav');
  [
    'bear-invite', 'bear-praise', 'panda-invite', 'panda-praise', 'cat-invite', 'cat-praise',
    'elephant-invite', 'elephant-praise', 'dog-invite', 'dog-praise', 'squirrel-invite',
    'squirrel-praise', 'bird-invite', 'bird-praise', 'duck-invite', 'duck-pop',
    'fox-invite', 'fox-praise', 'rabbit-invite', 'rabbit-praise', 'quest-praise',
    'garage-invite', 'garage-praise', 'cave-invite', 'cave-praise',
    'aquarium-invite', 'aquarium-praise', 'ten-praise',
  ].forEach(m => urls.push(`./assets/audio/mom/${m}.m4a`));
  [
    'garage', 'cave', 'aquarium',
    'bear', 'panda', 'cat', 'elephant', 'dog',
    'squirrel', 'bird', 'duck', 'fox', 'rabbit',
  ].forEach(v => urls.push(`./assets/videos/${v}.mp4`));

  let idx = 0;
  function pump() {
    if (idx >= urls.length) return;
    const batch = urls.slice(idx, idx + 8);
    idx += 8;
    Promise.all(batch.map(u => fetch(u).catch(() => {}))).finally(() => {
      setTimeout(pump, 180);
    });
  }
  setTimeout(pump, 1500);
}
