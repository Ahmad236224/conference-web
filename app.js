"use strict";

const STORAGE_KEYS = {
  SESSION: "confSession",
};

let conferences = [];

function loadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function getCurrentUserEmail() {
  const email = loadJson(STORAGE_KEYS.SESSION, null);
  return email ? String(email).toLowerCase() : null;
}

function setCurrentUser(email) {
  if (!email) {
    window.localStorage.removeItem(STORAGE_KEYS.SESSION);
  } else {
    saveJson(STORAGE_KEYS.SESSION, String(email).toLowerCase());
  }
}

function formatDateRange(start, end) {
  const startObj = new Date(start);
  const endObj = new Date(end);
  const opts = { month: "short", day: "numeric" };
  return `${startObj.toLocaleDateString(undefined, opts)} – ${endObj.toLocaleDateString(
    undefined,
    opts
  )}`;
}

async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) message = body.error;
    } catch {
      // ignore json parse
    }
    throw new Error(message);
  }
  return res.json();
}

document.addEventListener("DOMContentLoaded", () => {
  const viewTitle = document.getElementById("viewTitle");
  const viewSubtitle = document.getElementById("viewSubtitle");
  const navLinks = Array.from(document.querySelectorAll(".nav-link"));

  const conferenceList = document.getElementById("conferenceList");
  const conferenceCardTemplate = document.getElementById("conferenceCardTemplate");

  const myConferencesContainer = document.getElementById("myConferences");
  const myFeedbackContainer = document.getElementById("myFeedback");

  const feedbackConferenceSelect = document.getElementById("feedbackConference");
  const feedbackRatingContainer = document.getElementById("feedbackRating");

  const profileForm = document.getElementById("profileForm");
  const profileNameInput = document.getElementById("profileName");
  const profileAffiliationInput = document.getElementById("profileAffiliation");
  const profileRoleSelect = document.getElementById("profileRole");

  const feedbackForm = document.getElementById("feedbackForm");
  const feedbackCommentsInput = document.getElementById("feedbackComments");

  const searchInput = document.getElementById("searchInput");

  const authModal = document.getElementById("authModal");
  const authModalClose = document.getElementById("authModalClose");
  const authToggleBtn = document.getElementById("authToggleBtn");
  const authModalTitle = document.getElementById("authModalTitle");
  const authUserSummary = document.getElementById("authUserSummary");
  const authTabs = Array.from(document.querySelectorAll(".modal-tabs .tab"));
  const loginForm = document.getElementById("loginForm");
  const loginEmailInput = document.getElementById("loginEmail");
  const loginPasswordInput = document.getElementById("loginPassword");
  const registerForm = document.getElementById("registerForm");
  const registerNameInput = document.getElementById("registerName");
  const registerEmailInput = document.getElementById("registerEmail");
  const registerPasswordInput = document.getElementById("registerPassword");

  let feedbackRatingValue = 0;
  let currentUser = null;

  function setView(view) {
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    const section = document.getElementById(`view-${view}`);
    if (section) section.classList.add("active");

    navLinks.forEach((link) => {
      link.classList.toggle("active", link.dataset.view === view);
    });

    if (view === "conferences") {
      viewTitle.textContent = "Conferences";
      viewSubtitle.textContent = "Browse academic conferences and view details.";
    } else if (view === "dashboard") {
      viewTitle.textContent = "Dashboard";
      viewSubtitle.textContent = "See your registrations and recent feedback.";
    } else if (view === "profile") {
      viewTitle.textContent = "Profile";
      viewSubtitle.textContent = "Manage your basic attendee information.";
    } else if (view === "feedback") {
      viewTitle.textContent = "Feedback";
      viewSubtitle.textContent = "Submit feedback and ratings for conferences.";
    }
  }

  navLinks.forEach((link) => {
    link.addEventListener("click", () => {
      const view = link.dataset.view;
      if (view === "dashboard" || view === "profile" || view === "feedback") {
        if (!currentUser) {
          openAuthModal("login");
          return;
        }
      }
      setView(view);
      if (view === "dashboard") {
        renderDashboard();
      }
    });
  });

  async function renderConferences() {
    const email = getCurrentUserEmail();
    const searchTerm = (searchInput.value || "").toLowerCase();

    conferenceList.innerHTML = "";

    let registrations = [];
    if (email) {
      try {
        const regs = await apiFetch(`/api/registrations?email=${encodeURIComponent(email)}`);
        registrations = regs.registrations || [];
      } catch {
        registrations = [];
      }
    }

    conferences
      .filter((conf) => {
        if (!searchTerm) return true;
        const bundle = `${conf.title} ${conf.topic} ${conf.location}`.toLowerCase();
        return bundle.includes(searchTerm);
      })
      .forEach((conf) => {
        const node = conferenceCardTemplate.content.cloneNode(true);
        const root = node.querySelector(".conference-card");
        root.dataset.id = conf.id;
        root.querySelector(".card-title").textContent = conf.title;
        root.querySelector(".badge").textContent = conf.topic;
        root.querySelector(".meta-date").textContent = `📅 ${formatDateRange(
          conf.startDate,
          conf.endDate
        )}`;
        root.querySelector(".meta-location").textContent = `📍 ${conf.location}`;
        root.querySelector(".card-summary").textContent = conf.summary;

        const ratingDisplay = root.querySelector(".rating-display");
        if (typeof conf.avgRating === "number" && conf.ratingCount) {
          ratingDisplay.textContent = `⭐ ${conf.avgRating} · ${conf.ratingCount} ratings`;
        } else {
          ratingDisplay.textContent = "No ratings yet";
        }

        const registerBtn = root.querySelector(".register-btn");
        let isRegistered = false;
        if (email) isRegistered = registrations.some((r) => r.conferenceId === conf.id);
        updateRegisterButton(registerBtn, isRegistered);

        registerBtn.addEventListener("click", async () => {
          const currentEmail = getCurrentUserEmail();
          if (!currentEmail) {
            openAuthModal("login");
            return;
          }
          try {
            const result = await apiFetch("/api/registrations/toggle", {
              method: "POST",
              body: JSON.stringify({ email: currentEmail, conferenceId: conf.id }),
            });
            updateRegisterButton(registerBtn, Boolean(result.registered));
          } catch (err) {
            window.alert(err?.message || "Could not update registration.");
          }
          await renderDashboard();
        });

        conferenceList.appendChild(node);
      });
  }

  function updateRegisterButton(button, isRegistered) {
    if (isRegistered) {
      button.textContent = "Registered";
      button.classList.add("is-registered");
      button.style.borderColor = "#22c55e";
      button.style.color = "#bbf7d0";
    } else {
      button.textContent = "Register interest";
      button.classList.remove("is-registered");
      button.style.borderColor = "rgba(148,163,184,0.7)";
      button.style.color = "var(--text-soft)";
    }
  }

  async function renderDashboard() {
    const email = getCurrentUserEmail();
    if (!email) {
      myConferencesContainer.innerHTML =
        '<p class="empty-state">Log in to see your registered conferences.</p>';
      myFeedbackContainer.innerHTML =
        '<p class="empty-state">Log in to see your submitted feedback.</p>';
      return;
    }

    let registrations = [];
    let userFeedback = [];
    try {
      const regs = await apiFetch(`/api/registrations?email=${encodeURIComponent(email)}`);
      registrations = regs.registrations || [];
    } catch {
      registrations = [];
    }
    try {
      const fb = await apiFetch(`/api/feedback?email=${encodeURIComponent(email)}`);
      userFeedback = fb.feedback || [];
    } catch {
      userFeedback = [];
    }

    if (!registrations.length) {
      myConferencesContainer.innerHTML =
        '<p class="empty-state">You have not registered for any conferences yet. Browse conferences and click "Register interest".</p>';
    } else {
      myConferencesContainer.innerHTML = "";
      registrations.forEach((reg) => {
        const conf = conferences.find((c) => c.id === reg.conferenceId);
        if (!conf) return;
        const div = document.createElement("div");
        div.className = "pill";
        div.innerHTML = `
          <span class="pill-dot"></span>
          <span class="pill-label">${conf.title}</span>
          <span>${formatDateRange(conf.startDate, conf.endDate)}</span>
        `;
        myConferencesContainer.appendChild(div);
      });
    }

    if (!userFeedback.length) {
      myFeedbackContainer.innerHTML =
        '<p class="empty-state">You have not submitted any feedback yet.</p>';
    } else {
      myFeedbackContainer.innerHTML = "";
      userFeedback.slice(-5).forEach((fb) => {
        const conf = conferences.find((c) => c.id === fb.conferenceId);
        const div = document.createElement("div");
        div.className = "pill";
        div.innerHTML = `
          <span class="pill-label">${conf ? conf.title : "Conference"}</span>
          <span>⭐ ${fb.rating}</span>
          <span>${new Date(fb.createdAt).toLocaleDateString()}</span>
        `;
        myFeedbackContainer.appendChild(div);
      });
    }
  }

  function populateFeedbackConferenceSelect() {
    feedbackConferenceSelect.innerHTML = '<option value="">Select conference</option>';
    conferences.forEach((conf) => {
      const opt = document.createElement("option");
      opt.value = conf.id;
      opt.textContent = conf.title;
      feedbackConferenceSelect.appendChild(opt);
    });
  }

  function createRatingStars() {
    const template = document.getElementById("ratingStarTemplate");
    feedbackRatingContainer.innerHTML = "";
    const stars = [];
    for (let i = 1; i <= 5; i++) {
      const node = template.content.cloneNode(true);
      const star = node.querySelector(".star");
      star.setAttribute("aria-label", `Rate ${i} out of 5`);
      star.dataset.value = String(i);
      star.addEventListener("mouseenter", () => {
        setRatingVisual(i);
      });
      star.addEventListener("mouseleave", () => {
        setRatingVisual(feedbackRatingValue);
      });
      star.addEventListener("click", () => {
        feedbackRatingValue = i;
        setRatingVisual(feedbackRatingValue);
      });
      feedbackRatingContainer.appendChild(node);
      stars.push(star);
    }
    function setRatingVisual(value) {
      stars.forEach((star) => {
        const v = Number(star.dataset.value);
        const active = value && v <= value;
        star.classList.toggle("is-active", active);
        star.classList.toggle("is-hover", !value && v <= value);
      });
    }
  }

  profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = getCurrentUserEmail();
    if (!email) {
      openAuthModal("login");
      return;
    }
    try {
      await apiFetch("/api/profile", {
        method: "POST",
        body: JSON.stringify({
          email,
          name: profileNameInput.value.trim(),
          affiliation: profileAffiliationInput.value.trim(),
          role: profileRoleSelect.value,
        }),
      });
      await updateAuthUserSummary();
      window.alert("Profile updated.");
    } catch (err) {
      window.alert(err?.message || "Could not update profile.");
    }
  });

  feedbackForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = getCurrentUserEmail();
    if (!email) {
      openAuthModal("login");
      return;
    }
    const confId = feedbackConferenceSelect.value;
    const comments = feedbackCommentsInput.value.trim();
    if (!confId || !feedbackRatingValue || !comments) {
      window.alert("Please select a conference, choose a rating, and enter your comments.");
      return;
    }
    try {
      await apiFetch("/api/feedback", {
        method: "POST",
        body: JSON.stringify({
          email,
          conferenceId: confId,
          rating: feedbackRatingValue,
          comments,
        }),
      });
      feedbackCommentsInput.value = "";
      feedbackRatingValue = 0;
      createRatingStars();
      await refreshConferencesFromServer();
      await renderConferences();
      await renderDashboard();
      window.alert("Thank you for your feedback!");
    } catch (err) {
      window.alert(err?.message || "Could not submit feedback.");
    }
  });

  function openAuthModal(initialTab) {
    authModal.classList.add("is-open");
    authModal.setAttribute("aria-hidden", "false");
    if (initialTab === "register") {
      setAuthTab("register");
    } else {
      setAuthTab("login");
    }
  }

  function closeAuthModal() {
    authModal.classList.remove("is-open");
    authModal.setAttribute("aria-hidden", "true");
  }

  authModal.addEventListener("click", (event) => {
    if (event.target === authModal) {
      closeAuthModal();
    }
  });

  authModalClose.addEventListener("click", () => {
    closeAuthModal();
  });

  function setAuthTab(tab) {
    authTabs.forEach((t) => t.classList.toggle("active", t.dataset.authTab === tab));
    if (tab === "login") {
      authModalTitle.textContent = "Login";
      loginForm.classList.add("active");
      registerForm.classList.remove("active");
    } else {
      authModalTitle.textContent = "Register";
      registerForm.classList.add("active");
      loginForm.classList.remove("active");
    }
  }

  authTabs.forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      setAuthTab(tabBtn.dataset.authTab);
    });
  });

  authToggleBtn.addEventListener("click", () => {
    if (currentUser) {
      if (window.confirm("Log out from this session?")) {
        setCurrentUser(null);
        currentUser = null;
        updateAuthUserSummary();
        renderConferences();
        renderDashboard();
      }
    } else {
      openAuthModal("login");
    }
  });

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = loginEmailInput.value.trim().toLowerCase();
    const password = loginPasswordInput.value;
    try {
      const result = await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      currentUser = result.user;
      setCurrentUser(result.user.email);
      closeAuthModal();
      await updateAuthUserSummary();
      await renderConferences();
      await renderDashboard();
    } catch (err) {
      window.alert(err?.message || "Invalid email or password.");
    }
  });

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = registerNameInput.value.trim();
    const email = registerEmailInput.value.trim().toLowerCase();
    const password = registerPasswordInput.value;

    if (!name || !email || !password) {
      window.alert("Please fill in all fields.");
      return;
    }

    try {
      const result = await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      currentUser = result.user;
      setCurrentUser(result.user.email);
      closeAuthModal();
      await updateAuthUserSummary();
      await renderConferences();
      await renderDashboard();
    } catch (err) {
      const message = err?.message || "Could not create account.";
      window.alert(message);
      if (String(message).toLowerCase().includes("exists")) {
        setAuthTab("login");
        loginEmailInput.value = email;
      }
    }
  });

  async function updateAuthUserSummary() {
    const email = getCurrentUserEmail();
    if (!email) {
      authUserSummary.textContent = "Not signed in";
      authToggleBtn.textContent = "Login / Register";
      return;
    }
    let profile = null;
    try {
      const result = await apiFetch(`/api/profile?email=${encodeURIComponent(email)}`);
      profile = result.profile || null;
    } catch {
      profile = null;
    }
    const displayName = profile?.name || currentUser?.name || email;
    authUserSummary.textContent = `Signed in as ${displayName}`;
    authToggleBtn.textContent = "Log out";

    if (profile) {
      profileNameInput.value = profile.name || "";
      profileAffiliationInput.value = profile.affiliation || "";
      profileRoleSelect.value = profile.role || "";
    } else {
      profileNameInput.value = currentUser?.name || "";
    }
  }

  searchInput.addEventListener("input", () => {
    renderConferences();
  });

  async function refreshConferencesFromServer() {
    try {
      conferences = await apiFetch("/api/conferences");
    } catch (err) {
      conferences = [];
      conferenceList.innerHTML =
        '<p class="empty-state">Could not load conferences. Make sure the backend is running, then refresh.</p>';
      throw err;
    }
  }

  async function init() {
    const email = getCurrentUserEmail();
    if (email) {
      currentUser = { email };
    }
    await refreshConferencesFromServer();
    populateFeedbackConferenceSelect();
    createRatingStars();
    await updateAuthUserSummary();
    await renderConferences();
    await renderDashboard();
  }

  init();
});

