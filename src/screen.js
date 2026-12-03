const TAU = Math.PI * 2;
const mapWidth = 256;
const mapHeight = 128;
const radius = 48;
const diameter = radius * 2 + 1;
const axis = 0.21;
const cosine = Math.cos(axis);
const sine = Math.sin(axis);

const planets = [
  { type: 'rock', color: 170, speed: 0.36, offset: 0.8 },
  { type: 'cloud', color: 219, speed: 0.24, offset: 2.4 },
  { type: 'desert', color: 183, speed: 0.31, offset: 3.8 },
  { type: 'giant', color: 197, speed: 0.45, offset: 4.7 },
  { type: 'ringed', color: 205, speed: 0.29, offset: 1.1 },
];

const craters = [
  [0.07, 0.40, 0.052], [0.14, 0.72, 0.038], [0.18, 0.34, 0.026],
  [0.28, 0.54, 0.055], [0.36, 0.69, 0.042], [0.42, 0.37, 0.031],
  [0.52, 0.63, 0.069], [0.58, 0.43, 0.029], [0.59, 0.27, 0.042],
  [0.68, 0.41, 0.052], [0.74, 0.70, 0.047], [0.78, 0.56, 0.023],
  [0.87, 0.29, 0.051], [0.93, 0.59, 0.06], [0.98, 0.45, 0.024],
];

const rocket = [
  '......s......',
  '.....sssw....',
  '..g.swwwws...',
  'fggswwdwwwss.',
  'wsswwddddwwww',
  'fggswwdwwwss.',
  '..g.swwwws...',
  '.....sssw....',
  '......s......',
];

const rocketColors = {
  w: '#f5f5f5',
  s: '#a0a0a0',
  g: '#616161',
  d: '#272727',
  f: '#d3d3d3',
};

const wrap = (value, size) => (value % size + size) % size;
const mix = (a, b, amount) => a + (b - a) * amount;
const ease = t => t * t * (3 - 2 * t);

function grain(x, y, seed) {
  let hash = Math.imul(x + 97, 0x41c64e6d)
    ^ Math.imul(y + 641, 0x5bd1e995)
    ^ Math.imul(seed, 0x27d4eb2d);

  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  return ((hash ^ (hash >>> 13)) >>> 0) / 4294967296;
}

function noise(u, v, frequency, seed) {
  const x = u * frequency;
  const y = v * frequency;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const a = wrap(ix, frequency);
  const b = wrap(ix + 1, frequency);
  const tx = ease(x - ix);

  return mix(
    mix(grain(a, iy, seed), grain(b, iy, seed), tx),
    mix(grain(a, iy + 1, seed), grain(b, iy + 1, seed), tx),
    ease(y - iy),
  );
}

function widthDistance(a, b) {
  const d = Math.abs(a - b);
  return Math.min(d, 1 - d);
}

function texture(planet) {
  const pixels = new Uint8ClampedArray(mapWidth * mapHeight);

  for (let y = 0; y < mapHeight; y++) {
    for (let x = 0; x < mapWidth; x++) {
      const u = x / mapWidth;
      const v = y / mapHeight;
      const terrain = noise(u, v, 8, 41) - 0.5;
      const detail = (noise(u, v, 31, 82) - 0.5) * 17;
      const speckle = (grain(x, y, 3) - 0.5) * 9;
      let value = planet.color + detail + speckle;

      if (planet.type === 'rock') {
        value += terrain * 61;
        for (const [cx, cy, r] of craters) {
          const distance = Math.hypot(widthDistance(u, cx) * 1.75, v - cy);
          if (distance < r) {
            value += distance > r * 0.78 ? 40 : -45 * (1 - 0.48 * distance / r);
          }
        }
      } else if (planet.type === 'cloud') {
        const flow = v * 28 + Math.sin(u * TAU * 3) * 0.8 + terrain * 3.2;
        value += Math.sin(flow) * 17 + Math.cos(flow * 2.3) * 9 + terrain * 17;
      } else if (planet.type === 'desert') {
        value += terrain > 0.11 ? -37 : terrain * 50;
        value += Math.abs(v - 0.5) > 0.41 + terrain * 0.11 ? 53 : 0;
      } else {
        const latitude = v * (planet.type === 'giant' ? 45 : 55) + terrain * 1.05;
        value += Math.sin(latitude) * 25 + Math.sin(latitude * 1.76) * 11;

        if (planet.type === 'giant') {
          const storm = Math.hypot(
            widthDistance(u, 0.42) / 0.075,
            (v - 0.61) / 0.041,
          );

          if (storm < 1) value += -43 + storm * 28;
        }
      }

      pixels[y * mapWidth + x] = value;
    }
  }

  return pixels;
}

function globePixels() {
  const points = [];

  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      const nx = (x * cosine + y * sine) / radius;
      const ny = (y * cosine - x * sine) / radius;
      const square = nx * nx + ny * ny;
      if (square > 1) continue;

      const nz = Math.sqrt(1 - square);
      const key = Math.max(0, -nx * 0.60 - ny * 0.40 + nz * 0.69);
      const shade = 0.17 + key * 0.81 + Math.max(0, 0.19 - nz) * 0.46;

      points.push({
        index: ((y + radius) * diameter + x + radius) * 4,
        longitude: Math.atan2(nx, nz) / TAU + 0.5,
        latitude: Math.min(
          mapHeight - 1,
          Math.floor((Math.asin(ny) / Math.PI + 0.5) * mapHeight),
        ),
        shade,
        dither: ((x + y) & 1) * 6 - 3,
      });
    }
  }

  return points;
}

function orbit(cx, cy, angle, horizontal, vertical, tilt) {
  const x = Math.cos(angle) * horizontal;
  const y = Math.sin(angle) * vertical;

  return {
    x: cx + x * Math.cos(tilt) - y * Math.sin(tilt),
    y: cy + x * Math.sin(tilt) + y * Math.cos(tilt),
  };
}

function drawRings(context, cx, cy, front) {
  const start = front ? 0 : Math.PI;

  for (const [radius, color] of [
    [59, '#4d4d4d'], [61, '#949494'], [63, '#bdbdbd'], [65, '#d2d2d2'],
    [67, '#949494'], [71, '#5e5e5e'], [73, '#a0a0a0'], [75, '#bdbdbd'],
    [77, '#777'],
  ]) {
    context.fillStyle = color;

    for (let angle = start; angle < start + Math.PI; angle += 0.011) {
      const point = orbit(cx, cy, angle, radius, radius * 0.29, -0.22);
      context.fillRect(Math.round(point.x), Math.round(point.y), 2, 1);
    }
  }
}

function drawRocket(context, point, heading, time) {
  const scale = 1.28;
  const headingX = Math.cos(heading) / scale;
  const headingY = Math.sin(heading) / scale;
  const flame = 2 + Math.floor(time * 10) % 4;

  for (let y = -15; y <= 15; y++) {
    for (let x = -15; x <= 15; x++) {
      const px = Math.round(x * headingX + y * headingY);
      const py = Math.round(y * headingX - x * headingY);
      const tone = rocket[py + 4]?.[px + 6];

      if (rocketColors[tone]) {
        context.fillStyle = rocketColors[tone];
      } else if (py === 0 && px < -6 && px >= -6 - flame) {
        context.fillStyle = px % 2 === 0 ? '#a4a4a4' : '#f5f5f5';
      } else {
        continue;
      }

      context.fillRect(
        Math.round(point.x) + x,
        Math.round(point.y) + y,
        1,
        1,
      );
    }
  }
}

export function createScreen(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const surface = document.createElement('canvas');
  surface.width = diameter;
  surface.height = diameter;

  const globe = surface.getContext('2d');
  const bitmap = globe.createImageData(diameter, diameter);
  const points = globePixels();
  const maps = planets.map(texture);
  const centerX = Math.floor(canvas.width / 2);
  const centerY = Math.floor(canvas.height / 2);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lastFrame = -1;
  let lastSection = -1;

  return (section, elapsed) => {
    const time = reduceMotion.matches ? 0 : elapsed;
    const frame = Math.floor(time * 25);
    if (frame === lastFrame && section === lastSection) return;
    lastFrame = frame;
    lastSection = section;

    const planet = planets[section];
    const map = maps[section];
    const rotation = (planet.offset + time * planet.speed) / TAU;

    for (const { index, longitude, latitude, shade, dither } of points) {
      const u = wrap(Math.floor((longitude - rotation) * mapWidth), mapWidth);
      const raw = map[latitude * mapWidth + u] * shade + dither;
      const value = Math.max(12, Math.min(251, Math.round(raw / 11) * 11));
      bitmap.data[index] = bitmap.data[index + 1] = bitmap.data[index + 2] = value;
      bitmap.data[index + 3] = 255;
    }

    const angle = 0.34 + time * 0.57;
    const point = orbit(centerX, centerY, angle, 101, 42, -0.20);
    const ahead = orbit(centerX, centerY, angle + 0.03, 101, 42, -0.20);
    const heading = Math.atan2(ahead.y - point.y, ahead.x - point.x);
    const rocketInFront = Math.sin(angle) >= 0;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (planet.type === 'ringed') drawRings(ctx, centerX, centerY, false);
    if (!rocketInFront) drawRocket(ctx, point, heading, time);

    globe.putImageData(bitmap, 0, 0);
    ctx.drawImage(surface, centerX - radius, centerY - radius);

    if (planet.type === 'ringed') drawRings(ctx, centerX, centerY, true);
    if (rocketInFront) drawRocket(ctx, point, heading, time);
  };
}