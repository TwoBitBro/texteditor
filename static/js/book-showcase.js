// BookShowcase — Interactive dual 3D book showcase (Book A Input -> Book B Output)

window.BookShowcase = (() => {
  "use strict";

  const PREVIEWS = {
    English: {
      head: "ENGLISH EDITION",
      title: "Quick Summary",
      bullets: [
        "• Unfair taxes sparked revolt",
        "• Bastille fell, 14 July 1789",
        "• Feudal rule ended",
      ],
      rap: "“Taxes climbed high, Third Estate cried,\nBastille fell low, old kings stepped aside!”",
      quiz: "Quiz Ready · 3 MCQs",
      foot: "AI Summary",
    },
    Bengali: {
      head: "বাংলা সংস্করণ",
      title: "সংক্ষিপ্ত সার",
      bullets: [
        "• অন্যায় কর বিদ্রোহ জ্বালিয়েছিল",
        "• ১৪ জুলাই ১৭৮৯ বাস্তিল পতন",
        "• সামন্ততন্ত্রের অবসান ঘটে",
      ],
      rap: "“করের বোঝায় জাগল মানুষ,\nবাস্তিল ভেঙে আনল নতুন ভোর!”",
      quiz: "কুইজ প্রস্তুত · ৩টি প্রশ্ন",
      foot: "AI সারাংশ",
    },
    Hindi: {
      head: "हिन्दी संस्करण",
      title: "मुख्य सार",
      bullets: [
        "• अन्यायपूर्ण कर से क्रांति भड़की",
        "• 14 जुलाई 1789 बास्तील पतन",
        "• सामंती प्रथा का अंत हुआ",
      ],
      rap: "“करों के बोझ से जनता जागी,\nबास्तील गिरा और राजशाही भागी!”",
      quiz: "क्विज़ तैयार · 3 प्रश्न",
      foot: "AI सारांश",
    },
  };

  class ShowcaseController {
    constructor() {
      this.bookA = document.getElementById("showcaseBookA");
      this.bookB = document.getElementById("showcaseBookB");
      this.langBtns = Array.from(document.querySelectorAll("[data-sc-lang]"));
      this.order = ["English", "Bengali", "Hindi"];
      this.idx = 0;
      this.autoTimer = null;

      if (!this.bookA || !this.bookB) return;

      // Start curved glowing particle stream between the two books
      if (window.TextbookParticles) {
        new window.TextbookParticles.ShowcaseStream(
          document.getElementById("showcaseCanvas"),
          document.getElementById("bookShowcase")
        );
      }

      this.langBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          const lang = btn.dataset.scLang;
          this.idx = Math.max(0, this.order.indexOf(lang));
          this.showLang(lang, true);
          this.restartAuto();
        });
      });

      this.bookA.addEventListener("click", () => {
        this.triggerFlip(this.bookA);
      });

      this.bookB.addEventListener("click", () => {
        this.idx = (this.idx + 1) % this.order.length;
        this.showLang(this.order[this.idx], true);
        this.restartAuto();
      });

      this.restartAuto();
    }

    triggerFlip(bookEl) {
      bookEl.classList.remove("flip-now");
      void bookEl.offsetWidth;
      bookEl.classList.add("flip-now");
    }

    showLang(lang, animate) {
      const data = PREVIEWS[lang];
      if (!data) return;

      if (animate) {
        this.triggerFlip(this.bookA);
        this.triggerFlip(this.bookB);
      }

      this.langBtns.forEach((b) => {
        const active = b.dataset.scLang === lang;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });

      const applyText = () => {
        document.getElementById("scOutLangHead").textContent = data.head;
        document.getElementById("scOutTitle").textContent = data.title;
        const bWrap = document.getElementById("scOutBullets");
        bWrap.replaceChildren(
          ...data.bullets.map((line) => {
            const s = document.createElement("span");
            s.textContent = line;
            return s;
          })
        );
        const rapEl = document.getElementById("scOutRap");
        rapEl.replaceChildren();
        data.rap.split("\n").forEach((part, i) => {
          if (i > 0) rapEl.appendChild(document.createElement("br"));
          rapEl.appendChild(document.createTextNode(part));
        });
        document.getElementById("scOutQuiz").textContent = data.quiz;
        document.getElementById("scOutFootL").textContent = data.foot;
      };

      if (animate) setTimeout(applyText, 240);
      else applyText();
    }

    restartAuto() {
      clearInterval(this.autoTimer);
      this.autoTimer = setInterval(() => {
        if (document.hidden) return;
        this.idx = (this.idx + 1) % this.order.length;
        this.showLang(this.order[this.idx], true);
      }, 4800);
    }
  }

  return { ShowcaseController };
})();
