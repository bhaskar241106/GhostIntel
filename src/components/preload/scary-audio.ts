"use client";

/**
 * Procedural Web Audio synthesizer for the Ghost Intel 3D Skull Preloader.
 * Zero external audio assets required; cleanly respects mute state and unmount cleanup.
 */
export class ScarySoundEngine {
  private ctx: AudioContext | null = null;
  private droneGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private droneActive = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      if (!this.ctx || this.ctx.state === "closed") {
        this.ctx = new Ctor();
      }
      if (this.ctx.state === "suspended") {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public startAmbientDrone(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.droneActive || ctx.state !== "running") return;

    try {
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(0.11, ctx.currentTime + 1.2);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(210, ctx.currentTime);
      filter.Q.setValueAtTime(4.5, ctx.currentTime);

      // Slow eerie filter sweep LFO
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(0.22, ctx.currentTime);
      lfoGain.gain.setValueAtTime(95, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      // Deep detuned sub-bass + dissonant tritone ghost drone
      const freqs: Array<{ hz: number; type: OscillatorType; vol: number }> = [
        { hz: 41.2, type: "sawtooth", vol: 0.45 },
        { hz: 42.4, type: "triangle", vol: 0.55 },
        { hz: 61.7, type: "sine", vol: 0.35 },
        { hz: 116.5, type: "sine", vol: 0.14 }, // eerie tritone overtone
      ];

      filter.connect(master);
      master.connect(ctx.destination);

      const oscs: OscillatorNode[] = [lfo];
      for (const spec of freqs) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = spec.type;
        osc.frequency.setValueAtTime(spec.hz, ctx.currentTime);
        g.gain.setValueAtTime(spec.vol, ctx.currentTime);
        osc.connect(g);
        g.connect(filter);
        osc.start();
        oscs.push(osc);
      }
      lfo.start();

      this.droneGain = master;
      this.droneOscs = oscs;
      this.droneActive = true;
    } catch {
      // Ignore blocked audio contexts
    }
  }

  public tryUnlockAndStart(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === "running") {
      this.startAmbientDrone();
    } else {
      void ctx
        .resume()
        .then(() => {
          this.startAmbientDrone();
        })
        .catch(() => {});
    }
  }

  public playArrowLaunch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === "suspended") void ctx.resume();
      const now = ctx.currentTime;

      // Metallic blade whoosh + low thud
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(58, now + 0.32);

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(620, now);
      filter.Q.setValueAtTime(3, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    } catch {
      // Ignore
    }
  }

  public playEnterScare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      if (ctx.state === "suspended") void ctx.resume();
      const now = ctx.currentTime;

      // 1. Sub-bass horror drop boom
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(98, now);
      sub.frequency.exponentialRampToValueAtTime(26, now + 0.85);
      subGain.gain.setValueAtTime(0.28, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 1.0);

      // 2. Dissonant metallic sting (minor second / tritone horror chime)
      const stingFreqs = [196, 207.65, 293.66, 415.3];
      for (const hz of stingFreqs) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(hz, now);
        osc.frequency.linearRampToValueAtTime(hz * 0.97, now + 1.1);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.06, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 1.25);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.3);
      }
    } catch {
      // Ignore
    }
  }

  public stopDrone(): void {
    if (!this.ctx || !this.droneActive) return;
    try {
      const now = this.ctx.currentTime;
      if (this.droneGain) {
        this.droneGain.gain.cancelScheduledValues(now);
        this.droneGain.gain.setTargetAtTime(0.0001, now, 0.08);
      }
      const oscs = this.droneOscs;
      window.setTimeout(() => {
        for (const o of oscs) {
          try {
            o.stop();
          } catch {
            // already stopped
          }
        }
      }, 280);
    } catch {
      // Ignore
    }
    this.droneOscs = [];
    this.droneGain = null;
    this.droneActive = false;
  }

  public dispose(): void {
    this.stopDrone();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
