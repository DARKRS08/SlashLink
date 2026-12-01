import { initializeAuth } from "./auth.js";
import { createDashboard } from "./dashboard.js";

const toastRegion = document.querySelector("#toast-region");
let toastTimer;

function notify(message, type = "success") {
  toastRegion.replaceChildren();
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.innerHTML = `<span class="toast-icon">${type === "error" ? "!" : "✓"}</span><span>${escapeHtml(message)}</span>`;
  toastRegion.append(toast);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.remove(), 4000);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

const dashboard = createDashboard({ notify });
const auth = initializeAuth({
  notify,
  onAuthenticated: () => dashboard.loadDashboard(),
  onLoggedOut: () => dashboard.clear()
});

window.addEventListener("linksnap:session-expired", () => {
  auth.showLogin("Your session expired. Please sign in again.");
  dashboard.clear();
});

const sectionNames = {
  dashboard: "Dashboard",
  links: "Links",
  analytics: "Analytics",
  settings: "Settings"
};

function setActiveSection(id) {
  const section = sectionNames[id] ? id : "dashboard";
  document.querySelector("#current-section-name").textContent = sectionNames[section];
  document.querySelectorAll(".nav-item").forEach((item) => {
    const active = item.dataset.section === section;
    item.classList.toggle("active", active);
    if (active) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
  });
}

document.addEventListener("click", (event) => {
  const navLink = event.target.closest("[data-section]");
  if (navLink) {
    const id = navLink.dataset.section;
    if (id) setActiveSection(id);
    closeMobileNav();
  }
});

window.addEventListener("hashchange", () => setActiveSection(location.hash.slice(1)));

const sidebar = document.querySelector("#sidebar");
const backdrop = document.querySelector("#sidebar-backdrop");
const menuButton = document.querySelector("#mobile-menu-button");
const mobileViewport = window.matchMedia("(max-width: 640px)");

function closeMobileNav() {
  sidebar.classList.remove("sidebar-open");
  backdrop.hidden = true;
  sidebar.inert = mobileViewport.matches;
  sidebar.setAttribute("aria-hidden", String(mobileViewport.matches));
  menuButton.setAttribute("aria-expanded", "false");
  menuButton.setAttribute("aria-label", "Open navigation");
}

menuButton.addEventListener("click", () => {
  const open = !sidebar.classList.contains("sidebar-open");
  sidebar.classList.toggle("sidebar-open", open);
  backdrop.hidden = !open;
  sidebar.inert = mobileViewport.matches && !open;
  sidebar.setAttribute("aria-hidden", String(mobileViewport.matches && !open));
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
});
backdrop.addEventListener("click", closeMobileNav);
mobileViewport.addEventListener("change", (event) => {
  const closed = !sidebar.classList.contains("sidebar-open");
  sidebar.inert = event.matches && closed;
  sidebar.setAttribute("aria-hidden", String(event.matches && closed));
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeMobileNav();
});

document.querySelector("#today-label").textContent = new Intl.DateTimeFormat(undefined, {
  weekday: "short", month: "short", day: "numeric"
}).format(new Date());
document.querySelector("#footer-year").textContent = String(new Date().getFullYear());
setActiveSection(location.hash.slice(1));
sidebar.inert = mobileViewport.matches;
sidebar.setAttribute("aria-hidden", String(mobileViewport.matches));
window.lucide?.createIcons();
auth.checkSession();
