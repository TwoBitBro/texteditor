// Reusable 3D Book Components for Textbook Helper AI
// Exports: BookScene, HardcoverBook, BookPage, PageTurnController,
//          BookInputPage, BookProcessingScene, BookOutputPage, LanguageBookmarks

window.TextbookComponents = (() => {
  "use strict";

  const STOP_WORDS = new Set(
    "the a an and or of to in on for with is are was were be been by as at it its this that these those from which who whom into their his her they them he she we you i not but also had has have than then so such can could would should may might will shall there where when what while during after before about over under between both each more most other some any all one two very".split(" ")
  );

  // ---------- 1. BookScene (Hero 3D Hardcover with mouse & touch tilt) ----------
  class BookScene {
    constructor({ sceneEl, bookEl, shadowEl, onOpen }) {
      this.sceneEl = sceneEl;
      this.bookEl = bookEl;
      this.shadowEl = shadowEl;
      this.onOpen = onOpen || (() => {});
      if (!sceneEl || !bookEl) return;

      this.targetRx = 10;
      this.targetRy = -24;
      this.rx = 10;
      this.ry = -24;
      this.raf = null;

      this.bind();
    }

    bind() {
      const updateTarget = (clientX, clientY) => {
        const rect = this.sceneEl.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, ((clientX - rect.left) / rect.width - 0.5) * 2));
        const ny = Math.max(-1, Math.min(1, ((clientY - rect.top) / rect.height - 0.5) * 2));
        this.targetRx = 10 - ny * 11;
        this.targetRy = -22 + nx * 18;
        this.startLoop();
      };

      this.sceneEl.addEventListener("pointermove", (e) => updateTarget(e.clientX, e.clientY));
      this.sceneEl.addEventListener("pointerleave", () => {
        this.targetRx = 10;
        this.targetRy = -24;
        this.startLoop();
      });

      this.bookEl.addEventListener("click", () => {
        if (this.bookEl.classList.contains("is-dropping-out")) return;
        const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduced) {
          this.onOpen();
          return;
        }
        // Continuous match-cut: hero book snaps shut & plunges straight down into the library pile!
        this.bookEl.classList.remove("is-opening", "is-opening-full");
        this.bookEl.classList.add("is-dropping-out");
        if (this.shadowEl) this.shadowEl.classList.add("is-falling");
        setTimeout(() => {
          this.onOpen();
          setTimeout(() => {
            this.bookEl.classList.remove("is-dropping-out");
            if (this.shadowEl) this.shadowEl.classList.remove("is-falling");
          }, 1200);
        }, 290);
      });
    }

    startLoop() {
      if (this.raf) return;
      const step = () => {
        this.rx += (this.targetRx - this.rx) * 0.12;
        this.ry += (this.targetRy - this.ry) * 0.12;
        this.bookEl.style.setProperty("--rx", `${this.rx.toFixed(2)}deg`);
        this.bookEl.style.setProperty("--ry", `${this.ry.toFixed(2)}deg`);
        if (this.shadowEl) {
          this.shadowEl.style.transform = `translateX(${((this.ry + 24) * 0.8).toFixed(1)}px) scale(${(1 - Math.abs(this.rx - 10) * 0.008).toFixed(3)})`;
        }
        if (Math.abs(this.targetRx - this.rx) > 0.08 || Math.abs(this.targetRy - this.ry) > 0.08) {
          this.raf = requestAnimationFrame(step);
        } else {
          this.raf = null;
        }
      };
      this.raf = requestAnimationFrame(step);
    }
  }

  // ---------- 2. HardcoverBook (open / close / processing visual state) ----------
  class HardcoverBook {
    constructor(bookEl, toggleBtn, toggleLabel, closedCoverLayer) {
      this.el = bookEl;
      this.toggleBtn = toggleBtn;
      this.toggleLabel = toggleLabel;
      this.closedCoverLayer = closedCoverLayer;
      this.state = "open"; // "open" | "closed" | "processing"

      if (this.toggleBtn) {
        this.toggleBtn.addEventListener("click", () => {
          if (this.state === "processing") return;
          if (this.state === "closed") this.open();
          else this.close();
        });
      }
      if (this.closedCoverLayer) {
        this.closedCoverLayer.addEventListener("click", () => {
          if (this.state === "closed") this.open();
        });
      }
      this.syncUI();
    }

    open() {
      this.state = "open";
      this.el.classList.remove("is-closed", "is-processing", "is-riffling");
      this.el.classList.add("is-open");
      this.syncUI();
    }

    close() {
      this.state = "closed";
      this.el.classList.remove("is-open", "is-processing", "is-riffling");
      this.el.classList.add("is-closed");
      this.syncUI();
    }

    setProcessing(on, { showPageRiffle = true } = {}) {
      if (on) {
        this.state = "processing";
        this.el.classList.remove("is-open", "is-closed");
        this.el.classList.add("is-processing");
        this.el.classList.toggle("is-riffling", showPageRiffle);
      } else {
        this.el.classList.remove("is-riffling");
        this.open();
      }
      this.syncUI();
    }

    syncUI() {
      if (!this.toggleLabel || !this.toggleBtn) return;
      if (this.state === "processing") {
        this.toggleLabel.textContent = "Processing…";
        this.toggleBtn.disabled = true;
      } else if (this.state === "closed") {
        this.toggleLabel.textContent = "Open Book";
        this.toggleBtn.disabled = false;
      } else {
        this.toggleLabel.textContent = "Close Book";
        this.toggleBtn.disabled = false;
      }
    }
  }

  // ---------- 3. BookPage (Safe formatting & key concept extraction) ----------
  const BookPage = {
    extractKeyTerms(text, max = 8) {
      const words = text.match(/[A-Za-z\u0980-\u09FF\u0900-\u097F][\w'-]{3,}/g) || [];
      const freq = new Map();
      const display = new Map();
      for (const w of words) {
        const key = w.toLowerCase();
        if (STOP_WORDS.has(key)) continue;
        freq.set(key, (freq.get(key) || 0) + 1);
        if (!display.has(key) || (w[0] === w[0].toUpperCase() && display.get(key)[0] !== display.get(key)[0].toUpperCase())) {
          display.set(key, w);
        }
      }
      return Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
        .slice(0, max)
        .map(([k]) => display.get(k));
    },

    formatBytes(bytes) {
      if (bytes < 1024) return `${bytes} B`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    },
  };

  // ---------- 4. PageTurnController (3D leaf flip, chapters, keys, swipe) ----------
  class PageTurnController {
    constructor({ bookEl, leafEl, chapterTabs, prevBtn, nextBtn, cornerPrev, cornerNext, pnChapter, pnCount, mpLeft, mpRight, onBeforeChange, onAfterChange, onChapterSelect }) {
      this.bookEl = bookEl;
      this.leafEl = leafEl;
      this.chapterTabs = chapterTabs;
      this.prevBtn = prevBtn;
      this.nextBtn = nextBtn;
      this.cornerPrev = cornerPrev;
      this.cornerNext = cornerNext;
      this.pnChapter = pnChapter;
      this.pnCount = pnCount;
      this.mpLeft = mpLeft;
      this.mpRight = mpRight;
      this.onBeforeChange = onBeforeChange || (() => {});
      this.onAfterChange = onAfterChange || (() => {});
      this.onChapterSelect = onChapterSelect || null;

      this.current = 0;
      this.maxUnlocked = 0;
      this.turning = false;
      this.mobileSide = "left";

      this.meta = [
        { title: "Chapter I · Manuscript Input", pages: "Pages 1–2 of 10", left: "Upload File", right: "Write Text" },
        { title: "Chapter II · Source & Summary", pages: "Pages 3–4 of 10", left: "Original Text", right: "AI Summary" },
        { title: "Chapter III · AI Rap & Beat Studio", pages: "Pages 5–6 of 10", left: "Rap Lyrics", right: "Beat Studio" },
        { title: "Chapter IV · Memory Quiz", pages: "Pages 7–8 of 10", left: "Questions", right: "Score Seal" },
        { title: "Chapter V · Translation Word Bank", pages: "Pages 9–10 of 10", left: "Words A", right: "Words B" },
      ];

      this.bind();
      this.syncUI();
    }

    bind() {
      this.chapterTabs.forEach((tab) => {
        tab.addEventListener("click", () => {
          const target = Number(tab.dataset.spread);
          if (!tab.disabled) {
            if (this.onChapterSelect) this.onChapterSelect(target);
            else this.goTo(target);
          }
        });
      });

      const goPrev = () => this.prev();
      const goNext = () => this.next();
      this.prevBtn.addEventListener("click", goPrev);
      this.nextBtn.addEventListener("click", goNext);
      if (this.cornerPrev) this.cornerPrev.addEventListener("click", goPrev);
      if (this.cornerNext) this.cornerNext.addEventListener("click", goNext);

      // Mobile single-page switch
      if (this.mpLeft && this.mpRight) {
        this.mpLeft.addEventListener("click", () => this.setMobileSide("left"));
        this.mpRight.addEventListener("click", () => this.setMobileSide("right"));
      }

      // Keyboard navigation (when not typing inside inputs)
      document.addEventListener("keydown", (e) => {
        const tag = (document.activeElement && document.activeElement.tagName) || "";
        if (["TEXTAREA", "INPUT", "SELECT"].includes(tag)) return;
        if (!this.bookEl.classList.contains("is-open")) return;
        if (e.key === "ArrowRight") this.next();
        else if (e.key === "ArrowLeft") this.prev();
      });

      // Touch swipe navigation on book
      let startX = 0;
      let startY = 0;
      this.bookEl.addEventListener("touchstart", (e) => {
        if (!e.touches.length) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }, { passive: true });
      this.bookEl.addEventListener("touchend", (e) => {
        if (!e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - startX;
        const dy = e.changedTouches[0].clientY - startY;
        if (Math.abs(dx) < 58 || Math.abs(dy) > Math.abs(dx) * 0.7) return;
        if (!this.bookEl.classList.contains("is-open")) return;
        if (dx < 0) this.next();
        else this.prev();
      }, { passive: true });
    }

    setMobileSide(side) {
      this.mobileSide = side;
      this.bookEl.setAttribute("data-mobile-side", side);
      if (this.mpLeft && this.mpRight) {
        this.mpLeft.classList.toggle("active", side === "left");
        this.mpLeft.setAttribute("aria-selected", String(side === "left"));
        this.mpRight.classList.toggle("active", side === "right");
        this.mpRight.setAttribute("aria-selected", String(side === "right"));
      }
    }

    unlockAll() {
      this.maxUnlocked = 4;
      this.chapterTabs.forEach((tab) => { tab.disabled = false; });
      this.syncUI();
    }

    setChapterComplete(spreadIndex, done, { perfect = false } = {}) {
      const tab = this.chapterTabs.find((t) => Number(t.dataset.spread) === spreadIndex);
      if (!tab) return;
      tab.classList.toggle("is-complete", Boolean(done));
      tab.classList.toggle("is-perfect", Boolean(done && perfect));
    }

    resetProgress(keepInputDone = false) {
      this.chapterTabs.forEach((tab) => {
        const idx = Number(tab.dataset.spread);
        if (idx === 0 && keepInputDone) return;
        tab.classList.remove("is-complete", "is-perfect");
      });
    }

    clonePageInto(slotEl, pageEl) {
      if (!slotEl) return;
      slotEl.replaceChildren();
      if (!pageEl) return;
      const clone = pageEl.cloneNode(true);
      // Strip duplicate IDs and disable interactive elements inside the transient visual snapshot
      clone.removeAttribute("id");
      clone.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
      clone.querySelectorAll("button, input, textarea, select, a").forEach((n) => {
        n.setAttribute("tabindex", "-1");
      });
      // Preserve textarea content visually inside clone
      const srcAreas = pageEl.querySelectorAll("textarea");
      const dstAreas = clone.querySelectorAll("textarea");
      srcAreas.forEach((ta, i) => { if (dstAreas[i]) dstAreas[i].value = ta.value; });
      slotEl.appendChild(clone);
    }

    playLeafAnimation(direction, fromSpreadEl = null, toSpreadEl = null) {
      if (!this.leafEl) return;
      const frontSlot = document.getElementById("leafFrontSlot");
      const backSlot = document.getElementById("leafBackSlot");
      const holdEl = document.getElementById("spreadHoldPage");
      const castShadow = document.getElementById("spreadCastShadow");

      if (fromSpreadEl && toSpreadEl) {
        if (direction === "next") {
          // Physical forward turn: hold A.left calmly while B.right is revealed and A.right/B.left leaf sweeps across
          this.clonePageInto(holdEl, fromSpreadEl.querySelector(".page-left"));
          if (holdEl) { holdEl.classList.remove("is-right"); holdEl.classList.add("is-active"); }
          this.clonePageInto(frontSlot, fromSpreadEl.querySelector(".page-right"));
          this.clonePageInto(backSlot, toSpreadEl.querySelector(".page-left"));
        } else {
          // Physical backward turn: hold B.right calmly while A.left is revealed and B.left/A.right leaf sweeps across
          this.clonePageInto(holdEl, fromSpreadEl.querySelector(".page-right"));
          if (holdEl) { holdEl.classList.add("is-right", "is-active"); }
          this.clonePageInto(frontSlot, fromSpreadEl.querySelector(".page-left"));
          this.clonePageInto(backSlot, toSpreadEl.querySelector(".page-right"));
        }
      } else {
        const activeSp = this.bookEl.querySelector(`.book-spread[data-spread="${this.current}"]`);
        if (holdEl) { holdEl.classList.remove("is-active", "is-right"); holdEl.replaceChildren(); }
        this.clonePageInto(frontSlot, activeSp ? activeSp.querySelector(direction === "next" ? ".page-right" : ".page-left") : null);
        this.clonePageInto(backSlot, activeSp ? activeSp.querySelector(direction === "next" ? ".page-left" : ".page-right") : null);
      }

      this.leafEl.classList.remove("anim-next", "anim-prev", "dir-prev");
      void this.leafEl.offsetWidth;
      if (direction === "prev") this.leafEl.classList.add("dir-prev", "anim-prev");
      else this.leafEl.classList.add("anim-next");

      if (castShadow) {
        castShadow.classList.remove("is-active", "dir-prev");
        void castShadow.offsetWidth;
        if (direction === "prev") castShadow.classList.add("dir-prev");
        castShadow.classList.add("is-active");
      }
    }

    goTo(target, { silent = false } = {}) {
      if (target < 0 || target > this.maxUnlocked || this.turning) return;
      if (target === this.current) {
        if (!silent) this.playLeafAnimation("next");
        return;
      }

      const direction = target > this.current ? "next" : "prev";
      const fromSpreadEl = this.bookEl.querySelector(`.book-spread[data-spread="${this.current}"]`);
      const toSpreadEl = this.bookEl.querySelector(`.book-spread[data-spread="${target}"]`);
      this.onBeforeChange(this.current, target);

      if (silent || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
        this.current = target;
        this.setMobileSide("left");
        this.syncUI();
        return;
      }

      this.turning = true;
      // 1. Capture live cloned snapshots BEFORE switching the underlying spread
      this.playLeafAnimation(direction, fromSpreadEl, toSpreadEl);

      // 2. Immediately swap the real book spread underneath so destination page is already open & waiting
      this.current = target;
      this.setMobileSide("left");
      this.syncUI();

      // 3. Clean up transient cloned leaf & opposite hold page once the full 860ms sweep finishes
      setTimeout(() => {
        const frontSlot = document.getElementById("leafFrontSlot");
        const backSlot = document.getElementById("leafBackSlot");
        const holdEl = document.getElementById("spreadHoldPage");
        if (frontSlot) frontSlot.replaceChildren();
        if (backSlot) backSlot.replaceChildren();
        if (holdEl) { holdEl.classList.remove("is-active", "is-right"); holdEl.replaceChildren(); }
        this.turning = false;
      }, 880);
    }

    next() {
      if (this.current < this.maxUnlocked) this.goTo(this.current + 1);
    }
    prev() {
      if (this.current > 0) this.goTo(this.current - 1);
    }

    syncUI() {
      this.bookEl.setAttribute("data-active-spread", String(this.current));
      this.bookEl.querySelectorAll(".book-spread").forEach((sp) => {
        sp.classList.toggle("active", Number(sp.dataset.spread) === this.current);
      });
      this.chapterTabs.forEach((tab) => {
        const active = Number(tab.dataset.spread) === this.current;
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      const m = this.meta[this.current];
      if (this.pnChapter) this.pnChapter.textContent = m.title;
      if (this.pnCount) this.pnCount.textContent = m.pages;
      if (this.mpLeft) this.mpLeft.textContent = m.left;
      if (this.mpRight) this.mpRight.textContent = m.right;

      const canPrev = this.current > 0;
      const canNext = this.current < this.maxUnlocked;
      this.prevBtn.disabled = !canPrev;
      this.nextBtn.disabled = !canNext;
      if (this.cornerPrev) this.cornerPrev.hidden = !canPrev;
      if (this.cornerNext) this.cornerNext.hidden = !canNext;
      this.onAfterChange(this.current);
    }
  }

  // ---------- 5. BookInputPage (Drag & drop upload -> real /api/extract) ----------
  class BookInputPage {
    constructor({ dropzone, fileInput, fileCard, fileIcon, fileName, fileMeta, removeBtn, progressFill, statusEl, errorEl, onExtracted }) {
      this.dropzone = dropzone;
      this.fileInput = fileInput;
      this.fileCard = fileCard;
      this.fileIcon = fileIcon;
      this.fileName = fileName;
      this.fileMeta = fileMeta;
      this.removeBtn = removeBtn;
      this.progressFill = progressFill;
      this.statusEl = statusEl;
      this.errorEl = errorEl;
      this.onExtracted = onExtracted || (() => {});
      this.allowedExts = [".pdf", ".png", ".jpg", ".jpeg", ".webp", ".docx", ".txt", ".md", ".csv"];
      this.bind();
    }

    bind() {
      this.dropzone.addEventListener("click", () => this.fileInput.click());
      this.dropzone.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.fileInput.click(); }
      });

      this.fileInput.addEventListener("change", () => {
        if (this.fileInput.files && this.fileInput.files[0]) this.handleFile(this.fileInput.files[0]);
      });

      ["dragenter", "dragover"].forEach((ev) => {
        this.dropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          this.dropzone.classList.add("drag-over");
        });
      });
      ["dragleave", "drop"].forEach((ev) => {
        this.dropzone.addEventListener(ev, (e) => {
          e.preventDefault();
          this.dropzone.classList.remove("drag-over");
        });
      });
      this.dropzone.addEventListener("drop", (e) => {
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) this.handleFile(file);
      });

      this.removeBtn.addEventListener("click", () => this.reset());
    }

    showError(msg) {
      this.errorEl.textContent = msg;
      this.errorEl.hidden = !msg;
    }

    reset() {
      this.fileInput.value = "";
      this.fileCard.hidden = true;
      this.progressFill.style.width = "0%";
      this.showError("");
    }

    openPicker() {
      this.fileInput.click();
    }

    iconFor(name) {
      const lower = name.toLowerCase();
      if (lower.endsWith(".pdf")) return "📕";
      if (/\.(png|jpg|jpeg|webp)$/.test(lower)) return "🖼️";
      if (lower.endsWith(".docx")) return "📘";
      return "📄";
    }

    handleFile(file) {
      this.showError("");
      const ext = file.name.includes(".") ? file.name.slice(file.name.lastIndexOf(".")).toLowerCase() : "";
      if (!this.allowedExts.includes(ext)) {
        this.showError("Unsupported file. Upload a PDF, image (PNG/JPG/WEBP), Word (.docx), or text (.txt/.md) file.");
        return;
      }
      if (file.size > 6 * 1024 * 1024) {
        this.showError("File is larger than 6 MB. Choose a smaller textbook scan or document.");
        return;
      }

      this.fileCard.hidden = false;
      this.fileIcon.textContent = this.iconFor(file.name);
      this.fileName.textContent = file.name;
      this.fileMeta.textContent = BookPage.formatBytes(file.size);
      this.progressFill.style.width = "8%";
      this.statusEl.textContent = "Placing manuscript inside the book…";

      const form = new FormData();
      form.append("file", file);

      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/extract", true);
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          const pct = Math.min(82, Math.round((e.loaded / e.total) * 82));
          this.progressFill.style.width = `${pct}%`;
          this.statusEl.textContent = `Uploading manuscript… ${pct}%`;
        }
      };
      xhr.upload.onload = () => {
        this.progressFill.style.width = "88%";
        this.statusEl.textContent = "Reading & extracting text from your file…";
      };
      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText); } catch (_) {}
        if (xhr.status >= 200 && xhr.status < 300 && data.text) {
          this.progressFill.style.width = "100%";
          this.statusEl.textContent = data.truncated
            ? `Extracted ${data.words} words (trimmed to fit 30,000 characters)`
            : `Extracted ${data.words} words cleanly via ${data.method}`;
          this.onExtracted(data);
        } else {
          this.progressFill.style.width = "0%";
          this.statusEl.textContent = "Extraction paused";
          this.showError(data.error || "Could not extract text from that file.");
        }
      };
      xhr.onerror = () => {
        this.progressFill.style.width = "0%";
        this.statusEl.textContent = "Upload failed";
        this.showError("Could not reach the server while uploading.");
      };
      xhr.send(form);
    }
  }

  // ---------- 6. BookProcessingScene (Real-API-gated cinematic sequence) ----------
  class BookProcessingScene {
    constructor({ hardcoverBook, hudEl, stageEl, subEl, burstCanvas, coverTag, coverTitle, coverSub }) {
      this.book = hardcoverBook;
      this.hudEl = hudEl;
      this.stageEl = stageEl;
      this.subEl = subEl;
      this.coverTag = coverTag;
      this.coverTitle = coverTitle;
      this.coverSub = coverSub;
      this.burst = window.TextbookParticles ? new window.TextbookParticles.ProcessingBurst(burstCanvas) : null;
      this.timer = null;
      this.stages = [
        "Reading document…",
        "Extracting information…",
        "Understanding concepts…",
        "Preparing summaries…",
        "Generating translations…",
      ];
    }

    start(language, { showPageRiffle = true } = {}) {
      clearInterval(this.timer);
      this.book.setProcessing(true, { showPageRiffle });
      this.hudEl.hidden = false;
      if (this.burst) this.burst.start();

      if (this.coverTag) this.coverTag.textContent = "PROCESSING EDITION";
      if (this.coverTitle) this.coverTitle.textContent = `Crafting\n${language}`;
      if (this.coverSub) this.coverSub.textContent = "AI is preparing your book";

      let i = 0;
      this.stageEl.textContent = this.stages[0];
      this.subEl.textContent = showPageRiffle
        ? `Turning open pages while AI prepares your ${language} edition…`
        : `Keeping your current pages open while AI prepares your ${language} edition…`;

      // Cycle honest status descriptions ONLY while API request is actively pending
      this.timer = setInterval(() => {
        i = (i + 1) % this.stages.length;
        this.stageEl.textContent = this.stages[i];
      }, 1550);
    }

    stop() {
      clearInterval(this.timer);
      this.timer = null;
      this.hudEl.hidden = true;
      if (this.burst) this.burst.stop();
      this.book.setProcessing(false);
      if (this.coverTag) this.coverTag.textContent = "YOUR TEXTBOOK";
      if (this.coverTitle) this.coverTitle.textContent = "The Living\nTextbook";
      if (this.coverSub) this.coverSub.textContent = "Click to reopen your pages";
    }
  }

  // ---------- 7. BookOutputPage (Study, Rap, and Quiz page renderers) ----------
  const EDITION_LABELS = {
    English: "ENGLISH EDITION",
    Bengali: "বাংলা সংস্করণ",
    Hindi: "हिन्दी संस्करण",
    Hinglish: "HINGLISH EDITION",
    Benglish: "BENGLISH EDITION",
  };
  const HEADER_TRANSLATIONS = {
    Bengali: {
      passage: "(সহজ বাংলায় মূল কথা)",
      concepts: "(দরকারি শব্দগুলো)",
      summary: "(এক নজরে মূল পয়েন্ট)",
      rap: "(মনে রাখার র‍্যাপ)",
      quiz: "(ছোট্ট কুইজ)",
    },
    Hindi: {
      passage: "(आसान भाषा में पूरा पाठ)",
      concepts: "(जरूरी शब्द)",
      summary: "(सीधी-सादी मुख्य बातें)",
      rap: "(याद रखने का रैप)",
      quiz: "(छोटा सा टेस्ट)",
    },
    Hinglish: {
      passage: "(Asli Baat Simple Words Mein)",
      concepts: "(Zaroori Words)",
      summary: "(Short Mein Main Points)",
      rap: "(Yaad Rakhne Wala Rap)",
      quiz: "(Chhota Sa Quiz)",
    },
    Benglish: {
      passage: "(Sohoj Benglish-e Puro Paath)",
      concepts: "(Dorkari Shobdogulo)",
      summary: "(Ek Nojore Mool Kotha)",
      rap: "(Mone Rakhar Rap)",
      quiz: "(Chhotto Quiz)",
    },
  };
  const OPT_KEYS = ["A", "B", "C", "D"];

  function formatBracket(val, fallback) {
    const clean = (val && String(val).trim().replace(/^\(|\)$/g, "")) || "";
    return clean ? `(${clean})` : (fallback || "");
  }

  function setBracketSubHeader(id, text) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text || "";
    el.hidden = !text;
  }

  class BookOutputPage {
    constructor({ onToast, onChime, onPerfectScore, onJumpRap, onNotesComplete, onQuizComplete, onReviewStudy }) {
      this.onToast = onToast || (() => {});
      this.onChime = onChime || (() => {});
      this.onPerfectScore = onPerfectScore || (() => {});
      this.onJumpRap = onJumpRap || (() => {});
      this.onNotesComplete = onNotesComplete || (() => {});
      this.onQuizComplete = onQuizComplete || (() => {});
      this.onReviewStudy = onReviewStudy || (() => {});
      this.checkedNotes = new Set();
      this.answered = 0;
      this.correct = 0;
    }

    renderAll({ data, sourceText, baseTopic, topic, filename, language }) {
      const fallbackTitle = filename ? filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ") : "Study Chapter";
      const translatedTitle = (data.topic || topic || fallbackTitle).trim();
      const primaryTitle = (language !== "English" && baseTopic ? baseTopic : translatedTitle).trim();
      const bracketTitle = (language !== "English" && baseTopic && translatedTitle && translatedTitle !== baseTopic)
        ? `(${translatedTitle})`
        : "";
      const shortMark = primaryTitle.length > 26 ? `${primaryTitle.slice(0, 24)}…` : primaryTitle;

      // AI-generated contextual bracketed headers (falls back to friendly defaults only if missing)
      const aiH = (data.headers && typeof data.headers === "object") ? data.headers : {};
      const fbH = HEADER_TRANSLATIONS[language] || {};
      const showSub = language !== "English" || Object.keys(aiH).length > 0;
      setBracketSubHeader("workspaceSubHeading", bracketTitle);
      setBracketSubHeader("subHeadPassage", showSub ? formatBracket(aiH.passage, fbH.passage) : "");
      setBracketSubHeader("subHeadConcepts", showSub ? formatBracket(aiH.concepts, fbH.concepts) : "");
      setBracketSubHeader("subHeadSummary", showSub ? formatBracket(aiH.summary, fbH.summary) : "");
      setBracketSubHeader("subHeadRap", showSub ? formatBracket(aiH.rap, fbH.rap) : "");
      setBracketSubHeader("subHeadQuiz", showSub ? formatBracket(aiH.quiz, fbH.quiz) : "");

      // Spread 1 Left: FULL translated passage (replaces original completely when AI returns it)
      const studyMark = document.getElementById("studyChapterMark");
      if (studyMark) studyMark.textContent = `CHAPTER II · ${shortMark.toUpperCase()}`;
      const wsHeading = document.getElementById("workspaceHeading");
      if (wsHeading) wsHeading.textContent = primaryTitle;

      const displayedPassage = (data.translated_text && data.translated_text.trim()) ? data.translated_text.trim() : sourceText;
      document.getElementById("sourceExcerpt").textContent = displayedPassage;
      document.getElementById("studySubjectFoot").textContent = bracketTitle
        ? `Chapter: ${primaryTitle} ${bracketTitle}`
        : `Chapter: ${primaryTitle}`;
      document.getElementById("editionBadge").textContent = EDITION_LABELS[language] || `${language.toUpperCase()} EDITION`;
      document.getElementById("editionSourceFoot").textContent =
        data.source === "gemini" ? "Generated by Gemini AI" : "Offline demo mode (word-based)";
      document.getElementById("offlineNotice").hidden = data.source === "gemini";

      const chips = document.getElementById("conceptChips");
      const terms = (Array.isArray(data.concepts) && data.concepts.length)
        ? data.concepts
        : BookPage.extractKeyTerms(displayedPassage, 8);
      chips.replaceChildren(
        ...terms.map((t) => {
          const s = document.createElement("span");
          s.className = "concept-chip";
          s.textContent = t;
          return s;
        })
      );

      // Spread 1 Right: Summary & interactive notes
      this.renderNotes(data.notes);

      // Spread 2 Left: AI Rap clickable verses
      const rapBody = document.getElementById("rapBody");
      const frag = document.createDocumentFragment();
      data.rap.forEach((line, idx) => {
        const p = document.createElement("p");
        p.className = "lyric-line";
        p.setAttribute("role", "button");
        p.setAttribute("tabindex", "0");
        p.title = `Jump to line ${idx + 1}`;
        const num = document.createElement("span");
        num.className = "lyric-num";
        num.textContent = `0${idx + 1}`;
        const txt = document.createElement("span");
        txt.className = "lyric-text";
        txt.textContent = line;
        const prog = document.createElement("span");
        prog.className = "lyric-progress";
        prog.setAttribute("aria-hidden", "true");
        p.append(num, txt, prog);
        p.addEventListener("click", () => this.onJumpRap(idx));
        p.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); this.onJumpRap(idx); }
        });
        frag.appendChild(p);
      });
      rapBody.replaceChildren(frag);

      // Spread 3: Dynamic Paginated Memory Quiz (supports 2–20 questions cleanly!)
      this.renderQuiz(data.quiz, data.quiz_meta || null);
    }

    renderNotes(notes) {
      this.checkedNotes = new Set();
      const wrap = document.getElementById("notesBody");
      const updateBar = () => {
        const allDone = notes.length > 0 && this.checkedNotes.size === notes.length;
        document.getElementById("notesProgress").textContent = `${this.checkedNotes.size} / ${notes.length} read`;
        document.getElementById("notesBar").style.width = `${notes.length ? (this.checkedNotes.size / notes.length) * 100 : 0}%`;
        this.onNotesComplete(allDone);
      };

      wrap.replaceChildren(
        ...notes.map((text, idx) => {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "note-item";
          btn.setAttribute("aria-pressed", "false");
          const check = document.createElement("span");
          check.className = "note-check";
          check.textContent = `0${idx + 1}`;
          const copy = document.createElement("span");
          copy.className = "note-copy";
          copy.textContent = text;
          btn.append(check, copy);

          btn.addEventListener("click", () => {
            if (this.checkedNotes.has(idx)) {
              this.checkedNotes.delete(idx);
              btn.classList.remove("checked");
              btn.setAttribute("aria-pressed", "false");
              check.textContent = `0${idx + 1}`;
            } else {
              this.checkedNotes.add(idx);
              btn.classList.add("checked");
              btn.setAttribute("aria-pressed", "true");
              check.textContent = "✓";
              if (this.checkedNotes.size === notes.length) this.onToast("All summary points reviewed!");
            }
            updateBar();
          });
          return btn;
        })
      );
      updateBar();
    }

    renderQuiz(quiz, quizMeta = null) {
      this.quizData = Array.isArray(quiz) ? quiz : [];
      this.quizMeta = quizMeta;
      this.quizAnswers = new Map(); // qi -> selected option index
      this.quizSet = 0;
      this.answered = 0;
      this.correct = 0;
      this.perSet = 2; // ZERO scroll: 1 crisp question on Left Page + 1 on Right Page!

      const noticeEl = document.getElementById("quizCapNotice");
      if (noticeEl) {
        if (quizMeta && quizMeta.capped) {
          noticeEl.textContent = `Asked for ${quizMeta.requested}Q → showing ${quizMeta.actual}Q (max supported). ${quizMeta.reason}`;
          noticeEl.hidden = false;
        } else if (quizMeta && quizMeta.auto) {
          const chooser = quizMeta.recommended_by === "ai" ? "AI" : "Content analysis";
          noticeEl.textContent = `${chooser} selected ${this.quizData.length} questions for this passage (maximum ${quizMeta.max_supported}).`;
          noticeEl.hidden = false;
        } else if (quizMeta && quizMeta.max_supported) {
          noticeEl.textContent = `Showing all ${this.quizData.length} generated questions (max supported: ${quizMeta.max_supported}).`;
          noticeEl.hidden = false;
        } else {
          noticeEl.hidden = true;
        }
      }

      const prevBtn = document.getElementById("quizPrevSet");
      const nextBtn = document.getElementById("quizNextSet");
      const flipQuizSet = (delta) => {
        const totalSets = Math.max(1, Math.ceil(this.quizData.length / this.perSet));
        const target = this.quizSet + delta;
        if (target < 0 || target >= totalSets) return;
        const leaf = document.getElementById("turningLeaf");
        if (leaf) {
          leaf.classList.remove("anim-next", "anim-prev", "dir-prev");
          const fSlot = document.getElementById("leafFrontSlot");
          const bSlot = document.getElementById("leafBackSlot");
          if (fSlot) fSlot.replaceChildren();
          if (bSlot) bSlot.replaceChildren();
          void leaf.offsetWidth;
          leaf.classList.add(delta > 0 ? "anim-next" : "dir-prev");
          if (delta < 0) leaf.classList.add("anim-prev");
        }
        setTimeout(() => {
          this.quizSet = target;
          this.drawQuizSet();
        }, 220);
      };

      if (prevBtn && !prevBtn.dataset.bound) {
        prevBtn.dataset.bound = "1";
        prevBtn.addEventListener("click", () => flipQuizSet(-1));
      }
      if (nextBtn && !nextBtn.dataset.bound) {
        nextBtn.dataset.bound = "1";
        nextBtn.addEventListener("click", () => flipQuizSet(1));
      }

      this.drawQuizSet();
    }

    drawQuizSet() {
      const quiz = this.quizData || [];
      const total = quiz.length;
      const totalSets = Math.max(1, Math.ceil(total / this.perSet));
      const start = this.quizSet * this.perSet;
      const end = Math.min(total, start + this.perSet);
      const slice = quiz.slice(start, end);

      const leftCol = document.getElementById("quizBodyLeft");
      const rightCol = document.getElementById("quizBodyRight");
      const scoreEl = document.getElementById("score");
      const hintEl = document.getElementById("completionHint");
      const hintTxt = document.getElementById("completionHintText");
      const setLabel = document.getElementById("quizSetLabel");
      const rightMark = document.getElementById("quizRightMark");
      const prevBtn = document.getElementById("quizPrevSet");
      const nextBtn = document.getElementById("quizNextSet");

      leftCol.replaceChildren();
      rightCol.replaceChildren();
      document.getElementById("progress").textContent = `${this.answered} / ${total} answered`;
      document.getElementById("quizBar").style.width = `${total ? (this.answered / total) * 100 : 0}%`;

      if (rightMark) {
        rightMark.textContent = `QUIZ PAGE ${this.quizSet + 1} OF ${totalSets}`;
      }
      if (setLabel) {
        setLabel.textContent = total > 0
          ? `Q ${start + 1}${end > start + 1 ? `–${end}` : ""} of ${total} · p.${this.quizSet + 1}/${totalSets}`
          : "No questions";
      }
      if (hintTxt) {
        hintTxt.textContent = `Answer all ${total} question${total === 1 ? "" : "s"} to reveal your chapter seal. Score ${total} / ${total} for a celebration!`;
      }
      if (prevBtn) prevBtn.disabled = this.quizSet === 0;
      if (nextBtn) nextBtn.disabled = this.quizSet >= totalSets - 1;

      slice.forEach((q, localIdx) => {
        const qi = start + localIdx;
        const box = document.createElement("div");
        box.className = "q";
        const h = document.createElement("h4");
        h.textContent = `${qi + 1}. ${q.question}`;
        const list = document.createElement("div");
        list.className = "opt-list";
        const why = document.createElement("p");
        why.className = "why";
        why.hidden = true;

        const chosen = this.quizAnswers.has(qi) ? this.quizAnswers.get(qi) : null;

        q.options.forEach((optText, oi) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "opt";
          const k = document.createElement("span");
          k.className = "opt-key";
          k.textContent = OPT_KEYS[oi] || String(oi + 1);
          const lbl = document.createElement("span");
          lbl.textContent = optText;
          b.append(k, lbl);

          if (chosen !== null) {
            b.disabled = true;
            if (oi === q.answer) b.classList.add("correct");
            else if (oi === chosen) b.classList.add("wrong");
          } else {
            b.addEventListener("click", () => {
              this.quizAnswers.set(qi, oi);
              box.querySelectorAll(".opt").forEach((x) => { x.disabled = true; });
              box.querySelectorAll(".opt")[q.answer].classList.add("correct");
              const right = oi === q.answer;
              if (right) this.correct++;
              else b.classList.add("wrong");

              this.onChime(right);
              why.className = `why ${right ? "is-right" : "is-wrong"}`;
              why.textContent = `${right ? "Correct! " : "Not quite — "}${q.explanation}`;
              why.hidden = false;

              this.answered++;
              document.getElementById("progress").textContent = `${this.answered} / ${total} answered`;
              document.getElementById("quizBar").style.width = `${(this.answered / total) * 100}%`;

              if (this.answered === total) this.showScore(quiz);
            });
          }
          list.appendChild(b);
        });

        if (chosen !== null) {
          const wasRight = chosen === q.answer;
          why.className = `why ${wasRight ? "is-right" : "is-wrong"}`;
          why.textContent = `${wasRight ? "Correct! " : "Not quite — "}${q.explanation}`;
          why.hidden = false;
        }

        box.append(h, list, why);
        (localIdx === 0 ? leftCol : rightCol).appendChild(box);
      });

      if (this.answered === total && total > 0) {
        this.showScore(quiz, false);
      } else {
        scoreEl.hidden = true;
        hintEl.hidden = slice.length >= 2;
      }
    }

    showScore(quiz, triggerCelebrate = true) {
      const total = quiz.length;
      const scoreEl = document.getElementById("score");
      const hintEl = document.getElementById("completionHint");
      hintEl.hidden = true;
      scoreEl.replaceChildren();

      const num = document.createElement("div");
      num.className = "score-num";
      num.textContent = `${this.correct} / ${total}`;

      const title = document.createElement("div");
      title.className = "score-title";
      title.textContent =
        this.correct === total ? "Perfect Recall! Golden Seal Earned" :
        this.correct >= Math.ceil(total * 0.66) ? "Well Read! Almost Flawless" :
        "Re-read the Summary & Replay the Rap";

      const sub = document.createElement("div");
      sub.className = "score-sub";
      sub.textContent =
        this.correct === total ? "You mastered every concept in this chapter." :
        `Try again to claim a perfect ${total} / ${total} seal.`;

      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "btn-gold btn-sm";
      retry.textContent = "Retry Quiz";
      retry.addEventListener("click", () => {
        this.onQuizComplete(false, false);
        this.renderQuiz(quiz, this.quizMeta);
      });

      const btnRow = document.createElement("div");
      btnRow.style.display = "flex";
      btnRow.style.flexWrap = "wrap";
      btnRow.style.gap = "8px";
      btnRow.style.justifyContent = "center";
      btnRow.appendChild(retry);

      if (this.correct < total) {
        const review = document.createElement("button");
        review.type = "button";
        review.className = "btn-outline btn-sm";
        review.textContent = "Review Weak Topics → Study Book";
        review.addEventListener("click", () => this.onReviewStudy());
        btnRow.appendChild(review);
      }

      scoreEl.append(num, title, sub, btnRow);
      scoreEl.hidden = false;

      const isPerfect = this.correct === total;
      this.onQuizComplete(true, isPerfect);
      if (isPerfect && triggerCelebrate) this.onPerfectScore();
    }
  }

  // ---------- 8. LanguageBookmarks (Silk ribbons with cache indicators) ----------
  class LanguageBookmarks {
    constructor(container, onSelect) {
      this.buttons = container ? Array.from(container.querySelectorAll(".lang-ribbon")) : [];
      this.onSelect = onSelect || (() => {});
      this.buttons.forEach((btn) => {
        btn.addEventListener("click", () => this.onSelect(btn.dataset.lang));
      });
    }

    sync(activeLang, cachedLangsSet) {
      this.buttons.forEach((btn) => {
        const lang = btn.dataset.lang;
        const active = lang === activeLang;
        btn.classList.toggle("active", active);
        btn.classList.toggle("has-cache", cachedLangsSet.has(lang));
        btn.setAttribute("aria-pressed", String(active));
      });
    }
  }

  return {
    BookScene,
    HardcoverBook,
    BookPage,
    PageTurnController,
    BookInputPage,
    BookProcessingScene,
    BookOutputPage,
    LanguageBookmarks,
  };
})();
