import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { choices, display, form, originalPattern, voices } from './score.js';
import { createScreen } from './screen.js';
import { Transport } from './transport.js';

const steps = Array.from({ length: 16 }, (_, index) => index);
const keys = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'];
const number = value => String(value).padStart(2, '0');
const barCount = new Intl.PluralRules('ru');
const formatBars = count => count + ' ' + ({ one: 'такт', few: 'такта' }[barCount.select(count)] ?? 'тактов');
const totalBars = form.reduce((total, section) => total + section.bars, 0);

function CityDisplay({ transport, view }) {
  const canvas = useRef(null);
  const scene = form[view.section];

  useEffect(() => {
    transport.drawScreen = createScreen(canvas.current);
    transport.drawScreen(transport.getSnapshot().section, transport.sceneTime);
    return () => { transport.drawScreen = null; };
  }, [transport]);

  return (
    <div className="crt">
      <canvas ref={canvas} id="world" width="360" height="133" aria-hidden="true" />
      <div className="screen-top">
        <span id="scene-index">{number(view.section + 1)} / {number(form.length)}</span>
        <span id="screen-mode">{view.auto ? 'AUTO' : 'LOOP'}</span>
      </div>
      <div className="screen-bottom">
        <div><p id="scene-title">{scene.name}</p><p id="scene-description">{scene.caption}</p></div>
        <span id="bar-label">ТАКТ {number(view.bar + 1)} / {number(scene.bars)}</span>
      </div>
    </div>
  );
}

function TransportControls({ transport, view }) {
  const [tempo, setTempo] = useState(String(transport.bpm));

  function changeTempo(event) {
    const { value, validity } = event.currentTarget;
    setTempo(value);
    if (value !== '' && validity.valid) transport.bpm = Number(value);
  }

  function normalizeTempo() {
    if (tempo !== '') transport.bpm = Math.round(Math.min(170, Math.max(60, Number(tempo))));
    setTempo(String(transport.bpm));
  }

  return (
    <div className="transport">
      <button type="button" className="play" id="play" onClick={transport.togglePlay}>
        <span id="play-icon" aria-hidden="true">{view.playing ? 'Ⅱ' : '▶'}</span>
        <span id="play-label">{view.playing ? 'Пауза' : 'Пуск'}</span>
      </button>
      <button type="button" id="stop" className="square" title="Остановить и вернуться к началу" aria-label="Стоп" onClick={() => transport.pause(true)}>■</button>
      <label className="tempo">
        <input id="tempo" type="number" min="60" max="170" value={tempo} onChange={changeTempo} onBlur={normalizeTempo} aria-label="Темп в ударах в минуту" />
        <span>BPM</span>
      </label>
      <div className="meter" aria-hidden="true" id="meter">
        {Array.from({ length: 14 }, (_, index) => <i key={index} className={index < view.level ? 'lit' : ''} />)}
      </div>
    </div>
  );
}

function Arrangement({ transport, view }) {
  let status = view.auto ? 'Автопереход включён' : 'Повтор текущей части';
  if (view.pending !== null) status = 'Со следующего такта · ' + form[view.pending].name;

  return (
    <section className="arrangement" aria-labelledby="arrangement-title">
      <div className="panel-heading">
        <h2 id="arrangement-title">Композиция</h2>
        <button type="button" id="auto" className="mode" aria-label="Автопереход между частями" aria-pressed={view.auto}
          title="Автопереход между частями" onClick={() => transport.update({ auto: !view.auto })}>AUTO</button>
      </div>
      <div id="sections" className="sections">
        {form.map(({ name, bars }, index) => (
          <button type="button" className={['section-button', index === view.section && 'current', index === view.pending && 'pending'].filter(Boolean).join(' ')}
            key={name} onClick={() => transport.selectSection(index)} aria-current={index === view.section ? 'step' : undefined}>
            <span className="section-order">{number(index + 1)}</span><strong>{name}</strong><span className="section-length">{formatBars(bars)}</span>
          </button>
        ))}
      </div>
      <div className="arrangement-footer">
        <span id="form-status">{status}</span>
        <span id="form-length">{formatBars(view.auto ? totalBars : form[view.section].bars)}</span>
      </div>
    </section>
  );
}

function VoiceRow({ voice, index, notes, mixer, selection, view, setMix, selectVoice, selectCell }) {
  const selected = index === selection.voice;
  return (
    <>
      <div className={'lane' + (selected ? ' selected' : '')} style={{ '--voice': voice.color }}>
        <button type="button" className="voice-select" aria-label={'Выбрать голос «' + voice.name + '»'} aria-pressed={selected}
          title={'Играть голосом «' + voice.name + '»'} onClick={() => selectVoice(index)}>
          {voice.shape}<span className="voice-name">{voice.name}</span>
        </button>
        <input type="range" min="0" max="100" value={Math.round(mixer.gain * 100)}
          title={voice.detail + ' · панорама ' + Math.round(voice.pan * 100)} aria-label={'Громкость голоса «' + voice.name + '»'}
          onChange={event => setMix(index, { gain: Number(event.currentTarget.value) / 100 })} />
        <button type="button" className="mute" aria-label={'Заглушить голос «' + voice.name + '»'} aria-pressed={mixer.muted}
          onClick={() => setMix(index, { muted: !mixer.muted })}>M</button>
      </div>
      {notes.map((note, step) => {
        const label = voice.name + ', шаг ' + (step + 1) + ', ' + (note ? display(note) : 'пауза');
        const className = [
          'cell', step % 4 === 0 && 'group-start', note && 'active',
          selected && selection.step === step && 'selected', view.playing && view.step === step && 'cursor',
        ].filter(Boolean).join(' ');
        const glyph = index === 3 ? ['●', '◆', '×'][choices(index).indexOf(note)] : note?.replace('b', '♭');
        return (
          <button key={step} type="button" className={className} style={{ '--voice': voice.color }}
            title={label} aria-label={label} aria-pressed={Boolean(note)}
            onClick={event => selectCell(index, step, event.shiftKey)}>{glyph ?? '·'}</button>
        );
      })}
    </>
  );
}

function Sequencer({ patterns, mixer, selection, view, transport, setPattern, setMix, setSelection, setNotice }) {
  const { voice, step } = selection;
  const pattern = patterns[view.section];
  const options = choices(voice);

  function chooseCell(index, position, selectOnly) {
    const notes = pattern[index];
    if (!selectOnly) {
      const current = notes[position];
      const available = choices(index);
      const starter = index === 3 && position % 4 !== 0 ? available[2] : available[0];
      setPattern(view.section, index, notes.map((note, i) => i === position ? (current ? null : starter) : note));
    }
    setSelection({ voice: index, step: position });
  }

  function chooseNote(event) {
    const value = event.currentTarget.value || null;
    setPattern(view.section, voice, pattern[voice].map((note, index) => step === index ? value : note));
  }

  function randomize() {
    const previous = pattern[voice];
    const hadNotes = previous.some(Boolean);
    const pool = voice === 3 ? options : [options[0], options[2], options[4], options[5], options[6], options[7]];
    const notes = steps.map(index => {
      if (index === 0) return voice === 3 ? options[0] : previous[0] ?? options[0];
      const chance = index % 4 === 0 ? 0.88 : index % 2 === 0 ? 0.62 : 0.44;
      const active = hadNotes && Math.random() < 0.53 ? Boolean(previous[index]) : Math.random() < chance;
      if (!active) return null;
      if (voice === 3 && index % 8 === 4) return options[1];
      if (voice === 3 && index % 8 === 0) return options[0];
      return pool[Math.floor(Math.random() * pool.length)];
    });
    setPattern(view.section, voice, notes);
    setNotice('Новый рисунок голоса «' + voices[voice].name + '».');
  }

  function reset() {
    setPattern(view.section, voice, originalPattern(view.section, voice));
    setNotice('Исходный рисунок восстановлен.');
  }

  return (
    <section className="sequencer" aria-labelledby="sequencer-title">
      <div className="panel-heading seq-heading">
        <div>
          <h2 id="sequencer-title">Секвенсор</h2>
          <p className="panel-detail" id="pattern-title">{form[view.section].name} · 16 шагов</p>
        </div>
        <div className="seq-actions">
          <button type="button" id="random" title="Изменить рисунок выбранного голоса" onClick={randomize}>⤨ Рандом</button>
          <button type="button" id="reset" title="Вернуть исходный рисунок выбранного голоса" onClick={reset}>↺ Сброс</button>
        </div>
      </div>
      <div className="scroll-grid" tabIndex={0} role="region" aria-label="Сетка секвенсора">
        <div id="grid" className="step-grid">
          <span className="grid-label">ГОЛОС / УРОВЕНЬ</span>
          {steps.map(index => <span className={'step-number' + (index % 4 === 0 ? ' downbeat' : '')} key={index}>{number(index + 1)}</span>)}
          {voices.map((instrument, index) => (
            <VoiceRow key={instrument.id} voice={instrument} index={index} notes={pattern[index]} mixer={mixer[index]}
              view={view} selection={selection} setMix={setMix} selectVoice={next => setSelection({ voice: next, step })}
              selectCell={chooseCell} />
          ))}
        </div>
      </div>
      <div className="editor">
        <div>
          <label htmlFor="note">Нота шага</label>
          <select id="note" value={pattern[voice][step] ?? ''} onChange={chooseNote}>
            <option value="">Пауза</option>
            {options.map(note => <option value={note} key={note}>{display(note)}</option>)}
          </select>
          <span id="edit-target" className="panel-detail">{voices[voice].name} · шаг {step + 1}</span>
        </div>
        <button type="button" id="glide" className="mode" aria-pressed={view.easing} title="Плавные переходы фильтров между частями"
          onClick={() => transport.update({ easing: !view.easing })}>Изинг</button>
      </div>
    </section>
  );
}

export function App() {
  const [patterns, setPatterns] = useState(() => form.map((_, section) => voices.map((_, voice) => originalPattern(section, voice))));
  const [mixer, setMixer] = useState(() => voices.map(({ gain }) => ({ gain, muted: false })));
  const [selection, setSelection] = useState({ voice: 0, step: 0 });
  const [notice, setNotice] = useState('');
  const currentPatterns = useRef(patterns);
  const currentMixer = useRef(mixer);
  const [transport] = useState(() => new Transport(currentPatterns, currentMixer));
  const view = useSyncExternalStore(transport.subscribe, transport.getSnapshot);

  useEffect(() => {
    transport.run();
    return () => transport.dispose();
  }, [transport]);

  useEffect(() => {
    function handleKey(event) {
      if (event.repeat || event.ctrlKey || event.altKey || event.metaKey ||
        event.target.closest('input, select, textarea, [contenteditable]')) return;
      if (event.code === 'Space' && !event.target.closest('button')) {
        event.preventDefault();
        transport.togglePlay();
        return;
      }
      const key = keys.indexOf(event.code);
      if (key < 0) return;
      const available = choices(selection.voice);
      transport.playVoice(selection.voice, available[key % available.length]);
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [selection.voice, transport]);

  function setPattern(section, voice, notes) {
    const next = currentPatterns.current.map((bank, index) =>
      index === section ? bank.map((pattern, row) => row === voice ? notes : pattern) : bank);
    currentPatterns.current = next;
    setPatterns(next);
  }

  function setMix(voice, value) {
    const next = currentMixer.current.map((channel, index) => index === voice ? { ...channel, ...value } : channel);
    currentMixer.current = next;
    setMixer(next);
    transport.applyMix(voice);
  }

  return (
    <div className="shell">
      <header className="masthead">
        <div className="brand"><span className="brand-icon" aria-hidden="true">▦</span> PIXEL AUDIO SYSTEM</div>
        <span className={'power' + (view.playing ? ' on' : '')} id="power"><i /><span id="status">{view.status}</span></span>
      </header>
      <main>
        <section className="intro" aria-labelledby="title">
          <h1 id="title">ПИКСЕЛЬ<span>-</span>СИНТ<span className="version">2.0</span></h1>
          <p>«Ночной маршрут» <span aria-hidden="true">/</span> 4 голоса · ре минор</p>
        </section>
        <div className="deck">
          <section className="monitor" aria-label="Экран композиции">
            <CityDisplay transport={transport} view={view} />
            <TransportControls transport={transport} view={view} />
          </section>
          <Arrangement transport={transport} view={view} />
        </div>
        <Sequencer patterns={patterns} mixer={mixer} selection={selection} view={view} transport={transport}
          setPattern={setPattern} setMix={setMix} setSelection={setSelection} setNotice={setNotice} />
        <footer className="shortcut">
          <span><kbd>Пробел</kbd> Пуск / пауза</span>
          <span>{['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K'].map(key => (
            <Fragment key={key}><kbd>{key}</kbd>{' '}</Fragment>
          ))}Играть выбранным голосом</span>
          <span><kbd>Shift</kbd> + клик по шагу · выбрать для правки</span>
        </footer>
        <p className="sr-only" id="notice" role="status">{view.error || notice}</p>
      </main>
    </div>
  );
}
