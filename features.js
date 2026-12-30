// Extra features layered on top of app.js
const KEY = 'chess-robot-save';
let graph = [0], clock = { w: 0, b: 0 }, flagged = false;
const resetClock = () => { const s = $('time').value * 60; clock = { w: s, b: s }; flagged = false; };
const fmt = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');

function panels() {
  $('clocks').textContent = +$('time').value ? `White ${fmt(clock.w)}   Black ${fmt(clock.b)}` : 'No clock';
  const worth = { p: 1, n: 3, b: 3, r: 5, q: 9 }, name = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
  const moves = game.history({ verbose: true }), lost = { w: [], b: [] };
  moves.forEach(m => m.captured && lost[m.color === 'w' ? 'b' : 'w'].push(m.captured));
  const robot = human === 'w' ? 'b' : 'w', sum = c => lost[c].reduce((n, t) => n + worth[t], 0);
  const lead = sum(robot) - sum(human);
  const tray = (c, label, plus) => `<div class="tray"><b>${label}${plus > 0 ? `<em>you are +${plus}</em>` : plus < 0 ? `<em class="bad">you are ${plus}</em>` : ''}</b><div>` +
    (lost[c].sort((x, y) => worth[y] - worth[x]).map(t => `<span class="mini pc ${c}${t}" title="${name[t]}"></span>`).join('') || '<small>Nothing yet</small>') + '</div></div>';
  const last = moves[moves.length - 1];
  const news = last && last.captured ? `<p>${last.color === human ? 'You took my' : 'I took your'} ${name[last.captured]} on ${last.to}.</p>` : '';
  $('taken').innerHTML = tray(human, 'Pieces you lost', 0) + tray(robot, 'Pieces I lost', lead) + news;
  if (news) document.querySelector(`[data-s="${last.to}"]`)?.classList.add('hit');
  const pts = Array.from(graph, (v, i) => `${i * 300 / Math.max(1, graph.length - 1)},${30 - 28 * Math.tanh((v || 0) / 500)}`);
  $('line').setAttribute('points', pts.join(' '));
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ pgn: game.pgn(), human, flipped, clock, graph, flagged,
      level: $('level').value, time: $('time').value }));
  } catch (e) {}
}

const baseRender = render;
render = () => { baseRender(); graph.length = game.history().length + 1; panels(); save(); };
const baseEval = showEval;
showEval = i => { baseEval(i); if (i.type) { graph[game.history().length] = white(i); panels(); } };
const baseTurn = turn;
turn = () => flagged ? undefined : baseTurn();
const basePress = press;
press = s => flagged ? warn('Time is up. Start a new game.') : basePress(s);

const baseApply = apply;
apply = mv => {
  if (flagged) return false;
  const byAI = game.turn() !== human, ok = baseApply(mv);
  if (ok && byAI && $('voice').checked && window.speechSynthesis) {
    const m = game.history({ verbose: true }).pop();
    speechSynthesis.speak(new SpeechSynthesisUtterance(`${m.from} to ${m.to}${game.in_check() ? ', check' : ''}`));
  }
  return ok;
};

setInterval(() => {
  if (!+$('time').value || !ready || flagged || game.game_over() || !game.history().length) return;
  const c = game.turn();
  if (--clock[c] <= 0) {
    clock[c] = 0; flagged = true; sel = null; cancel();
    if ($('promo').open) $('promo').close();
    say(c === human ? 'Your time ran out. I win.' : 'My time ran out. You win!');
    status('Game over.'); render();
  }
  panels(); save();
}, 1000);

const baseReset = reset;
const newGame = () => { resetClock(); graph = [0]; baseReset(); };
$('new').onclick = $('side').onchange = $('time').onchange = newGame;
const baseUndo = $('undo').onclick;
$('undo').onclick = () => flagged ? warn('Time is up. Start a new game.') : baseUndo();

$('hint').onclick = async () => {
  if (!ready || thinking || flagged || game.game_over()) return warn('No hint available right now.');
  const id = gen;
  const r = await search(id, { UCI_LimitStrength: false, 'Skill Level': 20 }, 'go movetime 1000');
  if (!r || id !== gen || !r.best) return;
  say(`Hint: try ${san(r.best)}.`);
  [r.best.slice(0, 2), r.best.slice(2, 4)].forEach(s => document.querySelector(`[data-s="${s}"]`).classList.add('sel'));
};
$('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([game.pgn()], { type: 'text/plain' }));
  a.download = 'game.pgn'; a.click();
};

// Resume the last game
resetClock();
try {
  const d = JSON.parse(localStorage.getItem(KEY));
  if (d) {
    if (d.pgn) game.load_pgn(d.pgn);
    human = $('side').value = d.human; flipped = d.flipped; clock = d.clock; flagged = d.flagged;
    graph = d.graph; $('level').value = d.level; $('time').value = d.time;
  }
} catch (e) {}
render();
