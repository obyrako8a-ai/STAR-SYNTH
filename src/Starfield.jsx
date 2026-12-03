import { useEffect, useRef } from 'react';

const lensRadius = 162;

function createStars(count) {
  let seed = 0x4d13a36f;
  function next() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  return Array.from({ length: count }, () => {
    const x = next();
    const y = next();
    const brightness = next();
    return {
      x, y,
      radius: brightness > 0.965 ? 1.25 : 0.43 + brightness * 0.58,
      opacity: 0.27 + brightness * 0.67,
    };
  });
}

export function Starfield() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext('2d');
    if (!context) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0;
    let height = 0;
    let stars = [];
    let pointer = null;
    let frame = 0;

    function repaint() {
      frame = 0;
      context.clearRect(0, 0, width, height);
      context.fillStyle = '#fff';
      for (const star of stars) {
        let x = star.x * width;
        let y = star.y * height;
        if (pointer) {
          const dx = x - pointer.x;
          const dy = y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < lensRadius) {
            const falloff = (1 - distance / lensRadius) ** 2;
            x -= dx * falloff * 0.55 + dy * falloff * 0.86;
            y -= dy * falloff * 0.55 - dx * falloff * 0.86;
          }
        }
        context.globalAlpha = star.opacity;
        context.beginPath();
        context.arc(x, y, star.radius, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
    }

    function requestRepaint() {
      if (!frame) frame = requestAnimationFrame(repaint);
    }

    function clearPointer() {
      if (!pointer) return;
      pointer = null;
      requestRepaint();
    }

    function movePointer(event) {
      const overInterface = event.target instanceof Element && event.target.closest('[data-star-surface]');
      if (event.pointerType === 'touch' || reducedMotion.matches || overInterface) {
        clearPointer();
        return;
      }
      pointer = { x: event.clientX, y: event.clientY };
      requestRepaint();
    }

    function leaveWindow(event) {
      if (!event.relatedTarget) clearPointer();
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      stars = createStars(Math.max(100, Math.min(780, Math.round(width * height / 2350))));
      requestRepaint();
    }

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', movePointer, { passive: true });
    window.addEventListener('pointerout', leaveWindow, { passive: true });
    window.addEventListener('blur', clearPointer);
    window.addEventListener('scroll', clearPointer, { passive: true });
    reducedMotion.addEventListener('change', clearPointer);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', movePointer);
      window.removeEventListener('pointerout', leaveWindow);
      window.removeEventListener('blur', clearPointer);
      window.removeEventListener('scroll', clearPointer);
      reducedMotion.removeEventListener('change', clearPointer);
    };
  }, []);

  return <canvas className="starfield" ref={ref} aria-hidden="true" />;
}
