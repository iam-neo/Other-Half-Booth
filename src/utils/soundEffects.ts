/**
 * Web Audio API procedural sound effects matching the original photo booth:
 * countdown beeps, mechanical shutter click, printer motor whir, tray landing tap, and paper fold rustle.
 */
class BoothAudio {
  private ctx: AudioContext | null = null;
  public enabled = true;

  public init(): void {
    if (!this.enabled) return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch {
          this.ctx = null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public beep(freq: number, duration = 0.12, volume = 0.07): void {
    if (!this.enabled || !this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime;
    const o = c.createOscillator();
    const gn = c.createGain();
    o.frequency.value = freq;
    gn.gain.setValueAtTime(volume, t);
    gn.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(gn);
    gn.connect(c.destination);
    o.start(t);
    o.stop(t + duration + 0.02);
  }

  public whir(duration: number): void {
    if (!this.enabled || !this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime;
    const n = (c.sampleRate * duration) | 0;
    const b = c.createBuffer(1, n, c.sampleRate);
    const a = b.getChannelData(0);
    for (let i = 0; i < n; i++) a[i] = Math.random() * 2 - 1;

    const s = c.createBufferSource();
    s.buffer = b;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 520;
    f.Q.value = 1.4;

    const m = c.createGain();
    const lfo = c.createOscillator();
    const lg = c.createGain();
    lfo.frequency.value = 23;
    lg.gain.value = 0.35;
    lfo.connect(lg);
    lg.connect(m.gain);

    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.1, t + 0.12);
    g.gain.setValueAtTime(0.1, Math.max(t + 0.13, t + duration - 0.2));
    g.gain.linearRampToValueAtTime(0, t + duration);

    s.connect(f);
    f.connect(m);
    m.connect(g);
    g.connect(c.destination);
    s.start(t);
    lfo.start(t);
    s.stop(t + duration);
    lfo.stop(t + duration);
  }

  public tap(): void {
    if (!this.enabled || !this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime;
    const n = (c.sampleRate * 0.05) | 0;
    const b = c.createBuffer(1, n, c.sampleRate);
    const a = b.getChannelData(0);
    for (let i = 0; i < n; i++) {
      a[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
    }

    const s = c.createBufferSource();
    s.buffer = b;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1500;
    const g = c.createGain();
    g.gain.value = 0.5;
    s.connect(f);
    f.connect(g);
    g.connect(c.destination);
    s.start(t);
  }

  public shutter(): void {
    if (!this.enabled || !this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime;
    const n = (c.sampleRate * 0.09) | 0;
    const b = c.createBuffer(1, n, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
    }

    const s = c.createBufferSource();
    s.buffer = b;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2400;
    const gn = c.createGain();
    gn.gain.value = 0.45;
    s.connect(f);
    f.connect(gn);
    gn.connect(c.destination);
    s.start(t);
    this.beep(1600, 0.04, 0.04);
  }

  public paper(): void {
    if (!this.enabled || !this.ctx) return;
    const c = this.ctx;
    const t = c.currentTime;
    const n = (c.sampleRate * 0.35) | 0;
    const b = c.createBuffer(1, n, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < n; i++) {
      d[i] =
        (Math.random() * 2 - 1) *
        Math.pow(Math.sin((Math.PI * i) / n), 2) *
        (Math.random() < 0.3 ? 1 : 0.35);
    }

    const s = c.createBufferSource();
    s.buffer = b;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1800;
    const g = c.createGain();
    g.gain.value = 0.12;
    s.connect(f);
    f.connect(g);
    g.connect(c.destination);
    s.start(t + 0.3);
  }
}

export const boothAudio = new BoothAudio();
