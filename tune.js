// Kokoro voice. Loads after features.js. The computer's voice is used until Kokoro is ready, or if it fails.
(() => {
  const VOICE = 'bm_george', SPEED = 0.95; // calm British male
  const code = `
    import { KokoroTTS } from 'https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/+esm';
    let tts, onGpu = false, queue = Promise.resolve(), latest = 0;
    async function load(gpu) {
      onGpu = gpu;
      tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
        device: gpu ? 'webgpu' : 'wasm', dtype: gpu ? 'fp32' : 'q8',
        progress_callback: p => p.status === 'progress' && p.file.endsWith('.onnx') &&
          postMessage({ type: 'load', percent: Math.round(p.progress) })
      });
    }
    const make = text => tts.generate(text, { voice: '${VOICE}', speed: ${SPEED} });
    onmessage = e => { latest = e.data.id; queue = queue.then(async () => {
      if (e.data.id < latest) return; // a newer line is waiting, so skip this one
      try {
        let out;
        try { out = await make(e.data.text); }
        catch (err) { if (!onGpu) throw err; await load(false); out = await make(e.data.text); }
        postMessage({ type: 'audio', id: e.data.id, data: out.audio, rate: out.sampling_rate });
      } catch (err) { postMessage({ type: 'fail', why: String(err) }); }
    }); };
    (async () => {
      try {
        let gpu = false;
        try { gpu = !!(navigator.gpu && await navigator.gpu.requestAdapter()); } catch (err) {}
        try { await load(gpu); } catch (err) { if (!gpu) throw err; await load(false); }
        postMessage({ type: 'ready' });
      } catch (err) { postMessage({ type: 'fail', why: String(err) }); }
    })();`;

  const note = document.createElement('small');
  voiceBox.parentNode.after(note);
  note.textContent = 'Loading Kokoro voice…';

  let worker, failed = false, ready = false, id = 0, busy = false, source = null, watchdog, madeAt = 0;
  const computerTalk = talk, computerHush = hush;
  function fail(why) {
    ready = busy = false;
    failed = true;
    clearTimeout(watchdog);
    worker?.terminate();
    note.textContent = 'Kokoro failed, using the computer voice. Reason: ' + String(why).slice(0, 150);
    console.warn('Kokoro:', why);
  }

  talk = function () {
    if (failed) {
      const waiting = pending;
      computerTalk();
      if (waiting && !pending) window.showCaption?.(last.text);
      return;
    }
    if (!ready) { window.showCaption?.(pending); pending = ''; return; } // text only while loading
    if (!pending || !voiceBox.checked) return;
    if (busy || window.speechSynthesis?.speaking) { talkTimer = setTimeout(talk, 250); return; }
    busy = true;
    last = { text: pending, at: Date.now() };
    worker.postMessage({ id: ++id, text: inWords(pending) });
    pending = '';
    madeAt = game.history().length;
    clearTimeout(watchdog);
    watchdog = setTimeout(() => fail('took too long'), 60000);
  };
  hush = function () {
    computerHush();
    clearTimeout(watchdog);
    id++; busy = false; // anything still being made is now out of date
    if (source) { source.onended = null; source.stop(); source = null; }
  };
  voiceBox.addEventListener('change', () => { if (!voiceBox.checked) hush(); });

  async function play(m) {
    if (m.id !== id) return;
    clearTimeout(watchdog);
    try {
      audio = audio || new AudioContext();
      // Chrome blocks sound until you have clicked on the page
      await Promise.race([audio.resume(), new Promise(r => setTimeout(r, 300))]);
      if (m.id !== id) return;
      if (/^Mate in/.test(last.text) && game.history().length !== madeAt) { busy = false; return; } // count is out of date
      window.showCaption?.(last.text);
      if (audio.state !== 'running' || !voiceBox.checked) { busy = false; return; }
      const buffer = audio.createBuffer(1, m.data.length, m.rate);
      buffer.copyToChannel(m.data, 0);
      source = audio.createBufferSource();
      source.buffer = buffer;
      source.connect(audio.destination);
      source.onended = () => { busy = false; source = null; };
      source.start();
    } catch (e) { busy = false; }
  }

  try {
    worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), { type: 'module' });
    worker.onerror = e => fail(e.message);
    worker.onmessage = e => {
      const m = e.data;
      if (m.type === 'load') note.textContent = `Downloading Kokoro voice… ${m.percent}%`;
      else if (m.type === 'ready') { ready = true; note.textContent = 'Kokoro voice ready.'; }
      else if (m.type === 'audio') play(m);
      else fail(m.why);
    };
  } catch (e) { fail(e.message); }
})();
