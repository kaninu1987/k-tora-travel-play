export const RADIO_CHANNELS = [
  {
    id: 'tape_roadtrip',
    shortLabel: 'TAPE A',
    fullLabel: 'TAPE A: 終末ロード・カセット',
    subLabel: 'カセット再生中 ▶',
  },
  {
    id: 'tape_lofi',
    shortLabel: 'TAPE B',
    fullLabel: 'TAPE B: 夕暮れLo-Fiビート',
    subLabel: 'カセット再生中 ▶',
  },
  {
    id: 'fm_wasteland',
    shortLabel: 'FM 76.4',
    fullLabel: 'FM 76.4: 廃墟短波ラジオ',
    subLabel: '微弱電波を受信中…',
  },
  {
    id: 'off',
    shortLabel: 'OFF',
    fullLabel: 'カーステレオ OFF',
    subLabel: 'エンジン音＆環境音のみ',
  },
];

const AUDIO_MANIFEST = {
  bgm: 'assets/audio/bgm_roadtrip.mp3',
  shift: 'assets/audio/sfx_shift.wav',
  ignition: 'assets/audio/sfx_ignition.wav',
  stall: 'assets/audio/sfx_stall.wav',
  gunshot: 'assets/audio/sfx_gunshot.wav',
  hit: 'assets/audio/sfx_hit.wav',
  loot: 'assets/audio/sfx_loot.wav',
  ui: 'assets/audio/sfx_ui.wav',
  damage: 'assets/audio/sfx_damage.wav',
  cheer: 'assets/audio/sfx_cheer.wav',
  vo_start: 'assets/audio/vo_haruka_start.mp3',
  vo_hill: 'assets/audio/vo_haruka_hill.mp3',
  vo_stall: 'assets/audio/vo_haruka_stall.mp3',
  vo_grad: 'assets/audio/vo_haruka_grad.mp3',
  vo_grind: 'assets/audio/vo_haruka_grind.mp3',
  vo_encounter: 'assets/audio/vo_haruka_encounter.mp3',
};

const MUTE_KEY = 'ktora_travel_muted_v1';

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.buffers = new Map();
    this.rawArrayBuffers = new Map();
    this.bgmSource = null;
    this.voiceSource = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }

    this.engineStarted = false;
    this.oscMain = null;
    this.oscSub = null;
    this.oscHarm = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.rainGain = null;
    this.screechGain = null;

    this.radioChannel = 'tape_roadtrip';
    this.radioGain = null;
    this.radioHissGain = null;
    this.radioDroneGain = null;
    this.radioTimer = 0;
    this.radioStep = 0;
    this.lastSfxMs = new Map();
  }

  isMuted() {
    return this.muted;
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
    } catch {
      // ignore
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  getChannel() {
    return this.radioChannel;
  }

  getChannelMeta() {
    return RADIO_CHANNELS.find((c) => c.id === this.radioChannel) ?? RADIO_CHANNELS[0];
  }

  async preload() {
    const entries = Object.entries(AUDIO_MANIFEST);
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          const ab = await res.arrayBuffer();
          this.rawArrayBuffers.set(key, ab);
        } catch {
          // Graceful fallback if an optional clip is missing
        }
      })
    );
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.78;
      this.sfxGain.connect(this.masterGain);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.34;
      this.bgmGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    this.decodePendingBuffers();
    return this.ctx;
  }

  decodePendingBuffers() {
    if (!this.ctx || this.rawArrayBuffers.size === 0) return;
    for (const [key, ab] of this.rawArrayBuffers.entries()) {
      this.rawArrayBuffers.delete(key);
      this.ctx
        .decodeAudioData(ab.slice(0))
        .then((decoded) => {
          this.buffers.set(key, decoded);
          if (key === 'bgm' && this.radioChannel === 'tape_roadtrip' && !this.bgmSource) {
            this.startBgmLoop();
          }
        })
        .catch(() => {});
    }
  }

  unlockAndStartBgm() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureEngineNodes();
    this.applyRadioChannel(this.radioChannel, false);
  }

  startBgmLoop() {
    if (!this.ctx || !this.bgmGain || this.bgmSource) return;
    const buf = this.buffers.get('bgm');
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = 0.85;
    src.connect(g);
    g.connect(this.bgmGain);
    src.start();
    this.bgmSource = src;
  }

  stopBgmLoop() {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
      } catch {
        // ignore
      }
      this.bgmSource = null;
    }
  }

  cycleRadioChannel() {
    const idx = RADIO_CHANNELS.findIndex((c) => c.id === this.radioChannel);
    const next = RADIO_CHANNELS[(idx + 1) % RADIO_CHANNELS.length];
    this.radioChannel = next.id;
    this.ensureContext();
    this.ensureEngineNodes();
    this.playRadioSwitch(next.id === 'off');
    this.applyRadioChannel(next.id, true);
    return next;
  }

  applyRadioChannel(channel, resetSeq) {
    if (resetSeq) {
      this.radioTimer = 0;
      this.radioStep = 0;
    }
    if (channel === 'tape_roadtrip') {
      this.startBgmLoop();
    } else {
      this.stopBgmLoop();
    }

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.radioHissGain) {
      const target = channel === 'fm_wasteland' ? 0.045 : channel === 'tape_lofi' ? 0.015 : 0.0001;
      this.radioHissGain.gain.setTargetAtTime(target, now, 0.14);
    }
    if (this.radioDroneGain) {
      const target = channel === 'fm_wasteland' ? 0.085 : 0.0001;
      this.radioDroneGain.gain.setTargetAtTime(target, now, 0.22);
    }
    if (this.radioGain) {
      const target = channel === 'tape_lofi' || channel === 'fm_wasteland' ? 0.52 : 0.0001;
      this.radioGain.gain.setTargetAtTime(target, now, 0.14);
    }
  }

  ensureEngineNodes() {
    if (this.engineStarted || !this.ctx || !this.sfxGain || !this.bgmGain) return;
    this.engineStarted = true;
    const ctx = this.ctx;

    try {
      // 660cc 3-cylinder Kei Truck layered synthesizer
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 210;
      filter.Q.value = 2.6;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      const oscMain = ctx.createOscillator();
      oscMain.type = 'sawtooth';
      oscMain.frequency.value = 22.5; // 900rpm * 1.5 / 60

      const oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.value = 45;

      const oscHarm = ctx.createOscillator();
      oscHarm.type = 'square';
      oscHarm.frequency.value = 67.5;
      const harmGain = ctx.createGain();
      harmGain.gain.value = 0.16;

      oscMain.connect(filter);
      oscSub.connect(filter);
      oscHarm.connect(harmGain);
      harmGain.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      oscMain.start();
      oscSub.start();
      oscHarm.start();

      this.oscMain = oscMain;
      this.oscSub = oscSub;
      this.oscHarm = oscHarm;
      this.engineFilter = filter;
      this.engineGain = gain;

      // White noise buffer for rain, tire screech, and tape hiss
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;

      // Rain ambience
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuf;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1450;
      rainFilter.Q.value = 0.65;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0001;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(this.sfxGain);
      rainSrc.start();
      this.rainGain = rainGain;

      // Tire screech / wet wheelspin
      const screechSrc = ctx.createBufferSource();
      screechSrc.buffer = noiseBuf;
      screechSrc.loop = true;
      const screechFilter = ctx.createBiquadFilter();
      screechFilter.type = 'bandpass';
      screechFilter.frequency.value = 1850;
      screechFilter.Q.value = 8.0;
      const screechGain = ctx.createGain();
      screechGain.gain.value = 0.0001;
      screechSrc.connect(screechFilter);
      screechFilter.connect(screechGain);
      screechGain.connect(this.sfxGain);
      screechSrc.start();
      this.screechGain = screechGain;

      // Radio bus
      const radioBus = ctx.createGain();
      radioBus.gain.value = 0.0001;
      const radioWarm = ctx.createBiquadFilter();
      radioWarm.type = 'lowpass';
      radioWarm.frequency.value = 2500;
      radioBus.connect(radioWarm);
      radioWarm.connect(this.bgmGain);
      this.radioGain = radioBus;

      const hissSrc = ctx.createBufferSource();
      hissSrc.buffer = noiseBuf;
      hissSrc.loop = true;
      const hissFilter = ctx.createBiquadFilter();
      hissFilter.type = 'bandpass';
      hissFilter.frequency.value = 2200;
      const hissGain = ctx.createGain();
      hissGain.gain.value = 0.0001;
      hissSrc.connect(hissFilter);
      hissFilter.connect(hissGain);
      hissGain.connect(this.bgmGain);
      hissSrc.start();
      this.radioHissGain = hissGain;

      // FM Wasteland drone
      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.frequency.value = 380;
      const droneGain = ctx.createGain();
      droneGain.gain.value = 0.0001;
      const d1 = ctx.createOscillator();
      d1.type = 'sine';
      d1.frequency.value = 73.4;
      const d2 = ctx.createOscillator();
      d2.type = 'triangle';
      d2.frequency.value = 110.2;
      d1.connect(droneFilter);
      d2.connect(droneFilter);
      droneFilter.connect(droneGain);
      droneGain.connect(this.bgmGain);
      d1.start();
      d2.start();
      this.radioDroneGain = droneGain;
    } catch {
      // ignore audio init errors
    }
  }

  updateEngine(engineOn, rpm, throttle, inCab, rainIntensity, engineBraking = 0, wheelspin = false, lugShudder = 0) {
    if (!this.ctx || !this.engineGain || !this.oscMain || !this.oscSub || !this.oscHarm || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const clampedRpm = Math.max(0, Math.min(8200, rpm));

    // Authentic 3-cylinder firing frequency: 1.5 * RPM / 60
    const firingHz = Math.max(14, (clampedRpm / 60) * 1.5);
    const shudderMod = lugShudder > 0.05 ? Math.sin(now * 38) * lugShudder * 5.5 : 0;
    this.oscMain.frequency.setTargetAtTime(firingHz + shudderMod, now, 0.025);
    this.oscSub.frequency.setTargetAtTime(firingHz * 2.0, now, 0.025);
    this.oscHarm.frequency.setTargetAtTime(firingHz * 3.0, now, 0.025);

    const loadBright = 160 + (clampedRpm / 7000) * 760 + throttle * 420 + engineBraking * 260;
    this.engineFilter.frequency.setTargetAtTime(loadBright, now, 0.04);

    const vol = engineOn
      ? (inCab ? 0.14 : 0.055) + throttle * 0.085 + engineBraking * 0.055 + (clampedRpm / 7500) * 0.055
      : 0.0001;
    this.engineGain.gain.setTargetAtTime(vol, now, 0.04);

    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(rainIntensity > 0 ? 0.16 * rainIntensity : 0.0001, now, 0.18);
    }
    if (this.screechGain) {
      this.screechGain.gain.setTargetAtTime(wheelspin ? 0.095 : 0.0001, now, 0.05);
    }
  }

  updateRadio(dt, active) {
    if (!active || !this.ctx || !this.radioGain) return;
    if (this.radioChannel !== 'tape_lofi' && this.radioChannel !== 'fm_wasteland') return;
    this.radioTimer -= dt;
    if (this.radioTimer > 0) return;

    const now = this.ctx.currentTime;
    if (this.radioChannel === 'tape_lofi') {
      this.radioTimer = 0.65;
      const chords = [
        [220.0, 261.63, 329.63, 392.0],
        [174.61, 220.0, 261.63, 329.63],
        [196.0, 246.94, 293.66, 349.23],
        [164.81, 196.0, 246.94, 293.66],
      ];
      if (this.radioStep % 4 === 0) {
        const chord = chords[Math.floor(this.radioStep / 4) % chords.length];
        for (const freq of chord) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.value = freq;
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.045, now + 0.08);
          g.gain.exponentialRampToValueAtTime(0.001, now + 2.3);
          osc.connect(g);
          g.connect(this.radioGain);
          osc.start(now);
          osc.stop(now + 2.4);
        }
      }
      this.radioStep++;
    } else {
      this.radioTimer = 1.6 + Math.random() * 1.4;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 520 + (this.radioStep % 3) * 140;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.022, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(this.radioGain);
      osc.start(now);
      osc.stop(now + 0.28);
      this.radioStep++;
    }
  }

  play(key, rate = 1.0, volume = 1.0) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const nowMs = performance.now();
    const last = this.lastSfxMs.get(key) ?? 0;
    if (nowMs - last < 40) return;
    this.lastSfxMs.set(key, nowMs);

    const buf = this.buffers.get(key);
    if (!buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
  }

  playHarukaVoice(mood, voiceKey) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    if (voiceKey && this.buffers.has(voiceKey)) {
      if (this.voiceSource) {
        try {
          this.voiceSource.stop();
        } catch {
          // ignore
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = this.buffers.get(voiceKey);
      const g = ctx.createGain();
      g.gain.value = 1.05;
      src.connect(g);
      g.connect(this.sfxGain);
      src.start();
      this.voiceSource = src;
      return;
    }

    // Short friendly vocal chime if no dedicated mp3 clip for this line
    const now = ctx.currentTime;
    const baseFreq = mood === 'happy' ? 580 : mood === 'surprised' ? 680 : mood === 'worried' ? 430 : 510;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.08);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playGearGrind() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    // Metallic synchronizer grind buzz
    const osc = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.linearRampToValueAtTime(115, now + 0.28);
    lfo.type = 'square';
    lfo.frequency.value = 46;
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.value = 950;
    filter.Q.value = 3.2;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.30);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + 0.31);
    lfo.stop(now + 0.31);
  }

  playHandbrakeRatchet(engaging) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const clicks = engaging ? 4 : 1;
    for (let i = 0; i < clicks; i++) {
      const t = now + i * 0.042;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(engaging ? 720 + i * 65 : 340, t);
      osc.frequency.exponentialRampToValueAtTime(180, t + 0.028);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.035);
    }
  }

  playRadioSwitch(off) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(off ? 240 : 480, now);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Procedural metallic revolver mechanical sounds:
   *  - 'open': cylinder release latch + swing out
   *  - 'eject': ejector rod push + spent brass casings clinking on ground
   *  - 'load': speedloader brass cartridges clicking into chambers
   *  - 'close': crisp steel cylinder lock snap
   */
  playRevolverAction(stage, shellCount = 4) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const metallicPing = (t, freq, endFreq, dur, vol, type = 'triangle') => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(60, endFreq), t + dur);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    };

    if (stage === 'open') {
      metallicPing(now, 1150, 520, 0.055, 0.16, 'triangle');
      metallicPing(now + 0.055, 680, 310, 0.075, 0.14, 'sawtooth');
    } else if (stage === 'eject') {
      // Ejector rod slide click
      metallicPing(now, 880, 420, 0.06, 0.16, 'sawtooth');
      // Cascading spent brass shell clinks hitting pavement
      const count = Math.max(1, Math.min(6, shellCount));
      for (let i = 0; i < count; i++) {
        const delay = 0.18 + i * 0.055 + Math.random() * 0.03;
        const baseF = 3400 + Math.random() * 900;
        metallicPing(now + delay, baseF, baseF * 0.92, 0.09, 0.09, 'sine');
        metallicPing(now + delay + 0.09, baseF * 1.04, baseF * 0.96, 0.06, 0.05, 'sine');
      }
    } else if (stage === 'load') {
      for (let i = 0; i < 3; i++) {
        metallicPing(now + i * 0.065, 1380 + i * 140, 720, 0.048, 0.12, 'triangle');
      }
    } else if (stage === 'close') {
      // Cylinder spin ratchet + crisp heavy snap
      metallicPing(now, 960, 780, 0.035, 0.11, 'triangle');
      metallicPing(now + 0.04, 1520, 420, 0.09, 0.22, 'sawtooth');
    }
  }

  playWeaponFire(weaponId) {
    const ctx = this.ensureContext();
    const synthPunch = (type, f0, f1, dur, vol) => {
      if (!ctx || !this.sfxGain) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, f1), now + dur);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    };

    if (weaponId === 'shotgun' || weaponId === 'pump_shotgun') {
      this.play('gunshot', weaponId === 'pump_shotgun' ? 0.74 : 0.68);
      synthPunch('sawtooth', 148, 34, 0.25, 0.42);
      return;
    }
    if (weaponId === 'rifle' || weaponId === 'battle_rifle') {
      this.play('gunshot', weaponId === 'battle_rifle' ? 1.15 : 1.24);
      synthPunch('triangle', 920, 110, 0.15, 0.34);
      if (weaponId === 'battle_rifle') synthPunch('sawtooth', 240, 52, 0.18, 0.24);
      return;
    }
    if (weaponId === 'magnum_44') {
      this.play('gunshot', 0.62, 1.15);
      synthPunch('sawtooth', 195, 30, 0.32, 0.50);
      synthPunch('triangle', 1240, 180, 0.12, 0.28);
      return;
    }
    if (weaponId === 'smg') {
      this.play('gunshot', 1.48, 0.78);
      synthPunch('square', 640, 130, 0.08, 0.16);
      return;
    }
    if (weaponId === 'pistol_9mm') {
      this.play('gunshot', 1.28, 0.90);
      synthPunch('triangle', 760, 145, 0.10, 0.20);
      return;
    }
    this.play('gunshot', 1.0);
  }

  playPumpAction() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const clk = (t, f0, f1, dur, vol) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(50, f1), t + dur);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    };
    // Iconic "CHK - CHK!" pump shotgun forend rack
    clk(now, 880, 320, 0.075, 0.22);
    clk(now + 0.17, 1180, 420, 0.085, 0.26);
  }

  playMagAction(stage) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const ping = (t, f0, f1, dur, vol, type = 'triangle') => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(50, f1), t + dur);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    };
    if (stage === 'eject') {
      ping(now, 960, 420, 0.055, 0.16);
      ping(now + 0.06, 520, 240, 0.075, 0.14, 'sawtooth');
    } else if (stage === 'insert') {
      ping(now, 420, 820, 0.065, 0.20, 'sawtooth');
      ping(now + 0.06, 1380, 620, 0.05, 0.18);
    } else if (stage === 'rack') {
      ping(now, 1080, 480, 0.06, 0.18, 'sawtooth');
      ping(now + 0.08, 1540, 560, 0.075, 0.24, 'triangle');
    }
  }

  playShotgunAction(stage, shellCount = 2) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const ping = (t, f0, f1, dur, vol, type = 'triangle') => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(50, f1), t + dur);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    };
    if (stage === 'open') {
      // Heavy break-action lever click + hinge creak
      ping(now, 740, 220, 0.075, 0.22, 'sawtooth');
      ping(now + 0.06, 420, 170, 0.09, 0.16, 'triangle');
    } else if (stage === 'eject') {
      // Twin spring ejector pop + hollow plastic/brass shell bounce
      ping(now, 520, 240, 0.06, 0.18, 'triangle');
      const n = Math.max(1, Math.min(2, shellCount));
      for (let i = 0; i < n; i++) {
        const d = 0.18 + i * 0.09;
        ping(now + d, 1450 + i * 180, 920, 0.075, 0.12, 'sine');
        ping(now + d + 0.09, 1300 + i * 140, 860, 0.055, 0.06, 'sine');
      }
    } else if (stage === 'load') {
      // Twin 12ga shell insertion thuds
      ping(now, 320, 160, 0.07, 0.18, 'triangle');
      ping(now + 0.14, 340, 170, 0.07, 0.18, 'triangle');
    } else if (stage === 'close') {
      // Heavy steel double-barrel breech snap shut
      ping(now, 620, 160, 0.11, 0.28, 'sawtooth');
      ping(now + 0.04, 1280, 420, 0.07, 0.18, 'triangle');
    }
  }

  playBoltAction(stage) {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const ping = (t, f0, f1, dur, vol, type = 'triangle') => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(60, f1), t + dur);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    };
    if (stage === 'cycle') {
      // Lift bolt -> pull back (eject) -> push forward -> lock down!
      ping(now, 1080, 620, 0.045, 0.16, 'triangle');
      ping(now + 0.07, 820, 390, 0.065, 0.18, 'sawtooth');
      ping(now + 0.24, 3100, 2750, 0.09, 0.08, 'sine'); // ejected rifle brass clink
      ping(now + 0.28, 760, 460, 0.06, 0.17, 'sawtooth');
      ping(now + 0.37, 1340, 520, 0.065, 0.20, 'triangle');
    } else if (stage === 'open') {
      ping(now, 1080, 620, 0.05, 0.17, 'triangle');
      ping(now + 0.07, 820, 360, 0.07, 0.18, 'sawtooth');
    } else if (stage === 'load') {
      // Stripper clip metallic zip (4 crisp clicks)
      for (let i = 0; i < 4; i++) {
        ping(now + i * 0.075, 1480 + i * 110, 820, 0.042, 0.13, 'triangle');
      }
    } else if (stage === 'close') {
      ping(now, 780, 440, 0.065, 0.19, 'sawtooth');
      ping(now + 0.08, 1420, 480, 0.075, 0.24, 'triangle');
    }
  }

  playEnemyShot() {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.14);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }
}
