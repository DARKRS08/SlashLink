import { api } from "./api.js";

export function initializeAuth({ onAuthenticated, onLoggedOut, notify }) {
  const loginScreen = document.querySelector("#login-screen");
  const appShell = document.querySelector("#app-shell");
  const form = document.querySelector("#login-form");
  const passwordInput = document.querySelector("#admin-password");
  const errorMessage = document.querySelector("#login-error");
  const submitButton = form.querySelector('button[type="submit"]');
  const passwordToggle = document.querySelector(".password-toggle");
  const apiUnavailableMessage = "The admin API could not be reached. Check LINKSNAP_API_ORIGIN in Vercel and confirm the backend is deployed.";

  function setBusy(busy) {
    submitButton.disabled = busy;
    submitButton.querySelector(".button-label").textContent = busy ? "Signing in…" : "Sign in";
    form.setAttribute("aria-busy", String(busy));
  }

  function showLogin(error = "") {
    appShell.hidden = true;
    loginScreen.hidden = false;
    errorMessage.textContent = error;
    errorMessage.hidden = !error;
  }

  function showApp() {
    loginScreen.hidden = true;
    appShell.hidden = false;
    errorMessage.hidden = true;
    onAuthenticated();
  }

  async function checkSession() {
    try {
      const session = await api.session();
      if (session.authenticated) showApp();
      else showLogin();
    } catch {
      showLogin(apiUnavailableMessage);
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const password = passwordInput.value;
    errorMessage.hidden = true;
    setBusy(true);
    try {
      await api.login(password);
      passwordInput.value = "";
      showApp();
      notify("You’re signed in.", "success");
    } catch (error) {
      const message = error.status === 401
        ? "That password wasn’t accepted. Try again."
        : error.code === "API_UNAVAILABLE"
          ? apiUnavailableMessage
        : error.message || "Unable to sign in right now.";
      showLogin(message);
      passwordInput.focus();
      notify("Authentication failed.", "error");
    } finally {
      setBusy(false);
    }
  });

  passwordToggle.addEventListener("click", () => {
    const showing = passwordInput.type === "text";
    passwordInput.type = showing ? "password" : "text";
    passwordToggle.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    passwordToggle.setAttribute("aria-pressed", String(!showing));
    const icon = passwordToggle.querySelector("[data-lucide]");
    if (icon) icon.dataset.lucide = showing ? "eye" : "eye-off";
    window.lucide?.createIcons();
  });

  document.querySelector("#logout-button").addEventListener("click", async () => {
    try {
      await api.logout();
    } catch {
      // Clear the dashboard locally even if the network is unavailable.
    }
    showLogin();
    onLoggedOut();
    notify("You’ve signed out.", "success");
  });

  return { checkSession, showLogin, showApp };
}
