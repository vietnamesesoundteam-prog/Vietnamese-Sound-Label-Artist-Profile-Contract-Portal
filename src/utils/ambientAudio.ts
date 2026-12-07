class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private intervalId: number | null = null;
  private isPlaying = false;

  public toggle(forceState?: boolean): boolean {
    if (typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    if (!this.ctx) {
      this.init(AudioCtx);
    }
    if (!this.ctx || !this.masterGain) return false;

    const nextState = typeof forceState === 'boolean' ? forceState : !this.isPlaying;
    this.isPlaying = nextState;

    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);

    if (nextState) {
      void this.ctx.resume();
      this.masterGain.gain.linearRampToValueAtTime(0.45, now + 2.5);
    } else {
      this.masterGain.gain.linearRampToValueAtTime(0, now + 0.8);
      window.setTimeout(() => {
        if (!this.isPlaying && this.ctx && this.ctx.state === 'running') {
          void this.ctx.suspend();
        }
      }, 900);
    }
    return this.isPlaying;
  }

  public getPlaying(): boolean {
    return this.isPlaying;
  }

  private init(AudioCtx: typeof AudioContext) {
    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 1450;

    const length = ctx.sampleRate * 3;
    const ir = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch += 1) {
      const channelData = ir.getChannelData(ch);
      for (let i = 0; i < length; i += 1) {
        channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.6);
      }
    }

    const convolver = ctx.createConvolver();
    convolver.buffer = ir;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.55;

    lowpass.connect(masterGain);
    lowpass.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    const droneFreqs = [110, 164.81, 220, 261.63, 329.63, 392];
    droneFreqs.forEach((freq, idx) => {
      [-5, 5].forEach((detune) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();

        osc.type = idx % 2 === 1 ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        gain.gain.value = 0.028;

        lfo.frequency.value = 0.04 + Math.random() * 0.08;
        lfoGain.gain.value = 0.018;
        lfo.connect(lfoGain);
        lfoGain.connect(gain.gain);

        osc.connect(gain);
        gain.connect(lowpass);
        osc.start();
        lfo.start();
      });
    });

    const chimeNotes = [329.63, 440, 523.25, 659.25, 783.99, 880];
    this.intervalId = window.setInterval(() => {
      if (!this.isPlaying || !this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = this.ctx.currentTime;
      osc.frequency.value = chimeNotes[Math.floor(Math.random() * chimeNotes.length)];
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 5);
      osc.connect(gain);
      gain.connect(lowpass);
      osc.start(t);
      osc.stop(t + 5.2);
    }, 4200);

    this.ctx = ctx;
    this.masterGain = masterGain;
  }

  public dispose() {
    if (this.intervalId !== null) {
      window.clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();
