// Direct-Play Animated Explanation & Concept Graph Player (Zero external links!)
// Renders synchronized 60 FPS Concept Graph + Animated Process/Data Graph with scene narration.

window.AnimatedExplainer = (() => {
  "use strict";

  class ExplainerPlayer {
    constructor({ canvasEl, playBtn, playLabel, restartBtn, voiceBtn, sceneBar, subtitleEl, calloutEl, modeBtns }) {
      this.canvas = canvasEl;
      this.ctx = canvasEl ? canvasEl.getContext("2d") : null;
      this.playBtn = playBtn;
      this.playLabel = playLabel;
      this.restartBtn = restartBtn;
      this.voiceBtn = voiceBtn;
      this.sceneBar = sceneBar;
      this.subtitleEl = subtitleEl;
      this.calloutEl = calloutEl;
      this.modeBtns = modeBtns || [];

      this.spec = null;
      this.playing = false;
      this.voiceOn = false;
      this.viewMode = "split"; // "split" | "graph" | "chart"
      this.sceneIdx = 0;
      this.sceneProgress = 0;
      this.sceneDurationMs = 4200;
      this.lastTick = 0;
      this.raf = null;
      this.spokenIdx = -1;

      this.bind();
    }

    bind() {
      if (this.playBtn) {
        this.playBtn.addEventListener("click", () => {
          if (!this.spec) return;
          if (this.playing) this.pause();
          else this.play();
        });
      }
      if (this.restartBtn) {
        this.restartBtn.addEventListener("click", () => {
          if (!this.spec) return;
          this.jumpToScene(0, true);
        });
      }
      if (this.voiceBtn) {
        this.voiceBtn.addEventListener("click", () => {
          this.voiceOn = !this.voiceOn;
          this.voiceBtn.classList.toggle("active", this.voiceOn);
          this.voiceBtn.setAttribute("aria-pressed", String(this.voiceOn));
          this.voiceBtn.textContent = this.voiceOn ? "Voice On" : "Voice Off";
          if (!this.voiceOn && window.speechSynthesis) {
            try { window.speechSynthesis.cancel(); } catch (_) {}
          } else if (this.voiceOn && this.playing) {
            this.speakCurrentScene();
          }
        });
      }
      this.modeBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          this.viewMode = btn.dataset.animMode || "split";
          this.modeBtns.forEach((b) => b.classList.toggle("active", b === btn));
          this.draw();
        });
      });
    }

    load(spec) {
      this.pause();
      this.spec = spec;
      this.sceneIdx = 0;
      this.sceneProgress = 0;
      this.spokenIdx = -1;
      this.renderScenePills();
      this.updateCaption();
      this.draw();
    }

    renderScenePills() {
      if (!this.sceneBar || !this.spec) return;
      const scenes = this.spec.scenes || [];
      this.sceneBar.replaceChildren(...scenes.map((sc, idx) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `ae-scene-pill${idx === this.sceneIdx ? " active" : ""}`;
        b.textContent = `${sc.step}. ${sc.heading}`;
        b.addEventListener("click", () => this.jumpToScene(idx, true));
        return b;
      }));
    }

    updateCaption() {
      if (!this.spec || !(this.spec.scenes || []).length) return;
      const sc = this.spec.scenes[this.sceneIdx] || this.spec.scenes[0];
      if (this.subtitleEl) this.subtitleEl.textContent = sc.narration || "";
      if (this.calloutEl) {
        this.calloutEl.textContent = sc.callout || sc.heading || "";
        this.calloutEl.hidden = !this.calloutEl.textContent;
      }
      if (this.sceneBar) {
        Array.from(this.sceneBar.children).forEach((el, idx) => {
          el.classList.toggle("active", idx === this.sceneIdx);
        });
      }
    }

    speakCurrentScene() {
      if (!this.voiceOn || !this.spec || this.spokenIdx === this.sceneIdx) return;
      const sc = this.spec.scenes[this.sceneIdx];
      if (!sc || !sc.narration) return;
      this.spokenIdx = this.sceneIdx;
      if ("speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(sc.narration);
          const langMap = { Bengali: "bn-IN", Hindi: "hi-IN", Hinglish: "hi-IN", Benglish: "bn-IN", English: "en-IN" };
          u.lang = langMap[this.spec.language] || "en-IN";
          u.rate = 0.96;
          u.pitch = 1.02;
          window.speechSynthesis.speak(u);
        } catch (_) {}
      }
    }

    play() {
      if (!this.spec || this.playing) return;
      const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.playing = true;
      if (this.playLabel) this.playLabel.textContent = "Pause";
      if (this.playBtn) this.playBtn.setAttribute("aria-pressed", "true");
      this.speakCurrentScene();
      if (reduced) {
        this.sceneProgress = 1;
        this.draw();
        return;
      }
      this.lastTick = performance.now();
      const loop = (now) => {
        if (!this.playing) return;
        const dt = Math.min(80, now - this.lastTick);
        this.lastTick = now;
        this.sceneProgress += dt / this.sceneDurationMs;
        if (this.sceneProgress >= 1) {
          const total = (this.spec.scenes || []).length;
          if (this.sceneIdx + 1 < total) {
            this.sceneIdx += 1;
            this.sceneProgress = 0;
            this.updateCaption();
            this.speakCurrentScene();
          } else {
            this.sceneProgress = 1;
            this.draw();
            this.pause();
            if (this.playLabel) this.playLabel.textContent = "Replay";
            return;
          }
        }
        this.draw();
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }

    pause() {
      this.playing = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = null;
      if (this.playLabel) this.playLabel.textContent = "Play Explanation";
      if (this.playBtn) this.playBtn.setAttribute("aria-pressed", "false");
      if ("speechSynthesis" in window) {
        try { window.speechSynthesis.cancel(); } catch (_) {}
      }
    }

    jumpToScene(idx, autoPlay = false) {
      if (!this.spec) return;
      const total = (this.spec.scenes || []).length;
      this.sceneIdx = Math.max(0, Math.min(total - 1, idx));
      this.sceneProgress = 0.25;
      this.spokenIdx = -1;
      this.updateCaption();
      this.draw();
      if (autoPlay) {
        if (!this.playing) this.play();
        else this.speakCurrentScene();
      }
    }

    draw() {
      if (!this.ctx || !this.canvas || !this.spec) return;
      const ctx = this.ctx;
      const W = this.canvas.width;
      const H = this.canvas.height;
      const isDark = document.documentElement.getAttribute("data-theme") !== "light";

      // Palette matched to Midnight Navy x Coral x Teal
      const bg = isDark ? "#151628" : "#F9FBF9";
      const panelBg = isDark ? "#1F2036" : "#FFFFFF";
      const border = isDark ? "#34364B" : "#DFE5EC";
      const ink = isDark ? "#F7FFF7" : "#1A1A2E";
      const muted = isDark ? "#A7B0C0" : "#50556A";
      const teal = isDark ? "#4ECDC4" : "#249F98";
      const coral = "#FF6B68";

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const scenes = this.spec.scenes || [];
      const curScene = scenes[this.sceneIdx] || {};
      const totalScenes = Math.max(1, scenes.length);
      const overallP = (this.sceneIdx + this.sceneProgress) / totalScenes;

      // Top header bar inside stage
      ctx.fillStyle = ink;
      ctx.font = "700 20px 'Space Grotesk', Inter, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(this.spec.title || "Animated Visual Explanation", 28, 38);

      ctx.fillStyle = teal;
      ctx.font = "600 13px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(`SCENE ${this.sceneIdx + 1} / ${totalScenes} · ${(curScene.heading || "").toUpperCase()}`, W - 28, 36);

      // Divider
      ctx.fillStyle = border;
      ctx.fillRect(28, 52, W - 56, 1);

      const contentTop = 68;
      const contentH = H - contentTop - 28;

      if (this.viewMode === "split") {
        const halfW = (W - 72) / 2;
        this.drawPanel(ctx, 28, contentTop, halfW, contentH, panelBg, border);
        this.drawPanel(ctx, 44 + halfW, contentTop, halfW, contentH, panelBg, border);
        this.drawConceptGraph(ctx, 28, contentTop, halfW, contentH, curScene, overallP, { ink, muted, teal, coral, bg, border, isDark });
        this.drawAnimatedChart(ctx, 44 + halfW, contentTop, halfW, contentH, curScene, overallP, { ink, muted, teal, coral, bg, border, isDark });
      } else if (this.viewMode === "graph") {
        this.drawPanel(ctx, 28, contentTop, W - 56, contentH, panelBg, border);
        this.drawConceptGraph(ctx, 28, contentTop, W - 56, contentH, curScene, overallP, { ink, muted, teal, coral, bg, border, isDark });
      } else {
        this.drawPanel(ctx, 28, contentTop, W - 56, contentH, panelBg, border);
        this.drawAnimatedChart(ctx, 28, contentTop, W - 56, contentH, curScene, overallP, { ink, muted, teal, coral, bg, border, isDark });
      }

      // Bottom video progress bar
      ctx.fillStyle = border;
      ctx.fillRect(28, H - 14, W - 56, 4);
      ctx.fillStyle = coral;
      ctx.fillRect(28, H - 14, (W - 56) * Math.max(0.02, Math.min(1, overallP)), 4);
    }

    drawPanel(ctx, x, y, w, h, fill, stroke) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 12);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = stroke;
      ctx.stroke();
      ctx.restore();
    }

    drawConceptGraph(ctx, px, py, pw, ph, curScene, overallP, pal) {
      ctx.fillStyle = pal.muted;
      ctx.font = "600 12px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText("CONCEPT GRAPH", px + 18, py + 26);

      const nodes = (this.spec.concept_graph && this.spec.concept_graph.nodes) || [];
      const edges = (this.spec.concept_graph && this.spec.concept_graph.edges) || [];
      if (!nodes.length) return;

      const cx = px + pw / 2;
      const cy = py + ph / 2 + 12;
      const rx = Math.min(pw * 0.34, 170);
      const ry = Math.min(ph * 0.33, 120);

      // Position node 0 in center when >=5 nodes, others in clean ring
      const posMap = new Map();
      nodes.forEach((n, idx) => {
        if (idx === 0 && nodes.length >= 4) {
          posMap.set(n.id, { x: cx, y: cy });
        } else {
          const ringCount = nodes.length >= 4 ? nodes.length - 1 : nodes.length;
          const ringIdx = nodes.length >= 4 ? idx - 1 : idx;
          const angle = -Math.PI / 2 + (ringIdx / ringCount) * Math.PI * 2;
          posMap.set(n.id, { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry });
        }
      });

      // Draw connected edges and a traveling signal pulse
      edges.forEach((ed, idx) => {
        const a = posMap.get(ed.from);
        const b = posMap.get(ed.to);
        if (!a || !b) return;
        const activeEdge = ed.from === curScene.highlight_node || ed.to === curScene.highlight_node;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = activeEdge ? pal.teal : pal.border;
        ctx.lineWidth = activeEdge ? 2.8 : 1.6;
        ctx.stroke();

        // Animated traveling packet along active edge
        if (activeEdge) {
          const t = (this.sceneProgress * 1.4 + idx * 0.25) % 1;
          const pxDot = a.x + (b.x - a.x) * t;
          const pyDot = a.y + (b.y - a.y) * t;
          ctx.beginPath();
          ctx.arc(pxDot, pyDot, 5, 0, Math.PI * 2);
          ctx.fillStyle = pal.coral;
          ctx.fill();
        }

        // Edge label
        if (ed.label) {
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          ctx.fillStyle = pal.muted;
          ctx.font = "500 10px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(ed.label, mx, my - 5);
        }
        ctx.restore();
      });

      // Draw concept nodes
      nodes.forEach((n, idx) => {
        const p = posMap.get(n.id);
        const isActive = n.id === curScene.highlight_node;
        const reveal = overallP >= idx / Math.max(1, nodes.length) - 0.15;
        const boxW = Math.min(138, Math.max(92, n.label.length * 7.2 + 22));
        const boxH = 34;

        ctx.save();
        ctx.globalAlpha = reveal ? 1 : 0.42;
        if (isActive) {
          const pulse = 3 + Math.sin(this.sceneProgress * Math.PI * 2) * 2;
          ctx.beginPath();
          ctx.roundRect(p.x - boxW / 2 - pulse, p.y - boxH / 2 - pulse, boxW + pulse * 2, boxH + pulse * 2, 11);
          ctx.strokeStyle = pal.coral;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.roundRect(p.x - boxW / 2, p.y - boxH / 2, boxW, boxH, 9);
        ctx.fillStyle = isActive ? pal.coral : (n.role === "core" ? pal.teal : pal.bg);
        ctx.fill();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = isActive ? pal.coral : pal.teal;
        ctx.stroke();

        ctx.fillStyle = isActive || n.role === "core" ? "#1A1A2E" : pal.ink;
        ctx.font = `${isActive ? "700" : "600"} 12px Inter, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(n.label, p.x, p.y + 0.5);
        ctx.restore();
      });
    }

    drawAnimatedChart(ctx, px, py, pw, ph, curScene, overallP, pal) {
      const chart = this.spec.chart || {};
      const pts = chart.points || [];
      ctx.fillStyle = pal.muted;
      ctx.font = "600 12px 'JetBrains Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText((chart.title || "ANIMATED CONCEPT GRAPH").toUpperCase(), px + 18, py + 26);

      if (!pts.length) return;
      if (chart.type === "concept") {
        const cols = pts.length > 2 ? 2 : 1;
        const rows = Math.ceil(pts.length / cols);
        const gap = 10;
        const startX = px + 20;
        const startY = py + 42;
        const cardW = (pw - 40 - gap * (cols - 1)) / cols;
        const cardH = Math.min(68, (ph - 54 - gap * (rows - 1)) / rows);

        pts.forEach((pt, i) => {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = startX + col * (cardW + gap);
          const y = startY + row * (cardH + gap);
          const active = i === curScene.highlight_point;
          const reveal = Math.max(0, Math.min(1, overallP * pts.length - i + 1));
          ctx.save();
          ctx.globalAlpha = 0.35 + reveal * 0.65;
          ctx.beginPath();
          ctx.roundRect(x, y, cardW, cardH, 10);
          ctx.fillStyle = active ? pal.coral : pal.bg;
          ctx.fill();
          ctx.strokeStyle = active ? pal.coral : pal.border;
          ctx.lineWidth = active ? 2 : 1.3;
          ctx.stroke();
          ctx.fillStyle = active ? "#1A1A2E" : pal.teal;
          ctx.font = "700 11px Inter, sans-serif";
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
          ctx.fillText(pt.label, x + 10, y + 9, cardW - 20);
          ctx.fillStyle = active ? "#1A1A2E" : pal.muted;
          ctx.font = "500 9.5px Inter, sans-serif";
          const note = (pt.note || "").split(/\s+/);
          let line = "";
          let lineY = y + 27;
          let lineCount = 0;
          note.forEach((word) => {
            const candidate = line ? `${line} ${word}` : word;
            if (ctx.measureText(candidate).width > cardW - 20 && line) {
              if (lineCount < 2) ctx.fillText(line, x + 10, lineY, cardW - 20);
              lineY += 12;
              lineCount += 1;
              line = word;
            } else {
              line = candidate;
            }
          });
          if (line && lineCount < 2) ctx.fillText(line, x + 10, lineY, cardW - 20);
          ctx.restore();
        });
        return;
      }

      if (chart.type === "timeline") {
        const gx = px + 36;
        const gw = pw - 72;
        const cy = py + ph / 2 + 8;
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(gx, cy);
        ctx.lineTo(gx + gw, cy);
        ctx.stroke();
        pts.forEach((pt, i) => {
          const x = gx + (i / Math.max(1, pts.length - 1)) * gw;
          const active = i === curScene.highlight_point;
          const visible = overallP >= i / pts.length;
          ctx.beginPath();
          ctx.arc(x, cy, active ? 9 : 6, 0, Math.PI * 2);
          ctx.fillStyle = visible ? (active ? pal.coral : pal.teal) : pal.border;
          ctx.fill();
          ctx.fillStyle = active ? pal.ink : pal.muted;
          ctx.font = `${active ? "700" : "500"} 10.5px Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(pt.label, x, cy + (i % 2 ? 28 : -18), Math.max(48, gw / pts.length));
        });
        return;
      }

      const gx = px + 46;
      const gy = py + 52;
      const gw = pw - 74;
      const gh = ph - 102;

      // Cycle chart (for circular processes like Photosynthesis / Carbon / Water cycles)
      if (chart.type === "cycle") {
        const cx = px + pw / 2;
        const cy = py + ph / 2 + 10;
        const r = Math.min(gw, gh) * 0.36;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Sweeping progress arc
        ctx.beginPath();
        ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.08, overallP));
        ctx.strokeStyle = pal.teal;
        ctx.lineWidth = 4;
        ctx.stroke();

        pts.forEach((pt, i) => {
          const ang = -Math.PI / 2 + (i / pts.length) * Math.PI * 2;
          const x = cx + Math.cos(ang) * r;
          const y = cy + Math.sin(ang) * r;
          const isHi = i === curScene.highlight_point;
          ctx.beginPath();
          ctx.arc(x, y, isHi ? 12 : 8, 0, Math.PI * 2);
          ctx.fillStyle = isHi ? pal.coral : pal.teal;
          ctx.fill();
          ctx.fillStyle = pal.ink;
          ctx.font = `${isHi ? "700" : "500"} 11.5px Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(pt.label, x, y + (Math.sin(ang) > 0.2 ? 22 : -18));
        });
        return;
      }

      // Axes are reserved for measured numeric values.
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx, gy + gh);
      ctx.lineTo(gx + gw, gy + gh);
      ctx.stroke();

      ctx.fillStyle = pal.muted;
      ctx.font = "500 10.5px 'JetBrains Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(chart.x_label || "", gx + gw, gy + gh + 32);
      ctx.textAlign = "left";
      ctx.fillText(chart.y_label || "", gx + 6, gy + 10);

      const n = pts.length;
      const stepX = gw / Math.max(1, n - 1);
      const coords = pts.map((pt, i) => ({
        x: chart.type === "bar" ? gx + (i + 0.5) * (gw / n) : gx + i * stepX,
        y: gy + gh - (Math.max(10, Math.min(100, pt.value)) / 100) * (gh - 18),
        pt,
        i,
      }));

      if (chart.type === "bar") {
        const bw = Math.min(46, (gw / n) * 0.56);
        coords.forEach(({ x, y, pt, i }) => {
          const prog = Math.max(0.15, Math.min(1, overallP * 1.35 - i * 0.08));
          const curY = gy + gh - (gy + gh - y) * prog;
          const isHi = i === curScene.highlight_point;
          ctx.fillStyle = isHi ? pal.coral : pal.teal;
          ctx.beginPath();
          ctx.roundRect(x - bw / 2, curY, bw, gy + gh - curY, [6, 6, 0, 0]);
          ctx.fill();
          ctx.fillStyle = pal.ink;
          ctx.font = "600 10.5px Inter, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(pt.label, x, gy + gh + 16);
        });
      } else {
        // Smooth animated curve / timeline line
        const maxDrawIdx = Math.max(0.2, overallP * (n - 1));
        ctx.beginPath();
        coords.forEach((c, idx) => {
          if (idx === 0) ctx.moveTo(c.x, c.y);
          else if (idx <= Math.floor(maxDrawIdx)) {
            const prev = coords[idx - 1];
            const mx = (prev.x + c.x) / 2;
            ctx.bezierCurveTo(mx, prev.y, mx, c.y, c.x, c.y);
          } else if (idx - 1 < maxDrawIdx) {
            const prev = coords[idx - 1];
            const frac = maxDrawIdx - (idx - 1);
            const tx = prev.x + (c.x - prev.x) * frac;
            const ty = prev.y + (c.y - prev.y) * frac;
            ctx.lineTo(tx, ty);
          }
        });
        ctx.strokeStyle = pal.teal;
        ctx.lineWidth = 3.5;
        ctx.stroke();

        coords.forEach(({ x, y, pt, i }) => {
          const isHi = i === curScene.highlight_point;
          ctx.beginPath();
          ctx.arc(x, y, isHi ? 8 : 5, 0, Math.PI * 2);
          ctx.fillStyle = isHi ? pal.coral : pal.teal;
          ctx.fill();
          ctx.fillStyle = isHi ? pal.ink : pal.muted;
          ctx.font = `${isHi ? "700" : "500"} 10.5px Inter, sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(pt.label, x, gy + gh + 16);
        });
      }
    }
  }

  return { ExplainerPlayer };
})();
