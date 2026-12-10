(() => {
  const API_BASE = (window.ONIRUC_API_URL || "http://localhost:5001").replace(/\/$/, "");

  const navbar = document.getElementById("navbar");
  const menuToggle = document.getElementById("menu-toggle");
  const navLinks = document.getElementById("nav-links");
  const navAnchors = document.querySelectorAll(".nav-link");
  const scrollProgress = document.getElementById("scroll-progress");

  // Navbar scroll state + reading progress
  const onScroll = () => {
    if (navbar) navbar.classList.toggle("scrolled", window.scrollY > 12);
    if (scrollProgress) {
      const doc = document.documentElement;
      const max = doc.scrollHeight - doc.clientHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (doc.scrollTop / max) * 100)) : 0;
      scrollProgress.style.width = `${pct}%`;
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  // Back to top
  document.getElementById("back-to-top")?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Mobile menu
  if (menuToggle && navLinks) {
    const setMenuOpen = (open) => {
      navLinks.classList.toggle("open", open);
      menuToggle.classList.toggle("open", open);
      menuToggle.setAttribute("aria-expanded", String(open));
      menuToggle.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    };

    menuToggle.addEventListener("click", () => {
      setMenuOpen(!navLinks.classList.contains("open"));
    });

    navLinks.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setMenuOpen(false));
    });

    document.addEventListener("click", (e) => {
      if (!navLinks.classList.contains("open")) return;
      if (!navLinks.contains(e.target) && !menuToggle.contains(e.target)) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    });
  }

  // Active nav link highlight
  const sections = document.querySelectorAll("main section[id], header[id]");
  if ("IntersectionObserver" in window && sections.length) {
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.getAttribute("id");
          navAnchors.forEach((a) => {
            a.classList.toggle("active", a.getAttribute("href") === `#${id}`);
          });
        });
      },
      { rootMargin: "-40% 0px -55% 0px", threshold: 0.01 }
    );
    sections.forEach((s) => sectionObserver.observe(s));
  }

  // Reveal animations
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    revealEls.forEach((el) => revealObserver.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("visible"));
  }

  // Footer year
  const yearEl = document.getElementById("year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Project gallery: category filters
  const galleryItems = [...document.querySelectorAll(".gallery-item")];
  const filterChips = [...document.querySelectorAll(".filter-chip")];

  const applyFilter = (filter) => {
    filterChips.forEach((chip) => {
      const isActive = chip.dataset.filter === filter;
      chip.classList.toggle("is-active", isActive);
      chip.setAttribute("aria-pressed", String(isActive));
    });
    galleryItems.forEach((item) => {
      const show = filter === "all" || item.dataset.category === filter;
      item.classList.toggle("is-hidden", !show);
      if (show) item.classList.add("visible");
    });
  };

  filterChips.forEach((chip) => {
    chip.addEventListener("click", () => applyFilter(chip.dataset.filter || "all"));
  });

  // Lightbox gallery
  const lightbox = document.getElementById("lightbox");
  const lightboxImg = document.getElementById("lightbox-img");
  const lightboxTitle = document.getElementById("lightbox-title");
  const lightboxLocation = document.getElementById("lightbox-location");
  const lightboxCount = document.getElementById("lightbox-count");
  const closeLightboxBtn = document.getElementById("close-lightbox");
  const prevBtn = document.getElementById("lightbox-prev");
  const nextBtn = document.getElementById("lightbox-next");
  let lightboxIndex = 0;
  let lightboxReturnFocus = null;

  const visibleGalleryItems = () => galleryItems.filter((item) => !item.classList.contains("is-hidden"));

  const renderLightbox = (item) => {
    if (!item) return;
    const img = item.querySelector("img");
    if (!img) return;
    lightboxImg.src = img.currentSrc || img.src;
    lightboxImg.alt = img.alt || item.dataset.title || "Project image";
    if (lightboxTitle) lightboxTitle.textContent = item.dataset.title || "";
    if (lightboxLocation) lightboxLocation.textContent = item.dataset.location || "";
    if (lightboxCount) {
      const list = visibleGalleryItems();
      const position = list.indexOf(item);
      lightboxCount.textContent = `${String(position + 1).padStart(2, "0")} / ${String(list.length).padStart(2, "0")}`;
    }
  };

  const openLightbox = (item, trigger) => {
    if (!lightbox || !lightboxImg) return;
    const list = visibleGalleryItems();
    lightboxIndex = Math.max(0, list.indexOf(item));
    lightboxReturnFocus = trigger || item;
    renderLightbox(list[lightboxIndex] || item);
    lightbox.classList.remove("hidden");
    lightbox.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    closeLightboxBtn?.focus();
  };

  const closeLightbox = () => {
    if (!lightbox) return;
    lightbox.classList.add("hidden");
    lightbox.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (lightboxReturnFocus && typeof lightboxReturnFocus.focus === "function") {
      lightboxReturnFocus.focus();
    }
  };

  const stepLightbox = (delta) => {
    const list = visibleGalleryItems();
    if (!list.length) return;
    lightboxIndex = (lightboxIndex + delta + list.length) % list.length;
    renderLightbox(list[lightboxIndex]);
  };

  galleryItems.forEach((item) => {
    if (!item.querySelector("img")) return;
    item.addEventListener("click", () => openLightbox(item, item));
    item.setAttribute("tabindex", "0");
    item.setAttribute("role", "button");
    item.setAttribute("aria-label", `View ${item.dataset.title || "project"} photo`);
    item.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openLightbox(item, item);
      }
    });
  });

  closeLightboxBtn?.addEventListener("click", closeLightbox);
  prevBtn?.addEventListener("click", () => stepLightbox(-1));
  nextBtn?.addEventListener("click", () => stepLightbox(1));
  lightbox?.addEventListener("click", (e) => {
    if (e.target === lightbox) closeLightbox();
  });

  // Swipe between photos on touch screens
  let swipeStart = null;
  lightbox?.addEventListener("touchstart", (e) => {
    if (e.touches.length !== 1) return;
    swipeStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  lightbox?.addEventListener("touchend", (e) => {
    if (!swipeStart || !e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - swipeStart.x;
    const dy = e.changedTouches[0].clientY - swipeStart.y;
    swipeStart = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      stepLightbox(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  document.addEventListener("keydown", (e) => {
    if (!lightbox || lightbox.classList.contains("hidden")) return;
    if (e.key === "Escape") {
      closeLightbox();
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      stepLightbox(1);
      return;
    }
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      stepLightbox(-1);
      return;
    }
    if (e.key === "Tab") {
      const focusable = [closeLightboxBtn, prevBtn, nextBtn].filter(Boolean);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  // Contact form
  const contactForm = document.getElementById("contact-form");
  const submitBtn = document.getElementById("submit-btn");
  const formStatus = document.getElementById("form-status");

  const setFormStatus = (message, type = "") => {
    if (!formStatus) return;
    formStatus.textContent = message;
    formStatus.className = `form-status ${type}`.trim();
  };

  const nameField = document.getElementById("contact-name");
  const emailField = document.getElementById("contact-email");
  const messageField = document.getElementById("contact-message");
  const formFields = [nameField, emailField, messageField];

  const setFieldInvalid = (field, invalid) => {
    if (!field) return;
    field.setAttribute("aria-invalid", String(invalid));
    field.closest("label")?.classList.toggle("invalid", invalid);
  };

  formFields.forEach((field) => {
    field?.addEventListener("input", () => setFieldInvalid(field, false));
  });

  if (contactForm) {
    contactForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = nameField?.value.trim() || "";
      const email = emailField?.value.trim() || "";
      const message = messageField?.value.trim() || "";
      const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      setFieldInvalid(nameField, !name);
      setFieldInvalid(emailField, !emailOk);
      setFieldInvalid(messageField, !message);

      if (!name || !emailOk || !message) {
        const firstInvalid = !name ? nameField : !emailOk ? emailField : messageField;
        setFormStatus(
          email && !emailOk
            ? "That email address doesn’t look right. Please check it and try again."
            : "Please fill in all fields so we can respond to your inquiry.",
          "error"
        );
        firstInvalid?.focus();
        return;
      }

      const originalText = submitBtn?.querySelector(".btn-text")?.textContent || "Send Message";
      if (submitBtn) {
        submitBtn.disabled = true;
        const textEl = submitBtn.querySelector(".btn-text");
        if (textEl) textEl.textContent = "Sending...";
      }
      setFormStatus("Sending your message...", "");

      try {
        const response = await fetch(`${API_BASE}/api/contact`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, message }),
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
          throw new Error(data.message || "Unable to send message right now.");
        }

        setFormStatus(data.message || "Thank you! Your message has been sent.", "success");
        contactForm.reset();
      } catch (error) {
        console.error("Contact form error:", error);
        setFormStatus(
          error.message || "Network error. Please call +256 (0) 702 200 333 / +256 (0) 778 654 597 or email us directly.",
          "error"
        );
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          const textEl = submitBtn.querySelector(".btn-text");
          if (textEl) textEl.textContent = originalText;
        }
      }
    });
  }

  // Chat widget
  const chatToggle = document.getElementById("chat-toggle");
  const chatWindow = document.getElementById("chat-window");
  const closeChat = document.getElementById("close-chat");
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");
  const chatMessages = document.getElementById("chat-messages");
  const sendBtn = document.getElementById("send-btn");
  const chatSuggestions = document.getElementById("chat-suggestions");

  const setChatOpen = (open) => {
    if (!chatWindow || !chatToggle) return;
    chatWindow.classList.toggle("hidden", !open);
    chatWindow.setAttribute("aria-hidden", String(!open));
    chatToggle.setAttribute("aria-expanded", String(open));
    if (open) {
      setTimeout(() => chatInput?.focus(), 50);
    }
  };

  chatToggle?.addEventListener("click", () => {
    const isHidden = chatWindow?.classList.contains("hidden");
    setChatOpen(Boolean(isHidden));
  });
  closeChat?.addEventListener("click", () => setChatOpen(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setChatOpen(false);
  });

  const addMessage = (text, sender, extraClass = "") => {
    if (!chatMessages) return null;
    const div = document.createElement("div");
    div.className = `message ${sender}${extraClass ? ` ${extraClass}` : ""}`;
    div.textContent = text;
    chatMessages.appendChild(div);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return div;
  };

  const sendChatMessage = async () => {
    const text = chatInput?.value.trim();
    if (!text || !chatInput) return;

    chatSuggestions?.setAttribute("hidden", "");
    addMessage(text, "user");
    chatInput.value = "";
    if (sendBtn) sendBtn.disabled = true;

    const typing = addMessage("Thinking...", "bot", "typing");

    try {
      const response = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text }),
      });

      const data = await response.json().catch(() => ({}));
      typing?.remove();

      if (!response.ok) {
        throw new Error(data.error || "Unable to get a response right now.");
      }

      addMessage(
        data.answer || "I couldn't generate a response right now. Please contact us directly.",
        "bot"
      );
    } catch (error) {
      console.error("Chat error:", error);
      typing?.remove();
      addMessage(
        "Sorry, I'm having trouble connecting right now. Please call +256 (0) 702 200 333 / +256 (0) 778 654 597 or email onirucconstructionlimited@gmail.com.",
        "bot"
      );
    } finally {
      if (sendBtn) sendBtn.disabled = false;
      chatInput.focus();
    }
  };

  chatForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    sendChatMessage();
  });

  chatSuggestions?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-question]");
    if (!btn || !chatInput) return;
    chatInput.value = btn.dataset.question || "";
    sendChatMessage();
  });
})();