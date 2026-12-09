import React, { useEffect, useRef, useState } from 'react';

const STATUS_MESSAGES = [
  'Checking confessions about you 👀',
  'Syncing campus stories...',
  'Pulling latest events & clubs...',
  'Checking your attendance & IA...'
];

const STICKERS = [
  {
    id: 'buzz',
    size: 76,
    tilt: -14,
    svg: `<svg viewBox="0 0 100 100" class="w-full h-full">
      <polygon points="50,3 59,21 78,10 75,30 96,31 82,47 97,62 77,67 83,86 63,80 56,98 44,82 27,94 27,74 7,76 19,59 3,45 22,38 14,19 34,24" fill="#ff5a36" stroke="#18181b" stroke-width="3.5" stroke-linejoin="round"/>
      <circle cx="50" cy="50" r="24" fill="#fff7ed" stroke="#18181b" stroke-width="3"/>
      <text x="50" y="55" text-anchor="middle" font-size="15" font-weight="900" fill="#18181b" font-family="system-ui,sans-serif">BUZZ</text>
    </svg>`
  },
  {
    id: 'anon-mask',
    size: 80,
    tilt: 10,
    svg: `<svg viewBox="0 0 100 100" class="w-full h-full">
      <circle cx="50" cy="50" r="44" fill="#c4b5fd" stroke="#18181b" stroke-width="3.5"/>
      <circle cx="50" cy="50" r="36" fill="none" stroke="#18181b" stroke-width="1.8" stroke-dasharray="4 3"/>
      <path d="M24 44 q13 -12 26 0 q13 -12 26 0 c0 12 -10 18 -17 15 c-4 -2 -7 -5 -9 -5 c-2 0 -5 3 -9 5 c-7 3 -17 -3 -17 -15 z" fill="#18181b"/>
      <circle cx="38" cy="46" r="4" fill="#fde047"/>
      <circle cx="62" cy="46" r="4" fill="#fde047"/>
      <text x="50" y="80" text-anchor="middle" font-size="14" font-weight="900" fill="#18181b" font-family="system-ui,sans-serif">ANON</text>
    </svg>`
  },
  {
    id: 'gpa',
    size: 78,
    tilt: -20,
    svg: `<svg viewBox="0 0 110 80" class="w-full h-full">
      <ellipse cx="55" cy="40" rx="50" ry="33" fill="#facc15" stroke="#18181b" stroke-width="3.5"/>
      <ellipse cx="55" cy="40" rx="40" ry="24" fill="none" stroke="#18181b" stroke-width="2" stroke-dasharray="3 3"/>
      <text x="55" y="47" text-anchor="middle" font-size="22" font-weight="900" fill="#18181b" font-family="system-ui,sans-serif">GPA+</text>
    </svg>`
  },
  {
    id: 'events',
    size: 80,
    tilt: 12,
    svg: `<svg viewBox="0 0 100 100" class="w-full h-full">
      <circle cx="50" cy="50" r="44" fill="#ef4444" stroke="#18181b" stroke-width="3.5"/>
      <circle cx="50" cy="50" r="26" fill="#18181b"/>
      <polygon points="50,30 55,43 69,43 58,51 62,64 50,56 38,64 42,51 31,43 45,43" fill="#fde047"/>
      <text x="50" y="19" text-anchor="middle" font-size="12" font-weight="900" fill="#ffffff" font-family="system-ui,sans-serif">EVENTS</text>
    </svg>`
  },
  {
    id: 'vibe-flower',
    size: 82,
    tilt: -8,
    svg: `<svg viewBox="0 0 100 100" class="w-full h-full">
      <path d="M50 7 C59 7 63 16 71 14 C80 12 87 20 85 29 C83 37 93 41 93 50 C93 59 83 63 85 71 C87 80 80 88 71 86 C63 84 59 93 50 93 C41 93 37 84 29 86 C20 88 13 80 15 71 C17 63 7 59 7 50 C7 41 17 37 15 29 C13 20 20 12 29 14 C37 16 41 7 50 7 Z" fill="#f472b6" stroke="#18181b" stroke-width="3.5"/>
      <circle cx="50" cy="50" r="27" fill="#fdf2f8" stroke="#18181b" stroke-width="2.5"/>
      <circle cx="40" cy="44" r="4" fill="#18181b"/>
      <path d="M56 44 q5 -4 10 0" fill="none" stroke="#18181b" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M37 56 q13 11 26 0" fill="none" stroke="#18181b" stroke-width="3.5" stroke-linecap="round"/>
    </svg>`
  },
  {
    id: 'fest',
    size: 80,
    tilt: 16,
    svg: `<svg viewBox="0 0 100 100" class="w-full h-full">
      <polygon points="50,6 90,26 90,74 50,94 10,74 10,26" fill="#2563eb" stroke="#18181b" stroke-width="3.5" stroke-linejoin="round"/>
      <polygon points="50,16 80,31 50,46 20,31" fill="#60a5fa" stroke="#18181b" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="50" cy="31" r="6" fill="#fde047" stroke="#18181b" stroke-width="2"/>
      <text x="50" y="72" text-anchor="middle" font-size="18" font-weight="900" fill="#ffffff" font-family="system-ui,sans-serif">FEST</text>
    </svg>`
  },
  {
    id: 'market',
    size: 76,
    tilt: -11,
    svg: `<svg viewBox="0 0 100 100" class="w-full h-full">
      <rect x="10" y="12" width="80" height="76" rx="14" fill="#38bdf8" stroke="#18181b" stroke-width="3.5"/>
      <rect x="19" y="21" width="62" height="58" rx="9" fill="#e0f2fe" stroke="#18181b" stroke-width="2"/>
      <text x="50" y="47" text-anchor="middle" font-size="14" font-weight="900" fill="#18181b" font-family="system-ui,sans-serif">MARKET</text>
      <text x="50" y="65" text-anchor="middle" font-size="13" font-weight="800" fill="#0369a1" font-family="system-ui,sans-serif">BUY • SELL</text>
    </svg>`
  },
  {
    id: 'safe75',
    size: 80,
    tilt: 9,
    svg: `<svg viewBox="0 0 100 100" class="w-full h-full">
      <circle cx="50" cy="50" r="43" fill="#4ade80" stroke="#18181b" stroke-width="3.5"/>
      <rect x="20" y="29" width="60" height="42" rx="12" fill="#ecfdf5" stroke="#18181b" stroke-width="3"/>
      <text x="50" y="57" text-anchor="middle" font-size="20" font-weight="900" fill="#15803d" font-family="system-ui,sans-serif">75%+</text>
    </svg>`
  },
  {
    id: 'head',
    size: 88,
    tilt: 0,
    svg: `<svg viewBox="0 0 100 100" class="w-full h-full">
      <circle cx="50" cy="50" r="45" fill="#a3e635" stroke="#18181b" stroke-width="3.8"/>
      <circle cx="50" cy="50" r="33" fill="#4f46e5" stroke="#18181b" stroke-width="3"/>
      <text x="50" y="61" text-anchor="middle" font-size="34" font-weight="900" fill="#ffffff" font-family="system-ui,sans-serif">C</text>
      <circle cx="76" cy="24" r="7" fill="#fde047" stroke="#18181b" stroke-width="2.2"/>
    </svg>`
  }
];

/**
 * Full-screen branded sticker-snake loader matching the pop-art figure-8 wave
 * with subtle fading shimmer and cursor/touch steerability.
 */
export default function StickerSnakeLoader({ fullScreen = true }) {
  const stageRef = useRef(null);
  const stickerRefs = useRef([]);
  const progressRef = useRef(null);
  const [msgIndex, setMsgIndex] = useState(0);
  const [msgVisible, setMsgVisible] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setMsgVisible(false);
      setTimeout(() => {
        setMsgIndex((prev) => (prev + 1) % STATUS_MESSAGES.length);
        setMsgVisible(true);
      }, 220);
    }, 2400);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const N = STICKERS.length;
    const SPACING = 30;
    const nodes = STICKERS.map((s) => ({ ...s, x: 0, y: 0, angle: s.tilt }));

    let t = 0;
    let pointerActive = false;
    let pointerX = 0;
    let pointerY = 0;
    let lastPointerMove = 0;

    const initPositions = () => {
      const w = stage.clientWidth || 360;
      const h = stage.clientHeight || 320;
      const cx = w / 2;
      const cy = h * 0.44;
      for (let i = 0; i < N; i++) {
        nodes[i].x = cx - (N - 1 - i) * SPACING;
        nodes[i].y = cy;
      }
      pointerX = cx;
      pointerY = cy;
    };

    initPositions();
    window.addEventListener('resize', initPositions);

    const onPointer = (e) => {
      const rect = stage.getBoundingClientRect();
      pointerX = Math.max(44, Math.min(rect.width - 44, e.clientX - rect.left));
      pointerY = Math.max(44, Math.min(rect.height - 80, e.clientY - rect.top));
      pointerActive = true;
      lastPointerMove = performance.now();
    };

    const onPointerLeave = () => {
      pointerActive = false;
    };

    stage.addEventListener('pointermove', onPointer);
    stage.addEventListener('pointerdown', onPointer);
    stage.addEventListener('pointerleave', onPointerLeave);

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      t += dt * 2.05;

      const w = stage.clientWidth || 360;
      const h = stage.clientHeight || 320;
      const cx = w / 2;
      const cy = h * 0.43;
      const rx = Math.min(185, w * 0.34);
      const ry = Math.min(72, h * 0.18);

      const usePointer = pointerActive && now - lastPointerMove < 1800;
      const targetX = usePointer ? pointerX : cx + rx * Math.sin(t);
      const targetY = usePointer ? pointerY : cy + ry * Math.sin(t * 2) * 0.72;

      const head = nodes[N - 1];
      const ease = 1 - Math.exp(-dt * (usePointer ? 14 : 9));
      const prevHx = head.x;
      const prevHy = head.y;
      head.x += (targetX - head.x) * ease;
      head.y += (targetY - head.y) * ease;

      const hdx = head.x - prevHx;
      const hdy = head.y - prevHy;
      if (Math.hypot(hdx, hdy) > 0.2) {
        const targetAng = ((Math.atan2(hdy, hdx) * 180) / Math.PI) * 0.22;
        head.angle += (targetAng - head.angle) * 0.2;
      }

      for (let i = N - 2; i >= 0; i--) {
        const front = nodes[i + 1];
        const curr = nodes[i];
        const dx = front.x - curr.x;
        const dy = front.y - curr.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        if (dist > SPACING) {
          const pull = dist - SPACING;
          curr.x += (dx / dist) * pull * 0.82;
          curr.y += (dy / dist) * pull * 0.82;
        }
        const wave = Math.sin(t * 2.2 + i * 0.7) * 5;
        const segTilt = curr.tilt + ((Math.atan2(dy, dx) * 180) / Math.PI) * 0.14 + wave;
        curr.angle += (segTilt - curr.angle) * 0.18;
      }

      for (let i = 0; i < N; i++) {
        const n = nodes[i];
        const el = stickerRefs.current[i];
        if (!el) continue;

        const wave = (Math.sin(t * 1.4 - i * 0.68) + 1) / 2;
        const opacity = i === N - 1 ? 1 : 0.56 + 0.44 * wave;
        const fadeScale = i === N - 1 ? 1 : 0.93 + 0.07 * wave;
        const pop = (1 + Math.sin(t * 3 + i * 0.6) * 0.03) * fadeScale;

        const tx = n.x - n.size / 2;
        const ty = n.y - n.size / 2;
        el.style.opacity = opacity.toFixed(2);
        el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${n.angle.toFixed(1)}deg) scale(${pop.toFixed(3)})`;
      }

      if (progressRef.current) {
        const sweepPct = ((Math.sin(t * 1.1) + 1) / 2) * 100;
        progressRef.current.style.transform = `translateX(${(sweepPct - 25).toFixed(1)}%)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', initPositions);
      stage.removeEventListener('pointermove', onPointer);
      stage.removeEventListener('pointerdown', onPointer);
      stage.removeEventListener('pointerleave', onPointerLeave);
    };
  }, []);

  return (
    <div
      ref={stageRef}
      className={`relative w-full overflow-hidden select-none cursor-crosshair touch-none flex flex-col items-center justify-end ${
        fullScreen ? 'min-h-screen pb-14' : 'h-[300px] pb-6 rounded-3xl'
      } bg-[#f8fafc] dark:bg-[#0b0f17] text-slate-800 dark:text-slate-100 transition-colors`}
      style={{
        backgroundImage:
          'radial-gradient(circle at 50% 42%, rgba(99, 102, 241, 0.11) 0%, transparent 66%)'
      }}
    >
      {/* Sticker snake trail */}
      <div className="absolute inset-0 pointer-events-none">
        {STICKERS.map((s, idx) => (
          <div
            key={s.id}
            ref={(el) => {
              stickerRefs.current[idx] = el;
            }}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: s.size,
              height: s.size,
              zIndex: idx + 1,
              willChange: 'transform, opacity',
              filter: 'drop-shadow(0 8px 16px rgba(15, 23, 42, 0.18))'
            }}
            dangerouslySetInnerHTML={{ __html: s.svg }}
          />
        ))}
      </div>

      {/* CampusCircle status readout */}
      <div className="relative z-20 flex flex-col items-center gap-2 px-4 text-center pointer-events-none">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/85 dark:bg-slate-900/85 border border-slate-200/80 dark:border-slate-800 shadow-xs backdrop-blur-xs">
          <span className="inline-block w-2 h-2 rounded-full bg-indigo-500 animate-ping" />
          <span
            className={`text-xs font-semibold tracking-wide text-slate-700 dark:text-slate-200 transition-all duration-200 ${
              msgVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-0.5'
            }`}
          >
            {STATUS_MESSAGES[msgIndex]}
          </span>
        </div>

        <div className="w-40 h-1 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800">
          <div
            ref={progressRef}
            className="h-full w-1/2 rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500"
          />
        </div>

        <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
          CampusCircle • Move cursor or drag to steer
        </p>
      </div>
    </div>
  );
}
