// Fixes (mate count, sounds, score, undo) and the game review. Loads after tune.js.
(() => {
  // Mate is only announced after the robot has moved, on the levels that really play it
  const talkRules = humanize;
  humanize = t => /checkmate (you )?in \d+/i.test(t) && (game.turn() !== human || !['max', 'beast'].includes($('level').value)) ? '' : talkRules(t);
  let caption = '', count = 0;
  const show = window.showCaption;
  window.showCaption = t => { if (t) { caption = t; show?.(t); } };

  // A move that gives check (or mate) plays only the check sound
  const sound = beep;
  beep = (f, d) => {
    if ((f === 520 || f === 260) && game.in_check()) return game.in_checkmate() ? sound(880, .2) : undefined;
    sound(f, d);
  };

  // Score: reset once now, plus a button
  const zero = () => { Object.assign(score, { you: 0, ai: 0, draws: 0 }); score.counted = !!result(); keepScore(); render(); };
  const css = document.createElement('style');
  css.textContent = `#undo{display:none!important}
#rv{--s:min(92vw,66vh,560px);position:fixed;inset:0;z-index:20;background:#0e131a;color:var(--ink);overflow:auto;padding:16px;text-align:center}
#rv[hidden]{display:none}
#rvm{display:flex;flex-wrap:wrap;gap:16px;justify-content:center;align-items:flex-start}
#rvl{display:flex;gap:8px;height:var(--s)}
#rve{width:14px;background:#05080c;display:flex;flex-direction:column-reverse}#rve.flip{flex-direction:column}#rve i{background:#f4f1ea;height:50%}
#rvb{position:relative;display:grid;grid-template:repeat(8,1fr)/repeat(8,1fr);width:var(--s);height:var(--s)}
#rvb .badge{position:absolute;right:0;top:0;z-index:3;width:42%;aspect-ratio:1;border-radius:50%;display:grid;place-items:center;font:700 calc(var(--s)/36) sans-serif;color:#fff}
#rvs{width:min(92vw,340px);background:var(--panel);border-radius:12px;padding:12px}
#rvs table{width:100%;border-collapse:collapse;font-size:14px}#rvs td,#rvs th{padding:2px}
#rvg{width:100%;height:70px;background:#3a4452;cursor:pointer;margin:8px 0}
#rvn{display:grid;grid-template-columns:34px 1fr 1fr;gap:2px;max-height:28vh;overflow:auto;text-align:left;font-size:14px}
#rvn button{background:none;border:0;color:var(--ink);text-align:left;cursor:pointer;border-radius:5px}#rvn button.on{background:#2c3847}
#rvb .sq{aspect-ratio:1;min-width:0}
#rvb svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#rvt{max-width:560px;margin:8px auto;min-height:52px;font-size:16px}
#rv button.c{margin:4px}`;
  document.head.appendChild(css);
  const button = (text, run) => { const b = document.createElement('button'); b.className = 'c'; b.textContent = text; b.onclick = run; return b; };
  const bar = document.createElement('div'); bar.className = 'row';
  const open = button('Review game', () => start());
  bar.append(open, button('Reset score', zero));
  $('face').after(bar);

  const view = document.createElement('div');
  css.textContent += `#rvr{width:min(92vw,380px);text-align:left}
#rvt{background:#f4f1ea;color:#15202b;border-radius:14px;padding:12px 14px;margin:0 0 10px;max-width:none}
#rvs{width:auto}#rvs table{margin-top:10px}#rvp{width:100%;height:90px}`;
  document.head.appendChild(css);
  view.id = 'rv'; view.hidden = true;
  view.innerHTML = '<h2 id="rvh"></h2><div id="rvm"><div><div id="rvl"><div id="rve"><i></i></div><div id="rvb"></div></div><div id="rvc"></div></div><div id="rvr"><div id="rvt" aria-live="polite"></div><div id="rvs"></div></div></div>';
  document.body.appendChild(view);

  // label: [symbol, colour]
  const KIND = { Brilliant: ['!!', '#1baca6'], Great: ['!', '#5c8bb0'], Book: ['📖', '#a88865'], 'Best move': ['★', '#81b64c'], Excellent: ['👍', '#81b64c'], 'Good move': ['✓', '#77915f'], Inaccuracy: ['?!', '#d9a520'], Mistake: ['?', '#e58f2a'], Miss: ['✗', '#e06c5c'], Blunder: ['??', '#ca3431'] };
  // well-known opening lines
  const BOOK = [
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7', 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3', 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', 'e4 e5 Nf3 Nf6 Nxe5 d6', 'e4 e5 Nf3 d6 d4',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4', 'e4 c5 Nf3 e6 d4 cxd4 Nxd4', 'e4 e6 d4 d5 Nc3 Nf6', 'e4 e6 d4 d5 e5 c5', 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', 'e4 d5 exd5 Qxd5 Nc3 Qa5', 'e4 d6 d4 Nf6 Nc3 g6',
    'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7', 'd4 d5 c4 c6 Nf3 Nf6 Nc3', 'd4 d5 c4 dxc4 Nf3 Nf6', 'd4 d5 Bf4 Nf6 e3', 'd4 Nf6 c4 e6 Nc3 Bb4', 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', 'd4 Nf6 c4 e6 Nf3 d5 Nc3',
    'c4 e5 Nc3 Nf6 Nf3 Nc6', 'c4 c5 Nf3 Nf6', 'Nf3 d5 g3 Nf6 Bg2 e6'
  ].map(l => l + ' ');
  const worth = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  // Does the move leave a piece (not a pawn) that can be taken for a material loss?
  function sacrifice(c, move) {
    c.move(move.san);
    const found = c.moves({ verbose: true }).some(x => {
      if (!x.captured || x.captured === 'p') return false;
      c.move(x.san);
      const back = c.moves({ verbose: true }).some(y => y.to === x.to);
      c.undo();
      return worth[x.captured] - (back ? worth[x.piece] : 0) - (worth[move.captured] || 0) >= 2;
    });
    c.undo();
    return found;
  }
  const percent = cp => 100 / (1 + Math.exp(-.00368 * cp));
  let evals = [], moves = [], seen = [], at = 0, playing = 0, imported = false, trying = false, picked = null, run = 0;
  const uci = m => m.from + m.to + (m.promotion || '');
  const position = n => { const c = new Chess(); moves.slice(0, n).forEach(m => c.move(m.san)); return c; };
  const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

  // Ask the engine about any position; the score is from White's side
  function look(list, c) {
    const sign = c.turn() === 'w' ? 1 : -1;
    if (c.game_over()) return Promise.resolve({ cp: c.in_checkmate() ? -sign * 10000 : 0 });
    return queue = queue.then(() => new Promise(done => {
      let info = { cp: 0 };
      searching = true;
      let second;
      onLine = l => {
        const m = l.match(/score (cp|mate) (-?\d+).*? pv (.+)/);
        if (m && / multipv 2 /.test(l)) { second = sign * (m[1] === 'mate' ? Math.sign(m[2]) * 10000 : +m[2]); return; }
        if (m && !/bound/.test(l)) info = { cp: sign * (m[1] === 'mate' ? Math.sign(m[2]) * (10000 - Math.abs(m[2])) : +m[2]), mate: m[1] === 'mate' ? sign * m[2] : 0, pv: m[3].split(' ') };
        if (l.startsWith('bestmove')) { searching = false; engine.postMessage('setoption name MultiPV value 1'); done({ ...info, second, best: l.split(' ')[1] }); }
      };
      for (const o of ['UCI_LimitStrength value false', 'Skill Level value 20', 'MultiPV value 2']) engine.postMessage('setoption name ' + o);
      engine.postMessage('position startpos' + (list.length ? ' moves ' + list.join(' ') : ''));
      engine.postMessage('go depth 16 movetime 8000');
    }));
  }

  // Rate one move and say why, in plain words
  function judge(fenGame, move, before, after) {
    const sign = move.color === 'w' ? 1 : -1;
    const chance = cp => 100 / (1 + Math.exp(-.00368 * sign * cp));
    const loss = chance(before.cp) - chance(after.cp);
    const best = before.best && fenGame.move({ from: before.best.slice(0, 2), to: before.best.slice(2, 4), promotion: before.best[4] });
    if (best) fenGame.undo();
    const same = before.best === uci(move);
    const missed = !same && loss >= 10 && sign * before.cp >= 200 && sign * after.cp > -100 && sign * after.cp < 150;
    const line = [...fenGame.history(), move.san].join(' ') + ' ';
    const book = loss < 10 && BOOK.some(l => l.startsWith(line));
    const brilliant = !book && loss < 2 && sign * after.cp >= -50 && sign * before.cp < 700 && sacrifice(fenGame, move);
    const previous = fenGame.history({ verbose: true }).pop();
    const great = !book && !brilliant && same && before.second !== undefined && !(previous && previous.captured && previous.to === move.to) && chance(before.cp) - chance(before.second) >= 15;
    const cap = v => Math.max(-1000, Math.min(1000, v));
    const pawns = sign * (cap(before.cp) - cap(after.cp)) / 100;
    const lostMate = !same && before.mate * sign > 0 && !(after.mate * sign > 0 || move.san.includes('#'));
    const givesMate = !same && after.mate * sign < 0 && !(before.mate * sign < 0);
    const label = book ? 'Book' : brilliant ? 'Brilliant' : great ? 'Great' : same ? 'Best move' : givesMate ? 'Blunder' : lostMate ? (sign * after.cp > 500 ? 'Miss' : 'Blunder') : missed ? 'Miss' : pawns < .15 ? 'Excellent' : pawns < .5 ? 'Good move' : pawns <= 1 ? 'Inaccuracy' : pawns <= 2.5 ? 'Mistake' : 'Blunder';
    const accuracy = same || book || brilliant ? 100 : Math.max(0, Math.min(100, 103.17 * Math.exp(-.0435 * Math.max(0, loss)) - 3.17));
    const why = [];
    if (book) why.push('A known opening move.');
    else if (brilliant) why.push('A sacrifice that works. The material comes back as attack or position.');
    else if (great) why.push('It was clearly the only strong move here.');
    else if (same || /Excellent|Good/.test(label)) {
      if (move.san.includes('#')) why.push('It is checkmate.');
      else if (move.captured) why.push(`It wins or trades a ${names[move.captured]}.`);
      else if (move.san.startsWith('O-O')) why.push('Castling makes the king safer.');
      else if (move.san.includes('+')) why.push('The check forces a reply.');
      else if (/[de][45]/.test(move.to)) why.push('It takes space in the centre.');
      else if ('nb'.includes(move.piece)) why.push('It brings a piece into the game.');
      else why.push('It keeps the position healthy.');
    } else {
      fenGame.move(move.san);
      const r = after.best && fenGame.move({ from: after.best.slice(0, 2), to: after.best.slice(2, 4), promotion: after.best[4] });
      if (lostMate) why.push('There was a forced checkmate here, and this misses it.');
      if (givesMate) why.push('This allows a forced checkmate.');
      else if (r) {
        const defended = fenGame.moves({ verbose: true }).some(y => y.to === r.to);
        const f = fenGame.fen().split(' '); f[1] = r.color; f[3] = '-';
        const hits = new Chess(f.join(' ')).moves({ square: r.to, verbose: true }).filter(x => x.captured && x.captured !== 'p' && worth[x.captured] > worth[r.piece]).length + (r.san.includes('+') ? 1 : 0);
        if (r.captured && !defended) why.push(`This hangs a ${names[r.captured]} on ${r.to}: ${r.san} takes it for free.`);
        else if (hits >= 2) why.push(`This allows a fork: ${r.san} attacks two targets at once.`);
        else if (r.captured) why.push(`This allows ${r.san}, taking the ${names[r.captured]} on ${r.to}.`);
        else why.push(`This gives the opponent a strong reply: ${r.san}.`);
      }
      if (r) fenGame.undo();
      fenGame.undo();
      if (best) why.push(`${best.san} was better.`);
    }
    return { label, accuracy, text: `${move.san}: ${label}. ${why.join(' ')}`, arrow: same || book || brilliant ? null : before.best };
  }

  function draw(c, arrow, last, label) {
    const arrows = [last && label && [last.from + last.to, KIND[label][1]], arrow && [arrow, '#3cc46b']].filter(Boolean);
    const b = view.querySelector('#rvb');
    b.innerHTML = '';
    const grid = c.board();
    for (let i = 0; i < 64; i++) {
      const n = flipped ? 63 - i : i, r = n >> 3, f = n % 8, s = 'abcdefgh'[f] + (8 - r), p = grid[r][f], e = document.createElement('button');
      e.className = 'sq' + ((r + f) % 2 ? ' d' : '') + (s === picked ? ' sel' : '') + (last && (s === last.from || s === last.to) ? ' last' : '');
      e.dataset.s = s; e.dataset.f = s[0]; e.dataset.r = s[1];
      if (p) e.innerHTML = `<span class="pc ${p.color}${p.type}">${G[p.type]}\uFE0E</span>`;
      if (label && s === last.to) e.insertAdjacentHTML('beforeend', `<span class="badge" style="background:${KIND[label][1]}">${KIND[label][0]}</span>`);
      e.onclick = () => tap(s);
      b.appendChild(e);
    }
    if (arrows.length) {
      const xy = s => { const x = 'abcdefgh'.indexOf(s[0]), y = 8 - s[1]; return flipped ? [7.5 - x, 7.5 - y] : [x + .5, y + .5]; };
      b.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 8 8">' + arrows.map(([m, colour]) => {
        const [x1, y1] = xy(m.slice(0, 2)), [x2, y2] = xy(m.slice(2, 4));
        return arrowSvg(x1, y1, x2, y2, colour);
      }).join('') + '</svg>');
    }
  }
  const text = t => view.querySelector('#rvt').textContent = t;

  function gauge(cp) {
    const e = view.querySelector('#rve');
    e.classList.toggle('flip', flipped);
    e.firstChild.style.height = percent(cp) + '%';
  }
  function step(n) {
    playing++;
    at = Math.max(0, Math.min(moves.length, n)); trying = false; picked = null;
    const v = at && seen[at - 1], m = at && moves[at - 1];
    view.querySelector('#rvh').textContent = `Game review: move ${at} of ${moves.length}`;
    draw(position(at), v && v.arrow, m, v && v.label);
    gauge(evals[at].cp);
    coach(at - 1); buttons(at - 1);
    view.querySelectorAll('#rvn button').forEach((b, i) => { b.classList.toggle('on', i === at - 1); if (i === at - 1) b.scrollIntoView({ block: 'nearest' }); });
    const x = view.querySelector('#rvx'), px = at / moves.length * 300;
    x.setAttribute('x1', px); x.setAttribute('x2', px);
    if (v) say(v.text);
  }
  function summary() {
    const side = view.querySelector('#rvs'), me = imported ? 'w' : human, them = me === 'w' ? 'b' : 'w';
    const of = c => seen.filter((v, i) => moves[i].color === c);
    const acc = c => { const l = of(c); return l.length ? (l.reduce((t, v) => t + v.accuracy, 0) / l.length).toFixed(1) : '-'; };
    const phases = [['Opening', 0, 20], ['Middlegame', 20, 60], ['Endgame', 60, 1e4]].map(([name, from, to]) => {
      const l = seen.filter((v, i) => i >= from && i < to && moves[i].color === me);
      return l.length ? `<span>${name} <b>${Math.round(l.reduce((t, v) => t + v.accuracy, 0) / l.length)}%</b></span>` : '';
    }).join('');
    const points = evals.map((e, i) => `${i / moves.length * 300},${70 - percent(e.cp) * .7}`).join(' ');
    side.innerHTML = `<div class="acc">${[me, them].map(c => `<div><b>${acc(c)}</b>${imported ? (c === 'w' ? 'White' : 'Black') : c === me ? 'Your' : 'Robot'} accuracy</div>`).join('')}</div><div class="phases">${phases}</div><svg id="rvg" viewBox="0 0 300 70" preserveAspectRatio="none" aria-label="Who was ahead"><polygon points="0,70 ${points} 300,70" fill="#f4f1ea"/><line id="rvx" y1="0" y2="70" stroke="#4fe3d0" stroke-width="2"/></svg><div id="rvn"></div><details><summary>All move ratings</summary><table><tr><th></th><th>${imported ? 'White' : 'You'}</th><th>${imported ? 'Black' : 'Robot'}</th></tr><tr><th>Accuracy</th><th>${acc(me)}</th><th>${acc(them)}</th></tr>` +
      Object.entries(KIND).map(([k, [icon, colour]]) => `<tr><td style="text-align:left;color:${colour}">${icon} ${k}</td><td>${of(me).filter(v => v.label === k).length}</td><td>${of(them).filter(v => v.label === k).length}</td></tr>`).join('') +
      `</table></details>`;
    side.querySelector('#rvg').onclick = e => { const r = e.currentTarget.getBoundingClientRect(); step(Math.round((e.clientX - r.left) / r.width * moves.length)); };
    const list = side.querySelector('#rvn');
    moves.forEach((m, i) => {
      if (i % 2 === 0) list.append(Object.assign(document.createElement('span'), { textContent: i / 2 + 1 + '.' }));
      const b = button('', () => step(i + 1));
      b.className = '';
      b.innerHTML = `<span style="color:${KIND[seen[i].label][1]}">${KIND[seen[i].label][0]}</span> ${m.san}`;
      list.append(b);
    });
  }
  addEventListener('keydown', e => {
    if (view.hidden || !seen.length) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); step(at + (e.key === 'ArrowLeft' ? -1 : 1)); }
  });
  async function tap(s) {
    if (!trying) return;
    const c = position(at - 1), p = c.get(s);
    if (p && p.color === c.turn()) { picked = s; return draw(c); }
    const move = picked && c.move({ from: picked, to: s, promotion: 'q' });
    if (!move) return;
    picked = null; trying = false;
    draw(c); text('Checking your move…');
    const id = run, list = moves.slice(0, at - 1).map(uci);
    const before = await look(list, position(at - 1)), after = await look([...list, uci(move)], c);
    if (id !== run) return;
    const v = judge(position(at - 1), move, before, after);
    draw(c, v.arrow, move, v.label); gauge(after.cp); text(v.text + ' Press ◀ or ▶ to carry on.'); say(v.text);
  }

  const box = document.createElement('textarea');
  box.id = 'rvp'; box.placeholder = 'Paste a PGN here to analyze any game';
  const analyze = button('Analyze game', () => {
    if (!result() && game.history().length) return warn('Finish your game before analyzing.');
    const c = new Chess(), pgn = box.value.replace(/\{[^}]*\}|\$\d+/g, '').trim();
    if (!pgn || /\[FEN /.test(pgn) || !c.load_pgn(pgn, { sloppy: true })) return warn('I could not read that PGN.');
    start(c.history({ verbose: true }));
  });
  bar.after(box, analyze);

  async function follow() {
    const v = at && evals[at], id = ++playing;
    if (!v || !v.pv) return;
    const c = position(at);
    for (const m of v.pv.slice(0, 6)) {
      const played = c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
      if (!played) break;
      draw(c, null, played);
      text('Follow-up: ' + c.history().slice(at).join(' '));
      await new Promise(r => setTimeout(r, 1100));
      if (id !== playing || view.hidden) return;
    }
  }

  const BAD = /Inacc|Mist|Miss|Blun/;
  const mineMove = i => imported || moves[i].color === human;
  const who = i => imported ? (i % 2 ? 'Black' : 'White') : moves[i].color === human ? 'You' : 'The robot';
  function tip(v, i) {
    if (/hangs|taking the/.test(v.text)) return 'Before you move, check which of your pieces can be taken.';
    if (/fork/.test(v.text)) return 'Watch for one enemy piece attacking two of yours.';
    if (/allows a forced/.test(v.text)) return 'Look at every check your opponent could give next.';
    if (/forced checkmate here/.test(v.text)) return 'Look at all your checks first. One led to mate.';
    return i < 20 ? 'In the opening, bring out knights and bishops, take the centre and castle.' : i < 60 ? 'Ask what your opponent wants to do before choosing a move.' : 'In the endgame, use your king and push passed pawns.';
  }
  const keys = () => seen.map((v, i) => i).filter(i => mineMove(i) && (BAD.test(seen[i].label) || /Brill|Great/.test(seen[i].label)));
  function coach(i) {
    const e = view.querySelector('#rvt');
    if (i < 0) {
      const bad = keys().filter(k => BAD.test(seen[k].label)), worst = [...bad].sort((a, b) => seen[a].accuracy - seen[b].accuracy)[0];
      e.innerHTML = worst === undefined ? '<b>Well played.</b><p>I found no clear mistakes. Press Key moment to see the highlights.</p>'
        : `<b>Let’s look at ${bad.length} moment${bad.length > 1 ? 's' : ''} to improve.</b><p>The biggest was move ${Math.floor(worst / 2) + 1}, ${moves[worst].san}.</p><p>💡 ${tip(seen[worst], worst)}</p><p>Press <b>Key moment</b> to start.</p>`;
      return;
    }
    const v = seen[i];
    e.innerHTML = `<b style="color:${KIND[v.label][1]}">${KIND[v.label][0]} ${v.label}</b><p>${who(i)} played ${v.text.replace(/: [^.]+\./, '.')}</p>` +
      (BAD.test(v.label) && mineMove(i) ? `<p>💡 ${tip(v, i)}</p><p>Press <b>Try again</b> to find a better move.</p>` : '');
  }
  function buttons(i) {
    const bad = i >= 0 && BAD.test(seen[i].label);
    view.querySelector('#try').hidden = !bad || !mineMove(i);
    view.querySelector('#why').hidden = !bad;
  }

  async function start(pasted) {
    if (!ready) return warn('Wait for the engine to finish loading.');
    if (!pasted && !result()) return warn('Finish the game first.');
    imported = !!pasted;
    moves = pasted || game.history({ verbose: true });
    if (!moves.length) return warn('There are no moves to review.');
    const id = ++run;
    view.hidden = false; seen = []; view.querySelector('#rvs').innerHTML = ''; gauge(0);
    const controls = view.querySelector('#rvc');
    controls.innerHTML = '';
    controls.append(button('Close', () => { run++; view.hidden = true; window.hush?.(); }));
    view.querySelector('#rvh').textContent = 'Analysing your game';
    draw(position(moves.length));
    const list = moves.map(uci), results = [];
    for (let n = 0; n <= moves.length; n++) {
      text(`Checking position ${n + 1} of ${moves.length + 1}…`);
      results[n] = await look(list.slice(0, n), position(n));
      if (id !== run) return;
    }
    seen = moves.map((m, i) => judge(position(i), m, results[i], results[i + 1]));
    const next = button('Key moment ▶', () => { const k = keys().find(i => i >= at); k === undefined ? (coach(-1), text('That was the last key moment. Good work going through them.')) : step(k + 1); });
    next.classList.add('main');
    const tryIt = button('Try again', () => { trying = true; picked = null; playing++; draw(position(at - 1)); text('Your turn. Click a piece, then a square.'); }); tryIt.id = 'try';
    const why = button('Show why', follow); why.id = 'why';
    controls.prepend(button('◀', () => step(at - 1)), button('▶', () => step(at + 1)), next, tryIt, why);
    evals = results;
    summary();
    step(0);
  }

  const banner = document.querySelector('#over div');
  banner?.append(button('Review', () => start()));
  const reviewRender = render;
  render = () => {
    reviewRender();
    open.hidden = !result();
    const n = game.history().length;
    if (n !== count) { count = n; if (/^Mate in/.test(caption)) window.showCaption(' '); }
  };
  try { if (!localStorage.getItem('chess-robot-reset-1')) { localStorage.setItem('chess-robot-reset-1', '1'); zero(); } } catch (e) {}
  render();

  // Rewind: look at earlier moves without taking anything back
  let back = null, known = game.history().length;
  const nav = document.createElement('div'); nav.className = 'row';
  const go = n => {
    const total = game.history().length;
    back = n >= total ? null : Math.max(0, n);
    sel = null; $('warn').textContent = ''; render();
  };
  const here = () => back === null ? game.history().length : back;
  nav.append(button('⏮', () => go(0)), button('◀', () => go(here() - 1)), button('▶', () => go(here() + 1)), button('⏭', () => go(Infinity)));
  ['First move', 'Back one move', 'Forward one move', 'Latest move'].forEach((t, i) => { nav.children[i].title = t; nav.children[i].setAttribute('aria-label', t); });
  // Once you have moved, the game settings stay locked until it ends (mate, draw, resignation or time)
  css.textContent += 'select:disabled,button.c:disabled{opacity:.4;cursor:not-allowed}#locked{font-size:12px;color:#93a4b8;margin:-4px 0 0}';
  const note = document.createElement('p');
  note.id = 'locked';
  note.textContent = 'Locked during a game. Finish it, resign or agree a draw.';
  $('level').closest('label').after(note);
  function lock() {
    const busy = !ended && !game.game_over() && game.history().length > (human === 'w' ? 0 : 1);
    ['level', 'side', 'time', 'new'].forEach(id => $(id).disabled = busy);
    note.hidden = !busy;
  }
  const liveRender = render;
  render = () => {
    const history = game.history({ verbose: true });
    if (history.length !== known) { known = history.length; back = null; } // a new move returns to the game
    liveRender();
    lock();
    if (back === null) return;
    const c = new Chess(), last = history[back - 1];
    history.slice(0, back).forEach(m => c.move(m.san));
    const squares = $('board').children;
    c.board().flat().forEach((p, i) => {
      const e = squares[flipped ? 63 - i : i], s = e.dataset.s;
      e.className = 'sq' + ((Math.floor(i / 8) + i) % 2 ? ' d' : '') + (last && (s === last.from || s === last.to) ? ' last' : '');
      e.innerHTML = p ? `<span class="pc ${p.color}${p.type}">${G[p.type]}\uFE0E</span>` : '';
    });
  };
  const livePress = press;
  press = s => back === null ? livePress(s) : warn('You are looking at an earlier move. Press ⏭ to carry on playing.');
  addEventListener('keydown', e => {
    if (!view.hidden || /SELECT|TEXTAREA|INPUT/.test(e.target.tagName) || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault(); go(here() + (e.key === 'ArrowLeft' ? -1 : 1));
  });

  // on phones the evaluation bar lies flat, so its width follows the height the game sets
  const fill = $('fill'), flat = () => { if (fill.style.getPropertyValue('--w') !== fill.style.height) fill.style.setProperty('--w', fill.style.height || '50%'); };
  new MutationObserver(flat).observe(fill, { attributes: true, attributeFilter: ['style'] });
  flat();

  // Side panel: only the everyday controls stay visible (voice.js adds its note after this)
  css.textContent += `aside>*{order:0!important}
aside button.c,#rvc button{padding:11px 14px;border-radius:12px;font-size:14px}
#new,#rvc .main,.row button.go{background:#4fe3d0;border-color:#4fe3d0;color:#08201d}
#more{border:1px solid var(--line);border-radius:12px;padding:10px}#more summary,#rvs summary{cursor:pointer;font-weight:600}
#more>:not(summary){margin-top:10px}#more textarea{width:100%}
#rvt p{margin:8px 0 0}#rvt>b{font-size:19px}#rvc [hidden]{display:none}`;
  const more = document.createElement('details');
  more.id = 'more';
  more.innerHTML = '<summary>More options</summary>';
  const label = id => $(id).closest('label'), scoreBox = [...document.querySelectorAll('aside>div')].find(d => d.textContent.includes('Draws'));
  // Only side, clock and the moves are shown. The rest stays on the page, hidden, because other code uses it.
  const unwanted = [$('flip'), label('voice'), box, analyze, bar.lastElementChild, scoreBox, $('graph')];
  unwanted.forEach(e => e && e.style.setProperty('display', 'none', 'important'));
  // voice always on for computers, never on phones or tablets (subtitles still show)
  $('voice').checked = !(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
  css.textContent += 'label:has(#voice)+small{display:none!important}#over{z-index:8}'; // the result box stays above the pieces
  more.append(label('side'), label('time'), $('pgn'), $('save').parentNode);
  const main = [$('face'), $('score'), $('say'), $('say').nextElementSibling, $('warn'), label('level'), note, $('new').parentNode, nav, bar, $('draw').parentNode, $('clocks'), $('taken'), more];
  document.querySelector('aside').append(...main);
  lock();
})();
