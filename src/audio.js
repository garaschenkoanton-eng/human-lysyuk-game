(() => {
  'use strict';
  const melody = [52, 55, 57, 52, 50, 53, 57, null, 52, 55, 59, 55, 50, 53, 55, null];
  const introMelody = [
    [69, 0.00, .40, 'triangle'], [45, 0.00, .75, 'sine'],
    [67, 0.42, .34, 'triangle'], [64, 0.80, .53, 'triangle'],
    [48, 0.80, .68, 'sine'], [65, 1.37, .32, 'triangle'],
    [64, 1.72, .32, 'triangle'], [41, 1.72, .71, 'sine'],
    [60, 2.09, .43, 'triangle'], [59, 2.54, .26, 'triangle'],
    [43, 2.54, .40, 'sine'], [57, 2.85, .65, 'triangle'],
    [45, 2.85, .62, 'sine'],
  ];
  const scores = {
    key: [[72, 0, .075], [76, .075, .075], [81, .15, .18]],
    door: [[45, 0, .12], [57, .085, .1], [64, .19, .12]],
    warning: [[76, 0, .075], [71, .11, .075]],
    win: [[67, 0, .1], [72, .1, .1], [76, .2, .1], [79, .3, .12], [84, .43, .32], [72, .43, .32]],
    lose: [[64, 0, .18], [60, .2, .18], [55, .39, .35], [43, .39, .35]],
  };

  class Sound {
    constructor(enabled) {
      this.enabled = enabled;
      this.context = null;
      this.nextNote = 0;
      this.note = 0;
      this.nextStep = 0;
    }

    async unlock() {
      if (!this.enabled || document.hidden) return false;
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return false;
      try {
        if (!this.context) {
          this.context = new Audio();
          this.master = this.context.createGain();
          this.master.gain.value = 0.42;
          this.master.connect(this.context.destination);
        }
        await this.context.resume();
        return this.context.state === 'running';
      } catch {
        // Gameplay remains available in WebViews that deny audio playback.
        return false;
      }
    }

    toggle(enabled) {
      this.enabled = enabled;
      if (this.master) this.master.gain.value = enabled ? 0.42 : 0;
      return enabled ? this.unlock() : Promise.resolve(false);
    }

    pause(paused) {
      if (this.master) this.master.gain.value = !paused && this.enabled ? 0.42 : 0;
      if (!paused) void this.unlock();
    }

    tone(note, offset, duration, volume, type, destination = this.master) {
      if (!this.enabled || this.context?.state !== 'running') return;
      const start = this.context.currentTime + offset;
      const oscillator = this.context.createOscillator();
      const envelope = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(volume, start + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(envelope).connect(destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.01);
    }

    effect(name) {
      const type = name === 'door' || name === 'warning' ? 'triangle' : 'square';
      for (const [note, delay, length] of scores[name]) this.tone(note, delay, length, 0.15, type);
    }

    reset() {
      this.nextNote = 0;
      this.note = 0;
      this.nextStep = 0;
    }

    intro(time) {
      while (this.introNote < introMelody.length && introMelody[this.introNote][1] <= time) {
        const [pitch, start, duration, type] = introMelody[this.introNote++];
        if (time - start < .20) this.tone(pitch, 0, duration, type === 'sine' ? .135 : .21, type, this.introBus);
      }
    }

    beginIntro() {
      if (!this.enabled || this.context?.state !== 'running') return false;
      this.endIntro();
      this.introNote = 0;
      this.introBus = this.context.createGain();
      this.introBus.connect(this.master);
      return true;
    }

    endIntro() {
      if (!this.introBus) return;
      this.introBus.disconnect();
      this.introBus = null;
    }

    tick(time, moving, wet) {
      if (time >= this.nextNote) {
        const pitch = melody[this.note % melody.length];
        if (pitch !== null) this.tone(pitch, 0, .16, .058, 'square');
        if (this.note % 4 === 0) this.tone(this.note % 8 === 0 ? 40 : 38, 0, .22, .085, 'triangle');
        this.note++;
        this.nextNote = time + .232;
      }
      if (moving && time >= this.nextStep) {
        this.nextStep = time + (wet ? .22 : .155);
        this.tone(wet ? 42 : 32 + Math.floor(time * 16) % 3, 0, .039, .056, 'triangle');
      }
    }
  }

  window.EscapeSound = Sound;
})();
