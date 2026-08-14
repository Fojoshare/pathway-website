const SUPABASE_URL = "https://gqiaffmcpzrfdxnxflnc.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_b8E1zCfVkZ7ipQKUo23BrQ_8NDlUkE6";

const modal = document.querySelector("#auth-modal");
const form = document.querySelector("#customer-auth-form");
const title = document.querySelector("#auth-title");
const subtitle = document.querySelector("#auth-subtitle");
const submitButton = document.querySelector("#auth-submit");
const backButton = document.querySelector("#auth-back");
const statusEl = document.querySelector("#auth-status");
const stepFlow = document.querySelector("#auth-step-flow");
const progressEl = document.querySelector("#auth-progress");
const sessionKey = "pathway.web.session";

let authMode = "signup";
let signupStepIndex = 0;
let signupData = {
  email: "",
  password: "",
  display_name: "",
  postal_code: "",
  age_range: "",
  gender: "",
  gender_self_description: "",
  style_interests: []
};

const ageOptions = [
  ["18_24", "18-24"],
  ["25_34", "25-34"],
  ["35_44", "35-44"],
  ["45_54", "45-54"],
  ["55_plus", "55+"],
  ["prefer_not_to_say", "Prefer not to say"]
];

const genderOptions = [
  ["woman", "Woman"],
  ["man", "Man"],
  ["nonbinary", "Non-binary"],
  ["self_describe", "Self describe"],
  ["prefer_not_to_say", "Prefer not to say"]
];

const styleOptions = [
  "Athleisure",
  "Streetwear",
  "Minimal",
  "Outdoor",
  "Workwear",
  "Luxury",
  "Sneakers",
  "Denim"
];

document.querySelectorAll("[data-auth-open]").forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.authOpen || "signup";
    if (!modal) {
      window.location.href = mode === "login" ? "/login" : "/signup";
      return;
    }
    openAuth(mode);
  });
});

document.querySelectorAll("[data-auth-close]").forEach((button) => {
  button.addEventListener("click", closeAuth);
});

document.querySelectorAll("[data-auth-mode]").forEach((button) => {
  button.addEventListener("click", () => setMode(button.dataset.authMode || "signup"));
});

backButton?.addEventListener("click", () => {
  setStatus("", false);
  if (authMode === "login" || signupStepIndex === 0) {
    window.location.href = "/";
    return;
  }
  signupStepIndex -= 1;
  renderSignupStep();
});

form?.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus("", false);

  if (authMode === "signup") {
    await handleSignupStep();
    return;
  }

  await handleLogin();
});

const initialMode = initialAuthMode();
if (initialMode) {
  setMode(initialMode);
  if (modal) openAuth(initialMode);
}

function openAuth(mode) {
  if (!modal) {
    setMode(mode);
    return;
  }
  setMode(mode);
  modal.hidden = false;
  document.body.classList.add("modal-open");
}

function closeAuth() {
  if (!modal) {
    window.location.href = "/";
    return;
  }
  modal.hidden = true;
  document.body.classList.remove("modal-open");
}

function finishAuth() {
  window.location.href = "/saved";
}

function setMode(mode) {
  authMode = mode === "login" ? "login" : "signup";
  const isSignup = authMode === "signup";

  title.textContent = isSignup ? "Save your finds." : "Welcome back.";
  subtitle.textContent = isSignup
    ? "Create your saved list in a few quick steps."
    : "Log in to get back to the products you saved.";
  setStatus("", false);

  document.querySelectorAll("[data-auth-mode]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.authMode === authMode);
  });

  if (isSignup) {
    signupStepIndex = Math.min(signupStepIndex, visibleSignupSteps().length - 1);
    renderSignupStep();
  } else {
    renderLogin();
  }
}

function initialAuthMode() {
  if (window.location.pathname.startsWith("/login")) return "login";
  if (window.location.pathname.startsWith("/signup")) return "signup";

  const params = new URLSearchParams(window.location.search);
  const queryMode = params.get("auth");
  if (queryMode === "signup" || queryMode === "login") return queryMode;

  const hashMode = window.location.hash.replace("#", "");
  if (hashMode === "signup" || hashMode === "login") return hashMode;

  return "";
}

function visibleSignupSteps() {
  const steps = [
    {
      key: "email",
      kicker: "First, your email",
      question: "What email should we use?",
      helper: "This keeps your saved items connected to your account.",
      input: "email",
      placeholder: "you@example.com",
      autocomplete: "email",
      required: true
    },
    {
      key: "password",
      kicker: "Keep it secure",
      question: "Create a password.",
      helper: "Use at least 6 characters.",
      input: "password",
      placeholder: "8+ characters",
      autocomplete: "new-password",
      required: true
    },
    {
      key: "display_name",
      kicker: "Nice to meet you",
      question: "What should we call you?",
      helper: "First name is perfect.",
      input: "text",
      placeholder: "Alex",
      autocomplete: "given-name"
    },
    {
      key: "postal_code",
      kicker: "Your area",
      question: "What ZIP code do you shop from?",
      helper: "This helps make your saved list feel more local.",
      input: "text",
      inputMode: "numeric",
      placeholder: "10013",
      autocomplete: "postal-code"
    },
    {
      key: "age_range",
      kicker: "Shopper profile",
      question: "What age range fits best?",
      helper: "Optional. Choose prefer not to say if you would rather skip it.",
      input: "choice",
      options: ageOptions
    },
    {
      key: "gender",
      kicker: "Shopper profile",
      question: "How would you describe yourself?",
      helper: "Optional. Choose what feels right.",
      input: "choice",
      options: genderOptions
    },
    {
      key: "gender_self_description",
      kicker: "Self describe",
      question: "What should we use?",
      helper: "Keep it short and comfortable.",
      input: "text",
      placeholder: "Self describe"
    },
    {
      key: "style_interests",
      kicker: "Last one",
      question: "What styles do you usually look for?",
      helper: "Pick any that feel like you.",
      input: "multi",
      options: styleOptions.map((value) => [value, value])
    }
  ];

  return steps.filter((step) => step.key !== "gender_self_description" || signupData.gender === "self_describe");
}

function renderSignupStep() {
  const steps = visibleSignupSteps();
  const step = steps[signupStepIndex];
  const isLast = signupStepIndex === steps.length - 1;

  progressEl.hidden = false;
  progressEl.innerHTML = `
    <span>Step ${signupStepIndex + 1} of ${steps.length}</span>
    <div><i style="width: ${((signupStepIndex + 1) / steps.length) * 100}%"></i></div>
  `;

  stepFlow.innerHTML = `
    <div class="signup-step">
      <p class="step-kicker">${escapeHtml(step.kicker)}</p>
      <h2>${escapeHtml(step.question)}</h2>
      <p>${escapeHtml(step.helper || "")}</p>
      ${renderStepControl(step)}
    </div>
  `;

  submitButton.textContent = isLast ? "Create account" : "Continue";
  backButton.textContent = signupStepIndex === 0 ? "Close" : "Back";
  backButton.hidden = signupStepIndex === 0;
  window.setTimeout(() => stepFlow.querySelector("input")?.focus(), 60);
}

function renderStepControl(step) {
  const value = signupData[step.key];

  if (step.input === "choice") {
    return `
      <div class="step-choice-grid">
        ${step.options.map(([optionValue, label]) => `
          <button class="step-choice ${value === optionValue ? "is-selected" : ""}" type="button" data-step-choice="${escapeHtml(optionValue)}">
            ${escapeHtml(label)}
          </button>
        `).join("")}
      </div>
    `;
  }

  if (step.input === "multi") {
    const selected = Array.isArray(value) ? value : [];
    return `
      <div class="step-choice-grid is-multi">
        ${step.options.map(([optionValue, label]) => `
          <button class="step-choice ${selected.includes(optionValue) ? "is-selected" : ""}" type="button" data-step-choice="${escapeHtml(optionValue)}">
            ${escapeHtml(label)}
          </button>
        `).join("")}
      </div>
    `;
  }

  return `
    <input
      class="step-input"
      name="${escapeHtml(step.key)}"
      type="${step.input}"
      value="${escapeHtml(value || "")}"
      placeholder="${escapeHtml(step.placeholder || "")}"
      autocomplete="${escapeHtml(step.autocomplete || "off")}"
      inputmode="${escapeHtml(step.inputMode || "text")}"
    >
  `;
}

stepFlow?.addEventListener("click", (event) => {
  const choice = event.target.closest("[data-step-choice]");
  if (!choice) return;

  const step = visibleSignupSteps()[signupStepIndex];
  const value = choice.dataset.stepChoice;

  if (step.input === "multi") {
    const current = new Set(signupData[step.key] || []);
    if (current.has(value)) {
      current.delete(value);
    } else {
      current.add(value);
    }
    signupData[step.key] = [...current];
    renderSignupStep();
    return;
  }

  signupData[step.key] = value;
  if (signupStepIndex < visibleSignupSteps().length - 1) {
    signupStepIndex += 1;
  }
  renderSignupStep();
});

async function handleSignupStep() {
  const steps = visibleSignupSteps();
  const step = steps[signupStepIndex];
  const control = stepFlow.querySelector("[name]");

  if (control) {
    signupData[step.key] = control.value.trim();
  }

  const message = validateStep(step);
  if (message) {
    setStatus(message, true);
    return;
  }

  if (step.key === "gender" && signupData.gender !== "self_describe") {
    signupData.gender_self_description = "";
  }

  if (signupStepIndex < visibleSignupSteps().length - 1) {
    signupStepIndex += 1;
    renderSignupStep();
    return;
  }

  await createAccount();
}

function validateStep(step) {
  const value = signupData[step.key];

  if (step.required && !String(value || "").trim()) {
    return "Add this before continuing.";
  }

  if (step.key === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || "")) {
    return "Enter a valid email.";
  }

  if (step.key === "password" && String(value || "").length < 6) {
    return "Use at least 6 characters.";
  }

  return "";
}

async function createAccount() {
  setBusy(true);
  try {
    const profile = profileFromSignupData();
    const response = await signUp(signupData.email, signupData.password, profile);
    let session = normalizeSession(response);

    if (!session?.access_token) {
      session = await signInAfterSignup(signupData.email, signupData.password);
    }

    if (!session?.access_token) {
      setStatus("Account created. Check your email to verify, then log in.", false);
      return;
    }

    saveSession(session);
    await saveCustomerProfile(session, profile);
    setStatus("You're in. Your shopper profile is ready.", false);
    window.setTimeout(finishAuth, 800);
  } catch (error) {
    setStatus(error.message || "Something went wrong. Please try again.", true);
  } finally {
    setBusy(false);
  }
}

function renderLogin() {
  progressEl.hidden = true;
  stepFlow.innerHTML = `
    <div class="signup-step">
      <p class="step-kicker">Log in</p>
      <h2>Get back to your saved finds.</h2>
      <p>Use the email and password connected to your Pathway account.</p>
      <label class="step-label">
        <span>Email</span>
        <input class="step-input" name="email" type="email" autocomplete="email" placeholder="you@example.com">
      </label>
      <label class="step-label">
        <span>Password</span>
        <input class="step-input" name="password" type="password" autocomplete="current-password" placeholder="Password">
      </label>
      <a class="password-inline-link" href="/forgot-password">Forgot password?</a>
    </div>
  `;
  submitButton.textContent = "Log in";
  backButton.textContent = "Close";
  backButton.hidden = false;
  window.setTimeout(() => stepFlow.querySelector("input")?.focus(), 60);
}

async function handleLogin() {
  setBusy(true);
  try {
    const email = stepFlow.querySelector("[name='email']")?.value.trim() || "";
    const password = stepFlow.querySelector("[name='password']")?.value || "";

    if (!email || !password) {
      setStatus("Enter your email and password.", true);
      return;
    }

    const session = await signIn(email, password);
    saveSession(session);
    await saveProfileFromUserMetadata(session);
    setStatus("You're in. Your saved Pathway finds are ready.", false);
    window.setTimeout(finishAuth, 700);
  } catch (error) {
    setStatus(error.message || "Something went wrong. Please try again.", true);
  } finally {
    setBusy(false);
  }
}

function profileFromSignupData() {
  return {
    display_name: clean(signupData.display_name),
    postal_code: clean(signupData.postal_code),
    age_range: clean(signupData.age_range),
    gender: clean(signupData.gender),
    gender_self_description: clean(signupData.gender_self_description),
    style_interests: signupData.style_interests
  };
}

async function signUp(email, password, profile) {
  const redirectTo = `${window.location.origin}/saved`;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/signup?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: "POST",
    headers: anonHeaders(),
    body: JSON.stringify({
      email,
      password,
      data: {
        account_type: "shopper",
        ...profile
      }
    })
  });

  return readSupabaseResponse(response);
}

async function signIn(email, password) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: anonHeaders(),
    body: JSON.stringify({ email, password })
  });

  return readSupabaseResponse(response);
}

async function signInAfterSignup(email, password) {
  try {
    return await signIn(email, password);
  } catch (error) {
    if (String(error.message || "").toLowerCase().includes("confirm")) {
      return null;
    }
    throw error;
  }
}

async function saveCustomerProfile(session, profile) {
  const userId = session.user?.id;
  if (!userId) return;

  await upsert("profiles", {
    id: userId,
    account_type: "shopper",
    display_name: profile.display_name || null
  }, "id", session.access_token);

  await upsert("customer_profiles", {
    user_id: userId,
    ...profile,
    onboarding_completed_at: new Date().toISOString()
  }, "user_id", session.access_token);
}

async function saveProfileFromUserMetadata(session) {
  const metadata = session.user?.user_metadata || {};
  if (metadata.account_type !== "shopper") return;

  const profile = {
    display_name: metadata.display_name || null,
    postal_code: metadata.postal_code || null,
    age_range: metadata.age_range || null,
    gender: metadata.gender || null,
    gender_self_description: metadata.gender_self_description || null,
    style_interests: Array.isArray(metadata.style_interests) ? metadata.style_interests : []
  };

  if (!profile.display_name && !profile.postal_code && !profile.age_range && !profile.gender && !profile.style_interests.length) {
    return;
  }

  await saveCustomerProfile(session, profile);
}

async function upsert(table, row, conflictColumn, token) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?on_conflict=${conflictColumn}`, {
    method: "POST",
    headers: {
      ...authHeaders(token),
      Prefer: "resolution=merge-duplicates,return=minimal"
    },
    body: JSON.stringify(row)
  });

  if (!response.ok) {
    await readSupabaseResponse(response);
  }
}

function normalizeSession(response) {
  if (response?.access_token) return response;
  if (response?.session?.access_token) return response.session;
  return null;
}

async function readSupabaseResponse(response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.msg || payload.message || payload.error_description || payload.error || "Supabase request failed.");
  }
  return payload;
}

function anonHeaders() {
  return authHeaders(SUPABASE_ANON_KEY);
}

function authHeaders(token) {
  return {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json"
  };
}

function saveSession(session) {
  localStorage.setItem(sessionKey, JSON.stringify({
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    userId: session.user?.id || null,
    savedAt: new Date().toISOString()
  }));
}

function setBusy(isBusy) {
  submitButton.disabled = isBusy;
  backButton.disabled = isBusy;
  submitButton.textContent = isBusy ? "Working..." : authMode === "login" ? "Log in" : signupStepIndex === visibleSignupSteps().length - 1 ? "Create account" : "Continue";
}

function setStatus(message, isError) {
  statusEl.textContent = message;
  statusEl.classList.toggle("is-error", isError);
}

function clean(value) {
  const text = String(value || "").trim();
  return text || null;
}

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}
