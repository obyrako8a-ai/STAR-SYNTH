'use strict';

(() => {
  const { voices, form, choices, originalPattern, display } = PixelScore;
  const audio = new PixelAudio();
  const byId = id => document.getElementById(id);
  const grid = byId('grid');
  const sections = byId('sections');
  const noteSelect = byId('note');
  const tempo = byId('tempo');
  const totalBars = form.reduce((total, section) => total + section.bars, 0);
  const number = value => String(value).padStart(2, '0');
  const barCount = new Intl.PluralRules('ru');
  const formatBars = count => count + ' ' + ({one: 'такт', few: 'такта'}[barCount.select(count)] ?? 'тактов');
  const patterns = form.map((_, section) => voices.map((_, voice) => originalPattern(section, voice)));
  const mixer = voices.map(voice => ({ gain: voice.gain, muted: false }));
  const meters = Array.from({ length: 14 }, (_, index) => {
    const bar = document.createElement('i');
    bar.style.setProperty('--index', index);
    byId('meter').append(bar);
    return bar;
  });

  let position = { section: 0, bar: 0, step: 0 };
  let shown = { ...position };
  let selectedVoice = 0;
  let selectedStep = 0;
  let pendingSection = null;
  let playing = false;
  let starting = false;
  let request = 0;
  let auto = true;
  let easing = true;
  let bpm = 106;
  let nextTime = 0;
  let timer = null;
  let frames = [];
  let cells = [];
  let renderedSection = -1;
  let sceneTime = 0;
  let lastFrameTime = 0;
  let samples = null;

  function button(label, className) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    element.className = className;
    return element;
  }

  const sectionButtons = form.map(({ name, bars }, index) => {
    const element = button('', 'section-button');
    const order = document.createElement('span');
    order.className = 'section-order';
    order.textContent = number(index + 1);
    const title = document.createElement('strong');
    title.textContent = name;
    const length = document.createElement('span');
    length.className = 'section-length';
    length.textContent = formatBars(bars);
    element.append(order, title, length);
    element.addEventListener('click', () => goToSection(index));
    sections.append(element);
    return element;
  });

  function goToSection(section) {
    if (playing) {
      pendingSection = pendingSection === section ? null : section;
      drawSections();
    } else {
      position = { section, bar: 0, step: 0 };
      show(position);
      if (audio.context) audio.color(form[section], audio.context.currentTime, false);
    }
  }

  function drawSections() {
    sectionButtons.forEach((element, index) => {
      element.classList.toggle('current', index === shown.section);
      element.classList.toggle('pending', index === pendingSection);
      if (index === shown.section) element.setAttribute('aria-current', 'step');
      else element.removeAttribute('aria-current');
    });
    byId('form-status').textContent = pendingSection !== null
      ? 'Со следующего такта · ' + form[pendingSection].name
      : auto ? 'Автопереход включён' : 'Повтор текущей части';
    byId('form-length').textContent = formatBars(auto ? totalBars : form[shown.section].bars);
  }

  function buildGrid() {
    const channelLabel = document.createElement('span');
    channelLabel.className = 'grid-label';
    channelLabel.textContent = 'ГОЛОС / УРОВЕНЬ';
    grid.append(channelLabel);
    for (let step = 0; step < 16; step++) {
      const label = document.createElement('span');
      label.className = 'step-number' + (step % 4 === 0 ? ' downbeat' : '');
      label.textContent = number(step + 1);
      grid.append(label);
    }

    cells = voices.map((voice, index) => {
      const lane = document.createElement('div');
      lane.className = 'lane';
      lane.style.setProperty('--voice', voice.color);
      const choose = button(voice.shape, 'voice-select');
      choose.setAttribute('aria-label', 'Выбрать голос «' + voice.name + '»');
      choose.title = 'Играть голосом «' + voice.name + '»';
      const text = document.createElement('span');
      text.className = 'voice-name';
      text.textContent = voice.name;
      choose.append(text);
      choose.addEventListener('click', () => select(index, selectedStep));
      const mute = button('M', 'mute');
      mute.setAttribute('aria-label', 'Заглушить голос «' + voice.name + '»');
      mute.setAttribute('aria-pressed', 'false');
      mute.addEventListener('click', () => {
        mixer[index].muted = !mixer[index].muted;
        mute.setAttribute('aria-pressed', String(mixer[index].muted));
        applyMix(index);
      });
      const gain = document.createElement('input');
      gain.type = 'range';
      gain.min = 0;
      gain.max = 100;
      gain.value = voice.gain * 100;
      gain.title = voice.detail + ' · панорама ' + Math.round(voice.pan * 100);
      gain.setAttribute('aria-label', 'Громкость голоса «' + voice.name + '»');
      gain.addEventListener('input', () => {
        mixer[index].gain = Number(gain.value) / 100;
        applyMix(index);
      });
      lane.append(choose, gain, mute);
      grid.append(lane);

      const steps = Array.from({ length: 16 }, (_, step) => {
        const cell = button('', 'cell');
        cell.style.setProperty('--voice', voice.color);
        cell.classList.toggle('group-start', step % 4 === 0);
        cell.addEventListener('click', event => {
          const notes = patterns[shown.section][index];
          if (!event.shiftKey) {
            const previous = notes[step];
            notes[step] = previous ? null : choices(index)[index === 3 ? (step % 4 === 0 ? 0 : 2) : 0];
          }
          select(index, step);
        });
        grid.append(cell);
        return cell;
      });
      return { lane, choose, steps };
    });
  }

  function select(voice, step) {
    selectedVoice = voice;
    selectedStep = step;
    drawNotes();
  }

  function applyMix(index) {
    const { muted, gain } = mixer[index];
    audio.mix(index, muted ? 0 : gain);
  }

  function drawNotes() {
    cells.forEach(({ lane, choose, steps }, voice) => {
      lane.classList.toggle('selected', voice === selectedVoice);
      choose.setAttribute('aria-pressed', String(voice === selectedVoice));
      steps.forEach((element, step) => {
        const note = patterns[shown.section][voice][step];
        const on = Boolean(note);
        element.textContent = note && voice === 3 ? ['●', '◆', '×'][choices(voice).indexOf(note)]
          : note ? note.replace('b', '♭') : '·';
        const label = voices[voice].name + ', шаг ' + (step + 1) + ', ' + (note ? display(note) : 'пауза');
        element.title = label;
        element.setAttribute('aria-label', label);
        element.setAttribute('aria-pressed', String(on));
        element.classList.toggle('active', on);
        element.classList.toggle('selected', voice === selectedVoice && step === selectedStep);
      });
    });

    const current = patterns[shown.section][selectedVoice][selectedStep];
    noteSelect.replaceChildren(new Option('Пауза', ''), ...choices(selectedVoice).map(note => new Option(display(note), note)));
    noteSelect.value = current ?? '';
    byId('edit-target').textContent = voices[selectedVoice].name + ' · шаг ' + (selectedStep + 1);
  }

  function show(frame) {
    shown = { section: frame.section, bar: frame.bar, step: frame.step };
    const scene = form[frame.section];
    if (renderedSection !== frame.section) {
      renderedSection = frame.section;
      byId('scene-index').textContent = number(frame.section + 1) + ' / ' + number(form.length);
      byId('scene-title').textContent = scene.name;
      byId('scene-description').textContent = scene.caption;
      byId('pattern-title').textContent = scene.name + ' · 16 шагов';
      drawNotes();
      drawSections();
    }
    byId('bar-label').textContent = 'ТАКТ ' + number(frame.bar + 1) + ' / ' + number(scene.bars);
    cells.forEach(({ steps }) => steps.forEach((cell, step) => {
      cell.classList.toggle('cursor', playing && step === frame.step);
    }));
  }

  function advance() {
    position.step++;
    if (position.step < 16) return;
    position.step = 0;
    position.bar++;
    if (position.bar === form[position.section].bars) {
      position.section = auto ? (position.section + 1) % form.length : position.section;
      position.bar = 0;
    }
  }

  function schedule() {
    const now = audio.context.currentTime;
    if (nextTime < now) nextTime = now + 0.008;
    while (nextTime < now + 0.085) {
      const changeSection = position.step === 0 && pendingSection !== null;
      if (changeSection) {
        position.section = pendingSection;
        position.bar = 0;
        pendingSection = null;
      }
      if (position.step === 0 && position.bar === 0) audio.color(form[position.section], nextTime, easing);
      const accent = position.step % 4 === 0 ? 1 : 0.79;
      patterns[position.section].forEach((notes, voice) => {
        const note = notes[position.step];
        if (note) audio.hit(voice, note, nextTime, accent);
      });
      frames.push({ ...position, time: nextTime, changed: changeSection });
      advance();
      nextTime += 60 / bpm / 4;
    }
  }

  function animation(time) {
    const dt = lastFrameTime ? Math.min((time - lastFrameTime) / 1000, 0.07) : 0;
    lastFrameTime = time;
    if (playing) {
      const now = audio.context.currentTime;
      let frame;
      let changed = false;
      while (frames.length && frames[0].time <= now) {
        frame = frames.shift();
        changed ||= frame.changed;
      }
      if (frame) show(frame);
      if (changed) drawSections();
      sceneTime += dt * (shown.section === 3 ? 2 : 1);
    }
    PixelScreen.render(shown.section, sceneTime);
    if (audio.analyser && samples) {
      audio.analyser.getFloatTimeDomainData(samples);
      let peak = 0;
      for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
      const amount = Math.min(1, Math.sqrt(peak) * 1.65);
      meters.forEach((bar, index) => bar.classList.toggle('lit', index / meters.length < amount && peak > 0.003));
    }
    requestAnimationFrame(animation);
  }

  function updateTransport(status) {
    byId('play-label').textContent = playing ? 'Пауза' : 'Пуск';
    byId('play-icon').textContent = playing ? 'Ⅱ' : '▶';
    byId('power').classList.toggle('on', playing);
    byId('status').textContent = status;
  }

  async function ready() {
    await audio.open();
    samples ??= new Float32Array(audio.analyser.fftSize);
    voices.forEach((_, voice) => applyMix(voice));
  }

  async function togglePlay() {
    if (playing) {
      pause(false);
      return;
    }
    if (starting) return;
    starting = true;
    const attempt = ++request;
    try {
      await ready();
      if (attempt !== request) return;
      audio.color(form[position.section], audio.context.currentTime, false);
      audio.wake();
      playing = true;
      nextTime = audio.context.currentTime + 0.033;
      schedule();
      timer = setInterval(schedule, 24);
      updateTransport('ИГРАЕТ');
    } catch (error) {
      if (attempt === request) {
        pause(false);
        updateTransport('ОШИБКА ЗВУКА');
        byId('notice').textContent = error.message;
      }
    } finally {
      starting = false;
    }
  }

  function pause(reset) {
    request++;
    playing = false;
    clearInterval(timer);
    frames = [];
    audio.silence();
    position = reset ? { section: 0, bar: 0, step: 0 } : { ...shown };
    if (reset) {
      sceneTime = 0;
      pendingSection = null;
    }
    show(position);
    drawSections();
    updateTransport(reset ? 'ОЖИДАНИЕ' : 'ПАУЗА');
  }

  function randomize() {
    const notes = choices(selectedVoice);
    const previous = patterns[shown.section][selectedVoice];
    const hadNotes = previous.some(Boolean);
    const result = Array.from({ length: 16 }, (_, step) => {
      if (step === 0) return selectedVoice === 3 ? notes[0] : previous[0] ?? notes[0];
      const chance = step % 4 === 0 ? 0.88 : step % 2 === 0 ? 0.62 : 0.44;
      const active = hadNotes && Math.random() < 0.53 ? Boolean(previous[step]) : Math.random() < chance;
      if (!active) return null;
      if (selectedVoice === 3 && step % 8 === 4) return notes[1];
      if (selectedVoice === 3 && step % 8 === 0) return notes[0];
      const pool = selectedVoice === 3 ? notes : [notes[0], notes[2], notes[4], notes[5], notes[6], notes[7]];
      return pool[Math.floor(Math.random() * pool.length)];
    });
    patterns[shown.section][selectedVoice] = result;
    drawNotes();
    byId('notice').textContent = 'Новый рисунок голоса «' + voices[selectedVoice].name + '».';
  }

  byId('play').addEventListener('click', togglePlay);
  byId('stop').addEventListener('click', () => pause(true));
  byId('random').addEventListener('click', randomize);
  byId('reset').addEventListener('click', () => {
    patterns[shown.section][selectedVoice] = originalPattern(shown.section, selectedVoice);
    drawNotes();
    byId('notice').textContent = 'Исходный рисунок восстановлен.';
  });
  byId('auto').addEventListener('click', event => {
    auto = !auto;
    event.currentTarget.setAttribute('aria-pressed', String(auto));
    byId('screen-mode').textContent = auto ? 'AUTO' : 'LOOP';
    drawSections();
  });
  byId('glide').addEventListener('click', event => {
    easing = !easing;
    event.currentTarget.setAttribute('aria-pressed', String(easing));
  });
  tempo.addEventListener('input', () => {
    if (tempo.value !== '' && tempo.validity.valid) bpm = Number(tempo.value);
  });
  tempo.addEventListener('change', () => {
    if (tempo.value !== '') bpm = Math.round(Math.min(170, Math.max(60, Number(tempo.value))));
    tempo.value = bpm;
  });
  noteSelect.addEventListener('change', () => {
    patterns[shown.section][selectedVoice][selectedStep] = noteSelect.value || null;
    drawNotes();
  });

  const keyboard = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'];
  document.addEventListener('keydown', async event => {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        event.target.closest('input, select, textarea, [contenteditable]')) return;
    if (event.code === 'Space' && !event.target.closest('button')) {
      event.preventDefault();
      togglePlay();
      return;
    }
    const key = keyboard.indexOf(event.code);
    if (key < 0) return;
    const voice = selectedVoice;
    const available = choices(voice);
    const note = available[key % available.length];
    const attempt = request;
    try {
      await ready();
      if (attempt !== request) return;
      if (!playing) audio.color(form[shown.section], audio.context.currentTime, false);
      audio.wake();
      audio.hit(voice, note, audio.context.currentTime + 0.005);
    } catch (error) {
      byId('notice').textContent = error.message;
    }
  });

  buildGrid();
  show(position);
  requestAnimationFrame(animation);
})();
