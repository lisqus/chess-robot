// Natural lines and a faster BEAST. Loads after features.js.
(() => {
  let previous = '';
  const one = list => previous = (l => l[Math.random() * l.length | 0])(list.filter(x => x !== previous));
  let lastBlunder = -99, warned = false;
  humanize = t => {
    let m;
    const n = game.history().length;
    if (n < 2) { lastBlunder = -99; warned = false; } // new game
    if (t === 'Good luck.') return one(["Let's play.", 'Your move.', 'Good luck.']);
    if ((m = t.match(/^Blunder\. (.+) was much stronger\.$/))) {
      if (n >= lastBlunder && n - lastBlunder < 10) return '';
      lastBlunder = n; return one([`You missed ${m[1]}.`, `Mistake. ${m[1]} was there.`, "You'll regret that."]);
    }
    if (t === 'Checkmate. You win!') return one(['Well played.', 'You got me. Good game.']);
    if (t === 'Checkmate. I win.') return one(['Checkmate. Good game.', "That's mate."]);
    if ((m = t.match(/checkmate you in (\d+)|Checkmate in (\d+)/i)) || /I will win|keep fighting/.test(t)) {
      if (warned) return '';
      warned = true; const k = m && +(m[1] || m[2]);
      return k ? `Mate in ${k}.` : one(["You're in trouble.", "I'm winning this."]);
    }
    if (/queen/i.test(t) && /Noooo|needed that/.test(t)) return one(['My queen. Nicely done.', 'That hurts.']);
    if (/queen/i.test(t) && /Thank you|Got your/.test(t)) return one(["I'll take the queen.", "There goes your queen."]);
    // small talk: stay quiet
    if (/^(Solid move\.|Inaccurate\.|Check!$)/.test(t) || /using that|you got one|^Ouch\.$|I will take that, thanks|^Yoink|One for me/.test(t)) return '';
    return t; // hints, draws, resigning and results still show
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
    if (go === 'go movetime 1200') return engineSearch(id, opts, 'go movetime 400', onInfo); // quick first look
    if (!(ms > 0) || !onInfo) return engineSearch(id, opts, go, onInfo);
    const played = game.history({ verbose: true }).map(x => x.from + x.to + (x.promotion || ''));
    const line = BOOK.find(l => l.length > played.length && played.every((x, i) => x === l[i]));
    if (line) return Promise.resolve({ best: line[played.length] });
    let move, since = 0, start = 0, stopped = false;
    return engineSearch(id, opts, 'go movetime ' + Math.min(ms, 12000), i => {
      onInfo(i);
      start = start || Date.now();
      if (i.pv[0] !== move) { move = i.pv[0]; since = i.depth; }
      else if (!stopped && id === gen && i.depth - since >= 5 && Date.now() - start >= 2500) { stopped = true; engine.postMessage('stop'); }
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
