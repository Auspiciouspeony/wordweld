// WORDWELD bootstrap: wires the state machine to the DOM, the keyboard and
// the clock. A ?shot=start|howto|play|end&seed=N URL stages one screenshot
// scene instead of starting at the title screen.

import { fuse, newGame, skipRound, submitAnswer, tick, useHint, writeBest, shareText } from './game.js';
import { renderHowTo, renderOver, renderPlay, renderTitle } from './render.js';
import { isMuted, playBad, playClick, playOver, playWeld, setMuted } from './sound.js';
import { stageShot } from './shots.js';

const root = document.getElementById('app');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? 7) || 7;

let state;
let showHow = false;
let bestWritten = false;

if (shotName) {
  const staged = stageShot(shotName, seed);
  state = staged.state;
  showHow = staged.showHow;
} else {
  state = newGame('chain', (Date.now() % 2147483647) || 7);
  state.screen = 'title';
}

function draw() {
  if (state.screen === 'title') renderTitle(root, state, hooks);
  else if (state.screen === 'over') renderOver(root, state, hooks);
  else renderPlay(root, state, hooks);
  if (showHow) renderHowTo(root, () => { showHow = false; draw(); });
  updateStatus();
}

function updateStatus() {
  const status = document.getElementById('status');
  if (!status) return;
  if (state.screen === 'title') status.textContent = 'WORDWELD title screen. Pick a mode to start welding words.';
  else if (state.screen === 'over') status.textContent = `Game over. ${state.welds.length} words welded, ${state.score} points.`;
  else status.textContent = `Round ${state.round}. Fuse ${state.current[0]} and ${state.current[1]}. Score ${state.score}, streak ${state.streak}.`;
}

function finishIfOver() {
  if (state.screen === 'over' && !bestWritten) {
    bestWritten = true;
    writeBest(state.mode, state.score);
    playOver();
    draw();
  }
}

function typeLetter(letter) {
  if (state.screen !== 'play') return;
  const target = fuse(state.current);
  if (state.answer.length >= target.length) return;
  // Only letters the answer still needs may be typed.
  const remaining = target.slice(state.answer.length);
  if (!remaining.includes(letter)) {
    // The letter may still belong later in the word; count availability.
    const typed = state.answer.split('').filter((c) => c === letter).length;
    const total = target.split('').filter((c) => c === letter).length;
    if (typed >= total) return;
  }
  state.answer += letter;
  playClick();
  draw();
}

const hooks = {
  onTile(letter) {
    if (letter === 'backspace') {
      if (state.screen === 'play' && state.answer.length > 0) {
        state.answer = state.answer.slice(0, -1);
        playClick();
        draw();
      }
      return;
    }
    typeLetter(letter);
  },
  onWeld() {
    if (state.screen !== 'play') return;
    const result = submitAnswer(state);
    if (result === 'good') playWeld();
    else if (result === 'bad') playBad();
    draw();
    finishIfOver();
  },
  onHint() {
    if (state.screen !== 'play') return;
    if (useHint(state)) {
      playClick();
      draw();
    }
  },
  onSkip() {
    if (state.screen !== 'play') return;
    skipRound(state);
    playClick();
    draw();
    finishIfOver();
  },
  onHow() {
    showHow = true;
    playClick();
    draw();
  },
  onSound() {
    const next = !isMuted();
    setMuted(next);
    state.muted = next;
    draw();
  },
  onQuit() {
    state = newGame('chain', (Date.now() % 2147483647) || 7);
    state.screen = 'title';
    bestWritten = false;
    draw();
  },
  onMode(mode) {
    state = newGame(mode, (Date.now() % 2147483647) || 7);
    state.muted = isMuted();
    bestWritten = false;
    playClick();
    draw();
  },
  onAgain() {
    hooks.onMode(state.mode);
  },
  onMenu() {
    state = newGame('chain', (Date.now() % 2147483647) || 7);
    state.screen = 'title';
    bestWritten = false;
    draw();
  },
  async onShare() {
    const text = shareText(state);
    try {
      await navigator.clipboard.writeText(text);
      state.feedback = { kind: 'good', text: 'Result copied — paste it anywhere!' };
    } catch {
      state.feedback = { kind: 'bad', text: 'Copy failed — select the chain and copy it by hand.' };
    }
    draw();
  },
};

document.addEventListener('keydown', (event) => {
  if (showHow) {
    if (event.key === 'Escape') {
      showHow = false;
      draw();
    }
    return;
  }
  if (state.screen !== 'play') return;
  if (/^[a-zA-Z]$/.test(event.key)) typeLetter(event.key.toUpperCase());
  else if (event.key === 'Backspace') {
    state.answer = state.answer.slice(0, -1);
    draw();
  } else if (event.key === 'Enter') {
    hooks.onWeld();
  }
});

// The blitz clock: one tick a second while a blitz game is in play.
setInterval(() => {
  if (!shotName && state.screen === 'play' && state.mode === 'blitz') {
    tick(state, 1);
    draw();
    finishIfOver();
  }
}, 1000);

draw();

// The screenshot driver waits for this before capturing.
window.__shotReady = true;
// A handle for the playtest driver to read the live state.
window.__wordweld = {
  get screen() { return state.screen; },
  get score() { return state.score; },
  get welds() { return state.welds.length; },
  get streak() { return state.streak; },
  get sparks() { return state.sparks; },
  get current() { return state.current; },
  get answer() { return state.answer; },
};
