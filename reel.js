// Montage d'un reel vertical dans le navigateur : photos et vidéos, titre, carte de fin, musique générée.
// Tout est calculé sur le téléphone ; la musique est synthétisée ici, donc libre de droits.
(() => {
  const W = 720, H = 1280, FPS = 30;
  // Coupes rapides : les reels courts et rythmés sont regardés jusqu'au bout (signal n°1 de l'algorithme)
  const PHOTO_S = 1.9, VIDEO_MAX_S = 4, END_S = 2, MAX_S = 20;

  const loadImg = url => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
  const loadVideo = url => new Promise((ok, ko) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    v.onloadeddata = () => ok(v); v.onerror = () => ko(new Error('vidéo illisible'));
  });

  function pickMime() {
    const list = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    return list.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  }

  // Fond flou pré-calculé une fois par photo (rapide à redessiner ensuite)
  function blurredBg(img) {
    const c = document.createElement('canvas'); c.width = W / 4; c.height = H / 4;
    const x = c.getContext('2d');
    const s = Math.max(c.width / img.width, c.height / img.height);
    x.filter = 'blur(10px) brightness(0.7)';
    x.drawImage(img, (c.width - img.width * s) / 2, (c.height - img.height * s) / 2, img.width * s, img.height * s);
    return c;
  }

  function drawCover(x, src, sw, sh, zoom) {
    const s = Math.max(W / sw, H / sh) * zoom;
    x.drawImage(src, (W - sw * s) / 2, (H - sh * s) / 2, sw * s, sh * s);
  }

  function wrap(x, text, maxW) {
    const words = text.split(/\s+/), lines = []; let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line);
    return lines.slice(0, 3);
  }

  function pill(x, text, cx, cy, bg, fg, size) {
    x.font = `700 ${size}px Montserrat, sans-serif`; x.textAlign = 'center';
    const w = x.measureText(text).width + size * 1.2, h = size * 1.7;
    x.fillStyle = bg; x.beginPath(); x.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2); x.fill();
    x.fillStyle = fg; x.fillText(text, cx, cy + size * 0.36);
  }
  function bold(x, lines, cy, size) {
    x.font = `800 ${size}px Montserrat, sans-serif`; x.textAlign = 'center'; x.lineJoin = 'round';
    lines.forEach((l, i) => { const y = cy + i * size * 1.15; x.lineWidth = size / 5; x.strokeStyle = 'rgba(0,0,0,.85)'; x.strokeText(l, W / 2, y); x.fillStyle = '#fff'; x.fillText(l, W / 2, y); });
  }

  // ---------- Musique ----------
  const NOTES = { A2: 110, F2: 87.31, C3: 130.81, G2: 98, A3: 220, C4: 261.63, E4: 329.63, F3: 174.61, A4: 440, G3: 196, B3: 246.94, D4: 293.66, G4: 392 };
  const CHORDS = [['A2', ['A3', 'C4', 'E4']], ['F2', ['F3', 'A3', 'C4']], ['C3', ['G3', 'C4', 'E4']], ['G2', ['G3', 'B3', 'D4']]];
  function music(ac, dest, dur, style) {
    if (style === 'none') return;
    const master = ac.createGain(); master.gain.value = 0.0001; master.connect(dest);
    const t0 = ac.currentTime + 0.05;
    master.gain.exponentialRampToValueAtTime(0.55, t0 + 0.8);
    master.gain.setValueAtTime(0.55, t0 + Math.max(1, dur - 1.6));
    master.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    const beat = 60 / (style === 'beat' ? 100 : 80), bar = beat * 4;
    const noise = ac.createBuffer(1, ac.sampleRate * 0.1, ac.sampleRate);
    const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const env = (g, t, a, peak, r) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + r); };
    for (let b = 0, t = t0; t < t0 + dur; b++, t += bar) {
      const [root, chord] = CHORDS[b % CHORDS.length];
      // Nappe douce
      for (const n of chord) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'triangle'; o.frequency.value = NOTES[n]; o.connect(g); g.connect(master);
        env(g, t, 0.4, 0.07, bar - 0.3); o.start(t); o.stop(t + bar + 0.2);
      }
      // Arpège léger
      for (let k = 0; k < 8; k++) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = NOTES[chord[k % 3]] * 2; o.connect(g); g.connect(master);
        const tt = t + k * beat / 2; env(g, tt, 0.01, 0.05, beat * 0.45); o.start(tt); o.stop(tt + beat);
      }
      // Basse
      for (const k of [0, 2]) {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = NOTES[root]; o.connect(g); g.connect(master);
        const tt = t + k * beat; env(g, tt, 0.02, 0.22, beat * 1.6); o.start(tt); o.stop(tt + beat * 2);
      }
      if (style !== 'beat') continue;
      for (let k = 0; k < 4; k++) {
        // Grosse caisse
        const o = ac.createOscillator(), g = ac.createGain(), tt = t + k * beat;
        o.frequency.setValueAtTime(140, tt); o.frequency.exponentialRampToValueAtTime(45, tt + 0.15);
        o.connect(g); g.connect(master); env(g, tt, 0.005, 0.5, 0.2); o.start(tt); o.stop(tt + 0.3);
        // Charleston sur les contretemps
        const s = ac.createBufferSource(), f = ac.createBiquadFilter(), hg = ac.createGain(), th = tt + beat / 2;
        s.buffer = noise; f.type = 'highpass'; f.frequency.value = 7000;
        s.connect(f); f.connect(hg); hg.connect(master); env(hg, th, 0.002, 0.08, 0.05); s.start(th); s.stop(th + 0.1);
      }
    }
  }

  // ---------- Montage ----------
  async function makeReel({ items, title, subs = [], cta = '', tags = [], place = '', site, logo, brandColor, style, onProgress, audioContext }) {
    const mime = pickMime();
    if (!mime) throw new Error('ce navigateur ne sait pas enregistrer de vidéo');
    // Préparer les clips
    const clips = []; let total = 0;
    for (const it of items) {
      if (total >= MAX_S - END_S) break;
      if (it.kind === 'image') {
        const img = await loadImg(it.url);
        clips.push({ kind: 'image', img, bg: img.width / img.height > 0.7 ? blurredBg(img) : null, dur: PHOTO_S });
        total += PHOTO_S;
      } else {
        const v = await loadVideo(it.url);
        const d = Math.min(VIDEO_MAX_S, v.duration || VIDEO_MAX_S, MAX_S - END_S - total);
        clips.push({ kind: 'video', v, dur: d }); total += d;
      }
    }
    if (!clips.length) throw new Error('aucun média');
    const dur = total + END_S;

    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    const ac = audioContext || new AudioContext();
    if (ac.state === 'suspended') await ac.resume().catch(() => {});
    const dest = ac.createMediaStreamDestination();
    music(ac, dest, dur, style);
    const stream = new MediaStream([...c.captureStream(FPS).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1500000, audioBitsPerSecond: 96000 });
    const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const done = new Promise(r => rec.onstop = r);

    let ci = -1, clipStart = 0;
    const startAt = performance.now();
    rec.start(500);
    await new Promise(resolve => {
      const frame = () => {
        const t = (performance.now() - startAt) / 1000;
        onProgress && onProgress(Math.min(1, t / dur));
        if (t >= dur) { resolve(); return; }
        // Clip courant
        let acc = 0, idx = clips.length;
        for (let i = 0; i < clips.length; i++) { if (t < acc + clips[i].dur) { idx = i; break; } acc += clips[i].dur; }
        if (idx !== ci) {
          if (ci >= 0 && clips[ci] && clips[ci].kind === 'video') clips[ci].v.pause();
          ci = idx; clipStart = acc;
          if (clips[ci] && clips[ci].kind === 'video') { clips[ci].v.currentTime = 0; clips[ci].v.play().catch(() => {}); }
        }
        const lt = t - clipStart;
        x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
        if (ci < clips.length) {
          const cl = clips[ci], p = lt / cl.dur;
          if (cl.kind === 'image') {
            if (cl.bg) {
              x.drawImage(cl.bg, 0, 0, W, H);
              const z = 1 + 0.08 * p, w = W * z, h = w * cl.img.height / cl.img.width;
              x.drawImage(cl.img, (W - w) / 2, (H - h) / 2, w, h);
            } else drawCover(x, cl.img, cl.img.width, cl.img.height, 1 + 0.1 * p);
          } else drawCover(x, cl.v, cl.v.videoWidth || W, cl.v.videoHeight || H, 1);
          // Fondu entre clips
          const fade = Math.min(lt, cl.dur - lt);
          if (fade < 0.25) { x.fillStyle = `rgba(0,0,0,${(1 - fade / 0.25) * 0.6})`; x.fillRect(0, 0, W, H); }
          // Accroche choc visible dès la 1re image (pas de fondu : les 2 premières secondes décident de tout)
          if (title && t < 2.6) {
            x.font = '800 66px Montserrat, sans-serif';
            const lines = wrap(x, title.toUpperCase(), W - 90);
            const pop = t < 0.15 ? 0.9 + t : 1;
            x.save(); x.translate(W / 2, H * 0.3); x.scale(pop, pop); x.translate(-W / 2, -H * 0.3);
            bold(x, lines, H * 0.3 - (lines.length - 1) * 38, 66);
            x.restore();
          } else if (subs[ci]) {
            // Sous-titre par plan : le reel se comprend sans le son
            x.font = '800 50px Montserrat, sans-serif';
            bold(x, wrap(x, subs[ci], W - 110), H * 0.72, 50);
          }
          // Stickers : lieu, puis comptes tagués (un par plan, en rotation)
          if (place) pill(x, '📍 ' + place, W / 2, H * 0.86, 'rgba(255,255,255,.92)', '#1f2a26', 30);
          if (tags.length && t > 2.6) pill(x, tags[ci % tags.length], W / 2, H * 0.86 + 66, 'rgba(0,0,0,.55)', '#fff', 28);
          // Logo en filigrane permanent
          if (logo && logo.naturalWidth) {
            const lw = 150, lh = lw * logo.naturalHeight / logo.naturalWidth;
            x.globalAlpha = 0.85;
            if (brandColor !== '#2F5D50') { x.fillStyle = 'rgba(255,255,255,.9)'; x.beginPath(); x.roundRect(W - lw - 40, 36, lw + 16, lh + 16, 14); x.fill(); }
            x.drawImage(logo, W - lw - 32, 44, lw, lh);
            x.globalAlpha = 1;
          }
        } else {
          // Carte de fin
          const a = Math.min(1, (t - total) / 0.4);
          x.fillStyle = brandColor; x.globalAlpha = a; x.fillRect(0, 0, W, H);
          if (logo && logo.naturalWidth) {
            const lw = W * 0.6, lh = lw * logo.naturalHeight / logo.naturalWidth;
            if (brandColor !== '#2F5D50') { x.fillStyle = '#fff'; x.beginPath(); x.roundRect((W - lw) / 2 - 24, H * 0.4 - lh / 2 - 20, lw + 48, lh + 40, 30); x.fill(); }
            x.drawImage(logo, (W - lw) / 2, H * 0.4 - lh / 2, lw, lh);
          }
          x.fillStyle = '#fff'; x.font = '600 40px Montserrat, sans-serif'; x.textAlign = 'center';
          x.fillText(site, W / 2, H * 0.62);
          // Appel à l'action : commenter, taguer, s'abonner
          if (cta) { x.font = '800 48px Montserrat, sans-serif'; wrap(x, cta, W - 100).forEach((l, i) => x.fillText(l, W / 2, H * 0.74 + i * 58)); }
          x.globalAlpha = 1;
        }
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
    rec.stop(); await done;
    clips.forEach(cl => cl.kind === 'video' && cl.v.pause());
    const type = mime.split(';')[0];
    const f = new File([new Blob(chunks, { type })], `reel-${Date.now()}.${type === 'video/mp4' ? 'mp4' : 'webm'}`, { type });
    f.aac = /mp4a/.test(mime); // Instagram exige un son AAC
    return f;
  }

  window.Reel = { makeReel, pickMime };
})();
