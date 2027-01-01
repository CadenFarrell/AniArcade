// The win screen's confetti: one canvas, because a few hundred pieces as elements stutter on a phone.
// Pure decoration. Where there is no canvas (jsdom) it draws nothing, and a hidden tab simply stops
// (no frames run there), so whoever shows it ends by a timer of its own and never by asking this.

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

const DRAW = {
  paper(c, p, turn) { c.scale(1, turn); c.fillRect(-p.size / 2, -p.size * 0.8, p.size, p.size * 1.6); },
  dot(c, p) { c.beginPath(); c.arc(0, 0, p.size / 2, 0, 7); c.fill(); },
  star(c, p) {
    c.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 ? p.size * 0.45 : p.size;
      c.lineTo(Math.sin((i * Math.PI) / 5) * r, -Math.cos((i * Math.PI) / 5) * r);
    }
    c.fill();
  },
};

/**
 * `{ cannons, ring, stop }` over `canvas`, in `colors`. `cannons()` fires from both bottom corners;
 * `ring(x, y)` is a burst of sparks. They may overlap.
 */
export function confettiOn(canvas, colors) {
  const c = window.CanvasRenderingContext2D ? canvas.getContext('2d') : null;
  if (!c) return { cannons() {}, ring() {}, stop() {} };
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  // Sizes follow the page's own scale (index.css grows the root on big screens).
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = w * sharp;
  canvas.height = h * sharp;
  c.scale(sharp, sharp);

  let pieces = [];
  let frame = 0;
  let last = 0;

  const draw = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    c.clearRect(0, 0, w, h);
    pieces = pieces.filter((p) => p.age < p.life && p.y < h + 60);
    for (const p of pieces) {
      p.age += dt;
      if (p.age < 0) continue;
      const slow = p.drag ** (dt * 60);
      p.vx *= slow;
      p.vy = p.vy * slow + p.fall * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.globalAlpha = Math.max(0, Math.min(1, (p.life - p.age) * 2.5));
      c.fillStyle = p.color;
      c.strokeStyle = p.color;
      if (p.shape === 'spark' || p.shape === 'ribbon') {
        c.lineWidth = p.size;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.beginPath();
        if (p.shape === 'spark') {
          c.moveTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
          c.lineTo(p.x, p.y);
        } else {
          p.trail.unshift([p.x, p.y]);
          p.trail.length = Math.min(p.trail.length, 24);
          p.trail.forEach(([x, y], i) => c.lineTo(x + Math.sin(i * 0.55 + p.age * 7 + p.phase) * i * 0.45, y));
        }
        c.stroke();
        continue;
      }
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.phase + p.age * p.spin);
      DRAW[p.shape](c, p, Math.cos(p.phase + p.age * p.flutter));
      c.restore();
    }
    c.globalAlpha = 1;
    frame = pieces.length ? requestAnimationFrame(draw) : 0;
  };
  const add = (list) => {
    pieces.push(...list.map((p) => ({
      age: 0, phase: rand(0, 6), spin: rand(-9, 9), flutter: rand(6, 14), trail: [], color: pick(colors), ...p,
    })));
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };

  return {
    cannons(each = 90) {
      const shapeOf = (i) => (i % 12 === 0 ? 'ribbon' : i % 7 === 0 ? 'star' : i % 5 === 0 ? 'dot' : 'paper');
      add([-1, 1].flatMap((side) => Array.from({ length: each }, (_, i) => {
        const angle = rand(0.9, 1.42);
        const speed = rand(0.55, 1.35) * Math.sqrt(h) * 52;
        const shape = shapeOf(i);
        return {
          shape,
          x: side < 0 ? -8 : w + 8,
          y: h * 0.93,
          // A wide screen needs more sideways, or the middle stays empty.
          vx: -side * Math.cos(angle) * speed * Math.max(0.8, (w / h) * 0.95),
          vy: -Math.sin(angle) * speed,
          fall: 780,
          drag: 0.972,
          age: -rand(0, 0.14),
          life: rand(2.4, 3.6),
          size: (shape === 'ribbon' ? 4 : rand(7, 11)) * rem,
        };
      })));
    },
    ring(x, y) {
      add(Array.from({ length: 46 }, (_, i) => {
        const angle = (i / 46) * Math.PI * 2;
        const speed = rand(260, 520) * (i % 2 ? 1 : 0.6) * rem;
        return {
          shape: 'spark', x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
          fall: 150, drag: 0.955, life: rand(0.8, 1.25), size: 3 * rem,
        };
      }));
    },
    stop() { cancelAnimationFrame(frame); },
  };
}
