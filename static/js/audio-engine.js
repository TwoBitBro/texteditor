// Web Audio Procedural Beat Synthesizer + Karaoke Speech Player + Confetti
// Zero external MP3s or libraries — runs natively in modern browsers.

window.TextbookAudio = (() => {
  "use strict";

  const EQ_BAR_COUNT = 24;

  function launchConfetti(canvas) {
    if (!canvas) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ["#f5d48a", "#e6b85c", "#6e7cff", "#a774ff", "#e35d85", "#26d49b"];
    const pieces = Array.from({ length: 110 }, () => ({
      x: w * (0.25 + Math.random() * 0.5),
      y: h * 0.6,
      vx: (Math.random() - 0.5) * 14,
      vy: -9 - Math.random() * 10,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
    }));

    const start = performance.now();
    const frame = (now) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of pieces) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.vx *= 0.99;
        p.rot += p.vr;
        if (elapsed > 1400) p.alpha -= 0.025;
        if (p.alpha <= 0 || p.y > h + 40) continue;
        alive++;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
        ctx.restore();
      }
      if (alive > 0 && elapsed < 3600) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    };
    requestAnimationFrame(frame);
  }

  class Equalizer {
    constructor(el) {
      this.bars = [];
      this.energy = new Array(EQ_BAR_COUNT).fill(0.14);
      this.raf = null;
      this.isPlaying = () => false;
      if (!el) return;
      for (let i = 0; i < EQ_BAR_COUNT; i++) {
        const bar = document.createElement("span");
        bar.className = "eq-bar";
        el.appendChild(bar);
        this.bars.push(bar);
      }
    }

    pulse(kind) {
      for (let i = 0; i < EQ_BAR_COUNT; i++) {
        const dist = Math.abs(i - (EQ_BAR_COUNT - 1) / 2) / ((EQ_BAR_COUNT - 1) / 2);
        const arch = 1 - dist * 0.55;
        if (kind === "kick") this.energy[i] = Math.max(this.energy[i], (0.58 + Math.random() * 0.4) * arch);
        else if (kind === "snare") this.energy[i] = Math.max(this.energy[i], 0.36 + Math.random() * 0.52);
        else if (kind === "hat") this.energy[i] = Math.max(this.energy[i], 0.18 + dist * 0.3 + Math.random() * 0.25);
        else this.energy[i] = Math.max(this.energy[i], (0.28 + Math.random() * 0.42) * arch);
      }
    }

    start() {
      if (this.raf || !this.bars.length) return;
      const tick = () => {
        let maxVal = 0;
        for (let i = 0; i < EQ_BAR_COUNT; i++) {
          this.energy[i] += (0.14 - this.energy[i]) * 0.14;
          if (this.isPlaying()) this.energy[i] = Math.max(this.energy[i], 0.16 + Math.random() * 0.08);
          this.bars[i].style.transform = `scaleY(${Math.min(1, this.energy[i]).toFixed(3)})`;
          if (this.energy[i] > maxVal) maxVal = this.energy[i];
        }
        if (this.isPlaying() || maxVal > 0.155) this.raf = requestAnimationFrame(tick);
        else this.raf = null;
      };
      this.raf = requestAnimationFrame(tick);
    }
  }

  class BeatEngine {
    constructor(eq, onBeat) {
      this.eq = eq;
      this.onBeat = onBeat || (() => {});
      this.ctx = null;
      this.masterGain = null;
      this.noiseBuffer = null;
      this.timer = null;
      this.step = 0;
      this.style = "boombap";
      this.bpm = 92;
      this.volume = 0.28;   // Keep beat soft & warm under vocals by default
      this.ducking = false; // Auto-ducks beat while voice is actively speaking
      this.running = false;
    }

    ensureContext() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.effectiveGain(), this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 0.5;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buf;
      }
      if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    effectiveGain() {
      return this.ducking ? this.volume * 0.48 : this.volume;
    }

    setVolume(v) {
      this.volume = Math.max(0, Math.min(1, Number(v)));
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.effectiveGain(), this.ctx.currentTime, 0.06);
      }
    }

    setDucking(on) {
      this.ducking = Boolean(on);
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.effectiveGain(), this.ctx.currentTime, 0.12);
      }
    }

    outNode() {
      return this.masterGain || this.ctx.destination;
    }

    kick(t, g = 0.44, f = 128) {
      const o = this.ctx.createOscillator(), gn = this.ctx.createGain();
      o.type = "sine"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      o.connect(gn); gn.connect(this.outNode()); o.start(t); o.stop(t + 0.28);
      this.eq.pulse("kick");
    }

    snare(t, g = 0.16, tone = 185) {
      const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter(); flt.type = "bandpass"; flt.frequency.setValueAtTime(1400, t);
      const gn = this.ctx.createGain(); gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      src.connect(flt); flt.connect(gn); gn.connect(this.outNode()); src.start(t); src.stop(t + 0.16);
      const o = this.ctx.createOscillator(), og = this.ctx.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(tone, t); o.frequency.exponentialRampToValueAtTime(95, t + 0.08);
      og.gain.setValueAtTime(g * 0.42, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      o.connect(og); og.connect(this.outNode()); o.start(t); o.stop(t + 0.12);
      this.eq.pulse("snare");
    }

    hat(t, g = 0.045, d = 0.04) {
      const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.setValueAtTime(6800, t);
      const gn = this.ctx.createGain(); gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + d);
      src.connect(hp); hp.connect(gn); gn.connect(this.outNode()); src.start(t); src.stop(t + d + 0.01);
      this.eq.pulse("hat");
    }

    bass(t, f, g = 0.09, d = 0.35) {
      const o = this.ctx.createOscillator(), lp = this.ctx.createBiquadFilter(), gn = this.ctx.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(f, t);
      lp.type = "lowpass"; lp.frequency.setValueAtTime(280, t);
      gn.gain.setValueAtTime(g, t); gn.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(lp); lp.connect(gn); gn.connect(this.outNode()); o.start(t); o.stop(t + d + 0.02);
    }

    playChime(isCorrect) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + 0.01;
      const notes = isCorrect ? [523.25, 659.25, 783.99] : [250, 195];
      notes.forEach((f, i) => {
        const o = ctx.createOscillator(), gn = ctx.createGain();
        o.type = isCorrect ? "triangle" : "sawtooth";
        o.frequency.setValueAtTime(f, now + i * 0.075);
        gn.gain.setValueAtTime(isCorrect ? 0.08 : 0.04, now + i * 0.075);
        gn.gain.exponentialRampToValueAtTime(0.001, now + i * 0.075 + 0.2);
        o.connect(gn); gn.connect(this.ctx.destination);
        o.start(now + i * 0.075); o.stop(now + i * 0.075 + 0.22);
      });
    }

    tick() {
      const s = this.step % 16;
      if (s % 4 === 0) this.onBeat();
      if (this.style === "off") {
        if (s % 2 === 0) this.eq.pulse("voice");
        this.step++;
        return;
      }
      const ctx = this.ensureContext();
      if (!ctx) { this.step++; return; }
      const now = ctx.currentTime + 0.01;
      if (this.style === "boombap") {
        const b = { 0: 73.42, 6: 82.41, 8: 65.41, 14: 87.31 };
        if (s === 0 || s === 6 || s === 10) this.kick(now, 0.42, 132);
        if (s === 4 || s === 12) this.snare(now, 0.16, 185);
        if (s % 2 === 0) this.hat(now, s % 4 === 0 ? 0.045 : 0.032, 0.035);
        if (b[s]) this.bass(now, b[s], 0.095, 0.34);
      } else if (this.style === "lofi") {
        if (s === 0 || s === 10) this.kick(now, 0.28, 104);
        if (s === 4 || s === 12) this.snare(now, 0.09, 225);
        if (s % 2 === 0) this.hat(now, 0.025, 0.045);
        if (s === 0) { this.bass(now, 110, 0.065, 0.65); this.bass(now, 164.8, 0.03, 0.65); }
        if (s === 8) { this.bass(now, 98, 0.065, 0.65); this.bass(now, 146.8, 0.03, 0.65); }
      } else if (this.style === "trap") {
        if (s === 0 || s === 3 || s === 10) this.kick(now, 0.44, 116);
        if (s === 8) this.snare(now, 0.17, 200);
        if (s % 2 === 0 || s === 7 || s === 13 || s === 15) this.hat(now, s % 4 === 0 ? 0.04 : 0.028, 0.028);
        if (s === 0 || s === 10) this.bass(now, 55, 0.12, 0.4);
      }
      this.step++;
    }

    start() {
      this.stopTimer();
      this.running = true;
      this.tick();
      this.timer = setInterval(() => this.tick(), (60000 / this.bpm) / 4);
    }
    setBpm(bpm) {
      this.bpm = bpm;
      if (this.running) {
        this.stopTimer();
        this.timer = setInterval(() => this.tick(), (60000 / this.bpm) / 4);
      }
    }
    setStyle(style) { this.style = style; }
    stopTimer() { if (this.timer) { clearInterval(this.timer); this.timer = null; } }
    stop() { this.running = false; this.stopTimer(); this.step = 0; }
  }

  class RapPlayer {
    constructor(opts) {
      this.getLines = opts.getLines;
      this.getLang = opts.getLang;
      this.onToast = opts.onToast || (() => {});
      this.rapPage = opts.rapPage;
      this.studioPage = opts.studioPage;
      this.rapBody = opts.rapBody;
      this.beatTagText = opts.beatTagText;
      this.playBtn = opts.playBtn;
      this.playBtnLabel = opts.playBtnLabel;
      this.stopBtn = opts.stopBtn;
      this.voiceToggle = opts.voiceToggle;
      this.voiceToggleText = opts.voiceToggleText;
      this.bpmSlider = opts.bpmSlider;
      this.bpmValue = opts.bpmValue;
      this.volSlider = opts.volSlider;
      this.volValue = opts.volValue;
      this.voiceSelect = opts.voiceSelect;
      this.selectedVoiceName = "";
      this.cloudAudio = null;
      this.cloudCache = new Map(); // "lang::text" -> blobUrl
      this.cloudPulseTimer = null;

      this.eq = new Equalizer(opts.visualizerEl);
      this.eq.isPlaying = () => this.isPlaying && !this.isPaused;

      this.beat = new BeatEngine(this.eq, () => {
        if (this.rapPage) {
          this.rapPage.classList.add("beat-pulse");
          clearTimeout(this.pulseT);
          this.pulseT = setTimeout(() => this.rapPage.classList.remove("beat-pulse"), 120);
        }
      });

      this.isPlaying = false;
      this.isPaused = false;
      this.speechSupported = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
      this.voiceOn = this.speechSupported;
      this.activeLine = -1;
      this.lineTimer = null;
      this.runToken = 0;
      this.pulseT = null;

      this.bindControls();
    }

    bindControls() {
      const refresh = () => this.populateVoiceSelect();
      refresh();
      if (this.speechSupported) {
        if (typeof window.speechSynthesis.onvoiceschanged !== "undefined") {
          window.speechSynthesis.onvoiceschanged = refresh;
        }
      } else {
        // Still allow Cloud Bangla / Hindi / English voices even without native SpeechSynthesis!
        this.voiceOn = true;
      }

      if (this.voiceSelect) {
        this.voiceSelect.addEventListener("change", () => {
          this.selectedVoiceName = this.voiceSelect.value || "";
          const optText = this.voiceSelect.options[this.voiceSelect.selectedIndex]?.textContent || "Auto soft voice";
          this.onToast(`Voice: ${optText.replace(" ★", "")}`);
        });
      }

      if (this.volSlider) {
        this.beat.setVolume(Number(this.volSlider.value) / 100);
        this.volSlider.addEventListener("input", () => {
          const pct = Number(this.volSlider.value);
          if (this.volValue) this.volValue.textContent = `${pct}%`;
          this.beat.setVolume(pct / 100);
        });
      }

      this.playBtn.addEventListener("click", () => this.toggle());
      this.stopBtn.addEventListener("click", () => this.stop());
      this.voiceToggle.addEventListener("click", () => {
        if (!this.speechSupported) { this.onToast("Voice narration isn't supported here"); return; }
        this.voiceOn = !this.voiceOn;
        this.voiceToggle.classList.toggle("active", this.voiceOn);
        this.voiceToggle.setAttribute("aria-pressed", String(this.voiceOn));
        this.voiceToggleText.textContent = this.voiceOn ? "Voice On" : "Voice Off";
        if (!this.voiceOn) try { window.speechSynthesis.cancel(); } catch (_) {}
        this.onToast(this.voiceOn ? "Voice narration on" : "Beat-only karaoke mode");
      });

      document.querySelectorAll(".beat-pill").forEach((pill) => {
        pill.addEventListener("click", () => {
          document.querySelectorAll(".beat-pill").forEach((p) => {
            p.classList.toggle("active", p === pill);
            p.setAttribute("aria-checked", String(p === pill));
          });
          this.beat.setStyle(pill.dataset.beat);
          this.updateUI();
        });
      });

      this.bpmSlider.addEventListener("input", () => {
        const bpm = Number(this.bpmSlider.value);
        this.bpmValue.textContent = `${bpm} BPM`;
        this.beat.setBpm(bpm);
        this.updateUI();
      });

      window.addEventListener("beforeunload", () => this.stop());
    }

    scoreVoice(v, prefs) {
      const name = (v.name || "").toLowerCase();
      const lang = (v.lang || "").toLowerCase();
      let score = 0;

      // Exact language match rank
      const langIdx = prefs.findIndex((p) => lang.startsWith(p.toLowerCase()));
      if (langIdx === -1) return -999;
      score += (prefs.length - langIdx) * 30;

      // Prefer modern neural / natural / Google voices over robotic legacy OS voices
      if (/(natural|neural|online|wavenet|studio)/.test(name)) score += 45;
      if (name.includes("google")) score += 30;
      if (/(neerja|swara|aria|jenny|sonia|samantha|karen|veena|tanishaa|bashkar|heera|lekha|ava|emma|libby|clara)/.test(name)) score += 16;
      if (/(espeak|festival|david|mark|george|ravi|zira)/.test(name) && !name.includes("natural")) score -= 18;
      if (v.localService === false) score += 8; // cloud voices are usually far smoother
      return score;
    }

    populateVoiceSelect() {
      if (!this.voiceSelect) return;
      const prev = this.selectedVoiceName;
      this.voiceSelect.replaceChildren();

      const autoOpt = document.createElement("option");
      autoOpt.value = "";
      autoOpt.textContent = "Auto (Softest natural voice)";
      this.voiceSelect.appendChild(autoOpt);

      // Guaranteed server-powered soft cloud voices (works even when Chrome has NO Bangla voice installed!)
      const cloudGroup = document.createElement("optgroup");
      cloudGroup.label = "Cloud Voices (Recommended)";
      [
        { value: "__tts__:bn", label: "বাংলা — Bangla Soft Voice ★" },
        { value: "__tts__:hi", label: "हिन्दी — Hindi Soft Voice ★" },
        { value: "__tts__:en", label: "English — Soft Cloud Voice ★" },
      ].forEach(({ value, label }) => {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = label;
        cloudGroup.appendChild(opt);
      });
      this.voiceSelect.appendChild(cloudGroup);

      if (this.speechSupported) {
        const voices = window.speechSynthesis.getVoices();
        const relevant = voices
          .filter((v) => /^(en|bn|hi)/i.test(v.lang || ""))
          .sort((a, b) => {
            const aNat = /(natural|neural|online|google)/i.test(a.name) ? 1 : 0;
            const bNat = /(natural|neural|online|google)/i.test(b.name) ? 1 : 0;
            return bNat - aNat || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name);
          });

        if (relevant.length) {
          const devGroup = document.createElement("optgroup");
          devGroup.label = "Device / Browser Voices";
          for (const v of relevant) {
            const opt = document.createElement("option");
            opt.value = v.name;
            const tag = /(natural|neural|online|google)/i.test(v.name) ? " ★" : "";
            opt.textContent = `${v.name.replace(/Microsoft |Online /g, "").trim()} (${v.lang})${tag}`;
            devGroup.appendChild(opt);
          }
          this.voiceSelect.appendChild(devGroup);
        }
      }

      if (prev && Array.from(this.voiceSelect.options).some((o) => o.value === prev)) {
        this.voiceSelect.value = prev;
      }
    }

    stopCloudAudio() {
      clearInterval(this.cloudPulseTimer);
      this.cloudPulseTimer = null;
      if (this.cloudAudio) {
        try {
          this.cloudAudio.onended = null;
          this.cloudAudio.onerror = null;
          this.cloudAudio.pause();
          this.cloudAudio.currentTime = 0;
        } catch (_) {}
        this.cloudAudio = null;
      }
    }

    async fetchCloudClip(text, ttsLang) {
      const key = `${ttsLang}::${text}`;
      if (this.cloudCache.has(key)) return this.cloudCache.get(key);
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, lang: ttsLang }),
      });
      if (!res.ok) throw new Error("TTS unavailable");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      this.cloudCache.set(key, url);
      return url;
    }

    resolveCloudLang(lang) {
      if (this.selectedVoiceName.startsWith("__tts__:")) {
        return this.selectedVoiceName.split(":")[1];
      }
      // In Auto mode: always use real Cloud Bangla when reading Bengali if browser lacks a bn voice!
      if (!this.selectedVoiceName && lang === "Bengali") {
        const hasNativeBn = this.speechSupported && window.speechSynthesis.getVoices().some((v) => /^bn/i.test(v.lang || ""));
        if (!hasNativeBn) return "bn";
      }
      return null;
    }

    pickVoice(lang) {
      if (!this.speechSupported) return null;
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return null;

      if (this.selectedVoiceName) {
        const manual = voices.find((v) => v.name === this.selectedVoiceName);
        if (manual) return manual;
      }

      const prefs =
        lang === "Bengali" ? ["bn-BD", "bn-IN", "bn"] :
        lang === "Hindi" ? ["hi-IN", "hi"] :
        lang === "Benglish" ? ["en-IN", "en-GB", "en"] :
        lang === "Hinglish" ? ["en-IN", "hi-IN", "en-GB", "en"] :
        ["en-IN", "en-GB", "en-US", "en"];

      let best = null;
      let bestScore = -999;
      for (const v of voices) {
        const s = this.scoreVoice(v, prefs);
        if (s > bestScore) { bestScore = s; best = v; }
      }
      return best;
    }

    lineDuration(text) {
      const barMs = (60000 / this.beat.bpm) * 4;
      const words = text.trim().split(/\s+/).length;
      return Math.max(barMs * 0.95, Math.min(barMs * 1.9, words * 330 + 650));
    }

    updateUI() {
      this.rapPage.classList.toggle("is-playing", this.isPlaying);
      this.rapPage.classList.toggle("is-paused", this.isPaused);
      this.studioPage.classList.toggle("is-playing", this.isPlaying && !this.isPaused);
      this.playBtn.classList.toggle("playing", this.isPlaying && !this.isPaused);
      this.playBtn.setAttribute("aria-pressed", String(this.isPlaying && !this.isPaused));
      this.stopBtn.disabled = !this.isPlaying;

      if (!this.isPlaying) {
        this.playBtnLabel.textContent = "Drop the Beat";
        this.beatTagText.textContent = this.getLines().length ? "STUDIO READY" : "WAITING";
      } else if (this.isPaused) {
        this.playBtnLabel.textContent = "Resume Flow";
        this.beatTagText.textContent = "PAUSED";
      } else {
        this.playBtnLabel.textContent = "Pause";
        this.beatTagText.textContent = this.beat.style === "off" ? "ACAPPELLA LIVE" : `LIVE · ${this.beat.bpm} BPM`;
      }

      this.rapBody.querySelectorAll(".lyric-line").forEach((el, idx) => {
        el.classList.toggle("is-active", this.isPlaying && idx === this.activeLine);
        el.classList.toggle("is-done", this.isPlaying && idx < this.activeLine);
      });
    }

    playLine(idx) {
      const lines = this.getLines();
      if (!lines.length) return;
      if (idx >= lines.length) {
        this.stop();
        this.onToast("Encore? Click any line to replay!");
        return;
      }
      this.runToken++;
      const token = this.runToken;
      clearTimeout(this.lineTimer);
      this.activeLine = idx;
      const text = lines[idx];
      const estMs = this.lineDuration(text);
      const el = this.rapBody.querySelectorAll(".lyric-line")[idx];
      if (el) {
        el.style.setProperty("--line-dur", `${estMs}ms`);
        el.classList.remove("is-active");
        void el.offsetWidth;
      }
      this.updateUI();

      this.stopCloudAudio();
      if (this.voiceOn) {
        const lang = this.getLang();
        const cloudLang = this.resolveCloudLang(lang);
        if (cloudLang) {
          this.beat.setDucking(true);
          this.fetchCloudClip(text, cloudLang)
            .then((url) => {
              if (token !== this.runToken || !this.isPlaying || this.isPaused) return;
              const audio = new Audio(url);
              audio.volume = 1.0;
              audio.playbackRate = Math.max(0.92, Math.min(1.04, 0.94 + (this.beat.bpm - 72) * 0.0014));
              if ("preservesPitch" in audio) audio.preservesPitch = true;
              this.cloudAudio = audio;
              this.eq.pulse("voice");
              this.cloudPulseTimer = setInterval(() => this.eq.pulse("voice"), 240);

              let moved = false;
              const next = () => {
                if (moved || token !== this.runToken || !this.isPlaying || this.isPaused) return;
                moved = true;
                this.stopCloudAudio();
                this.beat.setDucking(false);
                clearTimeout(this.lineTimer);
                this.lineTimer = setTimeout(() => {
                  if (token === this.runToken && this.isPlaying && !this.isPaused) this.playLine(idx + 1);
                }, 320);
              };
              audio.onended = next;
              audio.onerror = next;
              audio.play().catch(next);
            })
            .catch(() => {
              if (token !== this.runToken || !this.isPlaying || this.isPaused) return;
              this.beat.setDucking(false);
              this.playBrowserSpeechOrTimer(text, lang, idx, token, estMs);
            });
          return;
        }
        if (this.speechSupported) {
          this.playBrowserSpeechOrTimer(text, lang, idx, token, estMs);
          return;
        }
      }

      this.lineTimer = setTimeout(() => {
        if (token === this.runToken && this.isPlaying && !this.isPaused) this.playLine(idx + 1);
      }, estMs);
    }

    playBrowserSpeechOrTimer(text, lang, idx, token, estMs) {
      if (this.voiceOn && this.speechSupported) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(text);
          const v = this.pickVoice(lang);
          if (v) u.voice = v;
          u.lang = v ? v.lang : (lang === "Bengali" ? "bn-BD" : lang === "Hindi" ? "hi-IN" : "en-IN");
          u.rate = Math.max(0.84, Math.min(0.98, 0.88 + (this.beat.bpm - 72) * 0.0018));
          u.pitch = 0.96;
          u.volume = 1.0;

          let moved = false;
          const next = () => {
            if (moved || token !== this.runToken || !this.isPlaying || this.isPaused) return;
            moved = true;
            this.beat.setDucking(false);
            clearTimeout(this.lineTimer);
            this.lineTimer = setTimeout(() => {
              if (token === this.runToken && this.isPlaying && !this.isPaused) this.playLine(idx + 1);
            }, 340);
          };
          u.onstart = () => {
            this.beat.setDucking(true);
            this.eq.pulse("voice");
          };
          u.onboundary = () => this.eq.pulse("voice");
          u.onend = next;
          u.onerror = next;
          this.beat.setDucking(true);
          window.speechSynthesis.speak(u);
          this.lineTimer = setTimeout(next, Math.max(estMs + 2600, 7400));
          return;
        } catch (_) {}
      }

      this.lineTimer = setTimeout(() => {
        if (token === this.runToken && this.isPlaying && !this.isPaused) this.playLine(idx + 1);
      }, estMs);
    }

    start(fromIdx = 0) {
      if (!this.getLines().length) return;
      this.isPlaying = true;
      this.isPaused = false;
      this.beat.start();
      this.eq.start();
      this.playLine(fromIdx);
    }

    pause() {
      if (!this.isPlaying || this.isPaused) return;
      this.isPaused = true;
      clearTimeout(this.lineTimer);
      this.stopCloudAudio();
      this.beat.setDucking(false);
      this.beat.stopTimer();
      if (this.speechSupported) try { window.speechSynthesis.cancel(); } catch (_) {}
      this.updateUI();
    }

    resume() {
      if (!this.isPlaying || !this.isPaused) return;
      this.isPaused = false;
      this.beat.start();
      this.eq.start();
      this.playLine(Math.max(0, this.activeLine));
    }

    toggle() {
      if (!this.isPlaying) this.start(0);
      else if (this.isPaused) this.resume();
      else this.pause();
    }

    stop() {
      this.runToken++;
      clearTimeout(this.lineTimer);
      this.isPlaying = false;
      this.isPaused = false;
      this.activeLine = -1;
      this.stopCloudAudio();
      this.beat.setDucking(false);
      this.beat.stop();
      if (this.speechSupported) try { window.speechSynthesis.cancel(); } catch (_) {}
      this.rapPage.classList.remove("beat-pulse");
      this.updateUI();
    }
  }

  return { BeatEngine, Equalizer, RapPlayer, launchConfetti };
})();
