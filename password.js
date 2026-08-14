const SUPABASE_URL = "https://gqiaffmcpzrfdxnxflnc.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_b8E1zCfVkZ7ipQKUo23BrQ_8NDlUkE6";
const sessionKey = "pathway.web.session";

const requestForm = document.querySelector("#password-request-form");
const updateForm = document.querySelector("#password-update-form");
const submitButton = document.querySelector("#password-submit");
const statusEl = document.querySelector("#password-status");

requestForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = requestForm.querySelector("[name='email']")?.value.trim() || "";
  if (!email) {
    setStatus("Enter your email first.", true);
    return;
  }

  setBusy(true);
  try {
    await sendResetEmail(email);
    setStatus("Reset link sent. Check your email.", false);
    requestForm.reset();
  } catch (error) {
    setStatus(error.message || "Could not send reset link. Please try again.", true);
  } finally {
    setBusy(false);
  }
});

updateForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const password = updateForm.querySelector("[name='password']")?.value || "";
  if (password.length < 6) {
    setStatus("Use at least 6 characters.", true);
    return;
  }

  const recoverySession = sessionFromHash();
  if (!recoverySession?.access_token) {
    setStatus("Open this page from the reset link in your email.", true);
    return;
  }

  setBusy(true);
  try {
    await updatePassword(recoverySession.access_token, password);
    saveSession(recoverySession);
    setStatus("Password updated. Taking you to your saved finds.", false);
    window.setTimeout(() => {
      window.location.href = "/saved";
    }, 900);
  } catch (error) {
    setStatus(error.message || "Could not update password. Please try again.", true);
  } finally {
    setBusy(false);
  }
});

function sendResetEmail(email) {
  const redirectTo = `${window.location.origin}/reset-password`;
  return supabaseFetch(`/auth/v1/recover?redirect_to=${encodeURIComponent(redirectTo)}`, {
    method: "POST",
    body: JSON.stringify({ email })
  });
}

function updatePassword(accessToken, password) {
  return supabaseFetch("/auth/v1/user", {
    method: "PUT",
    headers: authHeaders(accessToken),
    body: JSON.stringify({ password })
  });
}

async function supabaseFetch(path, options = {}) {
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...options,
    headers: {
      ...anonHeaders(),
      ...(options.headers || {})
    }
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.msg || payload.message || payload.error_description || payload.error || "Supabase request failed.");
  }
  return payload;
}

function sessionFromHash() {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const accessToken = params.get("access_token");
  if (!accessToken) return null;

  return {
    access_token: accessToken,
    refresh_token: params.get("refresh_token"),
    expires_at: params.get("expires_at"),
    token_type: params.get("token_type") || "bearer"
  };
}

function saveSession(session) {
  localStorage.setItem(sessionKey, JSON.stringify({
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    userId: null,
    savedAt: new Date().toISOString()
  }));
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

function setBusy(isBusy) {
  if (!submitButton) return;
  submitButton.disabled = isBusy;
  submitButton.textContent = isBusy
    ? "Working..."
    : updateForm
      ? "Update password"
      : "Send reset link";
}

function setStatus(message, isError) {
  statusEl.textContent = message;
  statusEl.classList.toggle("is-error", isError);
}
