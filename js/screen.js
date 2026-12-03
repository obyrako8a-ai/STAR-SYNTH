'use strict';

window.PixelScreen = (() => {
  const canvas = document.getElementById('world');
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const points = Array.from({ length: 92 }, (_, ix) => [
    (ix * ix * 17 + ix * 81) % 359, (ix * ix * 7 + ix * 13) % 75 + 4, ix % 7 === 0,
  ]);

  function rect(color, x, y, w, h) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function skyline(base, offset, color, windows, glow) {
    for (let i = -1; i < 29; i++) {
      const seed = i + 3;
      const x = i * 15 - offset;
      const buildingHeight = 7 + ((seed * seed * 17 + seed * 11) % (windows ? 32 : 19));
      const w = 7 + (seed * 7) % 9;
      const y = base - buildingHeight;
      rect(color, x, y, w, buildingHeight);
      if (seed % 3 === 0) rect(color, x + 3, y - 4, 1, 4);
      if (!windows) continue;
      for (let row = y + 4; row < base - 2; row += 4) {
        for (let col = x + 2; col < x + w - 1; col += 4) {
          if ((row + col + seed) % 9 < 5) rect(glow, col, row, 2, 1);
        }
      }
    }
  }

  function render(section, time = 0) {
    if (!ctx) return;
    const [top, low, light] = PixelScore.form[section].sky;
    const gradient = ctx.createLinearGradient(0, 0, 0, 102);
    gradient.addColorStop(0, top);
    gradient.addColorStop(0.65, low);
    gradient.addColorStop(1, '#412648');
    rect(gradient, 0, 0, width, height);

    const shift = Math.floor(time * 6);
    for (const [starX, y, bright] of points) {
      rect(bright ? light : '#b79ab085', (starX - shift % 360 + 360) % 360, y, bright ? 2 : 1, 1);
    }

    const moonX = 247;
    const moonY = 54;
    for (let y = -25; y <= 25; y++) {
      const half = Math.floor(Math.sqrt(26 * 26 - y * y));
      if ((y < 3 || y % 5 < 3) && !(section === 2 && y > -9)) {
        rect(y < -8 ? '#ffd0a2' : light, moonX - half, moonY + y, 2 * half, 1);
      }
    }
    skyline(98, shift % 15, '#32263f', false);
    skyline(112, (shift * 2) % 15, '#211c32', true, '#aa627dbb');
    rect('#1a1725', 0, 112, width, 21);
    rect('#654051', 0, 113, width, 1);
    rect('#6b4063', 0, 123, width, 1);
    for (let x = -24; x < width; x += 24) {
      rect(light, x - (shift * 4) % 24, 126, 8, 1);
    }
    for (let y = 0; y < height; y += 2) rect('#130d1c20', 0, y, width, 1);
  }

  return { render };
})();
