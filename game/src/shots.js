// WORDWELD screenshot scenes behind ?shot=start|howto|play|end&seed=N.
// Each scene plays the real game forward through the same calls the UI uses
// (newGame, submitAnswer, useHint), so every frame is what a short game
// really looks like, and the same seed always gives the same frame.

import { fuse, newGame, submitAnswer, useHint, writeBest } from './game.js';

/** Weld the current round correctly, `count` times in a row. */
function weldRounds(state, count) {
  for (let i = 0; i < count; i += 1) {
    if (state.screen !== 'play') break;
    state.answer = fuse(state.current);
    submitAnswer(state);
  }
  return state;
}

/**
 * Set the game to the named scene and return { state, showHow }.
 * start: the title screen. howto: title + how-to overlay. play: a chain game
 * mid-flow, three welds in, a half-typed answer and a hint showing.
 * end: a finished Classic game, ten rounds welded, on the results screen.
 */
export function stageShot(name, seed) {
  if (name === 'play') {
    const state = newGame('chain', seed);
    weldRounds(state, 3);
    useHint(state);
    const target = fuse(state.current);
    state.answer = target.slice(0, 3);
    state.feedback = { kind: 'good', text: `WELDED! ${state.welds[state.welds.length - 1]}  +${state.lastGain}` };
    return { state, showHow: false };
  }
  if (name === 'end') {
    const state = newGame('classic', seed);
    weldRounds(state, 10);
    // A finished game writes its best score, as live play does.
    writeBest(state.mode, state.score);
    return { state, showHow: false };
  }
  if (name === 'howto') {
    const state = newGame('chain', seed);
    state.screen = 'title';
    return { state, showHow: true };
  }
  const state = newGame('chain', seed);
  state.screen = 'title';
  return { state, showHow: false };
}
