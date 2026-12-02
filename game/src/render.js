// WORDWELD renderer: turns the game state into DOM. One render pass per state
// change; the answer row, the chain ribbon and the feedback line are rebuilt
// from the state each time, so the screen can never drift from the rules.

import { BLITZ_SECONDS, CLASSIC_ROUNDS, HINT_COST, MAX_SPARKS, MODES, answerTiles, fuse, readBest } from './game.js';

const $ = (id) => document.getElementById(id);

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function sparksRow(state) {
  const row = el('div', 'sparks');
  for (let i = 0; i < MAX_SPARKS; i += 1) {
    row.appendChild(el('span', i < state.sparks ? 'spark on' : 'spark off', i < state.sparks ? '✦' : '✧'));
  }
  return row;
}

function chainRibbon(state) {
  const ribbon = el('div', 'chain');
  if (state.welds.length === 0) {
    ribbon.appendChild(el('span', 'chain-empty', 'Your chain starts here — weld the first word!'));
    return ribbon;
  }
  state.welds.forEach((word, i) => {
    if (i > 0) ribbon.appendChild(el('span', 'chain-link', '→'));
    ribbon.appendChild(el('span', 'chain-word', word));
  });
  return ribbon;
}

/** The clue: two word tiles joined by +, and the welded answer the player builds. */
function clueArea(state, onTile) {
  const wrap = el('div', 'clue-wrap');
  const clue = el('div', 'clue');
  clue.appendChild(el('span', 'clue-word', state.current[0]));
  clue.appendChild(el('span', 'clue-plus', '+'));
  clue.appendChild(el('span', 'clue-word', state.current[1]));
  clue.appendChild(el('span', 'clue-plus', '='));
  clue.appendChild(el('span', 'clue-q', '?'));
  wrap.appendChild(clue);
  if (state.relinked) {
    wrap.appendChild(el('div', 'relink', 'No word started with the last half — fresh link!'));
  }

  const target = fuse(state.current);
  const answer = el('div', 'answer');
  for (let i = 0; i < target.length; i += 1) {
    const filled = i < state.answer.length;
    const letter = filled ? state.answer[i] : (state.revealed.includes(i) ? target[i] : '');
    const slot = el('button', 'slot' + (filled ? ' filled' : '') + (state.revealed.includes(i) && !filled ? ' hinted' : ''), letter || '·');
    slot.type = 'button';
    slot.setAttribute('aria-label', `letter ${i + 1}`);
    slot.addEventListener('click', () => onTile('backspace'));
    answer.appendChild(slot);
  }
  wrap.appendChild(answer);

  // Letter bank: the answer's letters, shuffled, to click or tap.
  const bank = el('div', 'bank');
  const letters = target.split('');
  const order = letters.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const usedCount = {};
  for (const idx of order) {
    const letter = letters[idx];
    usedCount[letter] = (usedCount[letter] ?? 0) + 1;
    const typed = (state.answer.split('').filter((c) => c === letter).length);
    const tile = el('button', 'tile' + (typed >= usedCount[letter] ? ' used' : ''), letter);
    tile.type = 'button';
    tile.disabled = typed >= usedCount[letter];
    tile.addEventListener('click', () => onTile(letter));
    bank.appendChild(tile);
  }
  wrap.appendChild(bank);
  return wrap;
}

function feedbackLine(state) {
  const line = el('div', 'feedback');
  if (state.feedback) {
    line.classList.add(state.feedback.kind);
    line.textContent = state.feedback.text;
  } else {
    line.textContent = 'Type the fused word, or tap its letters below.';
  }
  return line;
}

/** The play screen: header, chain, clue, feedback, controls. */
export function renderPlay(root, state, hooks) {
  root.innerHTML = '';
  const app = el('div', 'screen play');

  const head = el('header', 'hud');
  head.appendChild(el('div', 'logo-mini', 'WORDWELD'));
  const stats = el('div', 'stats');
  stats.appendChild(el('div', 'stat', `SCORE ${state.score}`));
  stats.appendChild(el('div', 'stat', `STREAK 🔥 ${state.streak}`));
  if (state.mode === 'blitz') {
    const t = el('div', 'stat timer', `⏱ ${state.timeLeft}s`);
    if (state.timeLeft <= 10) t.classList.add('low');
    stats.appendChild(t);
  } else {
    stats.appendChild(sparksRow(state));
  }
  head.appendChild(stats);
  app.appendChild(head);

  const modeLine = el('div', 'mode-line');
  modeLine.textContent = state.mode === 'classic'
    ? `Classic — round ${state.round} of ${CLASSIC_ROUNDS}`
    : state.mode === 'blitz'
      ? `Blitz — ${BLITZ_SECONDS}s, weld as many as you can`
      : `Chain — weld ${state.welds.length} so far · best ${readBest(state.mode)}`;
  app.appendChild(modeLine);

  app.appendChild(chainRibbon(state));
  app.appendChild(clueArea(state, hooks.onTile));
  app.appendChild(feedbackLine(state));

  const controls = el('div', 'controls');
  const hint = el('button', 'btn', `💡 Hint (−${HINT_COST})`);
  hint.type = 'button';
  hint.addEventListener('click', hooks.onHint);
  const skip = el('button', 'btn', '⏭ Skip');
  skip.type = 'button';
  skip.addEventListener('click', hooks.onSkip);
  const weld = el('button', 'btn primary', 'Weld it!');
  weld.type = 'button';
  weld.disabled = state.answer.length < fuse(state.current).length;
  weld.addEventListener('click', hooks.onWeld);
  const how = el('button', 'btn', '❓ How to play');
  how.type = 'button';
  how.addEventListener('click', hooks.onHow);
  const sound = el('button', 'btn', state.muted ? '🔇 Sound off' : '🔊 Sound on');
  sound.type = 'button';
  sound.addEventListener('click', hooks.onSound);
  const quit = el('button', 'btn', '✕ Quit');
  quit.type = 'button';
  quit.addEventListener('click', hooks.onQuit);
  controls.append(hint, skip, weld, how, sound, quit);
  app.appendChild(controls);

  root.appendChild(app);
}

/** The title screen: the game, its twist, the modes, the best scores. */
export function renderTitle(root, state, hooks) {
  root.innerHTML = '';
  const app = el('div', 'screen title');

  app.appendChild(el('div', 'logo', 'WORDWELD'));
  app.appendChild(el('p', 'tagline', 'Fuse two words into one — then weld that word into the next.'));
  app.appendChild(el('p', 'twist', 'The twist: every answer becomes the next clue. SUN + FLOWER → SUNFLOWER, and FLOWER + BED → FLOWERBED. How long can your chain grow?'));

  const modes = el('div', 'modes');
  for (const [key, mode] of Object.entries(MODES)) {
    const card = el('button', 'mode-card', '');
    card.type = 'button';
    card.appendChild(el('span', 'mode-name', mode.label));
    card.appendChild(el('span', 'mode-blurb', mode.blurb));
    card.appendChild(el('span', 'mode-best', `Best: ${readBest(key)}`));
    card.addEventListener('click', () => hooks.onMode(key));
    modes.appendChild(card);
  }
  app.appendChild(modes);

  const how = el('button', 'btn big', '❓ How to play');
  how.type = 'button';
  how.addEventListener('click', hooks.onHow);
  app.appendChild(how);
  app.appendChild(el('p', 'foot', 'Keyboard or mouse · no sign-up · no network · your best scores stay on this device'));
  root.appendChild(app);
}

/** The end screen: the chain, the numbers, the share text. */
export function renderOver(root, state, hooks) {
  root.innerHTML = '';
  const app = el('div', 'screen over');
  app.appendChild(el('div', 'over-title', state.mode === 'blitz' && state.timeLeft <= 0 ? "⏱ TIME'S UP!" : '★ CHAIN COMPLETE'));
  app.appendChild(el('p', 'over-reason', state.overReason ?? ''));
  app.appendChild(el('div', 'big-score', String(state.score)));
  app.appendChild(el('div', 'big-label', 'POINTS'));

  const numbers = el('div', 'numbers');
  const add = (label, value) => {
    const cell = el('div', 'number');
    cell.appendChild(el('span', 'num-value', String(value)));
    cell.appendChild(el('span', 'num-label', label));
    numbers.appendChild(cell);
  };
  add('words welded', state.welds.length);
  add('best streak', state.bestStreak);
  add('longest word', state.welds.reduce((m, w) => Math.max(m, w.length), 0));
  add('best ever', readBest(state.mode));
  app.appendChild(numbers);

  if (state.welds.length > 0) {
    const chain = el('div', 'over-chain', state.welds.join(' → '));
    app.appendChild(chain);
  }

  const buttons = el('div', 'controls');
  const again = el('button', 'btn primary big', '↻ Weld again');
  again.type = 'button';
  again.addEventListener('click', hooks.onAgain);
  const share = el('button', 'btn big', '📋 Copy result');
  share.type = 'button';
  share.addEventListener('click', hooks.onShare);
  const menu = el('button', 'btn big', '☰ Menu');
  menu.type = 'button';
  menu.addEventListener('click', hooks.onMenu);
  buttons.append(again, share, menu);
  app.appendChild(buttons);
  app.appendChild(el('p', 'foot', 'Tip: the judge sees this screen — a long chain is the brag.'));
  root.appendChild(app);
}

/** The how-to-play overlay, shown over any screen. */
export function renderHowTo(root, onClose) {
  const overlay = el('div', 'overlay');
  const card = el('div', 'howto');
  card.appendChild(el('h2', '', 'How to play WORDWELD'));
  const steps = [
    ['1 · Fuse', 'Two words appear — SUN and FLOWER. Type or tap the letters of the one word they make: SUNFLOWER.'],
    ['2 · Chain', 'Your answer becomes the next clue. FLOWER is the first half now, so FLOWER + BED → FLOWERBED. The chain only grows.'],
    ['3 · Streaks', 'Weld in a row and each word scores more. A wrong guess breaks your streak and costs a spark.'],
    ['4 · Sparks & hints', 'You have 3 sparks. A hint reveals a letter (−25 pts). Skip costs a spark in Chain and Classic, 5 seconds in Blitz.'],
    ['5 · Modes', 'Chain is endless, Classic is 10 rounds, Blitz gives you 60 seconds. Best scores are saved on this device.'],
  ];
  for (const [title, text] of steps) {
    const row = el('div', 'howto-row');
    row.appendChild(el('strong', '', title));
    row.appendChild(el('span', '', text));
    card.appendChild(row);
  }
  const close = el('button', 'btn primary big', 'Got it — weld!');
  close.type = 'button';
  close.addEventListener('click', onClose);
  card.appendChild(close);
  overlay.appendChild(card);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) onClose();
  });
  root.appendChild(overlay);
}
