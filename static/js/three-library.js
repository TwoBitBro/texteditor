// Three.js Nine-Book Physical Library Engine
// Powers: BookScene, BookPile, BookPhysics, BookSelector, BookTransition
// Uses real 3D geometry, procedural canvas leather/linen covers, gravity drop physics,
// impact settling, curved book-switching arcs, raycast picking & WebGL fallback.

window.ThreeLibrary = (() => {
  "use strict";

  const BOOKS_META = [
    { id: "main",     num: "I",    title: "Main Book",     sub: "Original Document",   color: "#5d242a", accent: "#f0cb75", thick: 0.42, w: 2.0, h: 2.65 },
    { id: "english",  num: "II",   title: "English Book",  sub: "Clear Edition",       color: "#1f325e", accent: "#e8c474", thick: 0.34, w: 1.92, h: 2.55 },
    { id: "hindi",    num: "III",  title: "Hindi Book",    sub: "हिन्दी संस्करण",      color: "#8f3f27", accent: "#f6d88b", thick: 0.35, w: 1.94, h: 2.56 },
    { id: "bangla",   num: "IV",   title: "Bangla Book",   sub: "বাংলা সংস্করণ",       color: "#1b4d3e", accent: "#ecd084", thick: 0.36, w: 1.95, h: 2.58 },
    { id: "hinglish", num: "V",    title: "Hinglish Book", sub: "Student Mix",         color: "#4c2a54", accent: "#f0ca7d", thick: 0.31, w: 1.9, h: 2.5 },
    { id: "benglish", num: "VI",   title: "Benglish Book", sub: "Roman Bangla",        color: "#1c4d5c", accent: "#ecd18c", thick: 0.32, w: 1.9, h: 2.52 },
    { id: "study",    num: "VII",  title: "Study Book",    sub: "Notes & Concepts",    color: "#7a531a", accent: "#fae29e", thick: 0.38, w: 1.96, h: 2.6 },
    { id: "quiz",     num: "VIII", title: "Quiz Book",     sub: "5–20Q Practice",      color: "#6b2241", accent: "#f5d388", thick: 0.34, w: 1.93, h: 2.54 },
    { id: "rap",      num: "IX",   title: "AI Rap Book",   sub: "Lyrics & Beat Deck",  color: "#291b47", accent: "#ffcf7d", thick: 0.30, w: 1.88, h: 2.48 },
    { id: "words",    num: "X",    title: "Word Bank",     sub: "Translation Glossary",color: "#5c4a26", accent: "#f0d48f", thick: 0.33, w: 1.91, h: 2.53 },
  ];

  // Hand-tuned messy, overlapping natural book pile layout (10 distinct physical books)
  const PILE_SLOTS = [
    { x: -1.82, z:  0.70, rotY:  0.22 }, // main (base left)
    { x:  1.72, z:  0.60, rotY: -0.28 }, // english (base right)
    { x:  0.02, z: -0.82, rotY:  0.08 }, // hindi (base back center)
    { x: -0.86, z: -0.18, rotY: -0.19 }, // bangla (mid left)
    { x:  1.00, z: -0.05, rotY:  0.34 }, // hinglish (mid right)
    { x: -1.58, z: -0.60, rotY: -0.12 }, // benglish (mid back left)
    { x:  0.18, z:  0.54, rotY: -0.07 }, // study (upper center front)
    { x: -0.56, z:  0.18, rotY:  0.16 }, // quiz (upper left leaning)
    { x:  0.42, z: -0.16, rotY: -0.14 }, // rap (upper right)
    { x: -0.08, z:  0.05, rotY:  0.10 }, // words (crown Word Bank)
  ];

  const prefersReduced = () =>
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function makeCoverTexture(meta) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 680;
    const ctx = c.getContext("2d");

    // Rich cloth/leather base gradient
    const g = ctx.createLinearGradient(0, 0, 512, 680);
    g.addColorStop(0, meta.color);
    g.addColorStop(1, "#0d0c16");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 680);

    // Subtle woven linen/leather grain
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    for (let i = 0; i < 680; i += 4) ctx.fillRect(0, i, 512, 1);
    for (let i = 0; i < 512; i += 4) ctx.fillRect(i, 0, 1, 680);

    // Spine crease shadow
    const sg = ctx.createLinearGradient(0, 0, 52, 0);
    sg.addColorStop(0, "rgba(0,0,0,0.48)");
    sg.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, 52, 680);

    // Double gold foil border
    ctx.strokeStyle = meta.accent;
    ctx.lineWidth = 4;
    ctx.strokeRect(38, 38, 436, 604);
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.65;
    ctx.strokeRect(52, 52, 408, 576);
    ctx.globalAlpha = 1;

    // Corner flourishes
    ctx.fillStyle = meta.accent;
    [[52, 52], [446, 52], [52, 614], [446, 614]].forEach(([x, y]) => {
      ctx.fillRect(x, y, 14, 14);
    });

    // Roman numeral edition stamp
    ctx.textAlign = "center";
    ctx.font = "600 22px Georgia, serif";
    ctx.fillStyle = meta.accent;
    ctx.fillText(`VOLUME ${meta.num}`, 256, 152);

    // Emblem circle
    ctx.beginPath();
    ctx.arc(256, 240, 42, 0, Math.PI * 2);
    ctx.strokeStyle = meta.accent;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = "bold 36px Georgia, serif";
    ctx.fillText("✦", 256, 253);

    // Title
    ctx.fillStyle = "#fff4dc";
    ctx.font = "700 54px Georgia, serif";
    const words = meta.title.split(" ");
    if (words.length >= 2) {
      ctx.fillText(words.slice(0, -1).join(" "), 256, 368);
      ctx.fillText(words[words.length - 1], 256, 432);
    } else {
      ctx.fillText(meta.title, 256, 400);
    }

    // Divider
    ctx.fillStyle = meta.accent;
    ctx.fillRect(190, 470, 132, 3);

    // Subtitle
    ctx.fillStyle = "rgba(255,244,218,0.84)";
    ctx.font = "500 26px sans-serif";
    ctx.fillText(meta.sub, 256, 522);

    ctx.font = "600 16px monospace";
    ctx.fillStyle = "rgba(255,244,218,0.55)";
    ctx.fillText("TEXTBOOK HELPER AI", 256, 594);

    const tex = new THREE.CanvasTexture(c);
    if ("colorSpace" in tex) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  function makeSpineTexture(meta) {
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 680;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 160, 0);
    g.addColorStop(0, "#0b0912");
    g.addColorStop(0.5, meta.color);
    g.addColorStop(1, "#0b0912");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 160, 680);

    // Raised gold ribs
    ctx.fillStyle = meta.accent;
    [95, 110, 568, 583].forEach((y) => ctx.fillRect(16, y, 128, 5));

    ctx.save();
    ctx.translate(80, 340);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff1cf";
    ctx.font = "700 32px Georgia, serif";
    ctx.fillText(meta.title.toUpperCase(), 0, 12);
    ctx.restore();

    ctx.textAlign = "center";
    ctx.fillStyle = meta.accent;
    ctx.font = "700 26px Georgia, serif";
    ctx.fillText(meta.num, 80, 642);

    const tex = new THREE.CanvasTexture(c);
    if ("colorSpace" in tex) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function makePaperEdgeTexture() {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#e6cfa0";
    ctx.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? "#c8ab72" : "#efe0b8";
      ctx.fillRect(0, y, 128, 1.5);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  // Authentic aged printed book page texture so flipping leaves NEVER look blank!
  function makePrintedPageTexture(meta, pageNum) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 680;
    const ctx = c.getContext("2d");

    // Aged yellowish parchment with gentle gutter shading
    const bg = ctx.createLinearGradient(0, 0, 512, 0);
    bg.addColorStop(0, "#d4b77d");
    bg.addColorStop(0.11, "#f2e3bc");
    bg.addColorStop(0.88, "#ebd6a3");
    bg.addColorStop(1, "#d8bd86");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 680);

    // Subtle vintage frame & margin rule
    ctx.strokeStyle = "rgba(110, 78, 32, 0.2)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(28, 30, 456, 620);

    // Running header
    ctx.fillStyle = "#6c5230";
    ctx.font = "600 15px monospace";
    ctx.textAlign = "left";
    ctx.fillText(`VOLUME ${meta.num} · ${meta.title.toUpperCase()}`, 52, 68);
    ctx.textAlign = "right";
    ctx.fillText(`p. ${pageNum}`, 460, 68);

    ctx.fillStyle = "rgba(110, 78, 32, 0.35)";
    ctx.fillRect(52, 82, 408, 1.5);

    // Serif chapter title
    ctx.textAlign = "left";
    ctx.fillStyle = "#2b1d10";
    ctx.font = "700 32px Georgia, serif";
    ctx.fillText(meta.title, 52, 134);
    ctx.fillStyle = "#7a5b32";
    ctx.font = "italic 20px Georgia, serif";
    ctx.fillText(meta.sub, 52, 166);

    // Highlighted callout box (like real textbook marginalia)
    ctx.fillStyle = "rgba(184, 136, 56, 0.14)";
    ctx.fillRect(52, 194, 408, 72);
    ctx.fillStyle = "#8c5c1f";
    ctx.fillRect(52, 194, 4, 72);

    // Printed body ink lines with natural paragraph rhythm
    const drawParagraph = (startY, lines, seed) => {
      let y = startY;
      for (let i = 0; i < lines; i++) {
        const w = i === lines - 1 ? 180 + ((seed * 37 + i * 53) % 160) : 382 + ((seed * 19 + i * 29) % 26);
        ctx.fillStyle = i === 0 && startY > 280 ? "rgba(42, 29, 16, 0.62)" : "rgba(56, 40, 22, 0.44)";
        ctx.fillRect(52, y, w, 7.5);
        y += 22;
      }
      return y + 18;
    };

    ctx.fillStyle = "rgba(42, 29, 16, 0.56)";
    ctx.fillRect(72, 214, 330, 8);
    ctx.fillStyle = "rgba(62, 44, 24, 0.42)";
    ctx.fillRect(72, 236, 260, 7);

    let y = drawParagraph(298, 5, pageNum + 1);
    y = drawParagraph(y, 4, pageNum + 3);
    drawParagraph(y, 5, pageNum + 7);

    // Bottom rule & footer
    ctx.fillStyle = "rgba(110, 78, 32, 0.25)";
    ctx.fillRect(52, 608, 408, 1);
    ctx.font = "italic 14px Georgia, serif";
    ctx.fillStyle = "#7a5e39";
    ctx.textAlign = "center";
    ctx.fillText("Textbook Helper · Living Library Edition", 256, 632);

    const tex = new THREE.CanvasTexture(c);
    if ("colorSpace" in tex) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  // Physically bend a subdivided page leaf along a sinusoidal curl arc as it turns!
  function deformLeafGeometry(leafMesh, turnProgress, idx = 0) {
    const pos = leafMesh.geometry.attributes.position;
    const base = leafMesh.userData.basePos;
    if (!pos || !base) return;
    const w = leafMesh.userData.leafWidth || 1.75;
    // Peak curl around mid-flip (sin(pi * p)); relaxes flat at p = 0 or p = 1
    const arch = Math.sin(Math.max(0, Math.min(1, turnProgress)) * Math.PI);
    const curlAmp = (0.28 + idx * 0.05) * arch;
    for (let i = 0; i < pos.count; i++) {
      const bx = base[i * 3];       // 0 .. w (hinged at left spine x = 0)
      const by = base[i * 3 + 1];
      const u = Math.max(0, Math.min(1, bx / w)); // 0 at spine -> 1 at outer page edge
      // Classic bowed paper arc lifting away from spine with slight tip whip
      const bendY = Math.sin(u * Math.PI) * curlAmp - Math.pow(u, 2.2) * 0.06 * arch;
      pos.setXYZ(i, bx, by, bendY);
    }
    pos.needsUpdate = true;
    leafMesh.geometry.computeVertexNormals();
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  class ThreeBookLibrary {
    constructor({ container, tooltipEl, onSelectBook, onFallback }) {
      this.container = container;
      this.tooltipEl = tooltipEl;
      this.onSelectBook = onSelectBook || (() => {});
      this.onFallback = onFallback || (() => {});

      this.books = new Map(); // id -> book object
      this.activeBookId = null;
      this.hoveredId = null;
      this.animating = false;
      this.entrancePlayed = false;
      this.ready = false;
      this.paperTex = null;
      this._runId = 0;

      if (!container || typeof THREE === "undefined") {
        this.onFallback();
        return;
      }

      try {
        this.initScene();
        this.buildPile();
        this.bindEvents();
        this.ready = true;
        this.loop();
      } catch (e) {
        console.warn("Three.js WebGL init failed; falling back to CSS 3D:", e);
        this.onFallback();
      }
    }

    initScene() {
      const w = Math.max(320, this.container.clientWidth);
      const h = Math.max(320, this.container.clientHeight);

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(38, w / h, 0.1, 100);
      this.camera.position.set(0, 6.2, 8.6);
      this.camera.lookAt(0, 0.65, 0);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
      this.renderer.setSize(w, h);
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if ("outputColorSpace" in this.renderer) {
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      }
      this.container.replaceChildren(this.renderer.domElement);

      // Warm literary studio lighting
      this.hemiLight = new THREE.HemisphereLight(0xfff4df, 0x1b1f38, 0.95);
      this.scene.add(this.hemiLight);

      this.keyLight = new THREE.DirectionalLight(0xffe7b8, 1.45);
      this.keyLight.position.set(5.5, 11, 6.5);
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 26;
      const d = 6;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.scene.add(this.keyLight);

      this.rimLight = new THREE.DirectionalLight(0x7d92ff, 0.55);
      this.rimLight.position.set(-6, 5, -5);
      this.scene.add(this.rimLight);

      // Subtle shadow-receiving reading surface
      const floorGeo = new THREE.PlaneGeometry(34, 34);
      const floorMat = new THREE.ShadowMaterial({ opacity: 0.42 });
      const floor = new THREE.Mesh(floorGeo, floorMat);
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = 0;
      floor.receiveShadow = true;
      this.scene.add(floor);

      // Clean minimalist reading surface (no floating dust particles)
      this.dustPoints = null;

      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2(-10, -10);
      this.camTarget = { x: 0, y: 6.2, z: 8.6, lookY: 0.65 };
      this.paperTex = makePaperEdgeTexture();
      this.syncTheme();
    }

    syncTheme() {
      if (!this.hemiLight) return;
      const isLight = document.documentElement.getAttribute("data-theme") === "light";
      this.hemiLight.color.setHex(isLight ? 0xf7fff7 : 0xe3e9f2);
      this.hemiLight.groundColor.setHex(isLight ? 0xe3e7eb : 0x1a1a2e);
      this.hemiLight.intensity = isLight ? 1.18 : 0.92;
      this.keyLight.intensity = isLight ? 1.48 : 1.35;
      this.rimLight.color.setHex(isLight ? 0x249f98 : 0x4ecdc4);
      this.rimLight.intensity = isLight ? 0.36 : 0.45;
    }

    createBookMesh(meta, idx, stackY) {
      const group = new THREE.Group();
      group.userData.bookId = meta.id;

      const boardT = 0.045;
      const pageT = meta.thick - boardT * 2;
      const coverMat = new THREE.MeshStandardMaterial({ map: makeCoverTexture(meta), roughness: 0.62, metalness: 0.14 });
      const backMat = new THREE.MeshStandardMaterial({ color: meta.color, roughness: 0.72, metalness: 0.08 });
      const spineMat = new THREE.MeshStandardMaterial({ map: makeSpineTexture(meta), roughness: 0.58, metalness: 0.18 });
      const paperMat = new THREE.MeshStandardMaterial({ map: this.paperTex, color: 0xe6cf98, roughness: 0.9 });
      const printedTopTex = makePrintedPageTexture(meta, idx * 12 + 3);
      const pageFaceMat = new THREE.MeshStandardMaterial({ map: printedTopTex, color: 0xf7edd2, roughness: 0.92 });

      // Back cover (lays flat on desk when resting)
      const backMesh = new THREE.Mesh(new THREE.BoxGeometry(meta.w, boardT, meta.h), backMat);
      backMesh.position.y = -meta.thick / 2 + boardT / 2;
      backMesh.castShadow = true;
      backMesh.receiveShadow = true;
      backMesh.userData.bookId = meta.id;
      group.add(backMesh);

      // Thick cream paper block
      const pagesMesh = new THREE.Mesh(
        new THREE.BoxGeometry(meta.w - 0.1, pageT, meta.h - 0.1),
        [paperMat, paperMat, pageFaceMat, pageFaceMat, paperMat, paperMat]
      );
      pagesMesh.position.set(0.02, 0, 0);
      pagesMesh.castShadow = true;
      pagesMesh.receiveShadow = true;
      pagesMesh.userData.bookId = meta.id;
      group.add(pagesMesh);

      // Spine
      const spineMesh = new THREE.Mesh(new THREE.BoxGeometry(boardT * 1.15, meta.thick, meta.h), spineMat);
      spineMesh.position.set(-meta.w / 2, 0, 0);
      spineMesh.castShadow = true;
      spineMesh.userData.bookId = meta.id;
      group.add(spineMesh);

      // Hinged Front Cover (rotates around left spine edge to physically open!)
      const coverHinge = new THREE.Group();
      coverHinge.position.set(-meta.w / 2, meta.thick / 2 - boardT / 2, 0);
      const frontMesh = new THREE.Mesh(
        new THREE.BoxGeometry(meta.w, boardT, meta.h),
        [backMat, backMat, coverMat, pageFaceMat, backMat, backMat]
      );
      frontMesh.position.set(meta.w / 2, 0, 0);
      frontMesh.castShadow = true;
      frontMesh.receiveShadow = true;
      frontMesh.userData.bookId = meta.id;
      coverHinge.add(frontMesh);
      group.add(coverHinge);

      // Three subdivided printed inner pages with real sinusoidal paper-curl physics!
      const flutterLeaves = [];
      for (let i = 0; i < 3; i++) {
        const lfHinge = new THREE.Group();
        lfHinge.position.set(-meta.w / 2 + 0.04, pageT / 2 + 0.006 + 0.004 * i, 0);
        const lw = meta.w - 0.12;
        const lh = meta.h - 0.14;
        const geo = new THREE.PlaneGeometry(lw, lh, 12, 1);
        geo.translate(lw / 2, 0, 0); // Hinge cleanly at left spine edge
        const leafTex = makePrintedPageTexture(meta, idx * 12 + 4 + i * 2);
        const leaf = new THREE.Mesh(
          geo,
          new THREE.MeshStandardMaterial({ map: leafTex, color: 0xfbf2d8, roughness: 0.88, side: THREE.DoubleSide })
        );
        leaf.rotation.x = -Math.PI / 2;
        leaf.userData.basePos = new Float32Array(geo.attributes.position.array);
        leaf.userData.leafWidth = lw;
        lfHinge.add(leaf);
        lfHinge.userData.mesh = leaf;
        group.add(lfHinge);
        flutterLeaves.push(lfHinge);
      }

      const slot = PILE_SLOTS[idx];
      const home = {
        x: slot.x,
        y: stackY + meta.thick / 2,
        z: slot.z,
        rotX: 0,
        rotY: slot.rotY,
        rotZ: 0,
      };
      group.position.set(home.x, home.y, home.z);
      group.rotation.set(home.rotX, home.rotY, home.rotZ);
      this.scene.add(group);

      return {
        meta,
        group,
        coverHinge,
        flutterLeaves,
        home,
        vy: 0,
        dropped: true,
        settled: true,
        dropDelay: idx * 0.17,
        elapsed: 0,
        baseY: home.y,
        hoverLift: 0,
      };
    }

    buildPile() {
      // Calculate physically stacked resting heights so all 10 books overlap cleanly without clipping inside floor
      const layerHeights = [0, 0, 0, 0.36, 0.35, 0.36, 0.72, 1.06, 1.38, 1.69];
      BOOKS_META.forEach((meta, idx) => {
        const obj = this.createBookMesh(meta, idx, layerHeights[idx]);
        this.books.set(meta.id, obj);
      });
    }

    bindEvents() {
      const dom = this.renderer.domElement;
      const updatePointer = (clientX, clientY) => {
        const r = dom.getBoundingClientRect();
        this.pointer.x = ((clientX - r.left) / r.width) * 2 - 1;
        this.pointer.y = -((clientY - r.top) / r.height) * 2 + 1;
      };

      dom.addEventListener("pointermove", (e) => {
        updatePointer(e.clientX, e.clientY);
        this.pickHover(e.clientX, e.clientY);
      });
      dom.addEventListener("pointerleave", () => {
        this.hoveredId = null;
        if (this.tooltipEl) this.tooltipEl.hidden = true;
        dom.style.cursor = "grab";
      });
      dom.addEventListener("click", (e) => {
        if (this.animating) return;
        updatePointer(e.clientX, e.clientY);
        const hit = this.raycastBook();
        if (hit) this.onSelectBook(hit);
      });

      window.addEventListener("resize", () => this.resize(), { passive: true });
    }

    resize() {
      if (!this.renderer || !this.container) return;
      const w = Math.max(280, this.container.clientWidth);
      const h = Math.max(280, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    }

    raycastBook() {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const meshes = [];
      this.books.forEach((b) => b.group.traverse((n) => { if (n.isMesh) meshes.push(n); }));
      const hits = this.raycaster.intersectObjects(meshes, false);
      return hits.length ? hits[0].object.userData.bookId : null;
    }

    pickHover(cx, cy) {
      if (this.animating) return;
      const id = this.raycastBook();
      this.hoveredId = id;
      const dom = this.renderer.domElement;
      dom.style.cursor = id ? "pointer" : "default";
      if (this.tooltipEl) {
        if (id && this.books.has(id)) {
          const meta = this.books.get(id).meta;
          this.tooltipEl.textContent = `${meta.num} · ${meta.title} — ${meta.sub}`;
          const r = this.container.getBoundingClientRect();
          this.tooltipEl.style.left = `${cx - r.left}px`;
          this.tooltipEl.style.top = `${cy - r.top - 14}px`;
          this.tooltipEl.hidden = false;
        } else {
          this.tooltipEl.hidden = true;
        }
      }
    }

    // Plays the physical 9-book gravity drop sequence (NEVER auto-played on load!)
    playEntrance(openBookId = null, onComplete = null) {
      if (!this.ready || prefersReduced()) {
        if (onComplete) onComplete(openBookId);
        return;
      }
      const runId = ++this._runId;
      this.animating = true;
      this.entrancePlayed = true;
      this.activeBookId = null;

      let i = 0;
      this.books.forEach((b) => {
        b.group.position.set(b.home.x + (Math.random() - 0.5) * 0.4, 7.6 + i * 0.9, b.home.z);
        b.group.rotation.set((Math.random() - 0.5) * 0.35, b.home.rotY + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.25);
        b.coverHinge.rotation.z = 0;
        b.flutterLeaves.forEach((lf) => { lf.rotation.z = 0; });
        b.vy = 0;
        b.dropped = false;
        b.settled = false;
        b.dropDelay = i * 0.16;
        b.elapsed = 0;
        i++;
      });

      this.camTarget = { x: 0, y: 6.2, z: 8.6, lookY: 0.65 };
      const startTime = performance.now();
      let last = startTime;

      const stepPhysics = (now) => {
        if (runId !== this._runId) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const totalT = (now - startTime) / 1000;
        let allSettled = true;

        this.books.forEach((b) => {
          b.elapsed += dt;
          if (b.elapsed < b.dropDelay) { allSettled = false; return; }
          if (!b.settled) {
            allSettled = false;
            b.vy -= 26 * dt; // Gravity
            b.group.position.y += b.vy * dt;
            // Smoothly align tilt toward home rotation as it falls
            b.group.position.x += (b.home.x - b.group.position.x) * 6 * dt;
            b.group.rotation.x += (0 - b.group.rotation.x) * 7 * dt;
            b.group.rotation.y += (b.home.rotY - b.group.rotation.y) * 6 * dt;
            b.group.rotation.z += (0 - b.group.rotation.z) * 7 * dt;

            if (b.group.position.y <= b.home.y) {
              b.group.position.y = b.home.y;
              if (Math.abs(b.vy) > 1.8) {
                b.vy = -b.vy * 0.22; // Crisp weighted hardcover bounce
              } else {
                b.vy = 0;
                b.group.position.set(b.home.x, b.home.y, b.home.z);
                b.group.rotation.set(0, b.home.rotY, 0);
                b.settled = true;
              }
            }
          }
        });

        if (!allSettled && totalT < 3.6) {
          requestAnimationFrame(stepPhysics);
        } else {
          // Ensure exact resting coordinates
          this.books.forEach((b) => {
            b.group.position.set(b.home.x, b.home.y, b.home.z);
            b.group.rotation.set(0, b.home.rotY, 0);
            b.settled = true;
          });
          if (openBookId && this.books.has(openBookId)) {
            this.switchToBook(openBookId, () => {
              this.animating = false;
              if (onComplete) onComplete(openBookId);
            }, 1350);
          } else {
            this.animating = false;
            if (onComplete) onComplete(null);
          }
        }
      };
      requestAnimationFrame(stepPhysics);
    }

    // Smooth cinematic book switch: close current -> return to exact pile spot -> pull selected -> open wide
    switchToBook(nextId, onOpened, durationMs = 1500) {
      if (!this.ready || !this.books.has(nextId)) {
        if (onOpened) onOpened(nextId);
        return;
      }
      if (prefersReduced()) {
        this.activeBookId = nextId;
        if (onOpened) onOpened(nextId);
        return;
      }

      const prevBook = this.activeBookId && this.activeBookId !== nextId ? this.books.get(this.activeBookId) : null;
      const nextBook = this.books.get(nextId);
      const runId = ++this._runId;
      this.animating = true;

      const returnPrev = () => new Promise((resolve) => {
        if (!prevBook) { resolve(); return; }
        const fromPos = prevBook.group.position.clone();
        const fromRotY = prevBook.group.rotation.y;
        const fromRotX = prevBook.group.rotation.x;
        const fromCover = prevBook.coverHinge.rotation.z;
        const t0 = performance.now();
        const dur = 680;
        const anim = (now) => {
          if (runId !== this._runId) return;
          const p = Math.min(1, (now - t0) / dur);
          const e = easeInOutCubic(p);
          const closeP = Math.min(1, p * 1.45);
          prevBook.coverHinge.rotation.z = fromCover * (1 - closeP);
          // Fold any open curved leaves gracefully back into the block as the book returns
          prevBook.flutterLeaves.forEach((lf, idx) => {
            const lp = 1 - closeP;
            lf.rotation.z = Math.PI * (0.9 - idx * 0.12) * lp;
            if (lf.userData.mesh) deformLeafGeometry(lf.userData.mesh, closeP < 1 ? lp : 0, idx);
          });
          prevBook.group.position.set(
            fromPos.x + (prevBook.home.x - fromPos.x) * e,
            fromPos.y + (prevBook.home.y - fromPos.y) * e + Math.sin(p * Math.PI) * 1.35,
            fromPos.z + (prevBook.home.z - fromPos.z) * e
          );
          prevBook.group.rotation.set(
            fromRotX * (1 - e),
            fromRotY + (prevBook.home.rotY - fromRotY) * e,
            0
          );
          if (p < 1) requestAnimationFrame(anim);
          else {
            // Brief natural settle pause once placed back in the pile
            setTimeout(resolve, 140);
          }
        };
        requestAnimationFrame(anim);
      });

      const liftAndOpenNext = () => new Promise((resolve) => {
        const fromPos = nextBook.group.position.clone();
        const fromRotY = nextBook.group.rotation.y;
        const target = { x: 0.72, y: 2.35, z: 2.85, rotX: 0.56, rotY: 0 };
        this.camTarget = { x: 0, y: 5.2, z: 7.4, lookY: 1.55 };
        const t0 = performance.now();
        const dur = durationMs;

        const anim = (now) => {
          if (runId !== this._runId) return;
          const p = Math.min(1, (now - t0) / dur);
          const moveE = easeInOutCubic(Math.min(1, p / 0.65));
          nextBook.group.position.set(
            fromPos.x + (target.x - fromPos.x) * moveE,
            fromPos.y + (target.y - fromPos.y) * moveE + Math.sin(Math.min(1, p / 0.65) * Math.PI) * 1.0,
            fromPos.z + (target.z - fromPos.z) * moveE
          );
          nextBook.group.rotation.set(
            target.rotX * moveE,
            fromRotY + (target.rotY - fromRotY) * moveE,
            0
          );
          // Swing cover open smoothly from 38% -> 100%
          const openP = Math.max(0, Math.min(1, (p - 0.38) / 0.55));
          nextBook.coverHinge.rotation.z = Math.PI * 0.96 * easeInOutCubic(openP);
          // Realistic curved paper flipping physics across all 3 printed leaves!
          nextBook.flutterLeaves.forEach((lf, idx) => {
            const fp = Math.max(0, Math.min(1, (p - 0.48 - idx * 0.09) / 0.44));
            const fe = easeInOutCubic(fp);
            // Gentle spring overshoot when settling open
            const settle = fp > 0.85 ? Math.sin(((fp - 0.85) / 0.15) * Math.PI) * 0.035 : 0;
            lf.rotation.z = Math.PI * (0.92 - idx * 0.12) * fe + settle;
            if (lf.userData.mesh) deformLeafGeometry(lf.userData.mesh, fp, idx);
          });
          if (p < 1) requestAnimationFrame(anim);
          else resolve();
        };
        requestAnimationFrame(anim);
      });

      returnPrev()
        .then(() => { if (runId === this._runId) return liftAndOpenNext(); })
        .then(() => {
          if (runId !== this._runId) return;
          this.activeBookId = nextId;
          this.animating = false;
          if (onOpened) onOpened(nextId);
        });
    }

    returnToPile() {
      if (!this.ready || !this.activeBookId || this.animating) return;
      const prev = this.books.get(this.activeBookId);
      if (!prev) return;
      this.animating = true;
      this.camTarget = { x: 0, y: 6.2, z: 8.6, lookY: 0.65 };
      const fromPos = prev.group.position.clone();
      const fromRotX = prev.group.rotation.x;
      const fromRotY = prev.group.rotation.y;
      const fromCover = prev.coverHinge.rotation.z;
      const t0 = performance.now();
      const anim = (now) => {
        const p = Math.min(1, (now - t0) / 720);
        const e = easeInOutCubic(p);
        prev.coverHinge.rotation.z = fromCover * (1 - Math.min(1, p * 1.4));
        prev.group.position.set(
          fromPos.x + (prev.home.x - fromPos.x) * e,
          fromPos.y + (prev.home.y - fromPos.y) * e + Math.sin(p * Math.PI) * 1.1,
          fromPos.z + (prev.home.z - fromPos.z) * e
        );
        prev.group.rotation.set(fromRotX * (1 - e), fromRotY + (prev.home.rotY - fromRotY) * e, 0);
        if (p < 1) requestAnimationFrame(anim);
        else {
          this.activeBookId = null;
          this.animating = false;
        }
      };
      requestAnimationFrame(anim);
    }

    loop() {
      requestAnimationFrame(() => this.loop());
      if (document.hidden || !this.renderer) return;

      // Subtle camera easing & hover lift on unselected pile books
      this.camera.position.x += (this.camTarget.x - this.camera.position.x) * 0.06;
      this.camera.position.y += (this.camTarget.y - this.camera.position.y) * 0.06;
      this.camera.position.z += (this.camTarget.z - this.camera.position.z) * 0.06;
      this.camera.lookAt(0, this.camTarget.lookY, 0);

      if (!this.animating) {
        this.books.forEach((b) => {
          if (b.meta.id === this.activeBookId) return;
          const targetLift = b.meta.id === this.hoveredId ? 0.34 : 0;
          b.hoverLift += (targetLift - b.hoverLift) * 0.14;
          b.group.position.y = b.home.y + b.hoverLift;
        });
      }

      if (this.dustPoints) {
        this.dustPoints.rotation.y += 0.0007;
      }

      this.renderer.render(this.scene, this.camera);
    }
  }

  return { ThreeBookLibrary, BOOKS_META };
})();
