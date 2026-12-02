// WORDWELD sounds: tiny WebAudio beeps, no audio files, nothing over the network.
// Every sound is one short oscillator note, so the game stays silent until the
// player has clicked (browsers block audio before a gesture anyway).

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function audio() {
  if (ctx === null) {
    const AC = window.AudioContext ?? window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function note(freq, seconds, type = 'sine', when = 0, gain = 0.08) {
  if (muted) return;
  const ac = audio();
  if (ac === null) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const start = ac.currentTime + when;
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp);
  amp.connect(ac.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.02);
}

/** A bright two-note chime when a word welds. */
export function playWeld() {
  note(523.25, 0.12);
  note(783.99, 0.18, 'sine', 0.09);
}

/** A low buzz when a guess is wrong. */
export function playBad() {
  note(160, 0.22, 'sawtooth', 0, 0.05);
}

/** A soft click for tiles and buttons. */
export function playClick() {
  note(660, 0.05, 'triangle', 0, 0.04);
}

/** A little fanfare for the end of a game. */
export function playOver() {
  note(523.25, 0.14);
  note(659.25, 0.14, 'sine', 0.12);
  note(783.99, 0.22, 'sine', 0.24);
}
