// Lightweight Canvas 2D Particle Systems for Textbook Helper AI
// Respects prefers-reduced-motion and pauses automatically when offscreen/idle.

window.TextbookParticles = (() => {
  "use strict";

  const prefersReduced = () =>
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function fitCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  // 1. Ambient floating golden library dust
  class LibraryDust {
    constructor(canvas) {
      this.canvas = canvas;
      if (!canvas || prefersReduced()) return;
      this.motes = [];
      this.raf = null;
      this.init();
      window.addEventListener("resize", () => this.init(), { passive: true });
      this.loop();
    }

    init() {
      const { w, h } = fitCanvas(this.canvas);
      const count = w < 640 ? 28 : 54;
      this.motes = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 0.9 + Math.random() * 2.1,
        vx: (Math.random() - 0.5) * 0.18,
        vy: -0.08 - Math.random() * 0.22,
        a: 0.16 + Math.random() * 0.42,
        phase: Math.random() * Math.PI * 2,
      }));
    }

    loop() {
      if (document.hidden) {
        this.raf = requestAnimationFrame(() => this.loop());
        return;
      }
      const { ctx, w, h } = fitCanvas(this.canvas);
      const isLight = document.documentElement.getAttribute("data-theme") === "light";
      ctx.clearRect(0, 0, w, h);

      for (const m of this.motes) {
        m.x += m.vx;
        m.y += m.vy;
        m.phase += 0.015;
        if (m.y < -10) { m.y = h + 10; m.x = Math.random() * w; }
        if (m.x < -10) m.x = w + 10;
        if (m.x > w + 10) m.x = -10;

        const alpha = m.a * (0.6 + 0.4 * Math.sin(m.phase));
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = isLight
          ? `rgba(184, 131, 34, ${alpha * 0.72})`
          : `rgba(245, 212, 138, ${alpha})`;
        ctx.fill();
      }
      this.raf = requestAnimationFrame(() => this.loop());
    }
  }

  // 2. Curved particle stream flowing from Book A (Input) -> Book B (Output)
  class ShowcaseStream {
    constructor(canvas, container) {
      this.canvas = canvas;
      this.container = container;
      if (!canvas || !container || prefersReduced()) return;
      this.visible = true;
      this.particles = Array.from({ length: 34 }, (_, i) => this.spawn(i / 34));

      if ("IntersectionObserver" in window) {
        const io = new IntersectionObserver(
          (entries) => { this.visible = entries[0].isIntersecting; },
          { threshold: 0.05 }
        );
        io.observe(container);
      }
      this.loop();
    }

    spawn(t = 0) {
      return {
        t,
        speed: 0.0028 + Math.random() * 0.0032,
        spread: (Math.random() - 0.5) * 68,
        r: 1.6 + Math.random() * 2.4,
        hue: Math.random() > 0.42 ? "gold" : "indigo",
      };
    }

    loop() {
      if (this.visible && !document.hidden) {
        const { ctx, w, h } = fitCanvas(this.canvas);
        ctx.clearRect(0, 0, w, h);
        const vertical = w < 860;

        // Subtle curved guide path
        const x0 = vertical ? w * 0.5 : w * 0.28;
        const y0 = vertical ? h * 0.28 : h * 0.52;
        const x1 = vertical ? w * 0.5 : w * 0.72;
        const y1 = vertical ? h * 0.72 : h * 0.52;
        const cx = (x0 + x1) / 2 + (vertical ? 44 : 0);
        const cy = (y0 + y1) / 2 - (vertical ? 0 : 76);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cx, cy, x1, y1);
        ctx.strokeStyle = "rgba(230, 184, 92, 0.2)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 8]);
        ctx.stroke();
        ctx.restore();

        for (const p of this.particles) {
          p.t += p.speed;
          if (p.t >= 1) Object.assign(p, this.spawn(0));
          const u = 1 - p.t;
          const bx = u * u * x0 + 2 * u * p.t * cx + p.t * p.t * x1;
          const by = u * u * y0 + 2 * u * p.t * cy + p.t * p.t * y1;
          const arcOffset = Math.sin(p.t * Math.PI) * p.spread;
          const px = vertical ? bx + arcOffset * 0.55 : bx;
          const py = vertical ? by : by + arcOffset * 0.55;
          const alpha = Math.sin(p.t * Math.PI) * 0.9;

          ctx.beginPath();
          ctx.arc(px, py, p.r, 0, Math.PI * 2);
          ctx.fillStyle =
            p.hue === "gold"
              ? `rgba(245, 212, 138, ${alpha})`
              : `rgba(148, 160, 255, ${alpha})`;
          ctx.shadowBlur = 10;
          ctx.shadowColor = p.hue === "gold" ? "#e6b85c" : "#6e7cff";
          ctx.fill();
        }
        ctx.shadowBlur = 0;
      }
      requestAnimationFrame(() => this.loop());
    }
  }

  // 3. Swirling golden sparks around the floating book during AI processing
  class ProcessingBurst {
    constructor(canvas) {
      this.canvas = canvas;
      this.active = false;
      this.raf = null;
      this.sparks = [];
    }

    start() {
      if (!this.canvas || prefersReduced()) return;
      this.active = true;
      this.sparks = Array.from({ length: 42 }, () => this.makeSpark());
      if (!this.raf) this.loop();
    }

    stop() {
      this.active = false;
    }

    makeSpark() {
      return {
        angle: Math.random() * Math.PI * 2,
        radius: 120 + Math.random() * 140,
        speed: (Math.random() > 0.5 ? 1 : -1) * (0.01 + Math.random() * 0.018),
        yOff: (Math.random() - 0.5) * 260,
        vy: -0.4 - Math.random() * 0.7,
        r: 1.5 + Math.random() * 2.8,
        alpha: 0.4 + Math.random() * 0.6,
        gold: Math.random() > 0.35,
      };
    }

    loop() {
      const { ctx, w, h } = fitCanvas(this.canvas);
      ctx.clearRect(0, 0, w, h);

      if (this.active) {
        const cx = w / 2;
        const cy = h / 2;
        for (const s of this.sparks) {
          s.angle += s.speed;
          s.yOff += s.vy;
          if (s.yOff < -240) s.yOff = 220;
          const x = cx + Math.cos(s.angle) * s.radius * 1.15;
          const y = cy + s.yOff + Math.sin(s.angle) * 26;
          ctx.beginPath();
          ctx.arc(x, y, s.r, 0, Math.PI * 2);
          ctx.fillStyle = s.gold
            ? `rgba(245, 212, 138, ${s.alpha})`
            : `rgba(148, 160, 255, ${s.alpha})`;
          ctx.shadowBlur = 12;
          ctx.shadowColor = s.gold ? "#e6b85c" : "#6e7cff";
          ctx.fill();
        }
        ctx.shadowBlur = 0;
        this.raf = requestAnimationFrame(() => this.loop());
      } else {
        this.raf = null;
      }
    }
  }

  return { LibraryDust, ShowcaseStream, ProcessingBurst };
})();
