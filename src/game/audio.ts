export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = false;

  unlock() {
    if (typeof window === "undefined") return;
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      if (!this.ctx) {
        const ctx = new AC();
        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : 0.42;
        master.connect(ctx.destination);
        this.ctx = ctx;
        this.master = master;
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
    } catch {
      this.ctx = null;
      this.master = null;
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.42;
  }

  jump() {
    this.tone(380, 640, 0.11, "sine", 0.18);
    this.burst(0.06, 0.08, 900);
  }

  land() {
    this.burst(0.09, 0.22, 280);
    this.tone(140, 70, 0.1, "triangle", 0.12);
  }

  coin() {
    this.tone(740, 990, 0.07, "sine", 0.12);
    this.tone(1180, 1480, 0.09, "sine", 0.08);
  }

  near() {
    this.tone(520, 760, 0.08, "triangle", 0.1);
  }

  crash() {
    this.burst(0.28, 0.4, 180);
    this.tone(110, 48, 0.32, "sawtooth", 0.16);
  }

  foot() {
    this.burst(0.035, 0.05, 520 + Math.random() * 180);
  }

  private tone(from: number, to: number, dur: number, type: OscillatorType, gain: number) {
    if (!this.ctx || !this.master || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private burst(dur: number, gain: number, cutoff: number) {
    if (!this.ctx || !this.master || this.muted) return;
    const n = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    src.start();
  }
}
