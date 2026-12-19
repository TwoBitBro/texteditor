// Textbook Helper AI — Main App Orchestrator
// Coordinates the 3D Digital Library, Dual Book Showcase, Open Interactive Book,
// Real Document Extraction (/api/extract), Multilingual Gemini Generation (/api/generate),
// AI Rap Beat Studio, and Memory Quiz Folio.

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const MIN_WORDS = 25;
  const MAX_CHARS = 8000;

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
  let selectedQuizCount = 5;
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
    showToast(next === "dark" ? "Evening library mode" : "Daylight reading room mode");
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
    onQuizComplete: (done, perfect) => pageTurn.setChapterComplete(3, done, { perfect }),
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

  // Hero 3D Hardcover interaction
  function openWorkspace(focusSpread = 0, { withDrop = false, afterOpen = null } = {}) {
    const reveal = () => {
      hardcoverBook.open();
      pageTurn.goTo(Math.min(focusSpread, pageTurn.maxUnlocked), { silent: true });
      $("bookWorkspace").scrollIntoView({ behavior: "smooth", block: "start" });
      if (typeof afterOpen === "function") setTimeout(afterOpen, 320);
    };
    if (withDrop) playBookDropSequence(reveal);
    else reveal();
  }

  new C.BookScene({
    sceneEl: $("heroBookScene"),
    bookEl: $("heroBook"),
    shadowEl: $("heroBookShadow"),
    onOpen: () => openWorkspace(0, { withDrop: true }),
  });

  // Hero primary action buttons
  $("btnOpenBook").addEventListener("click", () => {
    openWorkspace(0, { withDrop: true, afterOpen: () => $("paragraph").focus() });
  });

  $("btnUploadDoc").addEventListener("click", () => {
    openWorkspace(0, { withDrop: true, afterOpen: () => inputUploader.openPicker() });
  });

  $("btnStartLearning").addEventListener("click", () => {
    if (!paragraph.value.trim()) loadSample("history");
    openWorkspace(0, { withDrop: true, afterOpen: () => handleTransform() });
  });

  $("navOpenBook").addEventListener("click", () => {
    hardcoverBook.open();
  });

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
    selectedQuizCount = Number(count) || 5;
    document.querySelectorAll("#quizCountGroup .ink-pill").forEach((b) => {
      const active = Number(b.dataset.qcount) === selectedQuizCount;
      b.classList.toggle("active", active);
      b.setAttribute("aria-checked", String(active));
    });
    document.querySelectorAll("#quizSpreadCountGroup .qt-pill").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.qcount) === selectedQuizCount);
    });
  }

  document.querySelectorAll("#quizCountGroup .ink-pill, #quizSpreadCountGroup .qt-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      syncQuizCountUI(Number(btn.dataset.qcount));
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

  function loadSample(key) {
    const s = SAMPLES[key];
    if (!s) return;
    const [label, text] = s;
    paragraph.value = text;
    lastUploadedFilename = "";
    updateStats();
    scheduleDetect();
    showError("");
    const wrap = $("editorWrap");
    wrap.classList.remove("flash");
    void wrap.offsetWidth;
    wrap.classList.add("flash");
    showToast(`Loaded ${label} sample`);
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
    },
  });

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
      sourceDoc = { text, filename: lastUploadedFilename, baseTopic: "", subjectDetected: "General Studies", chapterDetected: "", subtopics: [] };
      editionsCache.clear();
      pageTurn.resetProgress(false);
    }

    activeLanguage = language;
    isGenerating = true;
    goBtn.disabled = true;
    goLabel.textContent = "Transforming…";
    rapPlayer.stop();
    $("deskFlowStatus").textContent = "AI processing your manuscript…";
    $("bookWorkspace").scrollIntoView({ behavior: "smooth", block: "start" });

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
      rapPlayer.updateUI();
      $("learningResources").hidden = false;
      loadRecommendedVideos();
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
        $("pyqVerifiedTitle").textContent = `${data.exam_label} · Official Question Archives (${data.period})`;
        $("pyqVerifiedNotice").textContent = data.verified_notice;
        $("pyqAiDisclaimer").textContent = data.ai_practice_disclaimer;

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

  async function switchEdition(lang) {
    if (isGenerating) return;
    languageCtrl.set(lang, true);
    activeLanguage = lang;

    // Before a document has been transformed, just change the selected input edition language
    if (!sourceDoc) {
      languageBookmarks.sync(activeLanguage, new Set());
      showToast(`Selected ${lang} for your next transform`);
      return;
    }

    rapPlayer.stop();

    // Instant physical page-turn if this language edition is already cached
    if (editionsCache.has(lang)) {
      const data = editionsCache.get(lang);
      const targetSpread = Math.max(1, pageTurn.current);
      const curSpreadEl = $("hardcoverBook").querySelector(`.book-spread[data-spread="${pageTurn.current}"]`);
      const nextSpreadEl = $("hardcoverBook").querySelector(`.book-spread[data-spread="${targetSpread}"]`);
      pageTurn.playLeafAnimation("next", curSpreadEl, nextSpreadEl);
      setTimeout(() => {
        outputPage.renderAll({
          data,
          sourceText: sourceDoc.text,
          baseTopic: sourceDoc.baseTopic,
          topic: data.topic,
          filename: sourceDoc.filename,
          language: lang,
        });
        rapPlayer.updateUI();
        if (pageTurn.current === 0) pageTurn.goTo(targetSpread, { silent: true });
      }, 280);
      setTimeout(() => {
        const fs = $("leafFrontSlot"), bs = $("leafBackSlot"), hp = $("spreadHoldPage");
        if (fs) fs.replaceChildren();
        if (bs) bs.replaceChildren();
        if (hp) { hp.classList.remove("is-active", "is-right"); hp.replaceChildren(); }
      }, 880);
      languageBookmarks.sync(activeLanguage, new Set(editionsCache.keys()));
      $("deskFlowStatus").textContent = `${lang} Edition Ready`;
      showToast(`Turned to ${lang} edition`);
      return;
    }

    // Otherwise genuinely generate this language edition from the backend API
    isGenerating = true;
    $("deskFlowStatus").textContent = `Translating ${lang} edition…`;
    processingScene.start(lang);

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
      pageTurn.goTo(Math.max(1, pageTurn.current === 0 ? 1 : pageTurn.current), { silent: true });
      rapPlayer.updateUI();
      languageBookmarks.sync(activeLanguage, new Set(editionsCache.keys()));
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

  // Initial bookmark state sync
  languageBookmarks.sync(activeLanguage, new Set());
})();
