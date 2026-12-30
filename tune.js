// Natural lines and a faster BEAST. Loads after features.js.
(() => {
  let previous = '';
  const one = list => previous = (l => l[Math.random() * l.length | 0])(list.filter(x => x !== previous));
  let lastTaunt = -99, lastMate = 0, seen = 0;
  const some = (chance, list) => Math.random() < chance ? one(list) : '';
  humanize = t => {
    let m;
    const n = game.history().length;
    if (n < 2 || n < seen) { lastTaunt = -99; lastMate = 0; } // new game or undo
    seen = n;
    if (/forced mate/i.test(t)) return ''; // never tell the player they have a mate
    if ((m = t.match(/checkmate you in (\d+)|Checkmate in (\d+)/i))) { // only the robot's mates
      const k = +(m[1] || m[2]);
      if (k === lastMate) return '';
      lastMate = k;
      const line = one([`Mate in ${k}.`, `Mate in ${k}. Pointless.`]);
      hush(); // cut off older talk so the count is current
      window.showCaption?.(line);
      return line;
    }
    if (t === 'Good luck.') return one(["Sit down. This won't take long.", "Begin. Try not to disappoint me.", "Your move. Make it count."]);
    if ((m = t.match(/^(Blunder|Inaccurate)\. (?:I preferred )?(.+?)(?: was much stronger)?\.$/))) {
      const better = m[2].includes('#') ? '' : ` ${m[2]} was there.`;
      return m[1] === 'Blunder' ? one([`Terrible.${better}`, `That was careless.${better}`, `You just threw that away.${better}`])
        : one([`Weak.${better}`, `Sloppy.${better}`, `Is that your best?${better}`]);
    }
    if (t === 'Solid move.') return some(.45, ["Adequate.", "Acceptable. It won't save you.", "Fine. I expected it.", "You're only delaying this."]);
    if (t === 'Check!') return game.turn() === human ? one(["Check. Run.", "Check. Your king is exposed.", "Check. Hide while you can."]) : one(["A check. Is that all?", "That changes nothing."]);
    if (t === 'Checkmate. You win!') return one(["You won. Enjoy it. It won't happen twice.", "Well played. I want a rematch."]);
    if (t === 'Checkmate. I win.') return one(["Checkmate. As expected.", "Checkmate. You never had a chance."]);
    if (/I will win|keep fighting/.test(t)) {
      if (n - lastTaunt < 8) return '';
      lastTaunt = n; return one(["This game is over. You just don't know it.", "You're being crushed.", "Keep playing. It changes nothing."]);
    }
    if (/queen/i.test(t) && /Noooo|needed that/.test(t)) return one(["Take it. You'll still lose.", "Enjoy my queen while you can."]);
    if (/queen/i.test(t) && /Thank you|Got your/.test(t)) return one(["Your queen is mine. Pathetic.", "No queen. No hope."]);
    if (/using that|you got one|^Ouch\.$/.test(t)) return some(.7, ["A small loss.", "You'll pay for that.", "Lucky."]);
    if (/I will take that, thanks|^Yoink|One for me/.test(t)) return some(.7, ["Mine.", "Careless of you.", "Another one gone."]);
    return t;
  };

  // Opening moves BEAST can play instantly
  const BOOK = [
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6',
    'e2e4 e7e6 d2d4 d7d5 b1c3 g8f6',
    'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5',
    'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c4d5 e6d5 c1g5 f8e7',
    'd2d4 g8f6 c2c4 e7e6 g1f3 d7d5 b1c3 f8e7',
    'c2c4 e7e5 b1c3 g8f6 g1f3 b8c6',
    'g1f3 d7d5 g2g3 g8f6 f1g2 e7e6'
  ].map(l => l.split(' '));

  const engineSearch = search;
  search = function (id, opts, go, onInfo) {
    if ($('level').value !== 'beast' || game.turn() === human) return engineSearch(id, opts, go, onInfo);
    const ms = +(go.match(/movetime (\d+)/) || [])[1];
    if (go === 'go movetime 1200') return engineSearch(id, opts, go, onInfo).then(r => r?.type === 'mate' ? engineSearch(id, opts, 'go movetime 2500', onInfo) : r);
    if (!(ms > 0) || !onInfo) return engineSearch(id, opts, go, onInfo);
    const played = game.history({ verbose: true }).map(x => x.from + x.to + (x.promotion || ''));
    const line = BOOK.find(l => l.length > played.length && played.every((x, i) => x === l[i]));
    if (line) return Promise.resolve({ best: line[played.length] });
    let move, since = 0, start = 0, stopped = false;
    return engineSearch(id, opts, 'go movetime ' + Math.min(ms, 25000), i => {
      onInfo(i);
      start = start || Date.now();
      if (i.pv[0] !== move) { move = i.pv[0]; since = i.depth; }
      else if (!stopped && id === gen && i.depth - since >= 8 && Date.now() - start >= 6000) { stopped = true; engine.postMessage('stop'); }
    });
  };
})();

// Your check sound (check.mp3). The old chime plays if it cannot load.
(async () => {
  try {
    const r = await fetch('check.mp3');
    if (!r.ok) return;
    audio = audio || new AudioContext();
    samples.check = await audio.decodeAudioData(await r.arrayBuffer());
  } catch (e) {}
})();
const soundBeep = beep;
beep = (f, d) => f === 880 && samples.check ? playSample(samples.check) : soundBeep(f, d);

// Hide the score when it would show that the player has a forced mate
const tunedEval = showEval;
showEval = i => {
  const mine = i.type === 'mate' && (white(i) > 0) === (human === 'w');
  const height = $('fill').style.height;
  tunedEval(i);
  if (mine) { $('score').textContent = 'Score hidden'; $('fill').style.height = height; }
};

// Subtitles: one box that shows the line being spoken and stays until the next one
(() => {
  const box = document.createElement('div');
  box.setAttribute('aria-hidden', 'true');
  box.style.cssText = 'min-height:52px;padding:10px 12px;border-left:4px solid var(--led);background:#10161e;color:var(--ink);border-radius:8px;font-size:17px';
  $('say').after(box);
  Object.assign($('say').style, { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', opacity: 0 });
  window.showCaption = t => { if (t) box.textContent = t; };
  showCaption($('say').textContent);
  new MutationObserver(() => {
    if (!voiceBox.checked || !window.speechSynthesis) showCaption($('say').textContent);
  }).observe($('say'), { childList: true });
})();

// 1-minute games only: the robot moves at a human pace, faster when its clock is low
(() => {
  const bullet = () => $('time').value === '1';
  const low = () => clock[game.turn()] < 15;
  const wait = window.setTimeout.bind(window);
  const normalSearch = search;
  search = function (id, opts, go, onInfo) {
    if (!bullet() || game.turn() === human) return normalSearch(id, opts, go, onInfo);
    const first = go === 'go movetime 1200';
    const cap = low() ? 100 : first ? 150 : 400;
    const short = go.startsWith('go depth') ? `${go} movetime ${cap}` : `go movetime ${Math.min(cap, +go.split(' ').pop())}`;
    const result = normalSearch(id, opts, short, onInfo);
    if (first || !['max', 'beast'].includes($('level').value)) return result;
    const pace = new Promise(r => wait(r, low() ? 150 : 600 + Math.random() * 900));
    return Promise.all([result, pace]).then(x => x[0]);
  };
  // the "Hmm" pause on the numbered levels
  window.setTimeout = (f, ms, ...rest) =>
    wait(f, bullet() && $('think').textContent === 'Hmm…' && String(f).includes('[native code]') ?
      (low() ? 100 : 400 + Math.random() * 1000) : ms, ...rest);
})();

// Arrows like chess.com: right-drag (or hold Option and drag). Click the board to clear.
(() => {
  const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  layer.setAttribute('viewBox', '0 0 8 8');
  layer.style.cssText = 'position:absolute;pointer-events:none;z-index:6';
  $('play').appendChild(layer);
  let arrows = [], from = null, moves = game.history().length;

  const point = s => {
    let x = 'abcdefgh'.indexOf(s[0]), y = 8 - s[1];
    if (flipped) { x = 7 - x; y = 7 - y; }
    return [x + .5, y + .5];
  };
  function draw() {
    const b = $('board');
    Object.assign(layer.style, { left: b.offsetLeft + 'px', top: b.offsetTop + 'px', width: b.offsetWidth + 'px', height: b.offsetHeight + 'px' });
    layer.innerHTML = arrows.map(a => {
      const [x1, y1] = point(a.from), [x2, y2] = point(a.to);
      if (a.from === a.to) return `<circle cx="${x1}" cy="${y1}" r=".45" fill="none" stroke="${a.colour}" stroke-width=".08" opacity=".85"/>`;
      const length = Math.hypot(x2 - x1, y2 - y1), angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI, end = length - .45;
      return `<path transform="translate(${x1} ${y1}) rotate(${angle})" d="M.3 -.09H${end}V-.24L${length} 0L${end} .24V.09H.3Z" fill="${a.colour}" opacity=".8"/>`;
    }).join('');
  }
  const square = e => document.elementsFromPoint(e.clientX, e.clientY).find(x => x.dataset?.s)?.dataset.s;
  $('play').addEventListener('pointerdown', e => {
    if (!e.target.closest('#board')) return;
    if (e.button === 2 || e.altKey || e.ctrlKey) { e.preventDefault(); e.stopPropagation(); from = square(e); }
    else { arrows = []; draw(); }
  }, true);
  addEventListener('pointerup', e => {
    if (!from) return;
    const to = square(e);
    if (to) {
      const same = arrows.findIndex(a => a.from === from && a.to === to);
      same < 0 ? arrows.push({ from, to, colour: '#ffaa00' }) : arrows.splice(same, 1); // draw again to remove
      draw();
    }
    from = null;
  });
  $('board').addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('resize', draw);

  const arrowRender = render;
  render = () => {
    arrowRender();
    if (game.history().length !== moves) { moves = game.history().length; arrows = []; }
    draw();
  };

  // "Get a hint" now shows a green arrow too
  const oldHint = $('hint').onclick;
  $('hint').onclick = async () => {
    const before = game.fen();
    let best;
    const current = search;
    search = (...args) => current(...args).then(r => (best = r?.best, r));
    const running = oldHint();
    search = current;
    await running;
    if (best && game.fen() === before) { arrows = [{ from: best.slice(0, 2), to: best.slice(2, 4), colour: '#3cc46b' }]; draw(); }
  };
})();
