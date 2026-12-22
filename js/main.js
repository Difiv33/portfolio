// Language of the page, read from <html lang>. The Swedish version lives in /sv/
const LANG = document.documentElement.lang === "sv" ? "sv" : "en";

// Returns the English or the Swedish text depending on the page language
function t(en, sv) {
  return LANG === "sv" ? sv : en;
}

document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  initMobileMenu();
  initHeaderOnScroll();
  initBannerParallax();
  initScrollProgress();
  initBackToTop();
  initReveal();
  initTypingEffect();
  initCounters();
  initSkillBars();
  initProjectFilter();
  initTiltCards();
  initThumbFallback();
  initCursorGlow();
  initCopyEmail();
  setYear();
});

// Light / dark theme (saved in localStorage)
function initTheme() {
  const toggle = document.querySelector(".theme-toggle");
  const root = document.documentElement;

  let saved = null;
  try {
    saved = localStorage.getItem("theme");
  } catch (e) {
    /* localStorage can be blocked – just use the default */
  }

  const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
  const theme = saved || (prefersLight ? "light" : "dark");
  applyTheme(theme);

  if (!toggle) return;

  toggle.addEventListener("click", () => {
    const next = root.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
    try {
      localStorage.setItem("theme", next);
    } catch (e) {}
  });

  function applyTheme(name) {
    root.dataset.theme = name;
    if (toggle) {
      toggle.textContent = name === "light" ? "☾" : "☀";
      toggle.setAttribute("aria-label", name === "light"
        ? t("Switch to dark mode", "Byt till mörkt läge")
        : t("Switch to light mode", "Byt till ljust läge"));
    }
  }
}

// Mobile menu
function initMobileMenu() {
  const button = document.querySelector(".menu-toggle");
  const links = document.querySelector(".nav-links");
  if (!button || !links) return;

  button.addEventListener("click", () => {
    const isOpen = links.classList.toggle("open");
    button.textContent = isOpen ? "✕" : "☰";
    button.setAttribute("aria-expanded", isOpen);
  });

  // Close the menu when a link is clicked
  links.querySelectorAll("a").forEach((link) =>
    link.addEventListener("click", () => {
      links.classList.remove("open");
      button.textContent = "☰";
      button.setAttribute("aria-expanded", false);
    })
  );
}

// Header gets a background after scrolling
function initHeaderOnScroll() {
  const header = document.querySelector(".site-header");
  if (!header) return;

  // The menu gets its background once the banner has scrolled away
  const banner = document.querySelector(".banner");
  const update = () => {
    const limit = banner ? banner.offsetHeight : 40;
    header.classList.toggle("scrolled", window.scrollY >= limit - 1);
  };
  update();
  window.addEventListener("scroll", update, { passive: true });
}

// Banner image moves slower than the page (parallax)
function initBannerParallax() {
  const banner = document.querySelector(".banner");
  const img = banner && banner.querySelector("img");
  if (!img || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  window.addEventListener(
    "scroll",
    () => {
      const y = window.scrollY;
      if (y > banner.offsetHeight) return; // banner is out of view – skip work
      img.style.transform = `translateY(${y * 0.35}px)`;
    },
    { passive: true }
  );
}

// Progress bar showing how far down the page you are
function initScrollProgress() {
  const bar = document.querySelector(".scroll-progress");
  if (!bar) return;

  window.addEventListener(
    "scroll",
    () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const percent = max > 0 ? (window.scrollY / max) * 100 : 0;
      bar.style.width = percent + "%";
    },
    { passive: true }
  );
}

// Back to top button
function initBackToTop() {
  const button = document.querySelector(".back-to-top");
  if (!button) return;

  window.addEventListener(
    "scroll",
    () => button.classList.toggle("visible", window.scrollY > 600),
    { passive: true }
  );
  button.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
}

// Fade elements in when they scroll into view
function initReveal() {
  const elements = document.querySelectorAll(".reveal");
  if (!elements.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          observer.unobserve(entry.target); // only animate once
        }
      });
    },
    { threshold: 0.15 }
  );

  elements.forEach((el) => observer.observe(el));
}

// Typing effect in the hero
function initTypingEffect() {
  const target = document.querySelector(".typed");
  if (!target) return;

  // Words are read from the data-words attribute in the HTML
  const words = JSON.parse(target.dataset.words || "[]");
  if (!words.length) return;

  let wordIndex = 0;
  let charIndex = 0;
  let deleting = false;

  function tick() {
    const word = words[wordIndex];
    target.textContent = word.slice(0, charIndex);

    if (!deleting && charIndex < word.length) {
      charIndex++;
      setTimeout(tick, 85);
    } else if (!deleting && charIndex === word.length) {
      deleting = true;
      setTimeout(tick, 1800); // pause on the full word
    } else if (deleting && charIndex > 0) {
      charIndex--;
      setTimeout(tick, 40);
    } else {
      deleting = false;
      wordIndex = (wordIndex + 1) % words.length;
      setTimeout(tick, 300);
    }
  }

  tick();
}

// Numbers that count up when visible
function initCounters() {
  const counters = document.querySelectorAll("[data-count]");
  if (!counters.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        animateCounter(entry.target);
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.6 }
  );

  counters.forEach((c) => observer.observe(c));

  function animateCounter(el) {
    const end = parseInt(el.dataset.count, 10);
    const suffix = el.dataset.suffix || "";
    const duration = 1600;
    const start = performance.now();

    function frame(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out
      el.textContent = Math.round(end * eased) + suffix;
      if (progress < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
}

// Skill bars fill up when visible
function initSkillBars() {
  const bars = document.querySelectorAll(".skill-fill");
  if (!bars.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.style.width = entry.target.dataset.level + "%";
        observer.unobserve(entry.target);
      });
    },
    { threshold: 0.4 }
  );

  bars.forEach((bar) => observer.observe(bar));
}

// Filter projects by category
function initProjectFilter() {
  const buttons = document.querySelectorAll(".filter-btn");
  if (!buttons.length) return;

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      buttons.forEach((b) => b.classList.remove("active"));
      button.classList.add("active");

      const filter = button.dataset.filter;

      // Looked up on every click, so cards added later from GitHub are included
      document.querySelectorAll(".project-card[data-category]").forEach((card) => {
        const categories = card.dataset.category.split(" ");
        const show = filter === "all" || categories.includes(filter);

        if (show) {
          card.classList.remove("hidden");
          card.style.opacity = 0;
          requestAnimationFrame(() => (card.style.opacity = 1));
        } else {
          card.classList.add("hidden");
        }
      });
    });
  });
}

// If a project screenshot is missing, remove it so the coloured thumbnail shows instead.
// Listens on the whole document so it also covers cards added later (Latest projects).
function initThumbFallback() {
  const drop = (img) => img.remove();
  document.addEventListener("error", (e) => {
    if (e.target.matches?.(".project-thumb img")) drop(e.target);
  }, true);
  document.querySelectorAll(".project-thumb img").forEach((img) => {
    if (img.complete && img.naturalWidth === 0) drop(img);
  });
}

// Subtle 3D tilt on project cards (desktop only)
function initTiltCards(cards = document.querySelectorAll(".project-card")) {
  if (!window.matchMedia("(hover: hover)").matches) return;

  cards.forEach((card) => {
    card.addEventListener("mousemove", (e) => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${y * -6}deg) rotateY(${x * 6}deg) translateY(-6px)`;
    });

    card.addEventListener("mouseleave", () => {
      card.style.transform = "";
    });
  });
}

// Soft glow following the mouse
function initCursorGlow() {
  const glow = document.querySelector(".cursor-glow");
  if (!glow || !window.matchMedia("(hover: hover)").matches) return;

  let targetX = 0, targetY = 0, currentX = 0, currentY = 0;

  window.addEventListener("mousemove", (e) => {
    targetX = e.clientX;
    targetY = e.clientY;
  });

  // Smoothly move the glow towards the mouse each frame
  function animate() {
    currentX += (targetX - currentX) * 0.12;
    currentY += (targetY - currentY) * 0.12;
    glow.style.left = currentX + "px";
    glow.style.top = currentY + "px";
    requestAnimationFrame(animate);
  }
  animate();
}

// Copy e-mail address to clipboard
function initCopyEmail() {
  const button = document.querySelector(".copy-email");
  if (!button) return;

  button.addEventListener("click", async () => {
    const email = button.dataset.email;
    try {
      await navigator.clipboard.writeText(email);
      showToast(t("E-mail address copied", "E-postadressen är kopierad"));
    } catch (e) {
      window.location.href = "mailto:" + email;
    }
  });
}

function showToast(message) {
  let toast = document.querySelector(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => toast.classList.remove("show"), 2500);
}

// Current year in the footer
function setYear() {
  const el = document.querySelector(".year");
  if (el) el.textContent = new Date().getFullYear();
}
