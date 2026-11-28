// Web Audio sound player. Base64 sounds stay for immediate startup; CC0 files load quietly in the background.
const CITY_SOUND_FILES={
  weapon_pistol:'sound/cc0/weapon-pistol.wav',
  weapon_shotgun:'sound/cc0/weapon-shotgun.wav',
  weapon_smg:'sound/cc0/weapon-smg.wav',
  weapon_rifle:'sound/cc0/weapon-rifle.wav',
  weapon_sniper:'sound/cc0/weapon-sniper.wav',
  car_idle:'sound/cc0/car-idle.ogg',
  car_rev:'sound/cc0/car-rev.ogg',
  car_start:'sound/cc0/car-start.ogg'
};
const Sfx = {
  ctx: null, buf: {}, eng: null, unlockBound: false,
  init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || typeof SOUNDS === 'undefined') return;
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    this.ctx = new AC();
    Object.entries(SOUNDS).forEach(([k, uri]) => {
      const bin = atob(uri.split(',')[1]), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      this.ctx.decodeAudioData(bytes.buffer, b => { this.buf[k] = b; }, () => console.warn('Failed to decode sound:', k));
    });
    const signal = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(8000) : undefined;
    Object.entries(CITY_SOUND_FILES).forEach(([k,url])=>{
      fetch(url,{signal}).then(r=>r.ok?r.arrayBuffer():Promise.reject(Error('HTTP '+r.status))).then(ab=>this.ctx.decodeAudioData(ab,b=>{this.buf[k]=b},()=>{})).catch(()=>{});
    });
    if (!this.unlockBound) {
      const unlock = () => { if (this.ctx?.state === 'suspended') this.ctx.resume(); };
      ['pointerdown', 'keydown'].forEach(t => window.addEventListener(t, unlock));
      this.unlockBound = true;
    }
  },
  play(key, vol = 0.5) {
    if (!this.ctx || !this.buf[key]) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = this.buf[key]; g.gain.value = vol;
    s.onended = () => { try { s.disconnect(); g.disconnect(); } catch (_) {} };
    s.connect(g).connect(this.ctx.destination); s.start();
  },
  // Generated fallback when a licensed weapon sample has not decoded yet.
  shot(vol = 0.35, tone = 'pistol') {
    if (!this.ctx) return;
    const c = this.ctx, dur = tone === 'shotgun' ? 0.32 : tone === 'sniper' ? 0.4 : 0.16;
    const n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, tone === 'shotgun' ? 2 : 3);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = tone === 'shotgun' ? 1500 : tone === 'pistol' ? 2600 : 2000; g.gain.value = vol;
    s.onended = () => { try { s.disconnect(); f.disconnect(); g.disconnect(); } catch (_) {} };
    s.connect(f).connect(g).connect(c.destination); s.start();
    if (tone === 'shotgun' || tone === 'sniper') {
      const o=c.createOscillator(),og=c.createGain();o.type='sine';o.frequency.setValueAtTime(tone==='sniper'?110:82,c.currentTime);o.frequency.exponentialRampToValueAtTime(38,c.currentTime+dur);
      og.gain.setValueAtTime(vol*0.8,c.currentTime);og.gain.exponentialRampToValueAtTime(0.001,c.currentTime+dur);
      o.onended = () => { try { o.disconnect(); og.disconnect(); } catch (_) {} };
      o.connect(og).connect(c.destination);o.start();o.stop(c.currentTime+dur);
    }
  },
  weapon(name, vol = 0.4) {
    const key = 'weapon_'+name;
    if (this.buf[key]) { this.play(key, vol); return; }
    this.shot(vol, name);
  },
  carStart() { this.play('car_start', 0.45); },
  // police siren: level 0..1 = loudness, 0 / null = off
  siren(level, kind) { // kind: 'police' (fast warble) or 'amb' (slower, lower)
    if (!this.ctx) return;
    if (!level) { if (this.sir) { try { this.sir.osc.stop(); this.sir.lfo.stop(); } catch (_) {} try { this.sir.osc.disconnect(); this.sir.lfo.disconnect(); this.sir.lg.disconnect(); this.sir.f.disconnect(); this.sir.g.disconnect(); } catch (_) {} this.sir = null; } return; }
    if (!this.sir) {
      const c = this.ctx, osc = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain(), f = c.createBiquadFilter();
      osc.type = 'sawtooth'; osc.frequency.value = 850; lfo.frequency.value = 1.3; lg.gain.value = 260; f.type = 'lowpass'; f.frequency.value = 2200;
      lfo.connect(lg).connect(osc.frequency); osc.connect(f).connect(g).connect(c.destination); osc.start(); lfo.start();
      this.sir = { osc, lfo, g, lg, f };
    }
    if (this.sir.kind !== kind) { this.sir.kind = kind; this.sir.osc.frequency.value = kind === 'amb' ? 700 : 850; this.sir.lfo.frequency.value = kind === 'amb' ? 0.7 : 1.3; }
    this.sir.g.gain.value = 0.07 * level;
  },
  // r = 0..1 (car speed); null = stop the engine. Licensed idle/rev samples are preferred.
  engineSet(r) {
    if (!this.ctx) return;
    const sample = this.buf.car_rev || this.buf.car_idle || this.buf.engine;
    if (!sample) return;
    if (r === null) { if (this.eng) { try { this.eng.src.stop(); this.eng.src.disconnect(); this.eng.gain.disconnect(); } catch (_) {} this.eng = null; } return; }
    if (!this.eng || this.eng.buffer !== sample) {
      if (this.eng) { try { this.eng.src.stop(); this.eng.src.disconnect(); this.eng.gain.disconnect(); } catch (_) {} }
      const src = this.ctx.createBufferSource(), gain = this.ctx.createGain();
      src.buffer = sample; src.loop = true;
      src.connect(gain).connect(this.ctx.destination); src.start();
      this.eng = { src, gain, buffer: sample };
    }
    this.eng.src.playbackRate.value = 0.72 + 1.2 * r;
    this.eng.gain.gain.value = 0.1 + 0.22 * r;
  },
  shutdown() {
    try { this.siren(0); } catch (_) {}
    try { this.engineSet(null); } catch (_) {}
    try { this.ctx?.close?.(); } catch (_) {}
    this.ctx = null; this.buf = {}; this.eng = null;
  }
};
if (typeof window !== 'undefined') window.addEventListener('beforeunload', () => Sfx.shutdown());
