// Maia: neural nets trained on human games (CSSLab/maia-chess, GPL-3.0). Runs in plain JavaScript.
(() => {
  const NETS = { 1000: 1100, 1200: 1200, 1400: 1400, 1600: 1600, 1800: 1900 }, loaded = {};
  function* fields(b) { // minimal protobuf reader
    let i = 0;
    const num = () => { let r = 0, m = 1, c; do { c = b[i++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r; };
    while (i < b.length) {
      const k = num(), f = k >> 3, t = k & 7;
      if (t === 0) yield [f, num()];
      else if (t === 2) { const n = num(); yield [f, b.subarray(i, i += n)]; }
      else i += t === 5 ? 4 : 8;
    }
  }
  const msg = b => { const o = {}; for (const [f, v] of fields(b)) (o[f] = o[f] || []).push(v); return o; };
  function tensor(b) { // 16-bit values between a minimum and maximum
    const m = msg(b[0]), float = a => new DataView(a.buffer, a.byteOffset, 4).getFloat32(0, true);
    const lo = float(raw(b[0], 1)), hi = float(raw(b[0], 2)), p = m[3][0], out = new Float32Array(p.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = lo + (p[2 * i] | p[2 * i + 1] << 8) / 65535 * (hi - lo);
    return out;
  }
  function raw(b, field) { // the 4-byte float fields of a layer
    let i = 0;
    while (i < b.length) {
      const k = b[i++];
      if ((k & 7) === 5) { if (k >> 3 === field) return b.slice(i, i + 4); i += 4; }
      else { let n = 0, s = 0, c; do { c = b[i++]; n |= (c & 127) << s; s += 7; } while (c > 127); if ((k & 7) === 2) i += n; }
    }
    return new Uint8Array(4);
  }
  function block(b) { // convolution with batch normalisation folded into the weights
    const m = msg(b), w = tensor(m[1]);
    let bias = m[2] && tensor(m[2]);
    if (m[3]) {
      const mean = tensor(m[3]), dev = tensor(m[4]), gamma = m[5] && tensor(m[5]), beta = m[6] && tensor(m[6]);
      const out = mean.length, per = w.length / out;
      bias = new Float32Array(out);
      for (let o = 0; o < out; o++) {
        const s = (gamma ? gamma[o] : 1) / Math.sqrt(dev[o] + 1e-5);
        for (let k = 0; k < per; k++) w[o * per + k] *= s;
        bias[o] = (beta ? beta[o] : 0) - mean[o] * s;
      }
    }
    return { w, bias };
  }
  function conv({ w, bias }, x) {
    const ins = x.length / 64, outs = bias.length, y = new Float32Array(outs * 64);
    for (let o = 0; o < outs; o++) {
      y.fill(bias[o], o * 64, o * 64 + 64);
      for (let c = 0; c < ins; c++) for (let k = 0; k < 9; k++) {
        const v = w[(o * ins + c) * 9 + k], dr = (k / 3 | 0) - 1, df = k % 3 - 1;
        for (let r = Math.max(0, -dr); r < Math.min(8, 8 - dr); r++)
          for (let f = Math.max(0, -df); f < Math.min(8, 8 - df); f++) y[o * 64 + r * 8 + f] += v * x[c * 64 + (r + dr) * 8 + f + df];
      }
    }
    return y;
  }
  const relu = a => { for (let i = 0; i < a.length; i++) if (a[i] < 0) a[i] = 0; return a; };
  const dense = (w, b, x) => b.map((v, o) => x.reduce((t, xi, i) => t + w[o * x.length + i] * xi, v));
  async function load(n) {
    const r = await fetch(`maia-${n}.pb.gz`);
    if (!r.ok) throw new Error('Maia file missing');
    const bytes = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const W = msg(msg(bytes)[10][0]);
    return { input: block(W[1][0]), policy1: block(W[11][0]), policy: block(W[3][0]), res: W[2].map(b => {
      const m = msg(b), se = msg(m[3][0]);
      return { a: block(m[1][0]), b: block(m[2][0]), w1: tensor(se[1]), b1: tensor(se[2]), w2: tensor(se[3]), b2: tensor(se[4]) };
    }) };
  }
  function run(net, x) {
    let t = relu(conv(net.input, x));
    for (const L of net.res) {
      const y = conv(L.b, relu(conv(L.a, t))), C = y.length / 64;
      const pool = Array.from({ length: C }, (_, c) => y.subarray(c * 64, c * 64 + 64).reduce((a, v) => a + v) / 64);
      const s = dense(L.w2, L.b2, relu(dense(L.w1, L.b1, Float32Array.from(pool))));
      for (let i = 0; i < y.length; i++) {
        const c = i >> 6;
        y[i] = s.length > C ? y[i] * (1 / (1 + Math.exp(-s[c]))) + s[c + C] + t[i] : y[i] / (1 + Math.exp(-s[c])) + t[i];
      }
      t = relu(y);
    }
    return conv(net.policy, relu(conv(net.policy1, t)));
  }
  // The board as Maia sees it: always from the side to move, with the last 8 positions
  function planes(history) {
    const c = new Chess(), fens = [c.fen()];
    history.forEach(m => { c.move(m.san); fens.push(c.fen()); });
    const x = new Float32Array(112 * 64), now = c.fen().split(' '), us = now[1], seen = fens.map(f => f.split(' ').slice(0, 4).join(' '));
    for (let h = 0; h < 8 && h < fens.length; h++) {
      const at = fens.length - 1 - h;
      fens[at].split(' ')[0].split('/').forEach((row, i) => {
        let file = 0;
        for (const ch of row) {
          if (ch >= '1' && ch <= '8') { file += +ch; continue; }
          const colour = ch === ch.toUpperCase() ? 'w' : 'b', rank = us === 'w' ? 7 - i : i;
          x[(h * 13 + (colour === us ? 0 : 6) + 'pnbrqk'.indexOf(ch.toLowerCase())) * 64 + rank * 8 + file++] = 1;
        }
      });
      if (seen.indexOf(seen[at]) < at) x.fill(1, (h * 13 + 12) * 64, (h * 13 + 13) * 64);
    }
    const rights = us === 'w' ? ['Q', 'K', 'q', 'k'] : ['q', 'k', 'Q', 'K'];
    rights.forEach((r, i) => { if (now[2].includes(r)) x.fill(1, (104 + i) * 64, (105 + i) * 64); });
    if (us === 'b') x.fill(1, 108 * 64, 109 * 64);
    x.fill(now[4] / 99, 109 * 64, 110 * 64);
    x.fill(1, 111 * 64, 112 * 64);
    return x;
  }
  async function odds(n) {
    const net = await (loaded[n] = loaded[n] || load(n).catch(e => { delete loaded[n]; throw e; }));
    const out = run(net, planes(game.history({ verbose: true }))), score = {};
    MAIA_MAP.forEach((move, i) => { if (move >= 0) score[MAIA_MOVES[move]] = out[i]; });
    const flip = s => game.turn() === 'w' ? s : s[0] + (9 - s[1]);
    const list = game.moves({ verbose: true }).map(m => {
      let to = m.to;
      if (m.flags.includes('k')) to = 'h' + m.to[1];
      if (m.flags.includes('q')) to = 'a' + m.to[1];
      const promo = m.promotion && m.promotion !== 'n' ? m.promotion : '';
      return { uci: m.from + m.to + (m.promotion || ''), san: m.san, p: Math.exp(score[flip(m.from) + flip(to) + promo]) };
    });
    const total = list.reduce((t, m) => t + m.p, 0);
    list.forEach(m => m.p /= total);
    return list.sort((a, b) => b.p - a.p);
  }
  window.maiaOdds = odds;
  const stockfishHuman = humanMove;
  humanMove = async (id, rating) => {
    const n = NETS[rating];
    if (!n) return stockfishHuman(id, rating);
    try {
      const list = await odds(n), mate = list.find(m => m.san.includes('#'));
      if (mate) return mate.uci;
      // pick like a person would, leaving out the very unlikely moves
      const ok = list.filter(m => m.p >= list[0].p * .15).map(m => ({ ...m, w: m.p ** 1.4 }));
      let r = Math.random() * ok.reduce((t, m) => t + m.w, 0);
      return (ok.find(m => (r -= m.w) <= 0) || ok[0]).uci;
    } catch (e) { console.warn(e); return stockfishHuman(id, rating); }
  };
})();
