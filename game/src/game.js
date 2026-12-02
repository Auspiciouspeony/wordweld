// WORDWELD game state: the rules, the chain and the score. No DOM here, so the
// screenshot scenes can drive a real game through the same calls the UI uses.

import { COMPOUNDS, continuations, fuse, randomCompound } from './words.js';

/** Small seeded RNG (mulberry32): the same seed always deals the same game. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const MODES = {
  chain: { label: 'Chain', blurb: 'Endless. Each weld feeds the next clue.' },
  classic: { label: 'Classic 10', blurb: 'Ten rounds. Three sparks. Weld them all.' },
  blitz: { label: 'Blitz 60s', blurb: 'Sixty seconds. Weld as many as you can.' },
};

export const MAX_SPARKS = 3;
export const BLITZ_SECONDS = 60;
export const CLASSIC_ROUNDS = 10;
export const HINT_COST = 25;

/** Points for welding `word` with the current streak (before the weld). */
export function pointsFor(word, streak) {
  const base = 10 + 2 * word.length;
  return Math.round(base * (1 + 0.1 * streak));
}

/** A fresh state for `mode` dealt from `seed`. */
export function newGame(mode, seed) {
  const rng = makeRng(seed);
  const state = {
    mode,
    seed,
    screen: 'play', // 'title' | 'play' | 'over'
    score: 0,
    streak: 0,
    bestStreak: 0,
    sparks: MAX_SPARKS,
    round: 1,
    welds: [], // fused words, in order
    chain: [], // clue pairs, in order
    current: null, // [first, second] of the round in progress
    answer: '', // letters the player has typed so far
    revealed: [], // hint-revealed letter positions of the answer
    feedback: null, // { kind: 'good'|'bad'|'hint'|'skip'|'link', text }
    lastGain: 0,
    timeLeft: mode === 'blitz' ? BLITZ_SECONDS : null,
    elapsed: 0,
    used: new Set(), // fused words already welded this game
    overReason: null,
    muted: false,
  };
  dealRound(state, rng, true);
  state.rng = rng;
  return state;
}

/** Deal the next clue into `state.current`. First round of a game is any word. */
function dealRound(state, rng, first = false) {
  state.relinked = false;
  let pair;
  if (first || state.chain.length === 0) {
    pair = randomCompound(rng);
  } else {
    // The chain: the last answer's second half opens the next clue.
    const link = state.chain[state.chain.length - 1][1];
    const options = continuations(link).filter(
      (p) => !state.used.has(fuse(p)),
    );
    if (options.length > 0) {
      pair = options[Math.floor(rng() * options.length)];
    } else {
      // Dead end: the chain re-links with a fresh word.
      pair = randomCompound(rng);
      state.relinked = true;
    }
  }
  // Never repeat a word inside one game.
  let guard = 0;
  while (state.used.has(fuse(pair)) && guard < 40) {
    pair = randomCompound(rng);
    guard += 1;
  }
  state.current = pair;
  state.answer = '';
  state.revealed = [];
}

/** The letters the player still has to type, as a set of tiles. */
export function answerTiles(state) {
  const target = fuse(state.current);
  return target.split('');
}

/** Submit the player's current answer. Returns 'good' | 'bad' | 'short'. */
export function submitAnswer(state) {
  const target = fuse(state.current);
  if (state.answer.length < target.length) {
    state.feedback = { kind: 'hint', text: `The word has ${target.length} letters — keep going!` };
    return 'short';
  }
  if (state.answer !== target) {
    state.streak = 0;
    if (state.mode === 'blitz') {
      state.timeLeft = Math.max(0, state.timeLeft - 3);
      state.feedback = { kind: 'bad', text: `Not ${state.answer} — minus 3 seconds!` };
    } else {
      state.sparks -= 1;
      state.feedback = {
        kind: 'bad',
        text: state.sparks > 0
          ? `Not ${state.answer} — a spark fizzles out!`
          : `Not ${state.answer} — the chain breaks!`,
      };
    }
    state.answer = '';
    state.revealed = [];
    if (state.mode !== 'blitz' && state.sparks <= 0) endGame(state, 'The chain broke.');
    return 'bad';
  }
  const gain = pointsFor(target, state.streak);
  state.score += gain;
  state.lastGain = gain;
  state.streak += 1;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  state.welds.push(target);
  state.used.add(target);
  state.chain.push(state.current);
  state.feedback = {
    kind: 'good',
    text: `WELDED! ${target}  +${gain}`,
  };
  if (state.mode === 'classic' && state.round >= CLASSIC_ROUNDS) {
    endGame(state, 'Ten rounds welded!');
    return 'good';
  }
  state.round += 1;
  dealRound(state, state.rng);
  return 'good';
}

/** Reveal the next unrevealed letter of the answer. Costs points. */
export function useHint(state) {
  const target = fuse(state.current);
  const hidden = [];
  for (let i = 0; i < target.length; i += 1) {
    if (!state.revealed.includes(i)) hidden.push(i);
  }
  if (hidden.length === 0) return false;
  const pick = hidden[Math.floor(state.rng() * hidden.length)];
  state.revealed.push(pick);
  state.score = Math.max(0, state.score - HINT_COST);
  state.feedback = { kind: 'hint', text: `Hint: a ${target[pick]} hides at spot ${pick + 1} (−${HINT_COST})` };
  return true;
}

/** Skip the round: costs a spark (chain/classic) or 5 seconds (blitz). */
export function skipRound(state) {
  const target = fuse(state.current);
  if (state.mode === 'blitz') {
    state.timeLeft = Math.max(0, state.timeLeft - 5);
    state.feedback = { kind: 'skip', text: `Skipped ${target} — minus 5 seconds!` };
  } else {
    state.sparks -= 1;
    state.streak = 0;
    state.feedback = {
      kind: 'skip',
      text: state.sparks > 0
        ? `Skipped ${target} — a spark fizzles out!`
        : `Skipped ${target} — the chain breaks!`,
    };
    if (state.sparks <= 0) {
      endGame(state, 'The chain broke.');
      return;
    }
  }
  state.round += 1;
  if (state.mode === 'classic' && state.round > CLASSIC_ROUNDS) {
    endGame(state, 'Ten rounds welded!');
    return;
  }
  dealRound(state, state.rng);
}

/** One second of blitz clock. */
export function tick(state, seconds) {
  if (state.mode !== 'blitz' || state.screen !== 'play') return;
  state.elapsed += seconds;
  state.timeLeft = Math.max(0, BLITZ_SECONDS - state.elapsed);
  if (state.timeLeft <= 0) endGame(state, 'Time is up!');
}

function endGame(state, reason) {
  state.screen = 'over';
  state.overReason = reason;
}

/** Shareable result text: emoji tiles, no spoiler of the words. */
export function shareText(state) {
  const mode = MODES[state.mode].label;
  const chain = state.welds.join(' → ') || '—';
  return `WORDWELD ${mode}\n${chain}\n${state.welds.length} welds · ${state.score} pts · best streak ${state.bestStreak}`;
}

/** Best score kept in localStorage, per mode. */
export function bestKey(mode) {
  return `wordweld-best-${mode}`;
}
export function readBest(mode) {
  try {
    return Number(window.localStorage.getItem(bestKey(mode)) ?? 0) || 0;
  } catch {
    return 0;
  }
}
export function writeBest(mode, score) {
  try {
    const prev = readBest(mode);
    if (score > prev) window.localStorage.setItem(bestKey(mode), String(score));
    return Math.max(prev, score);
  } catch {
    return score;
  }
}

// Re-exported for the UI and the screenshot scenes.
export { COMPOUNDS, fuse };
