/**
 * Small, dependency-free celebration for a sent Puck Awards nomination:
 * confetti in the brand colours plus a few spinning pucks, burst from the
 * submit button. Skipped entirely for prefers-reduced-motion.
 */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  w: number;
  h: number;
  color: string;
  puck: boolean;
}

const COLORS = ['#c8102e', '#e0324e', '#0e2a57', '#3a5a94', '#cbd5e1', '#f5c542'];

export function launchConfetti(canvas: HTMLCanvasElement, originX: number, originY: number): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const resize = () => {
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  canvas.classList.remove('hidden');

  const particles: Particle[] = [];
  const add = (x: number, y: number, count: number, spread: number, power: number) => {
    for (let i = 0; i < count; i += 1) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * spread;
      const speed = power * (0.55 + Math.random() * 0.6);
      const puck = Math.random() < 0.08;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.35,
        w: puck ? 18 : 6 + Math.random() * 6,
        h: puck ? 7 : 10 + Math.random() * 8,
        color: puck ? '#111318' : COLORS[Math.floor(Math.random() * COLORS.length)],
        puck,
      });
    }
  };
  // One burst from the button and two side cannons.
  add(originX, originY, 110, Math.PI * 0.9, 17);
  add(0, innerHeight * 0.85, 45, Math.PI * 0.35, 19);
  add(innerWidth, innerHeight * 0.85, 45, Math.PI * 0.35, 19);
  for (let i = particles.length - 45; i < particles.length; i += 1) particles[i].vx = -Math.abs(particles[i].vx) - 3;
  for (let i = particles.length - 90; i < particles.length - 45; i += 1) particles[i].vx = Math.abs(particles[i].vx) + 3;

  const start = performance.now();
  const frame = (now: number) => {
    const elapsed = now - start;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of particles) {
      p.vy += 0.38;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, elapsed - 2200) / 800);
      if (p.puck) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.w / 2, p.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c8102e';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        // Flutter: scale one axis with the rotation.
        ctx.scale(1, Math.cos(p.rot * 2));
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      }
      ctx.restore();
    }
    if (elapsed < 3000) {
      requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      canvas.classList.add('hidden');
    }
  };
  requestAnimationFrame(frame);
}
