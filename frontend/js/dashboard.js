import { api, copyText } from "./api.js";

function formatNumber(value) {
  return new Intl.NumberFormat().format(value || 0);
}

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return `${url.hostname}${url.pathname === "/" ? "" : url.pathname}`;
  } catch {
    return value;
  }
}

function safeHttpHref(value) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function icon(name) {
  return `<i data-lucide="${name}" aria-hidden="true"></i>`;
}

export function createDashboard({ notify }) {
  const body = document.querySelector("#links-table-body");
  const loading = document.querySelector("#links-loading");
  const empty = document.querySelector("#links-empty");
  const error = document.querySelector("#links-error");
  const noResults = document.querySelector("#links-no-results");
  const table = document.querySelector(".links-table");
  const form = document.querySelector("#create-link-form");
  const createButton = document.querySelector("#create-link-button");
  const createdCard = document.querySelector("#created-link");
  const urlInput = document.querySelector("#long-url");
  const aliasInput = document.querySelector("#custom-alias");
  let allLinks = [];
  let deleteTarget = null;
  let searchTimer;
  let linksRequestId = 0;

  async function loadDashboard() {
    await Promise.all([loadStats(), loadLinks()]);
  }

  async function loadStats() {
    try {
      const stats = await api.stats();
      document.querySelector("#stat-total-links").textContent = formatNumber(stats.totalLinks);
      document.querySelector("#stat-total-clicks").textContent = formatNumber(stats.totalClicks);
      document.querySelector("#stat-average-clicks").textContent = formatNumber(stats.averageClicksPerLink);
      document.querySelector("#analytics-total-clicks").textContent = formatNumber(stats.totalClicks);
      document.querySelector("#nav-link-count").textContent = formatNumber(stats.totalLinks);
      document.querySelector("#links-heading-count").textContent = formatNumber(stats.totalLinks);
    } catch (requestError) {
      if (requestError.status === 401) window.dispatchEvent(new CustomEvent("linksnap:session-expired"));
      notify(requestError.status === 401 ? "Your session expired. Please sign in again." : "Could not load dashboard statistics.", "error");
    }
  }

  function renderLinks(links) {
    body.replaceChildren();
    for (const link of links) {
      const row = document.createElement("tr");
      const shortHref = safeHttpHref(link.shortUrl) || "#";
      const destinationHref = safeHttpHref(link.originalUrl);
      const destination = destinationHref
        ? `<a class="destination-link" href="${escapeAttribute(destinationHref)}" target="_blank" rel="noopener noreferrer" title="${escapeAttribute(link.originalUrl)}">${escapeHtml(safeUrl(link.originalUrl))}</a>`
        : `<span class="destination-link" title="Invalid stored destination">${escapeHtml(safeUrl(link.originalUrl))}</span>`;
      row.innerHTML = `
        <td class="short-cell" data-label="Short link">
          <span class="short-cell-icon">${icon("link-2")}</span>
          <a class="short-link" href="${escapeAttribute(shortHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.shortUrl.replace(/^https?:\/\//, ""))}</a>
        </td>
        <td data-label="Destination">${destination}</td>
        <td data-label="Clicks"><span class="click-count">${formatNumber(link.clicks)}</span></td>
        <td data-label="Created"><span class="created-date">${escapeHtml(formatDate(link.createdAt))}</span></td>
        <td class="actions-cell" data-label="Actions"><div class="row-actions">
          <button class="icon-button row-action" type="button" data-action="copy" data-code="${escapeAttribute(link.shortCode)}" aria-label="Copy ${escapeAttribute(link.shortUrl)}" title="Copy link">${icon("copy")}</button>
          <a class="icon-button row-action" href="${escapeAttribute(shortHref)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${escapeAttribute(link.shortUrl)}" title="Open link">${icon("external-link")}</a>
          <button class="icon-button row-action delete-action" type="button" data-action="delete" data-code="${escapeAttribute(link.shortCode)}" aria-label="Delete ${escapeAttribute(link.shortUrl)}" title="Delete link">${icon("trash-2")}</button>
        </div></td>`;
      body.append(row);
    }
    window.lucide?.createIcons();
    document.querySelector("#table-result-count").textContent = `Showing ${links.length} ${links.length === 1 ? "link" : "links"}`;
    renderTopLinks(allLinks);
  }

  function renderStates({ isLoading = false, hasError = false, resultCount = 0, totalCount = 0 } = {}) {
    loading.hidden = !isLoading;
    error.hidden = !hasError;
    empty.hidden = isLoading || hasError || totalCount > 0;
    noResults.hidden = isLoading || hasError || totalCount === 0 || resultCount > 0;
    table.hidden = isLoading || hasError || (totalCount === 0);
    document.querySelector(".table-footer").hidden = isLoading || hasError || totalCount === 0;
  }

  async function loadLinks() {
    const requestId = ++linksRequestId;
    renderStates({ isLoading: true });
    try {
      const sort = document.querySelector("#link-sort").value;
      const search = document.querySelector("#link-search").value.trim();
      const [result, fullResult] = await Promise.all([
        api.links(sort, search),
        search ? api.links(sort, "") : Promise.resolve(null)
      ]);
      if (requestId !== linksRequestId) return;
      allLinks = fullResult ? fullResult.links : result.links;
      renderLinks(result.links);
      renderStates({ resultCount: result.links.length, totalCount: allLinks.length });
    } catch (requestError) {
      if (requestId !== linksRequestId) return;
      renderStates({ hasError: true });
      if (requestError.status === 401) window.dispatchEvent(new CustomEvent("linksnap:session-expired"));
      else notify("Could not load your links. Check your connection and try again.", "error");
    }
  }

  function renderTopLinks(links) {
    const list = document.querySelector("#top-links-list");
    const top = [...links].sort((a, b) => b.clicks - a.clicks).filter((link) => link.clicks > 0).slice(0, 5);
    list.replaceChildren();
    document.querySelector("#top-links-empty").hidden = top.length > 0;
    top.forEach((link, index) => {
      const item = document.createElement("li");
      item.innerHTML = `<span class="top-rank">${String(index + 1).padStart(2, "0")}</span><span class="top-link-name"><strong>${escapeHtml(link.shortCode)}</strong><span>${escapeHtml(safeUrl(link.originalUrl))}</span></span><span class="top-clicks">${formatNumber(link.clicks)} <small>clicks</small></span>`;
      list.append(item);
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const urlInput = document.querySelector("#long-url");
    const aliasInput = document.querySelector("#custom-alias");
    const destination = urlInput.value.trim();
    const customCode = aliasInput.value.trim();
    let parsed;
    try {
      parsed = new URL(destination);
    } catch {
      urlInput.setCustomValidity("Enter a complete URL beginning with http:// or https://.");
      urlInput.reportValidity();
      return;
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      urlInput.setCustomValidity("Only HTTP and HTTPS links are supported.");
      urlInput.reportValidity();
      return;
    }
    urlInput.setCustomValidity("");
    if (customCode && !/^[a-zA-Z0-9_-]{3,32}$/.test(customCode)) {
      aliasInput.setCustomValidity("Use 3–32 letters, numbers, hyphens, or underscores.");
      aliasInput.reportValidity();
      return;
    }
    aliasInput.setCustomValidity("");

    createButton.disabled = true;
    createButton.setAttribute("aria-busy", "true");
    createButton.querySelector(".button-label").textContent = "Creating…";
    try {
      const result = await api.createLink(destination, customCode);
      const link = result.link;
      document.querySelector("#created-destination").textContent = safeUrl(link.originalUrl);
      const createdUrl = document.querySelector("#created-short-url");
      createdUrl.href = link.shortUrl;
      createdUrl.textContent = link.shortUrl;
      createdCard.hidden = false;
      form.reset();
      notify("Short link created.", "success");
      await loadDashboard();
    } catch (requestError) {
      if (requestError.status === 401) window.dispatchEvent(new CustomEvent("linksnap:session-expired"));
      notify(requestError.message || "Could not create this link.", "error");
    } finally {
      createButton.disabled = false;
      createButton.removeAttribute("aria-busy");
      createButton.querySelector(".button-label").textContent = "Shorten URL";
    }
  });

  document.querySelector("#copy-created-link").addEventListener("click", async () => {
    const url = document.querySelector("#created-short-url").href;
    try {
      await copyText(url);
      notify("Short link copied to clipboard.", "success");
    } catch {
      notify("Clipboard access is unavailable in this browser.", "error");
    }
  });

  document.querySelector("#dismiss-created-link").addEventListener("click", () => {
    createdCard.hidden = true;
  });

  document.querySelector("#link-search").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadLinks, 250);
  });
  document.querySelector("#link-sort").addEventListener("change", loadLinks);
  document.querySelector("#retry-links").addEventListener("click", loadLinks);

  body.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const code = button.dataset.code;
    if (button.dataset.action === "copy") {
      const link = allLinks.find((item) => item.shortCode === code);
      if (!link) return;
      try {
        await copyText(link.shortUrl);
        notify("Short link copied to clipboard.", "success");
      } catch {
        notify("Clipboard access is unavailable in this browser.", "error");
      }
    } else if (button.dataset.action === "delete") {
      deleteTarget = code;
      document.querySelector("#delete-dialog").showModal();
    }
  });

  document.querySelector("#cancel-delete").addEventListener("click", () => {
    document.querySelector("#delete-dialog").close();
    deleteTarget = null;
  });
  document.querySelector("#confirm-delete").addEventListener("click", async () => {
    if (!deleteTarget) return;
    const button = document.querySelector("#confirm-delete");
    button.disabled = true;
    button.querySelector(".button-label").textContent = "Deleting…";
    try {
      await api.deleteLink(deleteTarget);
      document.querySelector("#delete-dialog").close();
      notify("Link deleted.", "success");
      deleteTarget = null;
      await loadDashboard();
    } catch (requestError) {
      notify(requestError.message || "Could not delete this link.", "error");
    } finally {
      button.disabled = false;
      button.querySelector(".button-label").textContent = "Delete link";
    }
  });

  document.querySelector("#delete-dialog").addEventListener("click", (event) => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });

  document.querySelector("#settings-base-url").textContent = api.baseUrl || "Same-origin API";

  urlInput.addEventListener("input", () => urlInput.setCustomValidity(""));
  aliasInput.addEventListener("input", () => aliasInput.setCustomValidity(""));

  return {
    loadDashboard,
    clear() {
      allLinks = [];
      body.replaceChildren();
      renderTopLinks([]);
    }
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function escapeAttribute(value) {
  return escapeHtml(value);
}
