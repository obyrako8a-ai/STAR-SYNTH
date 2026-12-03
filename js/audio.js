'use strict';

window.PixelAudio = class PixelAudio {
  async open() {
    if (!this.context) this.build();
    await this.context.resume();
  }

  build() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('В этом браузере нет поддержки Web Audio.');
    const ctx = this.context = new Audio();
    this.sources = new Set();

    this.output = ctx.createGain();
    this.output.gain.value = 0.62;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -13;
    compressor.ratio.value = 5;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.output.connect(compressor).connect(this.analyser).connect(ctx.destination);

    this.channels = PixelScore.voices.map((voice, index) => {
      const input = ctx.createGain();
      const tone = ctx.createBiquadFilter();
      tone.type = 'lowpass';
      tone.Q.value = index === 1 ? 1.6 : 0.6;
      input.connect(tone);

      const level = ctx.createGain();
      const pan = ctx.createStereoPanner();
      pan.pan.value = voice.pan;
      level.gain.value = voice.gain;
      level.connect(pan).connect(this.output);

      const send = ctx.createGain();
      const delay = ctx.createDelay(1);
      const feedback = ctx.createGain();
      const damping = ctx.createBiquadFilter();
      damping.type = 'lowpass';
      damping.frequency.value = 2900;
      delay.delayTime.value = [0.212, 0.105, 0.318, 0.146][index];
      feedback.gain.value = [0.28, 0.16, 0.38, 0.12][index];
      send.gain.value = 0;
      delay.connect(damping).connect(feedback).connect(delay);
      delay.connect(send).connect(level);

      tone.connect(level);
      tone.connect(delay);
      return { input, tone, send, level };
    });

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }

  mix(index, value) {
    if (!this.context) return;
    this.channels[index].level.gain.setTargetAtTime(value, this.context.currentTime, 0.025);
  }

  color(section, when, easing) {
    const { cutoffs, echo } = section;
    this.channels.forEach(({ tone, send }, index) => {
      this.smooth(tone.frequency, cutoffs[index], when, easing);
      this.smooth(send.gain, echo * [0.65, 0.12, 1, 0.26][index], when, easing);
    });
  }

  smooth(param, target, when, easing) {
    const start = Math.max(when, this.context.currentTime);
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(start);
    } else {
      param.cancelScheduledValues(start);
    }
    if (!easing) {
      param.setTargetAtTime(target, start, 0.012);
      return;
    }
    // A sigmoid transition assembled from short linear ramps, using smoothstep.
    const from = param.value;
    param.setValueAtTime(from, start);
    for (let part = 1; part <= 12; part++) {
      const progress = part / 12;
      const eased = progress * progress * (3 - 2 * progress);
      param.linearRampToValueAtTime(from + (target - from) * eased, start + progress * 0.7);
    }
  }

  wake() {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.output.gain.cancelScheduledValues(now);
    this.output.gain.setTargetAtTime(0.62, now, 0.013);
  }

  silence() {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.output.gain.cancelScheduledValues(now);
    this.output.gain.setTargetAtTime(0, now, 0.009);
    for (const source of this.sources) source.stop(now + 0.025);
  }

  envelope(destination, start, attack, duration, level) {
    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    envelope.connect(destination);
    return envelope;
  }

  launch(source, envelope, start, duration, filter) {
    this.sources.add(source);
    if (filter) source.connect(filter).connect(envelope);
    else source.connect(envelope);
    source.onended = () => {
      this.sources.delete(source);
      source.disconnect();
      filter?.disconnect();
      envelope.disconnect();
    };
    source.start(start);
    source.stop(start + duration);
  }

  hit(index, note, when, accent = 1) {
    const ctx = this.context;
    const input = this.channels[index].input;
    if (index === 3 && note !== 'Бочка') {
      const snare = note === 'Малый';
      const duration = snare ? 0.155 : 0.063;
      const source = ctx.createBufferSource();
      source.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = snare ? 'bandpass' : 'highpass';
      filter.frequency.value = snare ? 1750 : 6800;
      filter.Q.value = snare ? 0.73 : 0.5;
      const envelope = this.envelope(input, when, 0.003, duration, (snare ? 0.42 : 0.18) * accent);
      this.launch(source, envelope, when, duration, filter);
      return;
    }

    const oscillator = ctx.createOscillator();
    if (index === 3) {
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(151, when);
      oscillator.frequency.exponentialRampToValueAtTime(43, when + 0.095);
      const envelope = this.envelope(input, when, 0.004, 0.23, 0.62 * accent);
      this.launch(oscillator, envelope, when, 0.23);
      return;
    }

    oscillator.type = ['square', 'triangle', 'sine'][index];
    oscillator.frequency.value = PixelScore.frequency(note);
    if (index === 2) oscillator.detune.value = 5;
    const duration = [0.21, 0.29, 0.57][index];
    const envelope = this.envelope(input, when, [0.009, 0.014, 0.031][index],
      duration, [0.23, 0.43, 0.25][index] * accent);
    this.launch(oscillator, envelope, when, duration);
  }
};
