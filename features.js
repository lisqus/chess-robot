// Extra features layered on top of app.js
const KEY = 'chess-robot-save';
let graph = [0], clock = { w: 0, b: 0 }, ended = ''; // ended: why the game stopped early
const resetClock = () => { const s = $('time').value * 60; clock = { w: s, b: s }; ended = ''; };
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
  $('taken').innerHTML = tray(human, 'Pieces I lost', 0) + tray(robot, 'Pieces AI lost', lead) + news;
  if (news) document.querySelector(`[data-s="${last.to}"]`)?.classList.add('hit');
  const pts = Array.from(graph, (v, i) => `${i * 300 / Math.max(1, graph.length - 1)},${30 - 28 * Math.tanh((v || 0) / 500)}`);
  $('line').setAttribute('points', pts.join(' '));
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ pgn: game.pgn(), human, flipped, clock, graph, ended,
      level: $('level').value, time: $('time').value }));
  } catch (e) {}
}

const baseRender = render;
render = () => { baseRender(); graph.length = game.history().length + 1; panels(); save(); };
const baseEval = showEval;
showEval = i => { baseEval(i); if (i.type) { graph[game.history().length] = white(i); panels(); } };
const baseTurn = turn;
turn = () => ended ? status('Game over.') : baseTurn();
const basePress = press;
press = s => ended ? warn('The game is over. Start a new game.') : basePress(s);

const baseApply = apply;
apply = mv => ended ? false : baseApply(mv);

setInterval(() => {
  if (!+$('time').value || !ready || ended || game.game_over() || !game.history().length) return;
  const c = game.turn();
  if (--clock[c] <= 0) {
    clock[c] = 0;
    finish(c === human ? 'Your time ran out. I win.' : 'My time ran out. You win!', c === 'w' ? '0-1' : '1-0');
  }
  panels(); save();
}, 1000);

const baseReset = reset;
const newGame = () => { score.counted = false; keepScore(); calmResign(); hush(); knock(0, .5, 1.1); knock(.09, .6, .95); resetClock(); graph = [0]; baseReset(); };
$('new').onclick = $('side').onchange = $('time').onchange = newGame;
const canUndo = () => ['max', 'beast'].includes($('level').value); // take-backs only on the two hardest levels
const baseUndo = $('undo').onclick;
$('undo').onclick = () => !canUndo() ? warn('Undo is only for Maximum and BEAST.') :
  ended ? warn('The game is over. Start a new game.') : baseUndo();
$('level').addEventListener('change', () => render());

$('hint').onclick = async () => {
  if (!ready || thinking || ended || game.game_over()) return warn('No hint available right now.');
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

// Resign and offer draw
function finish(text, result) {
  ended = text; sel = null; cancel();
  if ($('promo').open) $('promo').close();
  game.header('Result', result); // recorded in the downloaded PGN
  $('warn').textContent = '';
  say(text); status('Game over.'); render();
}
const offers = document.createElement('div');
offers.className = 'row';
offers.innerHTML = '<button class="c" id="draw">Offer draw</button><button class="c" id="resign">Resign</button>';
offers.style.order = 0; // keep them at the top of the panel
$('face').after(offers);

let confirmTimer, asking = false;
const calmResign = () => { clearTimeout(confirmTimer); confirmTimer = null; $('resign').textContent = 'Resign'; };
$('resign').onclick = () => {
  if (ended || game.game_over()) return warn('The game is already over.');
  if (!confirmTimer) { // ask for a second tap so nobody resigns by accident
    $('resign').textContent = 'Tap again to resign';
    confirmTimer = setTimeout(calmResign, 3000);
    return;
  }
  calmResign();
  finish('You resigned. I win.', human === 'w' ? '0-1' : '1-0');
};

$('draw').onclick = async () => {
  if (ended || game.game_over()) return warn('The game is already over.');
  if (!ready || thinking || asking) return warn('Wait for your turn to offer a draw.');
  const id = gen; asking = true;
  say('You offer a draw. Let me think…');
  const r = await search(id, { UCI_LimitStrength: false, 'Skill Level': 20 }, 'go movetime 1000');
  asking = false;
  if (!r || id !== gen || ended || !r.type) return; // you moved or restarted instead
  // The score is from your side, so flip it to get the robot's advantage
  const edge = r.type === 'mate' ? (r.v > 0 ? -10000 : 10000) : -r.v;
  const longGame = game.history().length >= 30;
  if (edge <= -150 || (longGame && edge <= 50)) return finish('Draw agreed.', '1/2-1/2');
  say(edge > 50 ? 'No draw. I like my position.' : 'Too early for a draw. Let us play on.');
};

// Wooden piece sounds, made in the browser so there are no audio files to upload
function knock(delay = 0, volume = 1, pitch = 1) {
  try {
    audio = audio || new AudioContext();
    audio.resume();
    const t = audio.currentTime + delay, rate = audio.sampleRate;
    // the sharp "clack" of wood meeting wood: a tiny burst of filtered noise
    const buffer = audio.createBuffer(1, rate * .05, rate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (rate * .006));
    const click = audio.createBufferSource(), band = audio.createBiquadFilter(), g = audio.createGain();
    click.buffer = buffer; band.type = 'bandpass'; band.frequency.value = 1700 * pitch; band.Q.value = 1.2;
    g.gain.value = .9 * volume;
    click.connect(band).connect(g).connect(audio.destination); click.start(t);
    // the hollow "thock" of the board underneath
    for (const [freq, level] of [[190, .5], [430, .2]]) {
      const o = audio.createOscillator(), og = audio.createGain();
      o.frequency.value = freq * pitch;
      og.gain.setValueAtTime(level * volume, t);
      og.gain.exponentialRampToValueAtTime(.001, t + .09);
      o.connect(og).connect(audio.destination); o.start(t); o.stop(t + .1);
    }
  } catch (e) {}
}
// Soft bell-like notes for check and game results: each note fades in quickly and rings out gently
function chime(notes, gap = .12, delay = 0, volume = .14) {
  try {
    audio = audio || new AudioContext();
    audio.resume();
    notes.forEach((freq, i) => {
      const t = audio.currentTime + delay + i * gap;
      for (const [mult, level] of [[1, 1], [2, .25]]) { // the note plus a quiet overtone
        const o = audio.createOscillator(), g = audio.createGain();
        o.frequency.value = freq * mult;
        g.gain.setValueAtTime(.001, t);
        g.gain.exponentialRampToValueAtTime(volume * level, t + .015);
        g.gain.exponentialRampToValueAtTime(.001, t + .45);
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .5);
      }
    });
  } catch (e) {}
}
const tone = beep;
beep = (f, d) => {
  if (f === 520 && samples.move) playSample(samples.move);
  else if (f === 260 && (samples.capture || samples.move)) playSample(samples.capture || samples.move);
  else if (f === 520) knock();                                             // move
  else if (f === 260) { knock(0, .8, 1.35); knock(.075, 1.15, .85); } // capture: hit, then set down
  else if (f === 130) { knock(0, .45, .5); knock(.1, .35, .45); }     // illegal move: two muffled taps
  else if (f === 880) chime([784, 1047], .09, .12);                   // check: a short rising chime
  else tone(f, d);
};
addEventListener('pointerdown', () => audio?.resume());

// Sliding robot pieces and a game-over banner
const extra = document.createElement('style');
extra.textContent = `#play{position:relative}
#over{position:absolute;inset:0 0 0 26px;display:grid;place-items:center;animation:rise .4s .5s both;pointer-events:none}
#over[hidden]{display:none}
#over div{pointer-events:auto;background:#0e131aee;border:2px solid var(--led);border-radius:18px;padding:22px 28px;text-align:center;max-width:80%;box-shadow:0 20px 60px #000c}
#over h2{margin:0 0 14px;font:700 24px "Chakra Petch",sans-serif}
#over button{margin:0 4px}
@keyframes rise{from{opacity:0;transform:translateY(12px)}}`;
document.head.appendChild(extra);
const banner = document.createElement('div');
banner.id = 'over'; banner.hidden = true;
banner.innerHTML = '<div role="status"><h2></h2><button class="c" id="again">Play again</button><button class="c" id="look">See the board</button></div>';
$('play').appendChild(banner);
let dismissed = false, seen = -1;
const result = () => ended || (!game.game_over() ? '' :
  game.in_checkmate() ? `Checkmate. ${game.turn() === human ? 'I win.' : 'You win!'}` : "It's a draw.");
$('again').onclick = () => $('new').click();
$('look').onclick = () => { dismissed = true; banner.hidden = true; };

const panelRender = render;
render = () => {
  panelRender();
  $('undo').hidden = !canUndo();
  const moves = game.history({ verbose: true }), last = moves[moves.length - 1];
  if (moves.length === seen + 1 && last && last.color !== human && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const from = document.querySelector(`[data-s="${last.from}"]`), to = document.querySelector(`[data-s="${last.to}"]`);
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), piece = to.querySelector('.pc');
    piece.style.zIndex = 5;
    piece.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 280, easing: 'ease-in-out' });
  }
  seen = moves.length;
  const text = result();
  if (!text) dismissed = false;
  banner.querySelector('h2').textContent = text;
  banner.hidden = !text || dismissed;
};

// Scoreboard (kept in this browser) and a numbered move list
const SCORE_KEY = 'chess-robot-score';
let score = { you: 0, ai: 0, draws: 0, counted: false };
try { Object.assign(score, JSON.parse(localStorage.getItem(SCORE_KEY))); } catch (e) {}
const keepScore = () => { try { localStorage.setItem(SCORE_KEY, JSON.stringify(score)); } catch (e) {} };
const board = document.createElement('div');
board.id = 'record';
$('face').after(board);
extra.textContent += `
#record{display:flex;gap:8px;text-align:center}
#record span{flex:1;background:#10161e;border-radius:10px;padding:6px;font-size:12px;color:#8fa2b8}
#record b{display:block;font:700 20px "Chakra Petch",sans-serif;color:var(--ink)}
#pgn{display:grid;grid-template-columns:34px 1fr 1fr;gap:2px 8px;align-content:start}
#pgn i{font-style:normal;color:#8fa2b8}
#pgn .now{color:var(--gold);font-weight:600}
#pgn p{grid-column:1/-1;margin:0}`;

const scoreRender = render;
render = () => {
  scoreRender();
  const text = result();
  if (text && !score.counted) { // count each game once, even after a reload or undo
    const header = game.header().Result;
    let winner = 'draws';
    if (header === '1-0' || header === '0-1') winner = (header === '1-0') === (human === 'w') ? 'you' : 'ai';
    else if (!header && game.in_checkmate()) winner = game.turn() === human ? 'ai' : 'you';
    score[winner]++; score.counted = true; keepScore();
    const tune = { you: [523, 659, 784, 1047], ai: [440, 349, 262], draws: [523, 523] }[winner];
    chime(tune, winner === 'draws' ? .22 : .14, .35);
  }
  board.innerHTML = `<span><b>${score.you}</b>You won</span><span><b>${score.ai}</b>AI won</span><span><b>${score.draws}</b>Draws</span>`;
  const moves = game.history();
  $('pgn').innerHTML = moves.length ? moves.map((m, i) =>
    (i % 2 ? '' : `<i>${i / 2 + 1}.</i>`) + `<span${i === moves.length - 1 ? ' class="now"' : ''}>${m}</span>`).join('') : '<p>Moves will appear here.</p>';
  $('pgn').scrollTop = 1e6;
};

// A more human robot: varied chat, reactions and expressions (preset lines, picked at random)
let lastLine = '';
const pick = lines => {
  const fresh = lines.filter(l => l !== lastLine);
  return lastLine = fresh[Math.random() * fresh.length | 0];
};
function humanize(t) {
  let m;
  if (t === 'Good luck.') return pick(['Hi! Good luck, have fun.', 'Alright, let us play. Good luck!', 'Ready when you are.', 'New game, fresh start. Good luck!']);
  if (t === 'Solid move.' && Math.random() < .7) return $('say').textContent; // usually stays quiet
  if (t === 'Solid move.') return pick(['Nice one.', 'Okay, I see you.', 'Hmm, good move.', 'Fair enough.', 'You are making me work.', 'Not bad at all.']);
  if ((m = t.match(/^Blunder\. (.+) was much stronger\.$/))) return pick([`Ooh, are you sure? ${m[1]} was way better.`, `Oh! I will take that. You had ${m[1]}.`, `That one might hurt. ${m[1]} was the move.`]);
  if ((m = t.match(/^Inaccurate\. I preferred (.+)\.$/))) return pick([`Hmm. I would have played ${m[1]}.`, `Not quite. ${m[1]} looked nicer to me.`, `Interesting choice. I liked ${m[1]}.`]);
  if (t === 'Check!') return game.turn() === human ? pick(['Check! Watch your king.', 'Check. Your move!']) : pick(['Whoa, check! Okay.', 'Oh, you got my king.']);
  if (t === 'Checkmate. You win!') return pick(['Wow, you got me. Well played!', 'Checkmate... good game. Rematch?']);
  if (t === 'Checkmate. I win.') return pick(['Checkmate. Good game!', 'That is mate. You put up a fight!']);
  // teasing when you are losing (chess only, all in good fun)
  if ((m = t.match(/^Your move is pointless\. I will checkmate you in (\d+)\.$/))) return pick([`That move is pointless. I can see checkmate in ${m[1]}.`, `Tick tock. Checkmate in ${m[1]}, and I can already see it.`, `Move whatever you like. I see mate in ${m[1]}.`]);
  if ((m = t.match(/^Resistance is pointless\. Checkmate in (\d+)\.$/))) return pick([`Checkmate in ${m[1]}. Start counting.`, `Resistance is pointless. Mate in ${m[1]}.`, `${m[1]} more and it is over. Any last words for your king?`]);
  if (t === 'Further moves are pointless. I will win.' || t === 'You can keep playing, but I will win.' || t === 'I am ahead, but keep fighting.') return pick(['That move is pointless. I will win.', 'You are still playing? Brave.', 'Your king looks nervous. He should be.', 'Keep going if you like. I enjoy this part.', 'I have seen better positions. Mostly mine.']);
  return t;
}

// Robot voice: reads every comment aloud
const voiceBox = $('voice');
voiceBox.checked = true;
voiceBox.parentNode.lastChild.textContent = ' Robot voice';
const VOICE_KEY = 'chess-robot-voice';
let voice = null, pending = '', talkTimer, waits = 0, speaking = null, last = { text: '', at: 0 };
function lockVoice() { // choose once, remember it, and never switch
  if (voice || !window.speechSynthesis) return;
  const all = speechSynthesis.getVoices();
  if (!all.length) return; // the browser has not loaded its voices yet
  let saved; try { saved = localStorage.getItem(VOICE_KEY); } catch (e) {}
  const english = all.filter(v => v.lang.startsWith('en'));
  voice = all.find(v => v.name === saved) ||
    ['Daniel', 'Aaron', 'Alex', 'Microsoft David'].map(n => english.find(v => v.name.startsWith(n))).find(Boolean) ||
    english.find(v => v.localService) || english[0] || all[0];
  try { localStorage.setItem(VOICE_KEY, voice.name); } catch (e) {}
}
lockVoice();
window.speechSynthesis?.addEventListener('voiceschanged', lockVoice);

// turn chess notation into words, so "Nxf3" is read as "knight takes f3"
const inWords = text => text.replace(/O-O-O/g, 'castle queen side').replace(/O-O/g, 'castle king side')
  .replace(/\b([KQRBN])[a-h]?[1-8]?(x?)([a-h][1-8])/g, (_, p, x, sq) => `${{ K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' }[p]}${x ? ' takes' : ''} ${sq}`)
  .replace(/\b[a-h]x([a-h][1-8])/g, 'pawn takes $1').replace(/=([QRBN])/g, ' promotes').replace(/[+#]/g, '');

function talk() {
  if (!pending || !voiceBox.checked) return;
  lockVoice();
  // wait for the voice to load, and let the current sentence finish
  if ((!voice && waits++ < 12) || speechSynthesis.speaking) { talkTimer = setTimeout(talk, 250); return; }
  speaking = new SpeechSynthesisUtterance(inWords(pending));
  if (voice) { speaking.voice = voice; speaking.lang = voice.lang; }
  speaking.pitch = .95; speaking.rate = 1;
  last = { text: pending, at: Date.now() }; pending = '';
  speechSynthesis.speak(speaking);
}
function hush() { pending = ''; clearTimeout(talkTimer); window.speechSynthesis?.cancel(); }
voiceBox.addEventListener('change', () => { if (!voiceBox.checked) hush(); });
new MutationObserver(() => {
  const text = $('say').textContent;
  if (!voiceBox.checked || !text || !window.speechSynthesis) return;
  if (text === last.text && Date.now() - last.at < 8000) return; // do not repeat itself
  pending = text; // only the newest comment waits its turn
  clearTimeout(talkTimer); talkTimer = setTimeout(talk, 350);
}).observe($('say'), { childList: true });

// Your own recordings: if move.m4a / capture.m4a (or .mp3) are uploaded, they replace the made-up sounds
const samples = {};
['move', 'capture'].forEach(async name => {
  for (const ext of ['m4a', 'mp3']) {
    try {
      const r = await fetch(`${name}.${ext}`);
      if (!r.ok) continue;
      audio = audio || new AudioContext();
      samples[name] = await audio.decodeAudioData(await r.arrayBuffer());
      return;
    } catch (e) {}
  }
});
function playSample(buffer) {
  audio.resume();
  const s = audio.createBufferSource();
  s.buffer = buffer; s.connect(audio.destination); s.start();
}
let faceTimer;
function face(eyes) {
  clearTimeout(faceTimer);
  $('eyes').textContent = eyes;
  faceTimer = setTimeout(() => $('eyes').textContent = '● ●', 1800);
}
const chatApply = apply;
apply = mv => {
  const ok = chatApply(mv);
  if (!ok || game.game_over()) return ok;
  const m = game.history({ verbose: true }).pop(), mine = m.color === human;
  if (game.in_check()) face(mine ? '◉ ◉' : '^ ^');
  else if (m.captured) {
    face(mine ? '> <' : '^ ^');
    if (m.captured === 'q') say(mine ? pick(['My queen! Noooo.', 'Ouch. I needed that queen.']) : pick(['Thank you for the queen!', 'Got your queen. Sorry!']));
    else say(mine ? pick(['Hey, I was using that!', 'Alright, you got one.', 'Ouch.']) : pick(['I will take that, thanks.', 'Yoink.', 'One for me.']));
  }
  return ok;
};

// Resume the last game
resetClock();
try {
  const d = JSON.parse(localStorage.getItem(KEY));
  if (d) {
    if (d.pgn) game.load_pgn(d.pgn);
    human = $('side').value = d.human; flipped = d.flipped; clock = d.clock; ended = d.ended || (d.flagged ? 'Time is up.' : '');
    if (ended) { say(ended); status('Game over.'); }
    graph = d.graph; $('level').value = d.level; $('time').value = d.time;
  }
} catch (e) {}
render();
