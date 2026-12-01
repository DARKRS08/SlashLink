import { api, copyText } from "./api.js";

const form = document.querySelector("#public-shorten-form");
const urlInput = document.querySelector("#public-url");
const submitButton = document.querySelector("#public-shorten-button");
const buttonLabel = document.querySelector(".public-button-label");
const apiStatus = document.querySelector("#public-api-status");
const apiMessage = document.querySelector("#public-api-message");
const resultPanel = document.querySelector("#public-link-result");
const shortUrl = document.querySelector("#public-short-url");
const copyButton = document.querySelector("#public-copy-button");
let submitting = false;

function setStatus(message, state = "") {
  apiStatus.classList.remove("status-ready", "status-error");
  if (state) apiStatus.classList.add(`status-${state}`);
  apiMessage.textContent = message;
}

function availabilityMessage(error, includeNoLinkNote = false) {
  const noLinkNote = includeNoLinkNote ? " No short link was created." : "";
  if (error.code === "API_UNAVAILABLE" || error.status === 404) {
    return `The backend isn’t connected yet. Set LINKSNAP_API_ORIGIN in your Vercel project to your backend’s HTTPS origin, then redeploy.${noLinkNote}`;
  }
  if (error.status === 503) {
    return `The LinkSnap service is online, but its storage may be unavailable. Check the backend and database, then try again.${noLinkNote}`;
  }
  return `${error.message || "LinkSnap couldn’t shorten that URL."}${noLinkNote}`;
}

async function checkApiConnection() {
  try {
    await api.health();
    if (!submitting) {
      setStatus("The LinkSnap API is reachable. Link creation will be confirmed when you submit a URL.", "ready");
    }
  } catch (error) {
    if (!submitting) setStatus(availabilityMessage(error), "error");
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const destination = urlInput.value.trim();

  let parsed;
  try {
    parsed = new URL(destination);
  } catch {
    urlInput.setCustomValidity("Enter a complete URL beginning with http:// or https://.");
    urlInput.reportValidity();
    return;
  }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    urlInput.setCustomValidity("Enter a public HTTP or HTTPS URL without embedded credentials.");
    urlInput.reportValidity();
    return;
  }
  urlInput.setCustomValidity("");

  submitting = true;
  resultPanel.hidden = true;
  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  buttonLabel.textContent = "Creating…";
  setStatus("Creating your short link…");

  try {
    const response = await api.shorten(destination);
    const link = response?.link;
    if (!link || typeof link.shortUrl !== "string") {
      throw new Error("The backend returned an unexpected response. Please try again.");
    }

    let safeShortUrl;
    try {
      safeShortUrl = new URL(link.shortUrl);
    } catch {
      throw new Error("The backend returned an invalid short link.");
    }
    if (!["http:", "https:"].includes(safeShortUrl.protocol) || safeShortUrl.username || safeShortUrl.password) {
      throw new Error("The backend returned an invalid short link.");
    }

    shortUrl.href = safeShortUrl.href;
    shortUrl.textContent = safeShortUrl.href;
    resultPanel.hidden = false;
    form.reset();
    setStatus("Your short link was created successfully.", "ready");
    window.lucide?.createIcons();
  } catch (error) {
    setStatus(availabilityMessage(error, true), "error");
  } finally {
    submitting = false;
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
    buttonLabel.textContent = "Shorten URL";
  }
});

urlInput.addEventListener("input", () => urlInput.setCustomValidity(""));
copyButton.addEventListener("click", async () => {
  try {
    await copyText(shortUrl.href);
    setStatus("Short link copied to your clipboard.", "ready");
  } catch {
    setStatus("Clipboard access is unavailable in this browser.", "error");
  }
});

document.querySelector("#public-footer-year").textContent = String(new Date().getFullYear());
window.lucide?.createIcons();
checkApiConnection();
