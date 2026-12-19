const __dict = window.I18N || {};
const __esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const __t  = s => (Object.prototype.hasOwnProperty.call(__dict, s) && __dict[s]) || s;
const __th = s => __esc(__t(s));
const csrfToken = document.querySelector('meta[name="csrf-token"]').getAttribute("content");

const searchInput = document.querySelector(".nav-search");
const mainContent = document.getElementById("main-content");
const resultsContainer = document.getElementById("community-search-results");
const scrollWrapEl = document.getElementById("scroll-wrap");

function getScrollTop() {
  return scrollWrapEl ? scrollWrapEl.scrollTop : window.scrollY;
}

function setScrollTop(y) {
  if (scrollWrapEl) {
    scrollWrapEl.scrollTop = y;
  } else {
    window.scrollTo(0, y);
  }
}

function scrollToTop() {
  setScrollTop(0);
}

function communityBadge(c) {
  if ((c.slug || "").toLowerCase() === "gleyo") return __t("Official");
  if (c.is_paid) return __t("Verified");
  return "";
}

function communityCardHTML(c, eager = false) {
  const about = c.about && String(c.about).trim();
  const badge = communityBadge(c);
  return `
    <a href="${c.url}" class="spotlight-link" data-key="${__esc(c.url)}">
      <div class="spotlight-card">
        <div class="spotlight-image">
          <img src="${c.logo}" ${eager ? 'loading="eager" decoding="async"' : 'loading="lazy"'} alt="${c.name}">
        </div>
        <div class="spotlight-content">
          <h3>${c.name}</h3>
          ${about ? `<p>${about}</p>` : ""}
          ${badge ? `<span class="comm-badge">${badge}</span>` : ""}
        </div>
      </div>
    </a>`;
}

function communityCardElement(c) {
  const tpl = document.createElement("template");
  tpl.innerHTML = communityCardHTML(c, true).trim();
  return tpl.content.firstElementChild;
}

// Updates the grid in place so cards that are still in the results
// keep their DOM nodes (and already-loaded images) instead of being rebuilt.
function renderSearchResults(container, list) {
  let grid = container.querySelector(":scope > .community-grid");

  if (!grid) {
    container.innerHTML = "";
    grid = document.createElement("div");
    grid.className = "community-grid";
    container.appendChild(grid);
  }

  const existing = new Map();
  grid.querySelectorAll(":scope > a[data-key]").forEach(el => {
    existing.set(el.dataset.key, el);
  });

  const wanted = new Set();
  let ref = grid.firstElementChild;

  list.forEach(c => {
    const key = String(c.url);
    wanted.add(key);

    let el = existing.get(key);
    if (!el) el = communityCardElement(c);

    if (el === ref) {
      ref = ref.nextElementSibling;
    } else {
      grid.insertBefore(el, ref);
    }
  });

  existing.forEach((el, key) => {
    if (!wanted.has(key)) el.remove();
  });
}

if (searchInput) {
  let searchActive = false;
  let searchRequestId = 0;
  let savedScrollTop = 0;
  let debounceTimer = null;
  let abortCtrl = null;
  const searchCache = new Map();
  const SEARCH_DEBOUNCE_MS = 250;

  function restoreScroll() {
    // set it right away, then once more after the browser has laid out the page again
    setScrollTop(savedScrollTop);
    requestAnimationFrame(() => setScrollTop(savedScrollTop));
  }

  function showMessage(key) {
    resultsContainer.innerHTML = "<p>" + __th(key) + "</p>";
  }

  function showResults(data) {
    if (!data || data.length === 0) {
      showMessage("No communities found.");
      return;
    }
    renderSearchResults(resultsContainer, data);
  }

  async function runSearch(query, requestId) {
    if (abortCtrl) abortCtrl.abort();
    abortCtrl = new AbortController();

    try {
      const res = await fetch(`/api/search-communities?q=${encodeURIComponent(query)}`, {
        signal: abortCtrl.signal
      });
      const data = await res.json();

      if (requestId !== searchRequestId) return;

      searchCache.set(query, data);
      showResults(data);
    } catch (err) {
      if (err && err.name === "AbortError") return;
      console.error(err);
      if (requestId === searchRequestId) {
        showMessage("Unable to search communities.");
      }
    }
  }

  searchInput.addEventListener("input", () => {
    const query = searchInput.value.trim();
    const requestId = ++searchRequestId;

    clearTimeout(debounceTimer);

    if (query.length === 0) {
      if (abortCtrl) abortCtrl.abort();
      const wasActive = searchActive;
      searchActive = false;
      mainContent.style.display = "block";
      resultsContainer.style.display = "none";
      resultsContainer.innerHTML = "";
      if (wasActive) restoreScroll();
      return;
    }

    if (!searchActive) {
      searchActive = true;
      savedScrollTop = getScrollTop();
      mainContent.style.display = "none";
      resultsContainer.style.display = "block";
      scrollToTop();
    } else {
      mainContent.style.display = "none";
      resultsContainer.style.display = "block";
    }

    // same query typed before: show instantly, no fetch
    if (searchCache.has(query)) {
      if (abortCtrl) abortCtrl.abort();
      showResults(searchCache.get(query));
      return;
    }

    // old results stay on screen until the new ones arrive
    debounceTimer = setTimeout(() => runSearch(query, requestId), SEARCH_DEBOUNCE_MS);
  });
}

function handleProfileClick() {
  if (window.innerWidth <= 768) {
    openSheet();
  } else {
    toggleDropdown();
  }
}

function toggleDropdown() {
  const dropdown = document.getElementById("profile-dropdown");
  const trigger = document.getElementById("profile-trigger");
  if (!trigger || !dropdown) return;
  const rect = trigger.getBoundingClientRect();
  if (dropdown.style.display === "flex") { dropdown.style.display = "none"; return; }
  dropdown.style.display = "flex";
  dropdown.style.top = rect.bottom + 8 + "px";
  dropdown.style.left = rect.right - 210 + "px";
}

window.addEventListener("click", function (e) {
  const trigger = document.getElementById("profile-trigger");
  const dropdown = document.getElementById("profile-dropdown");
  if (!trigger || !dropdown) return;
  if (!trigger.contains(e.target) && !dropdown.contains(e.target)) dropdown.style.display = "none";
});

function openSheet() {
  const overlay = document.getElementById("sheet-overlay");
  const sheet = document.getElementById("bottom-sheet");
  if (!sheet) return;
  document.body.style.overflow = "hidden";
  if (overlay) { overlay.style.display = "block"; requestAnimationFrame(() => overlay.classList.add("open")); }
  requestAnimationFrame(() => sheet.classList.add("open"));
}

function closeSheet() {
  const overlay = document.getElementById("sheet-overlay");
  const sheet = document.getElementById("bottom-sheet");
  if (!sheet) return;
  document.body.style.overflow = "";
  sheet.classList.remove("open");
  if (overlay) {
    overlay.classList.remove("open");
    setTimeout(() => { if (overlay) overlay.style.display = "none"; }, 300);
  }
}


window.addEventListener("resize", () => {
  if (window.innerWidth > 768) closeSheet();
});

function saveAccountBackRoute() {
  let path = window.location.pathname + window.location.search;
  if (path.includes("/settings")) path = "/";
  sessionStorage.setItem("accountBackRoute", path);
}

async function logoutUser(url) {
  await fetch(url, {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRFToken": csrfToken }
  });

  sessionStorage.removeItem("push_dismissed");
  window.location.replace("/login");
}

function handleScroll() {
  const scrollY = scrollWrapEl ? scrollWrapEl.scrollTop : window.scrollY;

  document.querySelectorAll(".parallax").forEach(el => {
    const speed = el.dataset.speed || 0.2;
    el.style.transform = `translateY(${scrollY * speed}px)`;
  });

  const nav = document.querySelector(".top-nav");
  if (nav) nav.style.background = scrollY > 20 ? "rgba(11,11,18,0.95)" : "rgba(11,11,18,0.78)";
}

if (scrollWrapEl) {
  scrollWrapEl.addEventListener("scroll", handleScroll);
} else {
  window.addEventListener("scroll", handleScroll);
}

function showToast(msg, type = "error") {
  document.querySelectorAll(".toast").forEach(t => t.remove());

  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.textContent = msg;
  document.body.appendChild(t);

  requestAnimationFrame(() => t.classList.add("show"));

  setTimeout(() => {
    t.classList.remove("show");
    setTimeout(() => t.remove(), 300);
  }, 2600);
}

function showError(msg) {
  showToast(msg, "error");
}

function showSuccess(msg) {
  showToast(msg, "success");
}

const topNav = document.querySelector(".top-nav");

if (topNav) {
  let isPressing = false;

  topNav.addEventListener("pointerdown", () => {
    if (window.innerWidth > 768) return;
    isPressing = true;
    topNav.classList.remove("bounce-out");
    topNav.classList.add("pressing");
  });

  const release = () => {
    if (!isPressing) return;
    isPressing = false;
    topNav.classList.remove("pressing");
    void topNav.offsetWidth;
    topNav.classList.add("bounce-out");
  };

  topNav.addEventListener("pointerup", release);
  topNav.addEventListener("pointercancel", release);
  topNav.addEventListener("pointerleave", release);

  window.addEventListener("load", () => {
    if (window.innerWidth > 768) return;
    if (isPressing || topNav.classList.contains("pressing")) return;
    if (topNav.classList.contains("bounce-out")) return;

    void topNav.offsetWidth;
    topNav.classList.add("bounce-out");
  });
}

const revealObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => { if (entry.isIntersecting) entry.target.classList.add("active"); });
}, { threshold: 0.12 });
document.querySelectorAll(".reveal").forEach(el => revealObserver.observe(el));



const featuredContainer = document.getElementById("featured-communities");

function renderCommunitySkeletons(count = 4) {
  if (!featuredContainer) return;

  featuredContainer.innerHTML = "";

  for (let i = 0; i < count; i++) {
    featuredContainer.insertAdjacentHTML(
      "beforeend",
      `
      <div class="spotlight-card skeleton">
        <div class="spotlight-image skeleton-box"></div>

        <div class="spotlight-content">
          <div class="skeleton-line short"></div>
          <div class="skeleton-line"></div>
          <div class="skeleton-pill"></div>
        </div>
      </div>
      `
    );
  }
}

async function loadFeaturedCommunities() {
  if (!featuredContainer) return;

  renderCommunitySkeletons();

  try {
    const res = await fetch("/api/public/communities");
    const communities = await res.json();

    featuredContainer.innerHTML = "";

    communities.forEach(c => {
      featuredContainer.insertAdjacentHTML("beforeend", communityCardHTML(c));
    });

  } catch (err) {
    console.error(err);

    featuredContainer.innerHTML =
      "<p>" + __th("Unable to load communities.") + "</p>";
  }
}

function closeAllLangDD(except) {
  document.querySelectorAll("[data-lang-dd].open").forEach(dd => {
    if (dd === except) return;
    dd.classList.remove("open");
    dd.querySelector(".lang-dd-trigger").setAttribute("aria-expanded", "false");
  });
}

document.addEventListener("click", e => {
  const trigger = e.target.closest(".lang-dd-trigger");
  const item = e.target.closest(".lang-dd-item");
  const dd = e.target.closest("[data-lang-dd]");

  if (trigger && dd) {
    const open = !dd.classList.contains("open");
    closeAllLangDD(dd);
    dd.classList.toggle("open", open);
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
    return;
  }

  if (item) {
    const code = item.dataset.lang; 
    window.location.href = `/set-language/${code}?next=${encodeURIComponent(location.pathname)}`;
    return;
  }

  closeAllLangDD(); 
});

document.addEventListener("scroll", e => {
  if (e.target.closest && e.target.closest(".lang-dd-menu")) return;
  closeAllLangDD();
}, { passive: true, capture: true });

document.addEventListener("keydown", e => {
  if (e.key === "Escape") closeAllLangDD();
});

(function initSheetDrag() {
  const sheet = document.getElementById("bottom-sheet");
  if (!sheet) return;

  const zones = sheet.querySelectorAll(".sheet-handle, .sheet-header");
  let startY = 0, dy = 0, startT = 0, dragging = false;

  function onDown(e) {
   
    if (e.target.closest(".sheet-close")) return;
    dragging = true;
    startY = e.clientY;
    startT = performance.now();
    dy = 0;
    sheet.style.transition = "none";
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onMove(e) {
    if (!dragging) return;
    dy = Math.max(0, e.clientY - startY); 
    sheet.style.transform = `translateY(${dy}px)`;
  }

  function onUp() {
    if (!dragging) return;
    dragging = false;

    const velocity = dy / (performance.now() - startT);  
    const shouldClose = dy > sheet.offsetHeight * 0.3 || velocity > 0.6;

    sheet.style.transition = "";  

    if (shouldClose) {
      sheet.style.transform = "translateY(100%)";
      closeSheet();
      setTimeout(() => { sheet.style.transform = ""; }, 400);
    } else {
      sheet.style.transform = "";  
    }
  }

  zones.forEach(z => {
    z.addEventListener("pointerdown", onDown);
    z.addEventListener("pointermove", onMove);
    z.addEventListener("pointerup", onUp);
    z.addEventListener("pointercancel", onUp);
  });
})();

window.addEventListener("load", () => {
  loadFeaturedCommunities();
});