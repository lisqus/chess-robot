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
    if (t === 'Good luck.') return one(["Alright, sit down. This won't take long.", "Okay, let's see what you've got.", "Oh, you again? Fine, go ahead."]);
    if ((m = t.match(/^(Blunder|Inaccurate)\. (?:I preferred )?(.+?)(?: was much stronger)?\.$/))) {
      const better = m[2].includes('#') ? '' : ` ${m[2]} was there.`;
      return m[1] === 'Blunder' ? one([`Oh no. What was that?${better}`, `Wait, seriously? You're just giving it away?${better}`, `Yikes. I'd take that one back if I were you.${better}`])
        : one([`Hmm, not your finest.${better}`, `Eh, that's a bit sloppy.${better}`, `Really? That's the one you picked?${better}`]);
    }
    if (t === 'Solid move.') return some(.5, ["Okay, not bad, I guess.", "Fine, that was decent.", "Alright, you're actually awake.", "Huh. Somebody's been practising."]);
    if (t === 'Check!') return game.turn() === human ? one(["Check! Go on, run.", "That's check. Your king looks nervous.", "Check. Where are you going to hide now?"]) : one(["Oh, a check. Cute.", "Okay, okay, I see you. Still not worried."]);
    if (t === 'Checkmate. You win!') return one(["Okay, wow, you got me. Rematch, right now.", "Alright, that was actually good. Don't get used to it."]);
    if (t === 'Checkmate. I win.') return one(["And that's checkmate. Good game, well, for me.", "Checkmate! Don't look so surprised."]);
    if (/I will win|keep fighting/.test(t)) {
      if (n - lastTaunt < 4) return '';
      lastTaunt = n; return one(["This game is over. You just don't know it.", "You're being crushed.", "Keep playing. It changes nothing."]);
    }
    if (/queen/i.test(t) && /Noooo|needed that/.test(t)) return one(["Take it. You'll still lose.", "Enjoy my queen while you can."]);
    if (/queen/i.test(t) && /Thank you|Got your/.test(t)) return one(["Your queen is mine. Pathetic.", "No queen. No hope."]);
    if (/using that|you got one|^Ouch\.$/.test(t)) return some(1, ["Enjoy it. It's all you'll get.", "A small loss.", "You'll pay for that.", "Lucky."]);
    if (/I will take that, thanks|^Yoink|One for me/.test(t)) return some(1, ["Were you using that?", "Thanks for the donation.", "Mine.", "Careless of you.", "Another one gone."]);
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
      else if (!stopped && id === gen && i.depth - since >= 8 && Date.now() - start >= 15000) { stopped = true; engine.postMessage('stop'); }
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
      return arrowSvg(x1, y1, x2, y2, a.colour);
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
})();

// One arrow, bent into an L for knight moves (long leg first). Also used by the review.
function arrowSvg(x1, y1, x2, y2, colour) {
  const points = [[x1, y1]];
  if (Math.abs((x2 - x1) * (y2 - y1)) === 2) points.push(Math.abs(x2 - x1) === 2 ? [x2, y1] : [x1, y2]);
  const [px, py] = points[points.length - 1], length = Math.hypot(x2 - px, y2 - py), ux = (x2 - px) / length, uy = (y2 - py) / length;
  const bx = x2 - ux * .42, by = y2 - uy * .42;
  return `<g opacity=".8"><polyline points="${[...points, [bx, by]].join(' ')}" fill="none" stroke="${colour}" stroke-width=".18"/><polygon points="${x2},${y2} ${bx - uy * .26},${by + ux * .26} ${bx + uy * .26},${by - ux * .26}" fill="${colour}"/></g>`;
}

// Extra trash talk: after the robot's moves, and when you take too long
(() => {
  const yours = ["Ooh, bold choice.", "Interesting. Wrong, but interesting.", "Hmm, okay, I see what you're doing.", "Are you sure about that? Too late now.", "That's it? That's the move?",
    "Alright, not what I expected.", "You took your time for that one?", "Cute. Let me think.", "Oh, we're doing this now?", "I've got a feeling about that one, and it's not good for you."];
  const after = ["Your pieces look a bit lonely over there.", "I'm just warming up, by the way.", "Think carefully. Or don't, that works for me too.", "This is the fun part, for me anyway.", "Go ahead, I'll pretend I'm not watching.",
    "Tell me you saw that. Please.", "You're doing great. I'm lying.", "I could do this all day.", "Alright, your turn.", "Go on, impress me.", "I like this. I like this a lot.", "Hmm, let's see you get out of that one.", "Take your time, I'm comfy.",
    "You didn't see that coming, did you?", "Honestly, I've had tougher games.", "So, what's the plan? Is there a plan?", "No pressure. Okay, maybe a little.", "I'd be worried if I were you."];
  const took = ["I'll just take that. Thanks.", "Oh, did you need that?", "Mine now. Sorry, not sorry.", "Yeah, that was never going to survive."];
  const checked = ["Check! Wake up over there.", "That's check. Your move, if you can find one.", "Check. Feeling the heat yet?"];
  const castled = ["Just tucking my king in. Safety first.", "Castled. Good luck getting to me now."];
  const slow = ["Uh, are you still there?", "Any day now, seriously.", "I could've made a sandwich by now.", "Staring at it won't fix it, you know.",
    "Just pick one. They're all bad anyway.", "Did you fall asleep on me?", "Come on, I'm growing old over here.", "Okay, now you're just stalling."];
  // Your own recordings: taunt1.m4a, taunt2.m4a ... (or .mp3), up to 20
  const clips = [];
  (async () => {
    for (let n = 1; n <= 20; n++) {
      let found = false;
      for (const ext of ['m4a', 'mp3']) {
        try {
          const r = await fetch(`taunt${n}.${ext}`);
          if (!r.ok) continue;
          audio = audio || new AudioContext();
          clips.push(await audio.decodeAudioData(await r.arrayBuffer()));
          found = true; break;
        } catch (e) {}
      }
      if (!found) break;
    }
  })();
  let last = '', spoke = 0, idle;
  const taunt = list => {
    if (clips.length) { // never the same recording twice in a row
      const others = clips.filter(c => c !== last);
      hush(); playSample(last = others[Math.random() * others.length | 0] || clips[0]); return;
    }
    const l = list.filter(x => x !== last); say(last = l[Math.random() * l.length | 0]); };
  const mine = () => !ended && !game.game_over() && game.turn() === human;
  new MutationObserver(() => spoke = Date.now()).observe($('say'), { childList: true });
  const wait = () => { clearTimeout(idle); idle = setTimeout(() => { if (mine() && !document.hidden) { taunt(slow); wait(); } }, 8000); };
  const talkingApply = apply;
  apply = mv => {
    const robot = game.turn() !== human, done = talkingApply(mv);
    if (done && robot) {
      const at = game.history().length;
      setTimeout(() => { if (!mine() || game.history().length !== at || Date.now() - spoke <= 1500) return;
        const m = game.history({ verbose: true }).pop();
        if (m.captured) taunt(took); else if (game.in_check()) taunt(checked); else if (m.flags.includes('k') || m.flags.includes('q')) taunt(castled); else if (Math.random() < .7) taunt(after); }, 1800);
      wait();
    } else if (done) {
      clearTimeout(idle);
      const at = game.history().length;
      setTimeout(() => { if (!ended && !game.game_over() && game.history().length === at && Date.now() - spoke > 1500 && Math.random() < .65) taunt(yours); }, 250);
    }
    return done;
  };
})();
