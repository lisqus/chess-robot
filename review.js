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
#rv{position:fixed;inset:0;z-index:20;background:#0e131a;color:var(--ink);overflow:auto;padding:16px;text-align:center}
#rv[hidden]{display:none}
#rvb{position:relative;display:grid;grid-template-columns:repeat(8,1fr);width:min(92vw,62vh);margin:10px auto}
#rvb .sq{aspect-ratio:1;min-width:0}
#rvb svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#rvt{max-width:560px;margin:8px auto;min-height:72px;font-size:17px}
#rv button.c{margin:4px}`;
  document.head.appendChild(css);
  const button = (text, run) => { const b = document.createElement('button'); b.className = 'c'; b.textContent = text; b.onclick = run; return b; };
  const bar = document.createElement('div'); bar.className = 'row';
  const open = button('Review game', () => start());
  bar.append(open, button('Reset score', zero));
  $('face').after(bar);

  const view = document.createElement('div');
  view.id = 'rv'; view.hidden = true;
  view.innerHTML = '<h2 id="rvh"></h2><div id="rvb"></div><div id="rvt" aria-live="polite"></div><div id="rvc"></div>';
  document.body.appendChild(view);

  let moves = [], seen = [], at = 0, trying = false, picked = null, run = 0;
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
      onLine = l => {
        const m = l.match(/score (cp|mate) (-?\d+).*? pv (.+)/);
        if (m && !/bound/.test(l)) info = { cp: sign * (m[1] === 'mate' ? Math.sign(m[2]) * (10000 - Math.abs(m[2])) : +m[2]), mate: m[1] === 'mate' ? sign * m[2] : 0, pv: m[3].split(' ') };
        if (l.startsWith('bestmove')) { searching = false; done({ ...info, best: l.split(' ')[1] }); }
      };
      for (const o of ['UCI_LimitStrength value false', 'Skill Level value 20']) engine.postMessage('setoption name ' + o);
      engine.postMessage('position startpos' + (list.length ? ' moves ' + list.join(' ') : ''));
      engine.postMessage('go movetime 500');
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
    const label = same ? 'Best move' : loss < 5 ? 'Good move' : loss < 10 ? 'Inaccuracy' : loss < 20 ? 'Mistake' : 'Blunder';
    const why = [];
    if (same || loss < 5) {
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
      if (after.mate && after.mate * sign < 0) why.push('It lets the opponent force mate.');
      else if (r?.captured) why.push(`It allows ${r.san}, taking the ${names[r.captured]} on ${r.to}.`);
      else if (r) why.push(`The opponent gets a strong reply: ${r.san}.`);
      if (r) fenGame.undo();
      fenGame.undo();
      if (best) why.push(before.mate * sign > 0 ? `${best.san} started a forced mate.` : best.captured ? `${best.san} was better, taking a ${names[best.captured]}.` : `${best.san} was better.`);
    }
    return { label, text: `${move.san}: ${label}. ${why.join(' ')}`, arrow: same ? null : before.best };
  }

  function draw(c, arrow) {
    const b = view.querySelector('#rvb');
    b.innerHTML = '';
    const grid = c.board();
    for (let i = 0; i < 64; i++) {
      const n = flipped ? 63 - i : i, r = n >> 3, f = n % 8, s = 'abcdefgh'[f] + (8 - r), p = grid[r][f], e = document.createElement('button');
      e.className = 'sq' + ((r + f) % 2 ? ' d' : '') + (s === picked ? ' sel' : '');
      if (p) e.innerHTML = `<span class="pc ${p.color}${p.type}">${G[p.type]}\uFE0E</span>`;
      e.onclick = () => tap(s);
      b.appendChild(e);
    }
    if (arrow) {
      const xy = s => { const x = 'abcdefgh'.indexOf(s[0]), y = 8 - s[1]; return flipped ? [7.5 - x, 7.5 - y] : [x + .5, y + .5]; };
      const [a, z] = [xy(arrow.slice(0, 2)), xy(arrow.slice(2, 4))];
      b.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 8 8"><defs><marker id="tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10z" fill="#3cc46b"/></marker></defs><line x1="${a[0]}" y1="${a[1]}" x2="${z[0]}" y2="${z[1]}" stroke="#3cc46b" stroke-width=".17" opacity=".85" marker-end="url(#tip)"/></svg>`);
    }
  }
  const text = t => view.querySelector('#rvt').textContent = t;

  function step(n) {
    at = Math.max(0, Math.min(moves.length, n)); trying = false; picked = null;
    view.querySelector('#rvh').textContent = `Review: move ${at} of ${moves.length}`;
    const v = at && seen[at - 1];
    draw(position(at), v && v.arrow);
    text(v ? v.text : 'Press Next to go through the game.');
    if (v) say(v.text);
  }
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
    draw(c, v.arrow); text(v.text + ' Press Undo to go back.'); say(v.text);
  }

  async function start() {
    if (!result() || !ready) return warn('Finish the game first.');
    moves = game.history({ verbose: true });
    if (!moves.length) return warn('There are no moves to review.');
    const id = ++run;
    view.hidden = false; seen = [];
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
    controls.prepend(button('◀ Back', () => step(at - 1)), button('Next ▶', () => step(at + 1)),
      button('Next mistake', () => { const i = seen.findIndex((v, i) => i >= at && moves[i].color === human && /Inacc|Mist|Blun/.test(v.label)); i < 0 ? text('No more mistakes of yours.') : step(i + 1); }),
      button('Try a better move', () => { if (!at) return; trying = true; picked = null; draw(position(at - 1)); text('Your turn: click a piece, then a square.'); }),
      button('Undo', () => step(at)));
    step(0);
    const mine = seen.filter((v, i) => moves[i].color === human), n = label => mine.filter(v => v.label === label).length;
    text(`Your game: ${n('Best move')} best, ${n('Good move')} good, ${n('Inaccuracy')} inaccurate, ${n('Mistake')} mistakes, ${n('Blunder')} blunders.`);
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
})();
