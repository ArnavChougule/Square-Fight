import React, { useEffect, useRef } from 'react';

const COLORS = ['#2563EB', '#E11D48', '#F59E0B', '#059669', '#7C3AED', '#EC4899', '#38BDF8'];

/**
 * Lightweight animated arcade backdrop for the Main Menu.
 * Renders floating colorful square fighters and glowing energy particles.
 */
export const MenuBackdrop: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const squares = Array.from({ length: 110 }, (_, i) => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      size: 12 + Math.random() * 22,
      vx: (Math.random() - 0.5) * 55,
      vy: -20 - Math.random() * 38,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 1.8,
      color: COLORS[i % COLORS.length],
      alpha: 0.35 + Math.random() * 0.4,
    }));

    let last = performance.now();
    const pointer = { x: -9999, y: -9999, active: false };

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };
    const onPointerDown = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
      for (const sq of squares) {
        const dx = sq.x - e.clientX;
        const dy = sq.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist < 280 && dist > 1) {
          const force = (1 - dist / 280) * 680;
          sq.vx += (dx / dist) * force;
          sq.vy += (dy / dist) * force;
          sq.vRot += (Math.random() - 0.5) * 8;
        }
      }
    };
    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerleave', onPointerLeave);

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      for (const sq of squares) {
        if (pointer.active) {
          const dx = sq.x - pointer.x;
          const dy = sq.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 220 && dist > 1) {
            const push = (1 - dist / 220) * 520 * dt;
            sq.vx += (dx / dist) * push;
            sq.vy += (dy / dist) * push;
            sq.vRot += (Math.random() - 0.5) * 4 * dt;
          }
        }

        // Gentle damping so squares return to smooth drift
        sq.vx *= 0.992;
        sq.vy = sq.vy * 0.992 - 0.15;

        sq.x += sq.vx * dt;
        sq.y += sq.vy * dt;
        sq.rot += sq.vRot * dt;

        if (sq.y < -40) {
          sq.y = h + 40;
          sq.x = Math.random() * w;
        }
        if (sq.x < -40) sq.x = w + 40;
        if (sq.x > w + 40) sq.x = -40;

        ctx.save();
        ctx.translate(sq.x, sq.y);
        ctx.rotate(sq.rot);
        ctx.globalAlpha = sq.alpha;
        ctx.fillStyle = sq.color;
        ctx.fillRect(-sq.size / 2, -sq.size / 2, sq.size, sq.size);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(-sq.size / 2, -sq.size / 2, sq.size, sq.size);
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Vibrant ambient gradient glows */}
      <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-blue-600/20 blur-3xl" />
      <div className="absolute top-1/3 -right-24 w-96 h-96 rounded-full bg-rose-600/20 blur-3xl" />
      <div className="absolute -bottom-24 left-1/3 w-96 h-96 rounded-full bg-amber-500/15 blur-3xl" />
      <canvas ref={canvasRef} className="block w-full h-full" aria-hidden="true" />
    </div>
  );
};
