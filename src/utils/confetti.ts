/**
 * ============================================================================
 * 轻量纯 Canvas 2D 庆祝彩带 & 樱花星光爆发动画（零第三方依赖）
 * ============================================================================
 */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
  alpha: number;
  shape: "rect" | "circle" | "petal";
}

const PALETTE = [
  "#fb7299",
  "#ff9ebc",
  "#4f8ff7",
  "#38bdf8",
  "#7c7cf6",
  "#f59e0b",
  "#34d399",
];

/** 在全屏顶层触发一次丝滑礼花喷发，播完自动销毁画布 */
export function launchCelebrationConfetti(
  intensity: "normal" | "grand" = "normal",
): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const canvas = document.createElement("canvas");
  canvas.style.position = "fixed";
  canvas.style.inset = "0";
  canvas.style.width = "100vw";
  canvas.style.height = "100vh";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "9999";
  document.body.appendChild(canvas);

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    canvas.remove();
    return;
  }
  ctx.scale(dpr, dpr);

  const count = intensity === "grand" ? 130 : 72;
  const particles: Particle[] = [];
  const shapes: Particle["shape"][] = ["rect", "circle", "petal"];

  for (let i = 0; i < count; i++) {
    const fromLeft = i % 2 === 0;
    const originX =
      intensity === "grand"
        ? fromLeft
          ? width * 0.2
          : width * 0.8
        : width * 0.5;
    const originY = height * (intensity === "grand" ? 0.58 : 0.45);
    const angle =
      intensity === "grand"
        ? (fromLeft ? -Math.PI * 0.35 : -Math.PI * 0.65) +
          (Math.random() - 0.5) * 0.9
        : -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
    const speed = 6 + Math.random() * (intensity === "grand" ? 11 : 8);

    particles.push({
      x: originX + (Math.random() - 0.5) * 40,
      y: originY + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2.5,
      size: 5 + Math.random() * 6,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.22,
      color: PALETTE[i % PALETTE.length],
      alpha: 1,
      shape: shapes[i % shapes.length],
    });
  }

  let frameCount = 0;
  const maxFrames = 140;

  const tick = () => {
    frameCount += 1;
    ctx.clearRect(0, 0, width, height);

    let alive = 0;
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.22; // 轻盈重力
      p.vx *= 0.985;
      p.rotation += p.vRot;
      if (frameCount > maxFrames * 0.6) {
        p.alpha = Math.max(0, p.alpha - 0.025);
      }
      if (p.alpha <= 0 || p.y > height + 40) continue;
      alive += 1;

      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === "circle") {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === "petal") {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.7, p.size * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
      }
      ctx.restore();
    }

    if (alive > 0 && frameCount < maxFrames) {
      requestAnimationFrame(tick);
    } else {
      canvas.remove();
    }
  };

  requestAnimationFrame(tick);
}
