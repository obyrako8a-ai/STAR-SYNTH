const score = (() => {
  // Octaves follow MIDI convention. Every group below is one bar of 16th notes.
  const scale = ['D4', 'E4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5'];
  const drums = ['Бочка', 'Малый', 'Хэт'];
  const voices = [
    { id: 'lead', name: 'Пульс', detail: 'Мелодия', shape: '▰', color: '#ffac62', pan: -0.5, gain: 0.79 },
    { id: 'bass', name: 'Бас', detail: 'Низ', shape: '▾', color: '#ad9dff', pan: 0.37, gain: 0.85 },
    { id: 'pad', name: 'Эхо', detail: 'Арпеджио', shape: '✦', color: '#84dfcc', pan: -0.22, gain: 0.67 },
    { id: 'beat', name: 'Шум', detail: 'Ударные', shape: '✚', color: '#eb95b2', pan: 0.22, gain: 0.77 },
  ];

  const form = [
    {
      name: 'Запуск', caption: 'Первые огни ночного города', bars: 4, cutoffs: [1450, 620, 1250, 6100], echo: 0.2,
      sky: ['#201832', '#482846', '#f4885d'],
      patterns: [
        'D4 . . . F4 . . . A4 . . . G4 . F4 .',
        '. . . . . . . . . . . . . . . .',
        'D4 . . . . . A4 . . . . . F4 . . .',
        '. . . . . . . . . . . . . . . .',
      ],
    },
    {
      name: 'Разгон', caption: 'Ритм улиц подхватывает мелодию', bars: 4, cutoffs: [2600, 810, 1900, 7700], echo: 0.16,
      sky: ['#201b43', '#5a3d70', '#ffa663'],
      patterns: [
        'D4 . F4 . A4 . . G4 F4 . E4 . D4 . . .',
        'D2 . . . D2 . . A2 Bb2 . . . A2 . . .',
        'F4 . A4 . . . D5 . E4 . G4 . . . C5 .',
        'Бочка . Хэт . Малый . Хэт . Бочка . Хэт Бочка Малый . Хэт .',
      ],
    },
    {
      name: 'Тоннель', caption: 'Свет прерывается, остаётся эхо', bars: 2, cutoffs: [760, 450, 870, 3800], echo: 0.32,
      sky: ['#14162e', '#332653', '#af91f7'],
      patterns: [
        '. . . . Bb4 . . . A4 . . . G4 . . .',
        'Bb2 . . . . . . . A2 . . . . . . .',
        'D4 . . F4 . . Bb4 . E4 . . G4 . . Bb4 .',
        '. . . Хэт . . . . Бочка . . . . . Хэт .',
      ],
    },
    {
      name: 'Пик', caption: 'Все голоса сходятся над городом', bars: 4, cutoffs: [3950, 1050, 2900, 9500], echo: 0.24,
      sky: ['#30224b', '#8e3f67', '#ffd185'],
      patterns: [
        'D5 . C5 . A4 . G4 . F4 G4 A4 . C5 . D5 .',
        'D2 . D2 . A2 . D2 . Bb2 . Bb2 . C3 . A2 .',
        'F4 A4 . D5 . A4 F4 . G4 Bb4 . D5 . C5 A4 .',
        'Бочка . Хэт Хэт Малый . Хэт Бочка Бочка . Хэт . Малый . Хэт Хэт',
      ],
    },
    {
      name: 'Рассвет', caption: 'Тема стихает и возвращается к началу', bars: 2, cutoffs: [1150, 520, 1080, 4700], echo: 0.29,
      sky: ['#2f2450', '#975972', '#ffc692'],
      patterns: [
        'A4 . . . G4 . . . F4 . E4 . D4 . . .',
        'D2 . . . . . . . . . . . . . . .',
        'F4 . . . A4 . . . D4 . . . . . . .',
        '. . Хэт . . . . . . . . . . . . .',
      ],
    },
  ];

  function originalPattern(section, voice) {
    return form[section].patterns[voice].split(' ').map(note => note === '.' ? null : note);
  }

  function choices(voice) {
    if (voice === 1) return ['D2', 'E2', 'F2', 'G2', 'A2', 'Bb2', 'C3', 'D3'];
    return voice === 3 ? drums : scale;
  }

  function display(note) {
    const names = { D: 'Ре', E: 'Ми', F: 'Фа', G: 'Соль', A: 'Ля', Bb: 'Си♭', C: 'До' };
    return note.replace(/^([A-G]b?)(\d)$/, (_, pitch, octave) => names[pitch] + octave);
  }

  function frequency(note) {
    const offsets = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, Bb: 10 };
    const pitch = note.slice(0, -1);
    const octave = Number(note.at(-1));
    return 440 * 2 ** (((octave + 1) * 12 + offsets[pitch] - 69) / 12);
  }

  return { voices, form, choices, originalPattern, frequency, display };
})();

export const { voices, form, choices, originalPattern, frequency, display } = score;
