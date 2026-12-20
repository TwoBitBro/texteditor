// Textbook Helper AI — Main App Orchestrator
// Coordinates the 3D Digital Library, Dual Book Showcase, Open Interactive Book,
// Real Document Extraction (/api/extract), Multilingual Gemini Generation (/api/generate),
// AI Rap Beat Studio, and Memory Quiz Folio.

(() => {
  "use strict";

  // Always start freshly at the top Hero section (never auto-jump to Showcase / Reading Desk on load/refresh)
  try {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo({ top: 0, behavior: "instant" });
  } catch (_) {}

  const $ = (id) => document.getElementById(id);
  const MIN_WORDS = 25;
  const MAX_CHARS = 30000;

  const SAMPLES = {
    history: [
      "History",
      "The French Revolution began in 1789 after years of financial crisis and unfair taxes. The Third Estate, which included peasants and the middle class, paid most taxes while the clergy and nobility paid very little. Bad harvests raised the price of bread, and Enlightenment ideas about liberty and equality spread. On 14 July 1789 a crowd stormed the Bastille. The Declaration of the Rights of Man and of the Citizen was adopted, the monarchy was abolished in 1792, and Louis XVI was executed in 1793. The revolution ended feudal privileges and inspired democratic movements across Europe."
    ],
    economics: [
      "Economics",
      "Inflation is a sustained rise in the general price level of goods and services in an economy over time. When inflation rises, each unit of money buys fewer goods, so the purchasing power of money falls. Demand-pull inflation occurs when total demand exceeds total supply, while cost-push inflation occurs when the cost of production rises. Central banks such as the Reserve Bank of India control inflation by raising the repo rate, which makes borrowing costlier and reduces spending in the economy."
    ],
    biology: [
      "Biology",
      "Photosynthesis is the process by which green plants make food using sunlight, water and carbon dioxide. It takes place in chloroplasts, which contain the green pigment chlorophyll. In the light reaction, chlorophyll absorbs light energy and splits water, releasing oxygen. In the Calvin cycle, carbon dioxide is converted into glucose using the energy stored as ATP and NADPH. Photosynthesis supplies food and oxygen to almost all living organisms."
    ],
  };

  // Core app state (separate from animation state)
  let sourceDoc = null;          // { text, filename, baseTopic, subjectDetected, chapterDetected, subtopics }
  let lastUploadedFilename = "";
  let activeLanguage = "English";
  let selectedQuizCount = "auto";
  let detectedInputLang = null;
  let detectTimer = null;
  let editionsCache = new Map(); // language -> API result object
  let isGenerating = false;
  let toastTimer = null;

  function showToast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    t.style.animation = "none";
    void t.offsetWidth;
    t.style.animation = "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
  }

  // ---------- 1. Ambient Library Dust ----------
  if (window.TextbookParticles) {
    new window.TextbookParticles.LibraryDust($("dustCanvas"));
  }

  // ---------- 2. Dual Theme Toggle (Evening Library / Daylight Reading Room) ----------
  const themeToggle = $("themeToggle");
  let threeLib = null;
  function syncThemeAria() {
    const isDark = document.documentElement.getAttribute("data-theme") !== "light";
    themeToggle.setAttribute("aria-label", isDark ? "Switch to daylight reading room" : "Switch to evening library");
  }
  syncThemeAria();
  themeToggle.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("th-theme", next); } catch (_) {}
    syncThemeAria();
    if (threeLib) threeLib.syncTheme();
    if (animPlayer && animPlayer.spec) animPlayer.draw();
    showToast(next === "dark" ? "Midnight Navy mode" : "Soft White mode");
  });

  // ---------- 3. AI Health Status ----------
  fetch("/api/health")
    .then((r) => r.json())
    .then((h) => {
      const badge = $("aiBadge");
      const text = $("aiBadgeText");
      if (h.ai) {
        text.textContent = "Gemini AI live";
        badge.classList.add("online");
      } else {
        text.textContent = "Offline demo mode";
        badge.classList.add("offline");
      }
    })
    .catch(() => {
      $("aiBadge").classList.add("error-state");
      $("aiBadgeText").textContent = "Server offline";
    });

  // ---------- 4. Initialize Showcase (Book A Input -> Book B Output) ----------
  if (window.BookShowcase) {
    new window.BookShowcase.ShowcaseController();
  }

  // ---------- 4b. Initialize Direct-Play Animated Explanation Player ----------
  let animPlayer = null;
  if (window.AnimatedExplainer && $("animCanvas")) {
    animPlayer = new window.AnimatedExplainer.ExplainerPlayer({
      canvasEl: $("animCanvas"),
      playBtn: $("animPlayBtn"),
      playLabel: $("animPlayLabel"),
      restartBtn: $("animRestartBtn"),
      voiceBtn: $("animVoiceBtn"),
      sceneBar: $("animSceneBar"),
      subtitleEl: $("animSubtitle"),
      calloutEl: $("animCallout"),
      modeBtns: Array.from(document.querySelectorAll("[data-anim-mode]")),
    });
  }

  // ---------- 5. Initialize Reusable 3D Book Components ----------
  const C = window.TextbookComponents;

  const hardcoverBook = new C.HardcoverBook(
    $("hardcoverBook"),
    $("toggleCoverBtn"),
    $("toggleCoverLabel"),
    $("closedCoverLayer")
  );

  const processingScene = new C.BookProcessingScene({
    hardcoverBook,
    hudEl: $("processingHud"),
    stageEl: $("processingStage"),
    subEl: $("processingSub"),
    burstCanvas: $("processingCanvas"),
    coverTag: $("closedCoverTag"),
    coverTitle: $("closedCoverTitle"),
    coverSub: $("closedCoverSub"),
  });

  const rapPlayer = new window.TextbookAudio.RapPlayer({
    getLines: () => {
      const ed = editionsCache.get(activeLanguage);
      return ed ? ed.rap : [];
    },
    getLang: () => activeLanguage,
    onToast: showToast,
    rapPage: $("rapCard"),
    studioPage: document.querySelector(".rap-studio-page"),
    rapBody: $("rapBody"),
    beatTagText: $("beatTagText"),
    playBtn: $("playBtn"),
    playBtnLabel: $("playBtnLabel"),
    stopBtn: $("stopBtn"),
    voiceToggle: $("voiceToggle"),
    voiceToggleText: $("voiceToggleText"),
    bpmSlider: $("bpmSlider"),
    bpmValue: $("bpmValue"),
    volSlider: $("volSlider"),
    volValue: $("volValue"),
    voiceSelect: $("voiceSelect"),
    visualizerEl: $("visualizer"),
  });

  // Nine-book mapping & shelf sync helpers (declared BEFORE PageTurnController so its initial syncUI() never hits TDZ!)
  const BOOK_TO_LANG = {
    english: "English",
    hindi: "Hindi",
    bangla: "Bengali",
    hinglish: "Hinglish",
    benglish: "Benglish",
  };
  const LANG_TO_BOOK = {
    English: "english",
    Hindi: "hindi",
    Bengali: "bangla",
    Hinglish: "hinglish",
    Benglish: "benglish",
  };
  const BOOK_THEMES = {
    main:     { num: "Vol. I",    label: "Main Book",     sub: "Original Document",  cover: "linear-gradient(145deg, #65272d 0%, #3f181c 62%, #290e11 100%)", accent: "#e8c474" },
    english:  { num: "Vol. II",   label: "English Book",  sub: "Clear Edition",      cover: "linear-gradient(145deg, #213769 0%, #152345 62%, #0e162e 100%)", accent: "#e5c376" },
    hindi:    { num: "Vol. III",  label: "Hindi Book",    sub: "हिन्दी संस्करण",     cover: "linear-gradient(145deg, #98442a 0%, #632b1a 62%, #3f1a0f 100%)", accent: "#f0d387" },
    bangla:   { num: "Vol. IV",   label: "Bangla Book",   sub: "বাংলা সংস্করণ",      cover: "linear-gradient(145deg, #1f5746 0%, #13382d 62%, #0c241c 100%)", accent: "#e7cc83" },
    hinglish: { num: "Vol. V",    label: "Hinglish Book", sub: "Student Mix",        cover: "linear-gradient(145deg, #562f60 0%, #381e3f 62%, #221226 100%)", accent: "#ecc87d" },
    benglish: { num: "Vol. VI",   label: "Benglish Book", sub: "Roman Bangla",       cover: "linear-gradient(145deg, #1f5666 0%, #133742 62%, #0c232a 100%)", accent: "#e9cd89" },
    study:    { num: "Vol. VII",  label: "Study Book",    sub: "Notes & Concepts",   cover: "linear-gradient(145deg, #875d1f 0%, #583b12 62%, #38250a 100%)", accent: "#f6dd99" },
    quiz:     { num: "Vol. VIII", label: "Quiz Book",     sub: "5–20Q Practice",      cover: "linear-gradient(145deg, #742648 0%, #4b172e 62%, #2e0d1c 100%)", accent: "#f1cf84" },
    rap:      { num: "Vol. IX",   label: "AI Rap Book",   sub: "Lyrics & Beat Deck",  cover: "linear-gradient(145deg, #2d1d4f 0%, #1d1236 62%, #110a21 100%)", accent: "#f2ca78" },
    words:    { num: "Vol. X",    label: "Word Bank",     sub: "Translation Glossary",cover: "linear-gradient(145deg, #6e572c 0%, #4c3b1d 62%, #332713 100%)", accent: "#f0d48f" },
  };
  let activeNineBook = "main";
  let bookSwitching = false;

  function applyBookTheme(bookId) {
    const t = BOOK_THEMES[bookId] || BOOK_THEMES.main;
    const bookEl = $("hardcoverBook");
    if (bookEl) {
      bookEl.style.setProperty("--active-book-cover", t.cover);
      bookEl.style.setProperty("--active-book-accent", t.accent);
      bookEl.dataset.activeBook = bookId;
    }
    const badge = $("activeVolumeBadge");
    if (badge) badge.textContent = `${t.num} · ${t.label}`;
    const cTag = $("closedCoverTag");
    if (cTag) cTag.textContent = t.num.toUpperCase();
    const cTitle = $("closedCoverTitle");
    if (cTitle) cTitle.textContent = t.label;
    const cSub = $("closedCoverSub");
    if (cSub) cSub.textContent = t.sub;
  }

  function performBookSwitch(bookId, onSwap, { animateThree = true } = {}) {
    const bookEl = $("hardcoverBook");
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (animateThree && threeLib && threeLib.ready) {
      threeLib.switchToBook(bookId, null, 980);
    }
    syncShelfActive(bookId);
    if (!bookEl || reduced || bookId === activeNineBook && !onSwap) {
      applyBookTheme(bookId);
      if (typeof onSwap === "function") onSwap();
      return;
    }
    if (bookSwitching) {
      applyBookTheme(bookId);
      if (typeof onSwap === "function") onSwap();
      return;
    }
    bookSwitching = true;
    bookEl.classList.remove("is-book-entering");
    bookEl.classList.add("is-book-leaving");
    setTimeout(() => {
      applyBookTheme(bookId);
      if (typeof onSwap === "function") onSwap();
      bookEl.classList.remove("is-book-leaving");
      void bookEl.offsetWidth;
      bookEl.classList.add("is-book-entering");
      setTimeout(() => {
        bookEl.classList.remove("is-book-entering");
        bookSwitching = false;
      }, 600);
    }, 280);
  }

  function syncShelfActive(bookId) {
    if (!bookId) return;
    activeNineBook = bookId;
    applyBookTheme(bookId);
    document.querySelectorAll("#nineShelf .shelf-book").forEach((btn) => {
      const isActive = btn.dataset.book === bookId;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });
  }

  function syncShelfFromSpread(spreadIdx) {
    if (spreadIdx === 0) syncShelfActive("main");
    else if (spreadIdx === 2) syncShelfActive("rap");
    else if (spreadIdx === 3) syncShelfActive("quiz");
    else if (spreadIdx === 4) syncShelfActive("words");
    else if (spreadIdx === 1) syncShelfActive(LANG_TO_BOOK[activeLanguage] || "study");
  }

  const SPREAD_TO_BOOK = (spreadIdx) =>
    spreadIdx === 0 ? "main" :
    spreadIdx === 2 ? "rap" :
    spreadIdx === 3 ? "quiz" :
    spreadIdx === 4 ? "words" :
    (LANG_TO_BOOK[activeLanguage] || "study");

  const pageTurn = new C.PageTurnController({
    bookEl: $("hardcoverBook"),
    leafEl: $("turningLeaf"),
    chapterTabs: Array.from(document.querySelectorAll(".chapter-tab")),
    prevBtn: $("prevPageBtn"),
    nextBtn: $("nextPageBtn"),
    cornerPrev: $("cornerPrev"),
    cornerNext: $("cornerNext"),
    pnChapter: $("pnChapter"),
    pnCount: $("pnCount"),
    mpLeft: $("mpLeftLabel"),
    mpRight: $("mpRightLabel"),
    onBeforeChange: (from, to) => {
      if (from === 2 && to !== 2) rapPlayer.pause();
    },
    onAfterChange: (spreadIdx) => {
      syncShelfFromSpread(spreadIdx);
      if (spreadIdx === 4 && sourceDoc) ensureGlossaryLoaded(activeLanguage);
    },
    onChapterSelect: (target) => {
      const targetBook = SPREAD_TO_BOOK(target);
      if (target === pageTurn.current && activeNineBook === targetBook) return;
      if (pageTurn.current === 2 && target !== 2) rapPlayer.pause();
      performBookSwitch(targetBook, () => {
        pageTurn.goTo(target, { silent: true });
        if (target === 4 && sourceDoc) ensureGlossaryLoaded(activeLanguage);
      });
      showToast(target === 4 ? `Opened ${activeLanguage} Translation Word Bank` : `Switched to ${BOOK_THEMES[targetBook].label}`);
    },
  });

  const outputPage = new C.BookOutputPage({
    onToast: showToast,
    onChime: (right) => rapPlayer.beat.playChime(right),
    onPerfectScore: () => window.TextbookAudio.launchConfetti($("confettiCanvas")),
    onJumpRap: (idx) => {
      rapPlayer.start(idx);
      pageTurn.setChapterComplete(2, true);
    },
    onNotesComplete: (allDone) => pageTurn.setChapterComplete(1, allDone),
    onQuizComplete: (done, perfect) => {
      pageTurn.setChapterComplete(3, done, { perfect });
      if (done) {
        const scoreText = ($("score") && $("score").querySelector(".score-num"))
          ? $("score").querySelector(".score-num").textContent
          : "";
        const m = scoreText.match(/(\d+)\s*\/\s*(\d+)/);
        if (m && Number(m[2]) > 0) {
          recordQuizScore(Math.round((Number(m[1]) / Number(m[2])) * 100), perfect);
        }
      }
    },
    onReviewStudy: () => {
      performBookSwitch("study", () => {
        pageTurn.goTo(1, { silent: true });
      });
      showToast("Switched to Study Book to review weak topics");
    },
  });

  // Also mark Chapter III (AI Rap) complete when the Play button starts playback
  $("playBtn").addEventListener("click", () => {
    if (editionsCache.has(activeLanguage)) pageTurn.setChapterComplete(2, true);
  });

  const languageBookmarks = new C.LanguageBookmarks($("languageBookmarks"), (lang) => {
    switchEdition(lang);
  });

  // Cinematic falling-book -> land flat -> camera shifts -> opens wide animation
  let dropAnimating = false;
  function playBookDropSequence(onDone) {
    const stage = $("bookDropStage");
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!stage || reduced || dropAnimating) {
      if (typeof onDone === "function") onDone();
      return;
    }

    dropAnimating = true;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      stage.classList.add("is-exiting");
      if (typeof onDone === "function") onDone();
      setTimeout(() => {
        stage.hidden = true;
        stage.classList.remove("is-active", "is-exiting");
        dropAnimating = false;
      }, 420);
    };

    stage.hidden = false;
    stage.classList.remove("is-active", "is-exiting");
    void stage.offsetWidth;
    stage.classList.add("is-active");

    // Let users click anywhere to skip cleanly
    stage.onclick = finish;
    // Matches great-height plunge (0.58s) + water ripples/splash + cover open + overhead camera sweep (1.95s)
    setTimeout(finish, 1980);
  }

  // ---------- 5b. Nine-Book Three.js Physical Library ----------
  function openNineBook(bookId, { scrollToDesk = true } = {}) {
    if (bookId === "main") {
      if (scrollToDesk) openWorkspace(0, { withDrop: false });
      performBookSwitch("main", () => {
        pageTurn.goTo(0, { silent: true });
        $("paragraph").focus();
      });
      return;
    }

    if (BOOK_TO_LANG[bookId]) {
      const lang = BOOK_TO_LANG[bookId];
      if (!sourceDoc) {
        languageCtrl.set(lang, true);
        activeLanguage = lang;
        languageBookmarks.sync(activeLanguage, new Set());
        if (scrollToDesk) openWorkspace(0, { withDrop: false });
        performBookSwitch(bookId, () => {
          pageTurn.goTo(0, { silent: true });
          showToast(`Opened ${lang} Book — upload or paste a chapter to translate`);
          $("paragraph").focus();
        });
        return;
      }
      if (scrollToDesk) {
        hardcoverBook.open();
        zoomJumpTo($("bookWorkspace"), () => switchEdition(lang, { animateThree: true }));
        return;
      }
      switchEdition(lang, { animateThree: true });
      return;
    }

    const spreadMap = { study: 1, rap: 2, quiz: 3, words: 4 };
    const targetSpread = spreadMap[bookId];
    if (targetSpread !== undefined) {
      if (!sourceDoc || pageTurn.maxUnlocked < targetSpread) {
        showToast("Transform a chapter first — or click Try Prepared Demo!");
        if (scrollToDesk) openWorkspace(0, { withDrop: false });
        performBookSwitch("main", () => pageTurn.goTo(0, { silent: true }));
        return;
      }
      const prevLabel = (BOOK_THEMES[activeNineBook] || BOOK_THEMES.main).label;
      $("deskFlowStatus").textContent = `Returning ${prevLabel} → Picking up ${BOOK_THEMES[bookId].label}…`;
      const finishOpen = () => {
        performBookSwitch(bookId, () => {
          pageTurn.goTo(targetSpread, { silent: true });
          if (targetSpread === 4 && sourceDoc) ensureGlossaryLoaded(activeLanguage);
          $("deskFlowStatus").textContent = `${BOOK_THEMES[bookId].label} Ready`;
          showToast(`Switched to ${BOOK_THEMES[bookId].label}`);
        });
      };
      if (scrollToDesk) {
        hardcoverBook.open();
        zoomJumpTo($("bookWorkspace"), finishOpen);
      } else {
        finishOpen();
      }
    }
  }

  if (window.ThreeLibrary && $("threeLibraryStage")) {
    threeLib = new window.ThreeLibrary.ThreeBookLibrary({
      container: $("threeLibraryStage"),
      tooltipEl: $("threeTooltip"),
      onSelectBook: (bookId) => openNineBook(bookId, { scrollToDesk: true, fromThree: true }),
      onFallback: () => {
        const msg = $("threeFallbackMsg");
        if (msg) msg.hidden = false;
      },
    });
  } else {
    const msg = $("threeFallbackMsg");
    if (msg) msg.hidden = false;
  }

  document.querySelectorAll("#nineShelf .shelf-book").forEach((btn) => {
    btn.addEventListener("click", () => {
      openNineBook(btn.dataset.book, { scrollToDesk: true });
    });
  });

  // Seamless Zoom-In Camera Transition — hides auto-scroll completely!
  let zoomBusy = false;
  function zoomJumpTo(targetEl, onArrived) {
    if (!targetEl) {
      if (typeof onArrived === "function") onArrived();
      return;
    }
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rect = targetEl.getBoundingClientRect();
    const headerOffset = 72;
    const targetTop = Math.max(0, window.scrollY + rect.top - headerOffset);

    // If already practically at this section or reduced-motion is enabled, skip transition veil
    if (reduced || Math.abs(rect.top - headerOffset) < 60) {
      window.scrollTo({ top: targetTop, behavior: "instant" });
      if (typeof onArrived === "function") onArrived();
      return;
    }

    const veil = $("zoomTransitionVeil");
    const mainEl = document.querySelector("main");
    if (zoomBusy || !veil || !mainEl) {
      window.scrollTo({ top: targetTop, behavior: "instant" });
      if (typeof onArrived === "function") onArrived();
      return;
    }

    zoomBusy = true;
    mainEl.style.setProperty("--zoom-y", `${window.scrollY + window.innerHeight * 0.45}px`);
    mainEl.classList.add("is-zoom-depart");
    veil.classList.add("is-active");

    setTimeout(() => {
      // Invisible instantaneous scroll while veiled!
      window.scrollTo({ top: targetTop, behavior: "instant" });
      mainEl.classList.remove("is-zoom-depart");
      targetEl.classList.remove("is-zoom-target");
      void targetEl.offsetWidth;
      targetEl.classList.add("is-zoom-target");
      veil.classList.remove("is-active");

      if (typeof onArrived === "function") onArrived();

      setTimeout(() => {
        targetEl.classList.remove("is-zoom-target");
        zoomBusy = false;
      }, 460);
    }, 240);
  }

  function triggerHeroMatchCut(cb) {
    const hBook = $("heroBook");
    const hShadow = $("heroBookShadow");
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!hBook || reduced || window.scrollY > window.innerHeight * 0.5 || hBook.classList.contains("is-dropping-out")) {
      cb();
      return;
    }
    hBook.classList.remove("is-opening", "is-opening-full");
    hBook.classList.add("is-dropping-out");
    if (hShadow) hShadow.classList.add("is-falling");
    setTimeout(() => {
      cb();
      setTimeout(() => {
        hBook.classList.remove("is-dropping-out");
        if (hShadow) hShadow.classList.remove("is-falling");
      }, 1200);
    }, 290);
  }

  function playLibraryEntrance(openBookId = null, afterOpen = null) {
    const libSec = $("nineLibrary");
    const launch = () => {
      zoomJumpTo(libSec, () => {
        if (threeLib && threeLib.ready) {
          threeLib.playEntrance(openBookId, () => {
            if (openBookId) syncShelfActive(openBookId);
            if (typeof afterOpen === "function") afterOpen();
          });
        } else if (typeof afterOpen === "function") {
          afterOpen();
        }
      });
    };
    triggerHeroMatchCut(launch);
  }

  const replayDropBtn = $("replayDropBtn");
  if (replayDropBtn) {
    replayDropBtn.addEventListener("click", () => {
      if (threeLib && threeLib.ready) {
        threeLib.playEntrance(null);
        showToast("Replaying 9-book drop entrance");
      } else {
        openWorkspace(0, { withDrop: true });
      }
    });
  }

  // Hero 3D Hardcover interaction
  function openWorkspace(focusSpread = 0, { withDrop = false, afterOpen = null } = {}) {
    const reveal = () => {
      hardcoverBook.open();
      pageTurn.goTo(Math.min(focusSpread, pageTurn.maxUnlocked), { silent: true });
      zoomJumpTo($("bookWorkspace"), () => {
        if (typeof afterOpen === "function") setTimeout(afterOpen, 140);
      });
    };
    if (withDrop) playBookDropSequence(reveal);
    else reveal();
  }

  new C.BookScene({
    sceneEl: $("heroBookScene"),
    bookEl: $("heroBook"),
    shadowEl: $("heroBookShadow"),
    onOpen: () => playLibraryEntrance("main", () => {
      openWorkspace(0, { withDrop: false, afterOpen: () => $("paragraph").focus() });
    }),
  });

  // Hero primary action buttons (trigger 9-book entrance animation — NO auto-play on page load)
  function focusUploadDropzone() {
    const dz = $("dropzone");
    if (dz) {
      dz.focus({ preventScroll: true });
      dz.classList.remove("flash");
      void dz.offsetWidth;
      dz.classList.add("flash");
    }
    showToast("Drop a file onto the Manuscript page or click to browse");
  }

  $("btnUploadDoc").addEventListener("click", () => {
    playLibraryEntrance("main", () => {
      openWorkspace(0, { withDrop: false, afterOpen: focusUploadDropzone });
    });
  });

  $("btnOpenBook").addEventListener("click", () => {
    playLibraryEntrance("main", () => {
      openWorkspace(0, { withDrop: false, afterOpen: () => $("paragraph").focus() });
    });
  });

  $("btnStartLearning").addEventListener("click", () => {
    playLibraryEntrance(null);
  });

  const btnJudgeDemo = $("btnJudgeDemo");
  if (btnJudgeDemo) {
    btnJudgeDemo.addEventListener("click", () => {
      loadSample("biology");
      languageCtrl.set("English", true);
      activeLanguage = "English";
      playLibraryEntrance("main", () => {
        openWorkspace(0, { withDrop: false, afterOpen: () => handleTransform() });
      });
    });
  }

  const finalCtaUpload = $("finalCtaUpload");
  if (finalCtaUpload) {
    finalCtaUpload.addEventListener("click", () => {
      playLibraryEntrance("main", () => {
        openWorkspace(0, { withDrop: false, afterOpen: focusUploadDropzone });
      });
    });
  }

  const finalCtaLibrary = $("finalCtaLibrary");
  if (finalCtaLibrary) {
    finalCtaLibrary.addEventListener("click", () => playLibraryEntrance(null));
  }

  $("navOpenBook").addEventListener("click", () => {
    hardcoverBook.open();
  });

  // Mobile Navigation Drawer toggle + close on link click / Escape / resize
  const mobileMenuBtn = $("mobileMenuBtn");
  const mobileNavDrawer = $("mobileNavDrawer");
  if (mobileMenuBtn && mobileNavDrawer) {
    const closeMobileMenu = () => {
      mobileNavDrawer.hidden = true;
      mobileMenuBtn.setAttribute("aria-expanded", "false");
      mobileMenuBtn.setAttribute("aria-label", "Open navigation menu");
    };
    mobileMenuBtn.addEventListener("click", () => {
      const opening = mobileNavDrawer.hidden;
      mobileNavDrawer.hidden = !opening;
      mobileMenuBtn.setAttribute("aria-expanded", String(opening));
      mobileMenuBtn.setAttribute("aria-label", opening ? "Close navigation menu" : "Open navigation menu");
    });
    mobileNavDrawer.querySelectorAll("a").forEach((a) => {
      a.addEventListener("click", () => {
        if (a.id === "mobileNavOpenBook") hardcoverBook.open();
        closeMobileMenu();
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !mobileNavDrawer.hidden) closeMobileMenu();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 960 && !mobileNavDrawer.hidden) closeMobileMenu();
    }, { passive: true });
  }

  // ---------- 6. Pill Controls & Word Counter ----------
  const paragraph = $("paragraph");
  const errBox = $("error");
  const goBtn = $("go");
  const goLabel = $("goLabel");

  function bindPillGroup(groupId, selectId, onChange) {
    const group = $(groupId);
    const select = $(selectId);
    const btns = Array.from(group.querySelectorAll(".ink-pill"));
    const set = (val, silent = false) => {
      btns.forEach((b) => {
        const active = b.dataset.value === val;
        b.classList.toggle("active", active);
        b.setAttribute("aria-checked", String(active));
      });
      select.value = val;
      if (!silent && onChange) onChange(val);
    };
    btns.forEach((b) => b.addEventListener("click", () => set(b.dataset.value)));
    return { set };
  }

  const languageCtrl = bindPillGroup("languageGroup", "language", (lang) => {
    activeLanguage = lang;
    languageBookmarks.sync(activeLanguage, new Set(editionsCache.keys()));
  });

  const countWords = () => {
    const t = paragraph.value.trim();
    return t ? t.split(/\s+/).length : 0;
  };

  function updateStats() {
    const words = countWords();
    const chars = paragraph.value.length;
    const ready = words >= MIN_WORDS;
    $("count").textContent = `${words} ${words === 1 ? "word" : "words"}`;
    $("count").classList.toggle("ready", ready);
    $("wordGoal").textContent = ready ? "Ready to transform" : `${MIN_WORDS - words} more needed`;
    $("wordGoal").classList.toggle("ready", ready);
    $("charCount").textContent = `${chars} / ${MAX_CHARS}`;
    const m = $("wordMeter");
    m.style.width = `${Math.min(100, (words / MIN_WORDS) * 100)}%`;
    m.classList.toggle("ready", ready);
    $("clearBtn").hidden = chars === 0;
  }

  // ---------- 6b. Auto Input Language Detection & Quiz Length ----------
  function showDetection(detection, capacity) {
    const bar = $("detectedLangBar");
    const txt = $("detectedLangText");
    const confirmBox = $("detectedLangConfirm");
    if (!bar || !txt) return;
    if (!detection) { bar.hidden = true; return; }
    detectedInputLang = detection;
    bar.hidden = false;
    bar.classList.toggle("needs-confirm", Boolean(detection.needs_confirmation));
    txt.textContent = detection.needs_confirmation
      ? `${detection.summary}`
      : `Detected input: ${detection.language} (${Math.round((detection.score || 0) * 100)}% confidence)`;
    if (confirmBox) confirmBox.hidden = !detection.needs_confirmation;
    if (capacity && $("quizCapHint")) {
      $("quizCapHint").textContent = `Max ~${capacity.max_questions}Q for ${capacity.words} words`;
    }
  }

  function scheduleDetect() {
    clearTimeout(detectTimer);
    const val = paragraph.value.trim();
    if (val.length < 15) {
      $("detectedLangBar").hidden = true;
      if ($("quizCapHint")) $("quizCapHint").textContent = "Auto-adjusted to content";
      return;
    }
    detectTimer = setTimeout(async () => {
      try {
        const res = await fetch("/api/detect-language", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: val }),
        });
        if (res.ok) {
          const d = await res.json();
          showDetection(d.detection, d.quiz_capacity);
        }
      } catch (_) {}
    }, 360);
  }

  document.querySelectorAll("[data-confirm-lang]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const lang = btn.dataset.confirmLang;
      showDetection({
        language: lang,
        score: 1.0,
        confidence: "high",
        needs_confirmation: false,
        summary: `Confirmed input language: ${lang}.`,
      }, null);
      showToast(`Confirmed input language: ${lang}`);
    });
  });

  function syncQuizCountUI(count) {
    selectedQuizCount = count === "auto" ? "auto" : (Number(count) || 5);
    document.querySelectorAll("#quizCountGroup .ink-pill").forEach((b) => {
      const active = b.dataset.qcount === String(selectedQuizCount);
      b.classList.toggle("active", active);
      b.setAttribute("aria-checked", String(active));
    });
    document.querySelectorAll("#quizSpreadCountGroup .qt-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.qcount === String(selectedQuizCount));
    });
    const hint = $("quizCapHint");
    if (hint) hint.textContent = selectedQuizCount === "auto" ? "AI picks an ideal amount" : "Manual question count";
  }

  document.querySelectorAll("#quizCountGroup .ink-pill, #quizSpreadCountGroup .qt-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      syncQuizCountUI(btn.dataset.qcount);
    });
  });

  paragraph.addEventListener("input", () => {
    updateStats();
    scheduleDetect();
  });
  updateStats();

  $("clearBtn").addEventListener("click", () => {
    paragraph.value = "";
    lastUploadedFilename = "";
    updateStats();
    showDetection(null, null);
    showError("");
    inputUploader.reset();
    paragraph.focus();
  });

  function showError(msg) {
    errBox.textContent = msg;
    errBox.hidden = !msg;
  }

  const toneInput = $("toneInput");
  const toneOutput = $("toneOutput");
  const toneRewriteBtn = $("toneRewriteBtn");
  const toneStatus = $("toneStatus");
  const toneCopyBtn = $("toneCopyBtn");
  const toneDialog = $("toneDialog");

  $("toneOpenBtn").addEventListener("click", () => {
    if (typeof toneDialog.showModal === "function") toneDialog.showModal();
    else toneDialog.setAttribute("open", "");
    toneInput.focus();
  });

  $("toneCloseBtn").addEventListener("click", () => {
    if (typeof toneDialog.close === "function") toneDialog.close();
    else toneDialog.removeAttribute("open");
  });

  toneDialog.addEventListener("click", (event) => {
    if (event.target !== toneDialog) return;
    if (typeof toneDialog.close === "function") toneDialog.close();
    else toneDialog.removeAttribute("open");
  });

  $("toneUsePassageBtn").addEventListener("click", () => {
    toneInput.value = paragraph.value.trim();
    toneStatus.textContent = toneInput.value ? "Passage copied in. Choose a language and style." : "Add a passage to the book first.";
    toneStatus.classList.remove("is-error");
    toneInput.focus();
  });

  toneRewriteBtn.addEventListener("click", async () => {
    const text = toneInput.value.trim();
    if (!text) {
      toneStatus.textContent = "Enter text to rewrite.";
      toneStatus.classList.add("is-error");
      toneInput.focus();
      return;
    }

    toneRewriteBtn.disabled = true;
    toneRewriteBtn.setAttribute("aria-busy", "true");
    toneRewriteBtn.textContent = "Rewriting…";
    toneOutput.value = "";
    toneCopyBtn.disabled = true;
    toneStatus.textContent = "Rewriting while preserving your meaning…";
    toneStatus.classList.remove("is-error");

    try {
      const response = await fetch("/api/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          language: $("toneLanguage").value,
          style: $("toneStyle").value,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not rewrite this text. Please try again.");
      if (!data.text) throw new Error("The rewrite service returned no text. Please try again.");

      toneOutput.value = data.text;
      toneCopyBtn.disabled = false;
      toneStatus.textContent = `Done — rewritten in ${$("toneLanguage").selectedOptions[0].textContent}.`;
    } catch (error) {
      toneStatus.textContent = error.message || "Could not rewrite this text. Please try again.";
      toneStatus.classList.add("is-error");
    } finally {
      toneRewriteBtn.disabled = false;
      toneRewriteBtn.removeAttribute("aria-busy");
      toneRewriteBtn.textContent = "Rewrite text";
    }
  });

  toneCopyBtn.addEventListener("click", async () => {
    if (!toneOutput.value) return;
    try {
      await navigator.clipboard.writeText(toneOutput.value);
    } catch (_) {
      const copyField = document.createElement("textarea");
      copyField.value = toneOutput.value;
      copyField.style.position = "fixed";
      copyField.style.opacity = "0";
      document.body.appendChild(copyField);
      copyField.select();
      const copied = document.execCommand("copy");
      copyField.remove();
      if (!copied) {
        toneStatus.textContent = "Could not copy the result. Select and copy it manually.";
        toneStatus.classList.add("is-error");
        return;
      }
    }
    showToast("Rewritten text copied");
  });

  function loadSample(key) {
    const s = SAMPLES[key];
    if (!s) return;
    const [label, text] = s;
    const switchedSubject = paragraph.value.trim() && paragraph.value.trim() !== text.trim();
    paragraph.value = text;
    lastUploadedFilename = "";
    updateStats();
    scheduleDetect();
    showError("");
    const applyHighlight = () => {
      const wrap = $("editorWrap");
      wrap.classList.remove("flash");
      void wrap.offsetWidth;
      wrap.classList.add("flash");
    };
    if (switchedSubject) {
      performBookSwitch("main", () => {
        const badge = $("activeVolumeBadge");
        if (badge) badge.textContent = `Vol. I · ${label}`;
        applyHighlight();
      }, { animateThree: false });
      showToast(`Switched book to ${label} sample`);
    } else {
      applyHighlight();
      showToast(`Loaded ${label} sample`);
    }
    // Mobile UX fix: switch straight to the "Write Text" page so students immediately see their loaded sample & Transform button!
    if (window.matchMedia && window.matchMedia("(max-width: 820px)").matches && pageTurn.current === 0) {
      pageTurn.setMobileSide("right");
    }
  }

  document.querySelectorAll("[data-sample]").forEach((btn) => {
    btn.addEventListener("click", () => loadSample(btn.dataset.sample));
  });

  // File Upload Component
  const inputUploader = new C.BookInputPage({
    dropzone: $("dropzone"),
    fileInput: $("fileInput"),
    fileCard: $("fileCard"),
    fileIcon: $("fileIcon"),
    fileName: $("fileName"),
    fileMeta: $("fileMeta"),
    removeBtn: $("removeFileBtn"),
    progressFill: $("uploadProgressFill"),
    statusEl: $("uploadStatus"),
    errorEl: $("uploadError"),
    onExtracted: (data) => {
      paragraph.value = data.text;
      lastUploadedFilename = data.filename || "";
      updateStats();
      showDetection(data.detected_language, data.quiz_capacity);
      showError("");
      const wrap = $("editorWrap");
      wrap.classList.remove("flash");
      void wrap.offsetWidth;
      wrap.classList.add("flash");
      showToast(`Imported ${data.words} words from ${data.filename}`);
      if (window.matchMedia && window.matchMedia("(max-width: 820px)").matches && pageTurn.current === 0) {
        pageTurn.setMobileSide("right");
      }
    },
  });

  // ---------- 6c. Document History (localStorage, max 6 chapters) ----------
  const HISTORY_KEY = "th-history";
  function readHistory() {
    try {
      const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      return Array.isArray(raw) ? raw.slice(0, 6) : [];
    } catch (_) {
      return [];
    }
  }

  function saveDocHistory(title, text) {
    const cleanText = String(text || "").trim();
    if (cleanText.length < 30) return;
    const label = String(title || "Untitled Chapter").trim().slice(0, 42);
    const prev = readHistory().filter((item) => item && item.text !== cleanText);
    const next = [{ title: label, text: cleanText, timestamp: Date.now() }, ...prev].slice(0, 6);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch (_) {}
    renderDocHistory();

  // ---------- 6c-2. Personal Learning Dashboard & Milestones (localStorage) ----------
  const STATS_KEY = "th-study-stats";
  function readStats() {
    try {
      const s = JSON.parse(localStorage.getItem(STATS_KEY) || "{}");
      return {
        chapters: Number(s.chapters) || 0,
        bestQuizPct: typeof s.bestQuizPct === "number" ? s.bestQuizPct : null,
        perfectQuizzes: Number(s.perfectQuizzes) || 0,
        langs: Array.isArray(s.langs) ? s.langs : [],
        streak: Number(s.streak) || 0,
        lastStudyDate: s.lastStudyDate || "",
      };
    } catch (_) {
      return { chapters: 0, bestQuizPct: null, perfectQuizzes: 0, langs: [], streak: 0, lastStudyDate: "" };
    }
  }

  function writeStats(s) {
    try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch (_) {}
    renderLearningDashboard();
  }

  function touchStudyDay(s) {
    const today = new Date().toISOString().slice(0, 10);
    if (s.lastStudyDate === today) return s;
    const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    s.streak = s.lastStudyDate === yest ? (s.streak || 0) + 1 : 1;
    s.lastStudyDate = today;
    return s;
  }

  function recordChapterExplored(lang) {
    const s = touchStudyDay(readStats());
    s.chapters += 1;
    if (lang && !s.langs.includes(lang)) s.langs.push(lang);
    writeStats(s);
  }

  function recordLanguageExplored(lang) {
    if (!lang) return;
    const s = touchStudyDay(readStats());
    if (!s.langs.includes(lang)) {
      s.langs.push(lang);
      writeStats(s);
    }
  }

  function recordQuizScore(pct, isPerfect) {
    const s = touchStudyDay(readStats());
    if (s.bestQuizPct === null || pct > s.bestQuizPct) s.bestQuizPct = pct;
    if (isPerfect) s.perfectQuizzes += 1;
    writeStats(s);
  }

  function countStoredWords() {
    try {
      const store = JSON.parse(localStorage.getItem("th-vocab-store") || "{}");
      return Object.values(store).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0);
    } catch (_) {
      return 0;
    }
  }

  function renderLearningDashboard() {
    const s = readStats();
    const totalWords = countStoredWords();
    if ($("statChapters")) $("statChapters").textContent = String(s.chapters);
    if ($("statWords")) $("statWords").textContent = String(totalWords);
    if ($("statQuizBest")) $("statQuizBest").textContent = s.bestQuizPct !== null ? `${s.bestQuizPct}%` : "—";
    if ($("statStreak")) $("statStreak").textContent = `${s.streak} ${s.streak === 1 ? "day" : "days"}`;

    const row = $("milestoneRow");
    if (!row) return;
    const milestones = [
      { label: "First Chapter", earned: s.chapters >= 1 },
      { label: "Multilingual Reader", earned: s.langs.length >= 2 },
      { label: "Word Collector (10+)", earned: totalWords >= 10 },
      { label: "Perfect Recall", earned: s.perfectQuizzes >= 1 },
    ];
    row.replaceChildren(...milestones.map((m) => {
      const chip = document.createElement("span");
      chip.className = `milestone-chip${m.earned ? " earned" : ""}`;
      chip.textContent = m.earned ? `✓ ${m.label}` : m.label;
      return chip;
    }));
  }
  renderLearningDashboard();
  }

  function renderDocHistory() {
    const bar = $("docHistoryBar");
    const list = $("docHistoryList");
    if (!bar || !list) return;
    const items = readHistory();
    bar.hidden = items.length === 0;
    list.replaceChildren(...items.map((item) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "hb-chip";
      chip.textContent = item.title || "Saved Chapter";
      chip.title = "Reload this chapter into the Manuscript Book";
      chip.addEventListener("click", () => {
        paragraph.value = item.text || "";
        lastUploadedFilename = "";
        updateStats();
        scheduleDetect();
        showError("");
        openWorkspace(0, { withDrop: false, afterOpen: () => $("paragraph").focus() });
        showToast(`Loaded "${item.title}" from history`);
      });
      return chip;
    }));
  }
  renderDocHistory();

  // ---------- 6c-2. Personal Learning Dashboard & Milestones (localStorage) ----------
  const STATS_KEY = "th-study-stats";
  function readStats() {
    try {
      const s = JSON.parse(localStorage.getItem(STATS_KEY) || "{}");
      return {
        chapters: Number(s.chapters) || 0,
        bestQuizPct: typeof s.bestQuizPct === "number" ? s.bestQuizPct : null,
        perfectQuizzes: Number(s.perfectQuizzes) || 0,
        langs: Array.isArray(s.langs) ? s.langs : [],
        streak: Number(s.streak) || 0,
        lastStudyDate: s.lastStudyDate || "",
      };
    } catch (_) {
      return { chapters: 0, bestQuizPct: null, perfectQuizzes: 0, langs: [], streak: 0, lastStudyDate: "" };
    }
  }

  function writeStats(s) {
    try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch (_) {}
    renderLearningDashboard();
  }

  function touchStudyDay(s) {
    const today = new Date().toISOString().slice(0, 10);
    if (s.lastStudyDate === today) return s;
    const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    s.streak = s.lastStudyDate === yest ? (s.streak || 0) + 1 : 1;
    s.lastStudyDate = today;
    return s;
  }

  function recordChapterExplored(lang) {
    const s = touchStudyDay(readStats());
    s.chapters += 1;
    if (lang && !s.langs.includes(lang)) s.langs.push(lang);
    writeStats(s);
  }

  function recordLanguageExplored(lang) {
    if (!lang) return;
    const s = touchStudyDay(readStats());
    if (!s.langs.includes(lang)) {
      s.langs.push(lang);
      writeStats(s);
    }
  }

  function recordQuizScore(pct, isPerfect) {
    const s = touchStudyDay(readStats());
    if (s.bestQuizPct === null || pct > s.bestQuizPct) s.bestQuizPct = pct;
    if (isPerfect) s.perfectQuizzes += 1;
    writeStats(s);
  }

  function countStoredWords() {
    try {
      const store = JSON.parse(localStorage.getItem("th-vocab-store") || "{}");
      return Object.values(store).reduce((acc, arr) => acc + (Array.isArray(arr) ? arr.length : 0), 0);
    } catch (_) {
      return 0;
    }
  }

  function renderLearningDashboard() {
    const s = readStats();
    const totalWords = countStoredWords();
    if ($("statChapters")) $("statChapters").textContent = String(s.chapters);
    if ($("statWords")) $("statWords").textContent = String(totalWords);
    if ($("statQuizBest")) $("statQuizBest").textContent = s.bestQuizPct !== null ? `${s.bestQuizPct}%` : "—";
    if ($("statStreak")) $("statStreak").textContent = `${s.streak} ${s.streak === 1 ? "day" : "days"}`;

    const row = $("milestoneRow");
    if (!row) return;
    const milestones = [
      { label: "First Chapter", earned: s.chapters >= 1 },
      { label: "Multilingual Reader", earned: s.langs.length >= 2 },
      { label: "Word Collector (10+)", earned: totalWords >= 10 },
      { label: "Perfect Recall", earned: s.perfectQuizzes >= 1 },
    ];
    row.replaceChildren(...milestones.map((m) => {
      const chip = document.createElement("span");
      chip.className = `milestone-chip${m.earned ? " earned" : ""}`;
      chip.textContent = m.earned ? `✓ ${m.label}` : m.label;
      return chip;
    }));
  }
  renderLearningDashboard();

  // ---------- 6d. Document-Grounded Inline Visuals (/api/images) ----------
  function isSafeHttpUrl(url) {
    try {
      const u = new URL(String(url || ""));
      return u.protocol === "https:" || u.protocol === "http:";
    } catch (_) {
      return false;
    }
  }

  function isSafeInlineImageUrl(url) {
    const s = String(url || "");
    if (s.startsWith("data:image/svg+xml;charset=utf-8,")) return true;
    return isSafeHttpUrl(s);
  }

  function renderInlineVisuals(images, language) {
    const box = $("inlineVisuals");
    if (!box) return;
    const valid = Array.isArray(images) ? images.filter((im) => im && isSafeInlineImageUrl(im.image_url)) : [];
    if (!valid.length) {
      box.hidden = true;
      box.replaceChildren();
      return;
    }
    box.hidden = false;
    box.replaceChildren(...valid.map((im) => {
      const fig = document.createElement("figure");
      fig.className = "book-figure";

      const img = document.createElement("img");
      img.src = im.image_url;
      img.alt = im.alt || im.title || "Educational diagram";
      img.loading = "lazy";
      img.decoding = "async";

      const cap = document.createElement("figcaption");
      const title = document.createElement("strong");
      title.textContent = `${im.title || im.topic}`;
      cap.appendChild(title);

      const descParts = [];
      if (im.description) descParts.push(im.description);
      if (language && language !== "English") descParts.push(`(${language} edition)`);
      if (descParts.length) {
        const desc = document.createTextNode(` — ${descParts.join(" ")}`);
        cap.appendChild(desc);
      }

      const attr = document.createTextNode(` · ${im.attribution || "Wikimedia Commons"}`);
      cap.appendChild(attr);

      if (im.source_url && isSafeHttpUrl(im.source_url)) {
        const a = document.createElement("a");
        a.href = im.source_url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = "Source ↗";
        cap.appendChild(a);
      }

      fig.append(img, cap);
      return fig;
    }));
  }

  async function loadInlineVisuals(doc) {
    if (!doc) return;
    if (Array.isArray(doc.images)) {
      renderInlineVisuals(doc.images, activeLanguage);
      return;
    }
    const topics = [doc.chapterDetected || doc.baseTopic, ...(doc.subtopics || [])]
      .map((t) => String(t || "").trim())
      .filter((t) => t.length >= 3)
      .slice(0, 3);
    if (!topics.length) {
      renderInlineVisuals([], activeLanguage);
      return;
    }
    try {
      const res = await fetch("/api/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topics,
          subject: doc.subjectDetected || "",
          chapter: doc.chapterDetected || doc.baseTopic || "",
          excerpt: String(doc.text || "").slice(0, 600),
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      doc.images = Array.isArray(data.images) ? data.images : [];
      if (sourceDoc === doc) renderInlineVisuals(doc.images, activeLanguage);
    } catch (_) {}
  }

  // ---------- 6e. Source-Grounded "Ask This Book" (/api/ask) ----------
  const askBookInput = $("askBookInput");
  const askBookBtn = $("askBookBtn");
  const askBookAnswer = $("askBookAnswer");

  async function handleAskThisBook() {
    if (!askBookInput || !askBookAnswer) return;
    const question = askBookInput.value.trim();
    if (!sourceDoc) {
      showToast("Transform a chapter first to ask questions from it.");
      return;
    }
    if (!question) {
      askBookInput.focus();
      return;
    }
    if (askBookBtn) {
      askBookBtn.disabled = true;
      askBookBtn.textContent = "…";
    }
    askBookAnswer.hidden = false;
    askBookAnswer.classList.remove("not-found");
    askBookAnswer.textContent = "Checking your uploaded chapter strictly for the answer…";
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paragraph: sourceDoc.text,
          question,
          language: activeLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not answer this question.");
      askBookAnswer.classList.toggle("not-found", !data.found_in_source);
      askBookAnswer.replaceChildren();
      const ansTxt = document.createTextNode(data.answer || "No matching answer found in this chapter.");
      askBookAnswer.appendChild(ansTxt);
      if (data.supporting_quote && data.found_in_source) {
        const qSpan = document.createElement("span");
        qSpan.className = "ask-quote";
        qSpan.textContent = `“${data.supporting_quote}”`;
        askBookAnswer.appendChild(qSpan);
      }
    } catch (e) {
      askBookAnswer.classList.add("not-found");
      askBookAnswer.textContent = e.message || "Could not reach Ask This Book right now.";
    } finally {
      if (askBookBtn) {
        askBookBtn.disabled = false;
        askBookBtn.textContent = "Ask";
      }
    }
  }

  if (askBookBtn) askBookBtn.addEventListener("click", handleAskThisBook);
  if (askBookInput) {
    askBookInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleAskThisBook();
      }
    });
  }

  // ---------- 6f. Translation Word Bank (PDF Vocabulary in Selected Language) ----------
  const VOCAB_STORE_KEY = "th-vocab-store";
  let glossaryCache = new Map(); // `${docKey}|${lang}` -> array of word objects
  let glossaryPage = 0;
  let glossaryLoading = false;

  function docHash(text) {
    let h = 2166136261;
    const s = String(text || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  }

  function readVocabStore() {
    try {
      const obj = JSON.parse(localStorage.getItem(VOCAB_STORE_KEY) || "{}");
      return obj && typeof obj === "object" ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function saveVocabStore(key, words) {
    try {
      const store = readVocabStore();
      store[key] = words;
      // Keep storage lean: retain latest 8 doc-language word banks
      const keys = Object.keys(store);
      while (keys.length > 8) delete store[keys.shift()];
      localStorage.setItem(VOCAB_STORE_KEY, JSON.stringify(store));
    } catch (_) {}
  }

  function getFilteredGlossaryWords() {
    if (!sourceDoc) return [];
    const key = `${docHash(sourceDoc.text)}|${activeLanguage}`;
    const all = glossaryCache.get(key) || [];
    const q = ($("transSearchInput") ? $("transSearchInput").value : "").trim().toLowerCase();
    if (!q) return all;
    return all.filter((w) =>
      `${w.word} ${w.translation} ${w.meaning} ${w.context}`.toLowerCase().includes(q)
    );
  }

  function makeVocabCard(w) {
    const card = document.createElement("div");
    card.className = "vocab-card";
    const top = document.createElement("div");
    top.className = "vocab-top";
    const word = document.createElement("span");
    word.className = "vocab-word";
    word.textContent = w.word;
    const pos = document.createElement("span");
    pos.className = "vocab-pos";
    pos.textContent = w.part_of_speech || "term";
    top.append(word, pos);

    const trans = document.createElement("div");
    trans.className = "vocab-trans";
    trans.textContent = w.translation || "";

    const mean = document.createElement("p");
    mean.className = "vocab-meaning";
    mean.textContent = w.meaning || "";

    card.append(top, trans, mean);
    if (w.context) {
      const ctx = document.createElement("p");
      ctx.className = "vocab-ctx";
      ctx.textContent = `“${w.context}”`;
      card.appendChild(ctx);
    }
    return card;
  }

  function renderGlossaryPage() {
    const left = $("transBodyLeft");
    const right = $("transBodyRight");
    const badge = $("transLangBadge");
    const label = $("transPageLabel");
    const prevBtn = $("transPrevBtn");
    const nextBtn = $("transNextBtn");
    if (!left || !right) return;

    if (badge) badge.textContent = activeLanguage.toUpperCase();
    const words = getFilteredGlossaryWords();
    const perSpread = 8; // 4 left + 4 right -> crisp zero-scroll antique dictionary pages!
    const totalPages = Math.max(1, Math.ceil(words.length / perSpread));
    glossaryPage = Math.max(0, Math.min(glossaryPage, totalPages - 1));
    const start = glossaryPage * perSpread;
    const slice = words.slice(start, start + perSpread);

    left.replaceChildren(...slice.slice(0, 4).map(makeVocabCard));
    right.replaceChildren(...slice.slice(4, 8).map(makeVocabCard));

    if (label) {
      label.textContent = words.length
        ? `Words ${start + 1}–${start + slice.length} of ${words.length}`
        : "Words 0–0 of 0";
    }
    if (prevBtn) prevBtn.disabled = glossaryPage <= 0;
    if (nextBtn) nextBtn.disabled = glossaryPage >= totalPages - 1;
  }

  async function ensureGlossaryLoaded(lang, { forceRefresh = false } = {}) {
    if (!sourceDoc || glossaryLoading) return;
    const notice = $("transStatusNotice");
    const badge = $("transLangBadge");
    if (badge) badge.textContent = lang.toUpperCase();

    const key = `${docHash(sourceDoc.text)}|${lang}`;
    if (!forceRefresh) {
      if (glossaryCache.has(key)) {
        if (notice) notice.hidden = true;
        renderGlossaryPage();
        return;
      }
      const stored = readVocabStore()[key];
      if (Array.isArray(stored) && stored.length) {
        glossaryCache.set(key, stored);
        if (notice) notice.hidden = true;
        renderGlossaryPage();
        return;
      }
    }

    glossaryLoading = true;
    if (notice) {
      notice.hidden = false;
      notice.textContent = `Extracting important words from your document and translating into ${lang}…`;
    }
    if ($("transBodyLeft")) $("transBodyLeft").replaceChildren();
    if ($("transBodyRight")) $("transBodyRight").replaceChildren();

    try {
      const res = await fetch("/api/glossary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paragraph: sourceDoc.text,
          language: lang,
          refresh: forceRefresh,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not build Translation word list.");
      const words = Array.isArray(data.words) ? data.words : [];
      glossaryCache.set(key, words);
      if (words.length) saveVocabStore(key, words);
      renderLearningDashboard();
      glossaryPage = 0;
      if (notice) {
        notice.textContent = data.notice || "";
        notice.hidden = !data.notice;
      }
      if (activeLanguage === lang) renderGlossaryPage();
    } catch (e) {
      if (notice) {
        notice.hidden = false;
        notice.textContent = e.message || "Could not load vocabulary translations.";
      }
    } finally {
      glossaryLoading = false;
    }
  }

  if ($("transPrevBtn")) $("transPrevBtn").addEventListener("click", () => { glossaryPage--; renderGlossaryPage(); });
  if ($("transNextBtn")) $("transNextBtn").addEventListener("click", () => { glossaryPage++; renderGlossaryPage(); });
  if ($("transSearchInput")) $("transSearchInput").addEventListener("input", () => { glossaryPage = 0; renderGlossaryPage(); });
  if ($("transRefreshBtn")) $("transRefreshBtn").addEventListener("click", () => ensureGlossaryLoaded(activeLanguage, { forceRefresh: true }));
  if ($("transDownloadBtn")) {
    $("transDownloadBtn").addEventListener("click", () => {
      if (!sourceDoc) return;
      const key = `${docHash(sourceDoc.text)}|${activeLanguage}`;
      const words = glossaryCache.get(key) || [];
      if (!words.length) { showToast("No vocabulary words loaded yet."); return; }
      const lines = [
        `TEXTBOOK HELPER AI — TRANSLATION WORD BANK (${activeLanguage.toUpperCase()})`,
        `Chapter: ${sourceDoc.chapterDetected || sourceDoc.baseTopic || "Study Chapter"}`,
        "",
        ...words.map((w, i) => [
          `${i + 1}. ${w.word} (${w.part_of_speech}) — ${w.translation}`,
          `   Meaning: ${w.meaning}`,
          w.context ? `   Context: "${w.context}"` : "",
          "",
        ].filter(Boolean).join("\n")),
      ];
      const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `translation-words-${activeLanguage.toLowerCase()}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Saved ${a.download}`);
    });
  }

  // ---------- 7. Genuine AI Generation & Multilingual Editions ----------
  async function requestEdition(text, language, quizCount = selectedQuizCount) {
    const res = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paragraph: text, subject: "Auto", language, quiz_count: quizCount }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not generate this edition.");
    return data;
  }

  async function handleTransform() {
    if (isGenerating) return;
    showError("");
    const text = paragraph.value.trim();
    const language = $("language").value;

    if (countWords() < MIN_WORDS) {
      showError(`Please add a longer passage (at least ${MIN_WORDS} words) or load a sample chapter.`);
      pageTurn.goTo(0);
      paragraph.focus();
      return;
    }

    // Reset cache if source document changed
    if (!sourceDoc || sourceDoc.text !== text) {
      sourceDoc = { text, filename: lastUploadedFilename, baseTopic: "", subjectDetected: "General Studies", chapterDetected: "", subtopics: [], images: null };
      editionsCache.clear();
      pageTurn.resetProgress(false);
      if (askBookAnswer) { askBookAnswer.hidden = true; askBookAnswer.replaceChildren(); }
      if (askBookInput) askBookInput.value = "";
      renderInlineVisuals([], language);
    }

    activeLanguage = language;
    isGenerating = true;
    goBtn.disabled = true;
    goLabel.textContent = "Transforming…";
    rapPlayer.stop();
    $("deskFlowStatus").textContent = "AI processing your manuscript…";
    zoomJumpTo($("bookWorkspace"));

    // Start real-API-gated open-book riffle animation
    processingScene.start(language);

    try {
      const data = await requestEdition(text, language, selectedQuizCount);
      editionsCache.set(language, data);
      if (data.detected_language) showDetection(data.detected_language, data.quiz_meta ? { max_questions: data.quiz_meta.max_supported, words: countWords() } : null);
      if (language === "English" && data.topic) sourceDoc.baseTopic = data.topic;
      else if (!sourceDoc.baseTopic && data.topic) sourceDoc.baseTopic = data.topic;
      if (data.subject_detected) sourceDoc.subjectDetected = data.subject_detected;
      if (data.chapter_detected) sourceDoc.chapterDetected = data.chapter_detected;
      if (Array.isArray(data.subtopics)) sourceDoc.subtopics = data.subtopics;
      processingScene.stop();

      outputPage.renderAll({
        data,
        sourceText: text,
        baseTopic: sourceDoc.baseTopic,
        topic: data.topic,
        filename: sourceDoc.filename,
        language,
      });
      pageTurn.unlockAll();
      pageTurn.setChapterComplete(0, true);
      languageBookmarks.sync(activeLanguage, new Set(editionsCache.keys()));
      pageTurn.goTo(1);
      syncShelfActive(LANG_TO_BOOK[activeLanguage] || "study");
      rapPlayer.updateUI();
      saveDocHistory(sourceDoc.chapterDetected || sourceDoc.baseTopic || sourceDoc.filename || "Study Chapter", text);
      recordChapterExplored(language);
      loadInlineVisuals(sourceDoc);
      // Pre-warm Translation word bank in the background for the selected language
      ensureGlossaryLoaded(activeLanguage);
      $("learningResources").hidden = false;
      loadAnimatedExplanation();
      loadRecommendedVideos();
      // Mirror the generated quiz onto the plain full-width sheet below (completely separate from the 3D Quiz Book!)
      renderPlainQuiz(data.quiz || [], data.quiz_meta || null);
      $("deskFlowStatus").textContent =
        data.source === "gemini" ? `${language} Edition Ready` : `${language} Demo Ready (Offline)`;
      if (data.quiz_meta && data.quiz_meta.capped) {
        showToast(`Quiz capped at ${data.quiz_meta.actual}Q (max supported by passage)`);
      } else {
        showToast(data.source === "gemini" ? `${language} book edition ready!` : "Opened in offline demo mode");
      }
    } catch (e) {
      processingScene.stop();
      pageTurn.goTo(0, { silent: true });
      showError(e.message || "Could not reach the server. Please try again.");
      $("deskFlowStatus").textContent = "Ready to retry";
    } finally {
      isGenerating = false;
      goBtn.disabled = false;
      goLabel.textContent = "Transform Book";
    }
  }

  // ---------- 7b. Quiz-Only Regeneration (5 / 10 / 15 / 20) ----------
  const regenQuizBtn = $("regenQuizBtn");
  if (regenQuizBtn) {
    regenQuizBtn.addEventListener("click", async () => {
      if (!sourceDoc || isGenerating) return;
      regenQuizBtn.disabled = true;
      const oldTxt = regenQuizBtn.textContent;
      regenQuizBtn.textContent = "Refreshing…";
      try {
        const res = await fetch("/api/quiz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paragraph: sourceDoc.text,
            language: activeLanguage,
            quiz_count: selectedQuizCount,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not refresh quiz.");
        const ed = editionsCache.get(activeLanguage);
        if (ed) {
          ed.quiz = data.quiz;
          ed.quiz_meta = data.quiz_meta;
        }
        pageTurn.setChapterComplete(3, false, { perfect: false });
        outputPage.renderQuiz(data.quiz, data.quiz_meta);
        showToast(
          data.quiz_meta && data.quiz_meta.capped
            ? `Max supported: ${data.quiz_meta.actual} questions`
            : `Updated quiz to ${data.quiz.length} questions`
        );
      } catch (e) {
        showToast(e.message || "Quiz refresh failed");
      } finally {
        regenQuizBtn.disabled = false;
        regenQuizBtn.textContent = oldTxt;
      }
    });
  }

  // ---------- 7b2. Direct-Play Animated Concept & Process Graph (/api/animate) ----------
  async function loadAnimatedExplanation() {
    if (!sourceDoc || !animPlayer) return;
    const notice = $("animStatusNotice");
    if (notice) {
      notice.hidden = false;
      notice.textContent = "Generating animated concept graph & visual walkthrough…";
    }
    try {
      const res = await fetch("/api/animate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paragraph: sourceDoc.text,
          subject: sourceDoc.subjectDetected || "General Studies",
          topic: sourceDoc.chapterDetected || sourceDoc.baseTopic || "",
          subtopics: sourceDoc.subtopics || [],
          language: activeLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not generate animated explanation.");
      animPlayer.load(data);
      if (notice) notice.hidden = true;
    } catch (e) {
      if (notice) {
        notice.hidden = false;
        notice.textContent = e.message || "Could not load animated walkthrough.";
      }
    }
  }

  const regenAnimBtn = $("regenAnimBtn");
  if (regenAnimBtn) regenAnimBtn.addEventListener("click", loadAnimatedExplanation);

  // ---------- 7c. Learn Through Videos ----------
  async function loadRecommendedVideos() {
    if (!sourceDoc) return;
    const grid = $("videoGrid");
    const chips = $("videosMetaChips");
    const notice = $("videosNotice");
    grid.replaceChildren();
    chips.replaceChildren();
    notice.hidden = false;
    notice.textContent = "Searching trusted educational sources for your chapter…";

    try {
      const res = await fetch("/api/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paragraph: sourceDoc.text,
          language: activeLanguage,
          subject: sourceDoc.subjectDetected || "General Studies",
          topic: sourceDoc.chapterDetected || sourceDoc.baseTopic || "",
          subtopics: sourceDoc.subtopics || [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not load video recommendations.");

      notice.textContent = data.notice || "";
      const metaItems = [
        `Subject: ${data.subject}`,
        `Topic: ${data.topic}`,
        ...(data.subtopics || []).slice(0, 3).map((s) => `Subtopic: ${s}`),
      ];
      chips.replaceChildren(...metaItems.map((m) => {
        const s = document.createElement("span");
        s.className = "res-chip";
        s.textContent = m;
        return s;
      }));

      const allCards = [...(data.verified_videos || []), ...(data.platform_links || [])];
      grid.replaceChildren(...allCards.map((v) => {
        const a = document.createElement("a");
        a.className = "video-card";
        a.href = v.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";

        if (v.thumbnail) {
          const img = document.createElement("img");
          img.className = "vc-thumb";
          img.src = v.thumbnail;
          img.alt = v.title;
          img.loading = "lazy";
          a.appendChild(img);
        }

        const top = document.createElement("div");
        top.className = "vc-top";
        const badge = document.createElement("span");
        badge.className = `vc-badge ${v.verified ? "verified" : "search"}`;
        badge.textContent = v.verified ? "VERIFIED VIDEO" : "TRUSTED PLATFORM SEARCH";
        const plat = document.createElement("span");
        plat.className = "vc-platform";
        plat.textContent = v.platform || v.channel || "";
        top.append(badge, plat);

        const title = document.createElement("h3");
        title.className = "vc-title";
        title.textContent = v.title;

        const meta = document.createElement("p");
        meta.className = "vc-meta";
        const metaParts = [v.channel, v.duration, v.language, v.difficulty].filter(Boolean);
        meta.textContent = metaParts.join(" · ");

        const why = document.createElement("p");
        why.className = "vc-why";
        why.textContent = v.relevance || "";

        const cta = document.createElement("span");
        cta.className = "vc-cta";
        cta.textContent = v.verified ? "Watch on Platform ↗" : "Open Search on Platform ↗";

        a.append(top, title, meta, why, cta);
        return a;
      }));
    } catch (e) {
      notice.textContent = e.message || "Could not load video links.";
    }
  }

  const loadVideosBtn = $("loadVideosBtn");
  if (loadVideosBtn) loadVideosBtn.addEventListener("click", loadRecommendedVideos);

  // ---------- 7d. Previous Year Questions (Verified vs AI Practice) ----------
  document.querySelectorAll("[data-pyq-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-pyq-tab]").forEach((b) => b.classList.toggle("active", b === btn));
      const mode = btn.dataset.pyqTab;
      $("pyqMcqList").hidden = mode !== "mcq";
      $("pyqDescList").hidden = mode !== "desc";
    });
  });

  const loadPyqBtn = $("loadPyqBtn");
  if (loadPyqBtn) {
    loadPyqBtn.addEventListener("click", async () => {
      if (!sourceDoc) return;
      const err = $("pyqError");
      err.hidden = true;
      loadPyqBtn.disabled = true;
      loadPyqBtn.textContent = "Searching…";

      try {
        const res = await fetch("/api/pyq", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paragraph: sourceDoc.text,
            exam: $("pyqExam").value,
            level: $("pyqLevel").value,
            period: $("pyqPeriod").value,
            include_answers: $("pyqIncludeAnswers").checked,
            subject: sourceDoc.subjectDetected || "General Studies",
            topic: sourceDoc.chapterDetected || sourceDoc.baseTopic || "",
            subtopics: sourceDoc.subtopics || [],
            language: activeLanguage,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not fetch PYQ section.");

        $("pyqResults").hidden = false;
        $("pyqVerifiedTitle").textContent = `${data.internet_source || data.exam_label} · Real Similar Questions & ${data.exam} Archives`;
        $("pyqVerifiedNotice").textContent = data.verified_notice;
        $("pyqAiDisclaimer").textContent = data.ai_practice_disclaimer;

        // Render REAL similar questions fetched live from the internet right inside our website!
        const inetItems = Array.isArray(data.internet_questions) ? data.internet_questions : [];
        const inetHead = $("pyqInternetHeading");
        const inetGrid = $("pyqInternetList");
        if (inetHead) inetHead.hidden = !inetItems.length;
        if (inetGrid) {
          inetGrid.replaceChildren(...inetItems.map((iq) => {
            const a = document.createElement("a");
            a.className = "inet-q-card";
            a.href = isSafeHttpUrl(iq.url) ? iq.url : "#";
            a.target = "_blank";
            a.rel = "noopener noreferrer";

            const top = document.createElement("div");
            top.className = "iq-top";
            const site = document.createElement("span");
            site.className = "iq-site";
            site.textContent = iq.source_site || "Verified Web Q&A";
            const badge = document.createElement("span");
            badge.className = "iq-badge";
            badge.textContent = iq.is_answered ? `ANSWERED · ${iq.answer_count || 1}` : `${iq.answer_count || 0} ANSWERS`;
            top.append(site, badge);

            const qTitle = document.createElement("h4");
            qTitle.className = "iq-title";
            qTitle.textContent = iq.question;

            const meta = document.createElement("div");
            meta.className = "iq-meta";
            const votes = document.createElement("span");
            votes.textContent = `▲ ${iq.score || 0}`;
            meta.appendChild(votes);
            (iq.tags || []).slice(0, 3).forEach((tg) => {
              const tagEl = document.createElement("span");
              tagEl.className = "iq-tag";
              tagEl.textContent = tg;
              meta.appendChild(tagEl);
            });
            const cta = document.createElement("span");
            cta.className = "iq-cta";
            cta.textContent = "Read Answer ↗";
            meta.appendChild(cta);

            a.append(top, qTitle, meta);
            return a;
          }));
        }

        // Official archive links
        $("pyqArchiveGrid").replaceChildren(...(data.official_archives || []).map((ar) => {
          const a = document.createElement("a");
          a.className = "archive-card";
          a.href = ar.url;
          a.target = "_blank";
          a.rel = "noopener noreferrer";
          const st = document.createElement("strong");
          st.textContent = `${ar.title} ↗`;
          const sp = document.createElement("span");
          sp.textContent = ar.publisher;
          a.append(st, sp);
          return a;
        }));

        // Content-matched online PYQ search links based on uploaded file topic & subtopics
        const onlineSearches = data.online_searches || [];
        const onlineHeading = $("pyqOnlineHeading");
        const onlineGrid = $("pyqOnlineGrid");
        if (onlineHeading) onlineHeading.hidden = !onlineSearches.length;
        if (onlineGrid) {
          onlineGrid.replaceChildren(...onlineSearches.map((item) => {
            const a = document.createElement("a");
            a.className = "archive-card online-pyq-card";
            a.href = item.url;
            a.target = "_blank";
            a.rel = "noopener noreferrer";
            const st = document.createElement("strong");
            st.textContent = `${item.title} ↗`;
            const sp = document.createElement("span");
            sp.textContent = item.publisher;
            const sm = document.createElement("small");
            sm.textContent = item.note || "";
            a.append(st, sp, sm);
            return a;
          }));
        }

        // Strictly separated verified PYQs (empty unless genuinely grounded)
        const vList = $("pyqVerifiedList");
        vList.replaceChildren(...(data.verified_pyqs || []).map((q) => {
          const card = document.createElement("div");
          card.className = "pyq-item";
          const h = document.createElement("h4");
          h.textContent = q.question;
          card.appendChild(h);
          return card;
        }));

        // Category B — Clearly labeled AI-Generated Exam-Style MCQs
        const mcqs = (data.ai_practice && data.ai_practice.mcqs) || [];
        $("pyqMcqList").replaceChildren(...mcqs.map((q, qi) => {
          const card = document.createElement("div");
          card.className = "pyq-item";
          const head = document.createElement("div");
          head.className = "pyq-item-head";
          const tag = document.createElement("span");
          tag.className = "pyq-tag";
          tag.textContent = q.topic_tag || data.topic;
          const badge = document.createElement("span");
          badge.className = "badge-ai-practice";
          badge.textContent = "AI Practice";
          head.append(tag, badge);

          const h = document.createElement("h4");
          h.textContent = `${qi + 1}. ${q.question}`;

          const ansBox = document.createElement("div");
          ansBox.className = "pyq-ans";
          ansBox.hidden = true;

          const optBtns = q.options.map((optText, oi) => {
            const b = document.createElement("button");
            b.type = "button";
            b.className = "pyq-opt";
            b.textContent = `${["A", "B", "C", "D"][oi]}. ${optText}`;
            b.addEventListener("click", () => {
              optBtns.forEach((x) => { x.disabled = true; });
              optBtns[q.answer].classList.add("correct");
              if (oi !== q.answer) b.classList.add("wrong");
              if (q.explanation) {
                ansBox.textContent = q.explanation;
                ansBox.hidden = false;
              }
            });
            return b;
          });

          card.append(head, h, ...optBtns, ansBox);
          return card;
        }));

        // Category B — Descriptive Exam-Style Questions
        const descs = (data.ai_practice && data.ai_practice.descriptive) || [];
        $("pyqDescList").replaceChildren(...descs.map((d, di) => {
          const card = document.createElement("div");
          card.className = "pyq-item";
          const head = document.createElement("div");
          head.className = "pyq-item-head";
          const tag = document.createElement("span");
          tag.className = "pyq-tag";
          tag.textContent = `${d.marks} Marks · ${d.topic_tag || data.topic}`;
          const badge = document.createElement("span");
          badge.className = "badge-ai-practice";
          badge.textContent = "AI Practice";
          head.append(tag, badge);

          const h = document.createElement("h4");
          h.textContent = `${di + 1}. ${d.question}`;
          card.append(head, h);

          if (d.model_answer) {
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "btn-outline btn-sm";
            toggle.textContent = "Show Model Answer";
            const ans = document.createElement("div");
            ans.className = "pyq-ans";
            ans.textContent = d.model_answer;
            ans.hidden = true;
            toggle.addEventListener("click", () => {
              ans.hidden = !ans.hidden;
              toggle.textContent = ans.hidden ? "Show Model Answer" : "Hide Model Answer";
            });
            card.append(toggle, ans);
          }
          return card;
        }));

        showToast(`${data.exam} archives & AI practice ready`);
      } catch (e) {
        err.textContent = e.message || "Could not load exam questions.";
        err.hidden = false;
      } finally {
        loadPyqBtn.disabled = false;
        loadPyqBtn.textContent = "Find Exam Questions";
      }
    });
  }

  async function switchEdition(lang, { animateThree = true } = {}) {
    if (isGenerating) return;
    const prevBookId = activeNineBook;
    const prevLabel = (BOOK_THEMES[prevBookId] || BOOK_THEMES.main).label;
    languageCtrl.set(lang, true);
    activeLanguage = lang;
    const bookId = LANG_TO_BOOK[lang] || "study";
    syncShelfActive(bookId);

    // Before a document has been transformed, still put down current book & pick up the dedicated language book!
    if (!sourceDoc) {
      languageBookmarks.sync(activeLanguage, new Set());
      if (animateThree && threeLib && threeLib.ready) {
        threeLib.switchToBook(bookId, null, 1080);
      }
      showToast(`Picked up ${BOOK_THEMES[bookId].label} for your next transform`);
      return;
    }

    rapPlayer.stop();

    // Physical put-down & pick-up switch when cached!
    if (editionsCache.has(lang)) {
      const data = editionsCache.get(lang);
      const targetSpread = Math.max(1, pageTurn.current === 0 ? 1 : pageTurn.current);
      $("deskFlowStatus").textContent = `Returning ${prevLabel} → Opening ${BOOK_THEMES[bookId].label}…`;
      performBookSwitch(bookId, () => {
        outputPage.renderAll({
          data,
          sourceText: sourceDoc.text,
          baseTopic: sourceDoc.baseTopic,
          topic: data.topic,
          filename: sourceDoc.filename,
          language: lang,
        });
        renderInlineVisuals(sourceDoc.images, lang);
        rapPlayer.updateUI();
        pageTurn.goTo(targetSpread, { silent: true });
        if (targetSpread === 4 || pageTurn.current === 4) ensureGlossaryLoaded(lang);
        renderPlainQuiz(data.quiz || [], data.quiz_meta || null);
      }, { animateThree });
      languageBookmarks.sync(activeLanguage, new Set(editionsCache.keys()));
      recordLanguageExplored(lang);
      $("deskFlowStatus").textContent = `${lang} Edition Ready`;
      showToast(`Switched to ${BOOK_THEMES[bookId].label}`);
      return;
    }

    // Otherwise genuinely generate this language edition from the backend API
    // Play the 3D book-return & pickup arc concurrently so it masks loading!
    isGenerating = true;
    $("deskFlowStatus").textContent = `Putting down ${prevLabel} → Picking up ${BOOK_THEMES[bookId].label}…`;
    processingScene.start(lang, { showPageRiffle: false });
    if (animateThree && threeLib && threeLib.ready) {
      threeLib.switchToBook(bookId, null, 1350);
    }

    try {
      const data = await requestEdition(sourceDoc.text, lang);
      editionsCache.set(lang, data);
      if (lang === "English" && data.topic) sourceDoc.baseTopic = data.topic;
      processingScene.stop();
      outputPage.renderAll({
        data,
        sourceText: sourceDoc.text,
        baseTopic: sourceDoc.baseTopic,
        topic: data.topic,
        filename: sourceDoc.filename,
        language: lang,
      });
      renderInlineVisuals(sourceDoc.images, lang);
      pageTurn.goTo(Math.max(1, pageTurn.current === 0 ? 1 : pageTurn.current), { silent: true });
      ensureGlossaryLoaded(lang);
      loadAnimatedExplanation();
      renderPlainQuiz(data.quiz || [], data.quiz_meta || null);
      rapPlayer.updateUI();
      languageBookmarks.sync(activeLanguage, new Set(editionsCache.keys()));
      recordLanguageExplored(lang);
      $("deskFlowStatus").textContent = `${lang} Edition Ready`;
      showToast(`${lang} edition generated!`);
    } catch (e) {
      processingScene.stop();
      showError(e.message || `Could not generate the ${lang} edition.`);
      showToast(`Failed to generate ${lang} edition`);
    } finally {
      isGenerating = false;
    }
  }

  // ---------- 7e. Plain Full-Width Practice Quiz Sheet (Duplicate of Quiz Book — NO book interface!) ----------
  let plainQuizCount = "auto";
  let plainQuizData = [];
  let plainQuizAnswered = 0;
  let plainQuizCorrect = 0;

  function syncPlainQuizCountUI(count) {
    plainQuizCount = count === "auto" ? "auto" : (Number(count) || 5);
    document.querySelectorAll("#plainQuizCountGroup .qt-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.pqCount === String(plainQuizCount));
    });
  }

  function updatePlainQuizProgress() {
    const total = plainQuizData.length;
    if ($("plainQuizProgress")) {
      $("plainQuizProgress").textContent = `${plainQuizAnswered} / ${total} answered`;
    }
    if ($("plainQuizBar")) {
      $("plainQuizBar").style.width = `${total ? (plainQuizAnswered / total) * 100 : 0}%`;
    }
  }

  function renderPlainQuiz(quiz, meta) {
    const grid = $("plainQuizGrid");
    const scoreEl = $("plainQuizScore");
    const notice = $("plainQuizNotice");
    if (!grid) return;

    plainQuizData = Array.isArray(quiz) ? quiz : [];
    plainQuizAnswered = 0;
    plainQuizCorrect = 0;
    if (scoreEl) { scoreEl.hidden = true; scoreEl.replaceChildren(); }
    if (notice) {
      if (meta && meta.capped && meta.reason) {
        notice.textContent = `${meta.reason} Showing ${plainQuizData.length} questions.`;
        notice.hidden = false;
      } else if (meta && meta.auto && plainQuizData.length) {
        notice.textContent = `${meta.recommended_by === "ai" ? "AI" : "Content analysis"} selected ${plainQuizData.length} questions for this passage.`;
        notice.hidden = false;
      } else if (plainQuizData.length) {
        notice.textContent = `Showing ${plainQuizData.length} questions (${activeLanguage} edition).`;
        notice.hidden = false;
      } else {
        notice.hidden = true;
      }
    }
    if (meta && meta.requested) syncPlainQuizCountUI(meta.auto ? "auto" : (meta.requested || meta.actual || 5));
    updatePlainQuizProgress();

    const keys = ["A", "B", "C", "D"];
    grid.replaceChildren(...plainQuizData.map((q, qi) => {
      const card = document.createElement("div");
      card.className = "pq-card";

      const h = document.createElement("h4");
      h.textContent = `${qi + 1}. ${q.question}`;

      const optsWrap = document.createElement("div");
      optsWrap.className = "pq-opts";

      const why = document.createElement("div");
      why.className = "pq-why";
      why.hidden = true;

      const optBtns = (q.options || []).map((optText, oi) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "pq-opt";
        const k = document.createElement("span");
        k.className = "pq-opt-key";
        k.textContent = keys[oi] || String(oi + 1);
        const txt = document.createElement("span");
        txt.textContent = optText;
        b.append(k, txt);

        b.addEventListener("click", () => {
          optBtns.forEach((x) => { x.disabled = true; });
          const isRight = oi === q.answer;
          optBtns[q.answer].classList.add("correct");
          if (!isRight) b.classList.add("wrong");
          plainQuizAnswered += 1;
          if (isRight) plainQuizCorrect += 1;
          updatePlainQuizProgress();
          if (q.explanation) {
            why.classList.toggle("is-wrong", !isRight);
            why.textContent = `${isRight ? "Correct! " : "Not quite — "}${q.explanation}`;
            why.hidden = false;
          }
          if (plainQuizAnswered === plainQuizData.length && scoreEl) {
            scoreEl.replaceChildren();
            const info = document.createElement("div");
            const st = document.createElement("strong");
            st.textContent = `Score: ${plainQuizCorrect} / ${plainQuizData.length} (${Math.round((plainQuizCorrect / plainQuizData.length) * 100)}%)`;
            const sub = document.createElement("div");
            const sp = document.createElement("span");
            sp.textContent = plainQuizCorrect === plainQuizData.length
              ? "Perfect score! You nailed every question on this sheet."
              : "Review any coral answers above, then retry for 100%.";
            sub.appendChild(sp);
            info.append(st, sub);

            const retryBtn = document.createElement("button");
            retryBtn.type = "button";
            retryBtn.className = "btn-gold btn-sm";
            retryBtn.textContent = "Retry Sheet";
            retryBtn.addEventListener("click", () => renderPlainQuiz(plainQuizData, meta));
            scoreEl.append(info, retryBtn);
            scoreEl.hidden = false;
          }
        });
        return b;
      });

      optsWrap.append(...optBtns);
      card.append(h, optsWrap, why);
      return card;
    }));
  }

  document.querySelectorAll("#plainQuizCountGroup .qt-pill").forEach((btn) => {
    btn.addEventListener("click", async () => {
      syncPlainQuizCountUI(btn.dataset.pqCount);
      if (!sourceDoc || isGenerating) return;
      const rBtn = $("plainQuizRefreshBtn");
      if (rBtn) rBtn.click();
    });
  });

  const plainQuizRefreshBtn = $("plainQuizRefreshBtn");
  if (plainQuizRefreshBtn) {
    plainQuizRefreshBtn.addEventListener("click", async () => {
      if (!sourceDoc || isGenerating) return;
      plainQuizRefreshBtn.disabled = true;
      const oldTxt = plainQuizRefreshBtn.textContent;
      plainQuizRefreshBtn.textContent = "Loading…";
      try {
        const res = await fetch("/api/quiz", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paragraph: sourceDoc.text,
            language: activeLanguage,
            quiz_count: plainQuizCount,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load plain quiz.");
        renderPlainQuiz(data.quiz || [], data.quiz_meta || null);
        showToast(
          data.quiz_meta && data.quiz_meta.capped
            ? `Max supported: ${data.quiz_meta.actual} questions`
            : `Updated practice sheet to ${(data.quiz || []).length} questions`
        );
      } catch (e) {
        showToast(e.message || "Could not refresh practice sheet");
      } finally {
        plainQuizRefreshBtn.disabled = false;
        plainQuizRefreshBtn.textContent = oldTxt;
      }
    });
  }

  // Reusable printable Quiz Sheet downloader (.txt — Questions + separate Answer Key!)
  function downloadQuizSheet(quiz, labelSuffix = "quiz") {
    if (!Array.isArray(quiz) || !quiz.length) {
      showToast("Generate or transform a chapter first to download questions.");
      return;
    }
    const letters = ["A", "B", "C", "D"];
    const title = (sourceDoc && (sourceDoc.chapterDetected || sourceDoc.baseTopic)) || "Study Chapter";
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "chapter";
    const lines = [
      `TEXTBOOK HELPER — ${title.toUpperCase()}`,
      `Edition: ${activeLanguage}  |  Questions: ${quiz.length}  |  Date: ${new Date().toISOString().slice(0, 10)}`,
      "=".repeat(64),
      "",
      "PART 1 — QUESTIONS",
      "",
      ...quiz.flatMap((q, i) => [
        `${i + 1}. ${q.question}`,
        ...(q.options || []).map((o, j) => `   ${letters[j] || j + 1}) ${o}`),
        "",
      ]),
      "=".repeat(64),
      "PART 2 — ANSWER KEY & EXPLANATIONS",
      "",
      ...quiz.map((q, i) => {
        const ansLetter = letters[q.answer] || String(q.answer + 1);
        const ansText = (q.options && q.options[q.answer]) ? ` (${q.options[q.answer]})` : "";
        return `${i + 1}. ${ansLetter}${ansText}${q.explanation ? ` — ${q.explanation}` : ""}`;
      }),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-${labelSuffix}-${activeLanguage.toLowerCase()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded ${a.download}`);
  }

  const downloadQuizBtn = $("downloadQuizBtn");
  if (downloadQuizBtn) {
    downloadQuizBtn.addEventListener("click", () => {
      const ed = editionsCache.get(activeLanguage);
      downloadQuizSheet(ed ? ed.quiz : [], "quiz-book");
    });
  }

  const plainQuizDownloadBtn = $("plainQuizDownloadBtn");
  if (plainQuizDownloadBtn) {
    plainQuizDownloadBtn.addEventListener("click", () => {
      downloadQuizSheet(plainQuizData, "practice-questions");
    });
  }

  goBtn.addEventListener("click", handleTransform);

  // Shortcuts: Ctrl/Cmd+Enter transforms; Space toggles rap when on Rap spread
  paragraph.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleTransform();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || pageTurn.current !== 2 || !editionsCache.has(activeLanguage)) return;
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    if (["TEXTAREA", "INPUT", "BUTTON", "SELECT"].includes(tag)) return;
    e.preventDefault();
    rapPlayer.toggle();
  });

  // ---------- 8. Copy & Download Buttons ----------
  const downloadBtn = $("downloadBtn");
  if (downloadBtn) {
    downloadBtn.addEventListener("click", () => {
      const ed = editionsCache.get(activeLanguage);
      if (!ed || !sourceDoc) return;
      const title = ed.topic || "Study Chapter";
      const lines = [
        `TEXTBOOK HELPER AI — ${title.toUpperCase()}`,
        `Edition: ${activeLanguage}`,
        `Source: ${ed.source === "gemini" ? "Gemini AI" : "Offline demo mode"}`,
        "",
        "=== SUMMARY & KEY NOTES ===",
        ...ed.notes.map((n, i) => `${i + 1}. ${n}`),
        "",
        "=== 4-LINE MEMORY RAP ===",
        ...ed.rap,
        "",
        "=== MEMORY QUIZ ===",
        ...ed.quiz.flatMap((q, i) => [
          `Q${i + 1}. ${q.question}`,
          ...q.options.map((o, j) => `   ${["A", "B", "C", "D"][j]}. ${o}`),
          `   Answer: ${["A", "B", "C", "D"][q.answer]} — ${q.explanation}`,
          "",
        ]),
        `=== ${activeLanguage.toUpperCase()} PASSAGE ===`,
        (ed.translated_text && ed.translated_text.trim()) ? ed.translated_text.trim() : sourceDoc.text,
      ];
      if (ed.translated_text && ed.translated_text.trim() && ed.translated_text.trim() !== sourceDoc.text.trim()) {
        lines.push("", "=== ORIGINAL PASSAGE ===", sourceDoc.text);
      }
      const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "study-notes";
      a.href = url;
      a.download = `${slug}-${activeLanguage.toLowerCase()}.txt`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast(`Downloaded ${a.download}`);
    });
  }

  document.querySelectorAll(".page-copy[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const ed = editionsCache.get(activeLanguage);
      if (!ed) return;
      const isRap = btn.dataset.copy === "rap";
      const text = isRap ? ed.rap.join("\n") : ed.notes.map((n) => `• ${n}`).join("\n");
      try {
        await navigator.clipboard.writeText(text);
      } catch (_) {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      const lbl = btn.querySelector("span");
      const old = lbl ? lbl.textContent : "";
      if (lbl) lbl.textContent = "Copied!";
      btn.classList.add("done");
      showToast(isRap ? "Rap lyrics copied!" : "Summary notes copied!");
      setTimeout(() => {
        if (lbl) lbl.textContent = old;
        btn.classList.remove("done");
      }, 1450);
    });
  });

  // Initial bookmark & 9-book shelf state sync
  languageBookmarks.sync(activeLanguage, new Set());
  syncShelfActive("main");
})();
