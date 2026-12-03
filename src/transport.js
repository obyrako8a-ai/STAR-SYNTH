import { PixelAudio } from './audio.js';
import { form, voices } from './score.js';

const beginning = () => ({ section: 0, bar: 0, step: 0 });

export class Transport {
  constructor(patterns, mixer) {
    this.patterns = patterns;
    this.mixer = mixer;
    this.audio = new PixelAudio();
    this.position = beginning();
    this.view = {
      ...this.position, playing: false, status: 'ОЖИДАНИЕ', auto: true,
      easing: true, pending: null, level: 0, error: '',
    };
    this.listeners = new Set();
    this.scheduled = [];
    this.request = 0;
    this.sceneTime = 0;
    this.lastFrame = 0;
    this.bpm = 106;
  }

  getSnapshot = () => this.view;
  subscribe = listener => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  update(fields) {
    this.view = { ...this.view, ...fields };
    this.listeners.forEach(listener => listener());
  }

  run() {
    this.animationId = requestAnimationFrame(this.tick);
  }

  dispose() {
    this.request++;
    clearInterval(this.timer);
    cancelAnimationFrame(this.animationId);
    this.audio.context?.close().catch(() => {});
    this.audio = new PixelAudio();
    this.samples = null;
    this.scheduled = [];
    this.queuedSection = null;
    this.lastFrame = 0;
    this.update({ playing: false, pending: null, level: 0, status: 'ОЖИДАНИЕ' });
  }

  tick = time => {
    const dt = this.lastFrame ? Math.min((time - this.lastFrame) / 1000, 0.07) : 0;
    this.lastFrame = time;
    const context = this.audio.context;
    let frame;
    if (context && this.view.playing) {
      while (this.scheduled.length && this.scheduled[0].time <= context.currentTime) {
        frame = this.scheduled.shift();
        if (frame.queuedSection) {
          this.update({ pending: this.queuedSection });
        }
      }
      this.sceneTime += dt * ((frame?.section ?? this.view.section) === 3 ? 2 : 1);
    }
    let level = this.view.level;
    if (this.samples) {
      this.audio.analyser.getFloatTimeDomainData(this.samples);
      let peak = 0;
      for (const sample of this.samples) peak = Math.max(peak, Math.abs(sample));
      level = peak > 0.003 ? Math.ceil(Math.min(1, Math.sqrt(peak) * 1.65) * 14) : 0;
    }
    if (frame || level !== this.view.level) {
      const { section, bar, step } = frame ?? this.view;
      this.update({ section, bar, step, level });
    }
    this.drawScreen?.(this.view.section, this.sceneTime);
    this.animationId = requestAnimationFrame(this.tick);
  };

  selectSection(section) {
    if (this.view.playing) {
      this.queuedSection = this.view.pending === section ? null : section;
      this.update({ pending: this.queuedSection });
      return;
    }
    this.queuedSection = null;
    this.position = { section, bar: 0, step: 0 };
    this.update({ ...this.position, pending: null });
    if (this.audio.context) this.audio.color(form[section], this.audio.context.currentTime, false);
  }

  advance() {
    this.position.step++;
    if (this.position.step < 16) return;
    this.position.step = 0;
    this.position.bar++;
    if (this.position.bar < form[this.position.section].bars) return;
    this.position.bar = 0;
    if (this.view.auto) this.position.section = (this.position.section + 1) % form.length;
  }

  schedule = () => {
    const now = this.audio.context.currentTime;
    if (this.nextTime < now) this.nextTime = now + 0.008;
    while (this.nextTime < now + 0.085) {
      const changeSection = this.position.step === 0 && this.queuedSection != null;
      if (changeSection) {
        this.position.section = this.queuedSection;
        this.position.bar = 0;
        this.queuedSection = null;
      }
      const { section, bar, step } = this.position;
      if (step === 0 && bar === 0) this.audio.color(form[section], this.nextTime, this.view.easing);
      this.patterns.current[section].forEach((notes, voice) => {
        if (notes[step]) this.audio.hit(voice, notes[step], this.nextTime, step % 4 === 0 ? 1 : 0.79);
      });
      this.scheduled.push({ section, bar, step, time: this.nextTime, queuedSection: changeSection });
      this.advance();
      this.nextTime += 60 / this.bpm / 4;
    }
  };

  applyMix(voice) {
    const { gain, muted } = this.mixer.current[voice];
    this.audio.mix(voice, muted ? 0 : gain);
  }

  async ready() {
    const audio = this.audio;
    await audio.open();
    if (this.audio !== audio) return;
    this.samples ??= new Float32Array(audio.analyser.fftSize);
    voices.forEach((_, voice) => this.applyMix(voice));
  }

  togglePlay = async () => {
    if (this.view.playing) {
      this.pause(false);
      return;
    }
    if (this.starting) return;
    this.starting = true;
    const attempt = ++this.request;
    try {
      await this.ready();
      if (this.request !== attempt) return;
      this.audio.color(form[this.position.section], this.audio.context.currentTime, false);
      this.audio.wake();
      this.nextTime = this.audio.context.currentTime + 0.033;
      this.schedule();
      this.timer = setInterval(this.schedule, 24);
      this.update({ playing: true, status: 'ИГРАЕТ', error: '' });
    } catch (issue) {
      if (this.request === attempt) {
        this.pause(false);
        this.update({ status: 'ОШИБКА ЗВУКА', error: issue.message });
      }
    } finally {
      this.starting = false;
    }
  };

  pause(reset) {
    this.request++;
    clearInterval(this.timer);
    this.audio.silence();
    const queuedFrame = this.scheduled.find(frame => frame.queuedSection);
    const { section, bar, step } = queuedFrame ?? this.view;
    this.scheduled = [];
    this.position = reset ? beginning() : { section, bar, step };
    if (reset) {
      this.sceneTime = 0;
      this.queuedSection = null;
    }
    this.update({
      ...this.position, pending: this.queuedSection ?? null,
      playing: false, status: reset ? 'ОЖИДАНИЕ' : 'ПАУЗА',
    });
  }

  async playVoice(voice, note) {
    const attempt = this.request;
    try {
      await this.ready();
      if (this.request !== attempt) return;
      const now = this.audio.context.currentTime;
      if (!this.view.playing) this.audio.color(form[this.view.section], now, false);
      this.audio.wake();
      this.audio.hit(voice, note, now + 0.005);
    } catch (issue) {
      if (this.request === attempt) this.update({ error: issue.message });
    }
  }
}
