import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { choices, display, form, originalPattern, voices } from './score.js';
import { createScreen } from './screen.js';
import { Transport } from './transport.js';
import { Starfield } from './Starfield.jsx';

const steps = Array.from({ length: 16 }, (_, index) => index);
const keys = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'];
const number = value => String(value).padStart(2, '0');
const barCount = new Intl.PluralRules('ru');
const formatBars = count => count + ' ' + ({ one: 'такт', few: 'такта' }[barCount.select(count)] ?? 'тактов');
const totalBars = form.reduce((total, section) => total + section.bars, 0);

const solarPlanets = [
  { name: 'Меркурий', orbit: 30, size: 6, angle: 0.5 },
  { name: 'Венера',   orbit: 44, size: 8, angle: 2.2 },
  { name: 'Земля',    orbit: 58, size: 8, angle: 3.5, inactive: true },
  { name: 'Марс',     orbit: 72, size: 7, angle: 5.1 },
  { name: 'Юпитер',   orbit: 98, size: 15, angle: 1.3 },
  { name: 'Сатурн',   orbit: 122, size: 13, angle: 4.3 },
  { name: 'Уран',     orbit: 142, size: 10, angle: 0.9, inactive: true },
  { name: 'Нептун',   orbit: 160, size: 10, angle: 2.9, inactive: true },
];

const activeOrder = form.map(section => section.name);

function PlanetDisplay({ transport, view }) {
  const canvas = useRef(null);
  const scene = form[view.section];

  useEffect(() => {
    const render = createScreen(canvas.current);
    const start = performance.now();
    transport.drawScreen = section => render(section, (performance.now() - start) / 1000);
    transport.drawScreen(transport.getSnapshot().section);
    return () => { transport.drawScreen = null; };
  }, [transport]);

  return (
    <div className="planet-stage">
      <canvas ref={canvas} id="world" width="320" height="138" aria-hidden="true" />
      <div className="screen-bottom">
        <p id="scene-title" data-star-surface>{scene.name}</p>
        <span id="bar-label" data-star-surface>ТАКТ {number(view.bar + 1)} / {number(scene.bars)}</span>
      </div>
    </div>
  );
}

function SolarMap({ transport, view }) {
  const cx = 180;
  const cy = 110;

  return (
    <div className="solar-map">
      <svg viewBox="0 0 360 220" role="group" aria-label="Карта солнечной системы">
        <defs>
          <radialGradient id="sun-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#8a8a8a" />
            <stop offset="55%" stopColor="#5e5e5e" />
            <stop offset="100%" stopColor="#3a3a3a" />
          </radialGradient>
          <radialGradient id="planet-shade" cx="35%" cy="30%" r="78%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
            <stop offset="42%" stopColor="#ffffff" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.62" />
          </radialGradient>
          <radialGradient id="planet-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>

        {solarPlanets.map(p => (
          <ellipse key={'o' + p.name} cx={cx} cy={cy} rx={p.orbit} ry={p.orbit * 0.58}
            fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="0.7" />
        ))}

        <circle cx={cx} cy={cy} r="14" fill="url(#sun-core)" />

        {solarPlanets.map(p => {
          const x = cx + Math.cos(p.angle) * p.orbit;
          const y = cy + Math.sin(p.angle) * p.orbit * 0.58;
          const order = activeOrder.indexOf(p.name);
          const active = order >= 0 && !p.inactive;
          const isCurrent = active && order === view.section;
          const isPending = active && order === view.pending;

          return (
            <g key={p.name}
              className={['solar-planet', active && 'active', isCurrent && 'current', isPending && 'pending'].filter(Boolean).join(' ')}
              transform={`translate(${x} ${y})`}
              onClick={active ? () => transport.selectSection(order) : undefined}
              role={active ? 'button' : undefined}
              tabIndex={active ? 0 : -1}
              aria-label={active ? 'Композиция ' + p.name : p.name + ' (неактивна)'}
              aria-pressed={active ? isCurrent : undefined}
              onKeyDown={active ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); transport.selectSection(order); } } : undefined}
            >
              {(isCurrent || isPending) && (
                <circle className="solar-halo" r={p.size * 2.6} fill="url(#planet-glow)" />
              )}
              <g className="solar-body" style={{ '--order': order }}>
                <g className="solar-scale">
                  <circle r={p.size} fill="#000000" />
                  <circle r={p.size - 0.8} fill="#ffffff" opacity={active ? 1 : 0.28} />
                  <circle r={p.size - 0.8} fill="url(#planet-shade)" opacity={active ? 0.85 : 0.2} />
                  {p.name === 'Сатурн' && (
                    <ellipse rx={p.size * 1.8} ry={p.size * 0.48} fill="none"
                      stroke="#ffffff" strokeWidth="1.2" opacity={active ? 0.9 : 0.25}
                      transform="rotate(-22)" />
                  )}
                </g>
                {active && (
                  <text y={p.size + 11} textAnchor="middle" className="solar-label">{p.name}</text>
                )}
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Arrangement({ transport, view }) {
  let status = view.auto ? 'Автопереход включён' : 'Повтор текущей части';
  if (view.pending !== null) status = 'Со следующего такта · ' + form[view.pending].name;

  return (
    <section className="arrangement" aria-labelledby="arrangement-title">
      <div className="panel-heading">
        <h2 id="arrangement-title">Композиция · {form[view.section].name}</h2>
        <button type="button" id="auto" className="mode" aria-label="Автопереход между частями" aria-pressed={view.auto}
          title="Автопереход между частями" onClick={() => transport.update({ auto: !view.auto })}>AUTO</button>
      </div>
      <SolarMap transport={transport} view={view} />
      <div className="arrangement-footer">
        <span id="form-status">{status}</span>
        <span id="form-length">{formatBars(view.auto ? totalBars : form[view.section].bars)}</span>
      </div>
    </section>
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
    <div className="transport" data-star-surface>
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

function VoiceBar({ patterns, selection, setSelection, setPattern, view, setNotice }) {
  const { voice, step } = selection;
  const pattern = patterns[view.section];
  const options = choices(voice);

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
    <section className="voice-bar" data-star-surface aria-label="Инструменты и действия">
      <div className="voice-bar-actions">
        <button type="button" id="random" title="Изменить рисунок выбранного голоса" onClick={randomize}>⤨ Рандом</button>
        <button type="button" id="reset" title="Вернуть исходный рисунок выбранного голоса" onClick={reset}>↺ Сброс</button>
        <div className="editor">
          <label htmlFor="note">Нота шага</label>
          <select id="note" value={pattern[voice][step] ?? ''} onChange={chooseNote}>
            <option value="">Пауза</option>
            {options.map(note => <option value={note} key={note}>{display(note)}</option>)}
          </select>
        </div>
      </div>
      <div className="voice-bar-list">
        {voices.map((instrument, index) => (
          <button type="button" key={instrument.id}
            className={'voice-chip' + (index === voice ? ' selected' : '')}
            aria-pressed={index === voice}
            onClick={() => setSelection({ voice: index, step })}>
            {instrument.name}
          </button>
        ))}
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
    <>
      <Starfield />
      <div className="shell">
        <main>
          <section className="intro" aria-labelledby="title">
            <h1 id="title" data-star-surface>STAR<span>-</span>SYNTH</h1>
          </section>

          <div className="deck">
            <section className="monitor" aria-label="Планета текущей композиции">
              <PlanetDisplay transport={transport} view={view} />
              <TransportControls transport={transport} view={view} />
            </section>

            <div className="side">
              <Arrangement transport={transport} view={view} />
              <VoiceBar patterns={patterns} selection={selection} setSelection={setSelection}
                setPattern={setPattern} view={view} setNotice={setNotice} />
            </div>
          </div>

          <footer className="shortcut" data-star-surface>
            <span>{['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K'].map(key => (
              <Fragment key={key}><kbd>{key}</kbd>{' '}</Fragment>
            ))}Играть выбранным голосом</span>
          </footer>
          <p className="sr-only" id="notice" role="status">{view.error || notice}</p>
        </main>
      </div>
    </>
  );
}