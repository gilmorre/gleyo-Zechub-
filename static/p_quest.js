(function () {

const I18N_FALLBACK = {};   

function i18nDict() {
  if (window.__I18N__) return window.__I18N__;
  const el = document.getElementById("pquest-i18n");
  if (el) {
    try { return (window.__I18N__ = JSON.parse(el.textContent)); } catch (e) {}
  }
  return I18N_FALLBACK;
}

function __t(str) {
  const d = i18nDict();
  return Object.prototype.hasOwnProperty.call(d, str) && d[str] ? d[str] : str;
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function __th(str) { return escapeHtml(__t(str)); }

let controller = null;
let __CHV_HOOK_BOUND__ = false;
window.__IN_POPSTATE__ = false;


function hookCoinHolderVoteTasksOnce(){
  if (__CHV_HOOK_BOUND__) return;
  __CHV_HOOK_BOUND__ = true;
  hookCoinHolderVoteTasks(document);
}
async function LetsitQuestUp() {
  controller?.abort();
  controller = new AbortController();
  bindShowInviteDelegate();
  bindSocialConnectNext(); 

  document.addEventListener("click", async (e) => {
    const claimBtn = e.target.closest("#claim-task");
    if (!claimBtn) return;

    if (claimBtn.hasAttribute("disabled")) return;
    if (window.__CLAIM_LIMIT_REACHED__) return; 

    claimBtn.setAttribute("disabled", "true");
    claimBtn.style.cursor = "wait";

    const subquestId = claimBtn.dataset.subquestId;

    handleClaim(subquestId, claimBtn);
  }, { signal: controller.signal });
  renderQuestSkeleton(4);

  const mode = detectSprintMode();
  window.__SPRINT_MODE__ = mode;

  await loadAllQuests();

  // ✅ now DOM exists
  setSprintModeUI(mode);
  startLockWatcher();  
}

function getSubquestRank(sq){
  if (sq.is_completed) return 2;
  if (computeLockState(sq)) return 1;
  return 0;
}

function escapeHtmlChv(str = ""){
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


window.__SPRINT_MODE__ = "all";
window.__QUEST_FILTER_STATE__ = {}; 
window.__SCROLL_MEMORY__ = {
  all: 0,
  sprint: 0
};






  window.__QUEST_MODE__ = "{{ quest_mode }}";
function detectSprintMode(){
  const q = window.__QUEST_MODE__;
  if (q === "sprint" || q === "all") return q;
  const path = window.location.pathname.replace(/\/+$/, "");
  return path.endsWith("/quest/sprint") ? "sprint" : "all";
}

const calendarSvg = `
  <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" fill="none"
      stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round">
    <rect x="3" y="4" width="18" height="17" rx="4" ry="4"/>
    <line x1="7.25" y1="2.5" x2="7.25" y2="5.5" />
    <line x1="15.25" y1="2.5" x2="15.25" y2="5.5" />
    <line x1="6" y1="9" x2="18" y2="9" />
    <circle cx="8" cy="13" r="0.4" fill="currentColor"/>
    <circle cx="12" cy="13" r="0.4" fill="currentColor"/>
    <circle cx="16" cy="13" r="0.4" fill="currentColor"/>
    <circle cx="8" cy="16.5" r="0.4" fill="currentColor"/>
    <circle cx="12" cy="16.5" r="0.4" fill="currentColor"/>
    <circle cx="16" cy="16.5" r="0.4" fill="currentColor"/>
  </svg>
`;


function formatQuestDateRange(startIso, endIso, tz){
  if(!startIso || !endIso) return "";

  const start = parseUtc(startIso);
  const end   = parseUtc(endIso);
  if(!start || !end || isNaN(start) || isNaN(end)) return "";

  // fall back to the viewer's browser timezone if none stored
  const zone = tz || Intl.DateTimeFormat().resolvedOptions().timeZone;

  const partsFor = (date) => {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    });
    const out = {};
    fmt.formatToParts(date).forEach(p => { out[p.type] = p.value; });
    return out; // { day, month, year, hour, minute }
  };

  const offsetFor = (date) => {
    try {
      const offParts = new Intl.DateTimeFormat("en-US", {
        timeZone: zone,
        timeZoneName: "shortOffset"
      }).formatToParts(date);
      const tzPart = offParts.find(p => p.type === "timeZoneName");
      return tzPart ? tzPart.value.replace("GMT", "UTC") : "";
    } catch (err) {
      return "";
    }
  };

  const s = partsFor(start);
  const e = partsFor(end);

  const sameYear  = s.year === e.year;
  const sameMonth = sameYear && s.month === e.month;

  // "Sep 15 2026 23:00"
  const startLabel = `${s.month} ${s.day} ${s.year} ${s.hour}:${s.minute}`;

  let endLabel;
  if (sameMonth) {
    endLabel = `${e.month} ${e.day} ${e.hour}:${e.minute}`;
  } else if (sameYear) {
    endLabel = `${e.month} ${e.day} ${e.hour}:${e.minute}`;
  } else {
    endLabel = `${e.month} ${e.day} ${e.year} ${e.hour}:${e.minute}`;
  }

  const startOffset = offsetFor(start);
  const endOffset   = offsetFor(end);

  // DST changed mid-range → show both offsets, otherwise just one
  let offsetLabel = "";
  if (startOffset && endOffset) {
    offsetLabel = startOffset === endOffset
      ? startOffset
      : `${startOffset} / ${endOffset}`;
  } else {
    offsetLabel = startOffset || endOffset || "";
  }

  return `${startLabel} - ${endLabel}${offsetLabel ? " " + offsetLabel : ""}`;
}

function getVoteTimeState(subquest){
  const now = Date.now();

  if (subquest.vote_start_date) {
    const start = parseUtc(subquest.vote_start_date);
    if (start && !isNaN(start) && now < start.getTime()) {
      return { state: "not_started", until: start };
    }
  }

  if (subquest.vote_end_date) {
    const end = parseUtc(subquest.vote_end_date);
    if (end && !isNaN(end) && now > end.getTime()) {
      return { state: "ended", until: end };
    }
  }

  return { state: "active", until: null };
}

window.copyInviteLink = copyInviteLink

async function copyInviteLink(btn) {
  const link = btn.dataset.copyLink;
  if (!link) return;

  try {
    await navigator.clipboard.writeText(link);

    const originalText = btn.innerText;
    btn.innerText = __t("Copied");

    setTimeout(() => {
      btn.innerText = originalText;
    }, 1500);

  } catch (err) {
    console.error("Copy failed:", err);
  }
}

function updateURL(mode){
  if (window.__IN_POPSTATE__) return; 
  const slug = communitySlug;
  const path = window.location.pathname.replace(/\/+$/, "");

  // 🔥 If inside quest/subquest route → DO NOT TOUCH URL
  // pattern: /slug/quest/<uuid>/<uuid>
  const deepRoutePattern = new RegExp(`^/${slug}/quest/[^/]+/[^/]+$`);

  if (deepRoutePattern.test(path)) {
    return; // ⛔ stop URL rewriting
  }

  // normal list routes only
  let newPath = `/${slug}/quest`;

  if (mode === "sprint") {
    newPath = `/${slug}/quest/sprint`;
  }

  // 🔥 only push if different
  if (newPath !== path) {
    window.history.pushState({ sprint: mode }, "", newPath);
  }
}

function saveScrollPosition(){
  const panel = document.getElementById("quests-root"); // right-panel
  if(!panel) return;

  window.__SCROLL_MEMORY__[window.__SPRINT_MODE__] = panel.scrollTop;
}

function restoreScrollPosition(mode){
  const panel = document.getElementById("quests-root");
  if(!panel) return;

  const pos = window.__SCROLL_MEMORY__[mode] || 0;

  requestAnimationFrame(()=>{
    panel.scrollTop = pos;
  });
}


function ensureBackHeader(){
  const container = document.querySelector(".quest-complete");
  if (!container || container.querySelector(".backto-main-quest-sec")) return;

  let wrap = container.querySelector(".quest-content");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.className = "quest-content";
    while (container.firstChild) wrap.appendChild(container.firstChild);
    container.appendChild(wrap);
  }

  wrap.insertAdjacentHTML("afterbegin", renderBackHeader());
  renderMobileModuleStrip();
  syncMobileModuleActive();
}

function parseQuestRoute(){
  const path = window.location.pathname.replace(/\/+$/, "");
  const m = path.match(new RegExp(`^/${communitySlug}/quest/([^/]+)/([^/]+)$`));
  return m ? { questUUID: m[1], subUUID: m[2] } : null;
}

function modeFromPath(){
  const path = window.location.pathname.replace(/\/+$/, "");
  return path.endsWith("/quest/sprint") ? "sprint" : "all";
}


window.addEventListener("popstate", async () => {
  console.log("[popstate] fired →", location.pathname);
  window.__IN_POPSTATE__ = true;
  try {
    const route = parseQuestRoute();
    console.log("[popstate] route:", route, "slug:", communitySlug);

    if (route) {
      const { questUUID, subUUID } = route;

      const box =
        getScopeBoxes().find(b =>
          b.dataset.quest === questUUID && b.dataset.subquest === subUUID
        ) ||
        document.querySelector(
          `.preview-box[data-quest="${questUUID}"][data-subquest="${subUUID}"]`
        );

      console.log("[popstate] box:", box, "| fetchLock:", window.__FETCH_LOCK__, "| active:", window.__ACTIVE_SUBQUEST__);

      if (!box) return;
 
      window.__FETCH_LOCK__ = false;
      window.__ACTIVE_SUBQUEST__ = null;

      await routeToSubquest(box);
      console.log("[popstate] routeToSubquest done");
      scrollToSubquestByUUID(subUUID);
      return;
    }

    closeQuestPanel();
    const mode = modeFromPath();
    if (mode !== window.__SPRINT_MODE__) setSprintModeUI(mode);
  } catch (err) {
    console.error("[popstate] error:", err);
  } finally {
    window.__IN_POPSTATE__ = false;
  }
});

function handleSprintEmptyState(){
  const root = document.getElementById("quests-root");
  const ModuleNav = document.querySelector(".module-nav-bar");
  if (!window.__QUEST_CACHE__?.length) {
    document.getElementById("sprint-empty-state")?.remove();
    return;
  }
  const visibleModules = [...document.querySelectorAll(".all-content")]
    .filter(m => !m.classList.contains("module-hidden"));

  let emptyBox = document.getElementById("sprint-empty-state");

  if (visibleModules.length === 0 && window.__SPRINT_MODE__ === "sprint") {

    if (ModuleNav) ModuleNav.style.display = "none";

    if (!emptyBox) {
      emptyBox = document.createElement("div");
      emptyBox.id = "sprint-empty-state";
      emptyBox.className = "sprint-empty-state";

      emptyBox.innerHTML = `
        <div class="sprint-empty-image-wrap">
          <img draggable="false"
            src="https://zupdpwnloewdkjqsymdm.supabase.co/storage/v1/object/public/uploads/5/channels/21/6dd99c1a-8114-4b01-b54e-52ecdbf2af1a.png"
            class="sprint-empty-image"
            alt="Empty sprint"
          />
        </div>
      `;

      root.appendChild(emptyBox);
    }

  } else {

    if (ModuleNav) ModuleNav.style.display = "";

    if (emptyBox) emptyBox.remove();
  }
}


function applySprintFilter(mode){

  // ✅ SAVE CURRENT MODE SCROLL
  saveScrollPosition();

  window.__SPRINT_MODE__ = mode;

  const wrapper = document.querySelector(".sprint-view-wrapper");
  const modules = document.querySelectorAll(".all-content");

  modules.forEach(module => {
    const subquests = module.querySelectorAll(".preview-box");

    let sprintCount = 0;

    subquests.forEach(box => {
      const questUUID = box.dataset.quest;
      const subUUID   = box.dataset.subquest;

      const quest = window.__QUEST_CACHE__?.find(q => q.uuid === questUUID);
      if (!quest) return;

      const sq = quest.subquests.find(s => s.uuid === subUUID);
      if (!sq) return;

      if (mode === "all") {
        box.classList.remove("sprint-hidden");
        return;
      }

      if (sq.is_in_current_sprint) {
        box.classList.remove("sprint-hidden");
        sprintCount++;
      } else {
        box.classList.add("sprint-hidden");
      }
    });

    if (mode === "sprint") {
      if (sprintCount === 0) {
        module.classList.add("module-hidden");
      } else {
        module.classList.remove("module-hidden");
      }
    } else {
      module.classList.remove("module-hidden");
    }
  });

  syncModuleNavWithSprint();   
  handleSprintEmptyState();
  updateURL(mode); 

  syncMobileModuleActive();

  restoreScrollPosition(mode);
}




function showGlobalEmptyState(){
  const root = document.getElementById("quests-root");


    emptyBox = document.createElement("div");
    emptyBox.id = "sprint-empty-state";
    emptyBox.className = "sprint-empty-state";

    emptyBox.innerHTML = `
      <div class="sprint-empty-image-wrap">
        <img 
          src="http://zupdpwnloewdkjqsymdm.supabase.co/storage/v1/object/public/uploads/5/channels/21/6dd99c1a-8114-4b01-b54e-52ecdbf2af1a.png"
          class="sprint-empty-image"
          alt="Empty state"
        />
      </div>
    `;

    root.appendChild(emptyBox);
}


function initSprintSwipe(){
  if (window.innerWidth > 767) return;

  const root = document.getElementById("quests-root");
  if (!root) return;

  let startX = 0;
  let startY = 0;
  let currentX = 0;
  let dragging = false;
  let isSwipe = false;

  const SWIPE_START_THRESHOLD = 12;   // px before it's considered a swipe
  const SWIPE_TRIGGER = 60;           // px to trigger mode change

  // zones where swipe must NOT trigger sprint switching
  function isBlockedArea(target){
    return (
      target.closest(".sprint-switch-wrap") ||
      target.closest(".module-nav-bar")
    );
  }

  root.addEventListener("touchstart", e=>{
    if (isBlockedArea(e.target)) return; // ❌ block

    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    currentX = startX;
    dragging = true;
    isSwipe = false;
  }, { passive: true });

  root.addEventListener("touchmove", e=>{
    if (!dragging) return;
    if (isBlockedArea(e.target)) return; // ❌ block

    const x = e.touches[0].clientX;
    const y = e.touches[0].clientY;

    const dx = x - startX;
    const dy = y - startY;

    // Only treat as swipe if horizontal intent is clear
    if (!isSwipe) {
      if (Math.abs(dx) > SWIPE_START_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
        isSwipe = true;   // ✅ confirmed horizontal swipe
      } else {
        return; // still scroll / tap
      }
    }

    currentX = x;
  }, { passive: true });

  root.addEventListener("touchend", ()=>{
    if (!dragging) return;
    dragging = false;

    if (!isSwipe) return; // tap / scroll → ignore

    const diff = currentX - startX;

    if (diff < -SWIPE_TRIGGER) {
      // swipe left → sprint
      setSprintModeUI("sprint");
    } 
    else if (diff > SWIPE_TRIGGER) {
      // swipe right → all
      setSprintModeUI("all");
    }
  });
}




function setSprintModeUI(mode){
  const tabs = document.querySelectorAll(".sprint-tab");
  const pill = document.querySelector(".sprint-pill");

  tabs.forEach((t,i)=>{
    if(t.dataset.mode === mode){
      t.classList.add("active");
      pill.style.transform = `translateX(${i * 100}%)`;
    }else{
      t.classList.remove("active");
    }
  });

  // 🔥 sync URL

  applySprintFilter(mode);
}



async function scrollToSubquestByUUID(subquestUUID) {
  if (!subquestUUID) return;

  // ✅ real scroll container
  const container = document.querySelector(".right-panel"); // #quests-root parent
  if (!container) return;

  // ✅ target by uuid
  const target = container.querySelector(
    `.preview-box[data-subquest="${subquestUUID}"]`
  );

  if (!target) {
    console.warn("❌ Subquest not found for scroll:", subquestUUID);
    return;
  }

  // Remove old highlights
  container.querySelectorAll(".flash-highlight").forEach(el => {
    el.classList.remove("flash-highlight");
  });

  // Geometry-based scroll (layout-safe)
  const containerRect = container.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();

  const scrollTop =
    container.scrollTop +
    (targetRect.top - containerRect.top) -
    container.clientHeight / 2 +
    target.clientHeight / 2;

  container.scrollTo({
    top: scrollTop,
    behavior: "smooth"
  });

  // Highlight
  requestAnimationFrame(() => {
    target.classList.add("flash-highlight");

    setTimeout(() => {
      target.classList.remove("flash-highlight");
    }, 1200);
  });
}

function getLayoutRoot(){
  return document.querySelector(".module-nav-displayer");
}


function showGlobalEmptyState() {
  const root = document.getElementById("quests-root");

  root.innerHTML = `
    <div class="empty-state">
      
      <div class="empty-svg">
        <svg viewBox="0 0 200 200">
          
          <!-- orbit circle -->
          <circle cx="100" cy="100" r="60" class="orbit"></circle>

          <!-- moving dot -->
          <circle cx="100" cy="40" r="6" class="dot"></circle>

          <!-- center pulse -->
          <circle cx="100" cy="100" r="12" class="pulse"></circle>

        </svg>
      </div>

      <h3>${__th("No quests yet")}</h3>
      <p>${__th("When quests are created, they’ll show up here.")}</p>

    </div>
  `;
}


function removeClaimLimitModal(){
  document.querySelectorAll(".claim-limit-overlay").forEach(el => el.remove());
  window.__CLAIM_LIMIT_REACHED__ = false;
    initResponsivePreviewGrid();

}

function injectClaimLimitModal(data){
  console.log("claim_limit:", data?.claim_limit); 
  removeClaimLimitModal();

  const cl = data?.claim_limit;
  if (!cl || !cl.reached) return;

  const host = document.getElementById("inject-main-card");
  if (!host) return;

  window.__CLAIM_LIMIT_REACHED__ = true;

  if (getComputedStyle(host).position === "static") {
    host.style.position = "relative";
  }

  const canManage = !!cl.can_manage;

  const overlay = document.createElement("div");
  overlay.className = "claim-limit-overlay";
  overlay.innerHTML = `
    <div class="claim-limit-modal" role="dialog" aria-modal="true">
      <div class="claim-limit-title">${__th("Claim limit reached")}</div>
      <div class="claim-limit-text">
        ${escapeHtmlChv(cl.message || "This community has reached its monthly claim limit.")}
      </div>
      <div class="claim-limit-actions">
        <button type="button" class="claim-limit-back" onclick="gobacktoquest(event)">${__th("Back")}</button>
        ${canManage ? `
          <a class="claim-limit-upgrade"
             href="/community/${communitySlug}/settings/billing">Upgrade plan</a>
        ` : ``}
      </div>
    </div>
  `;

  ["click", "mousedown", "touchstart"].forEach(evt =>
    overlay.addEventListener(evt, e => e.stopPropagation())
  );

  host.appendChild(overlay);

  const claimBtn = document.querySelector("#claim-task");
  if (claimBtn) {
    claimBtn.setAttribute("disabled", "true");
    claimBtn.classList.remove("enabled");
    claimBtn.classList.add("disable", "disabled-task");
  }
}

function moveCompletedModuleDown(root){
  const parent = root.parentElement;
  parent.appendChild(root);

  parent.querySelectorAll(":scope > .all-content").forEach((m, i) => {
    m.querySelector(":scope > .module-state")
      ?.classList.toggle("module-state-first", i === 0 && window.innerWidth > 767);
  });
}

async function loadAllQuests() {
  const root = document.getElementById("quests-root");

  const res = await fetch(`/api/quests/${communitySlug}`);
  const data = await res.json();

  // ✅ DEFINE CACHE
  window.__QUEST_CACHE__ = data.data || [];
  const navDisplayer = document.querySelector(".module-nav-displayer");
  if (navDisplayer) {
    navDisplayer.innerHTML = "";
  }
  root.innerHTML = "";
  if (window.__QUEST_CACHE__.length === 0) {

    showGlobalEmptyState();           
    return;                              
  }


  if (!Array.isArray(window.__QUEST_CACHE__)) {
    console.error("Invalid API response:", data);
    return;
  }

  window.__QUEST_CACHE__.sort((a, b) =>
    (getModuleState(a.subquests) === "completed") -
    (getModuleState(b.subquests) === "completed")
  );

  const isMobile = window.innerWidth <= 767;

  /* ============================
     📱 MOBILE LAYOUT
  ============================ */
  if (isMobile) {

    // sprint switch first
    root.appendChild(renderSprintSwitch());

    // quests
    // animated container
    const wrapper = document.createElement("div");
    wrapper.className = "sprint-view-wrapper mode-all";

    const allView = document.createElement("div");
    allView.className = "sprint-view sprint-view-all";

    const sprintView = document.createElement("div");
    sprintView.className = "sprint-view sprint-view-sprint";

    // render same quests into both
    window.__QUEST_CACHE__.forEach(quest => {
      allView.appendChild(renderQuest(quest));
      sprintView.appendChild(renderQuest(quest));
    });

    wrapper.appendChild(allView);
    wrapper.appendChild(sprintView);
    root.appendChild(wrapper);


    // module nav last (bottom bar)
    root.appendChild(renderModuleNavBar(window.__QUEST_CACHE__));

  } 
  /* ============================
     🖥️ DESKTOP LAYOUT
  ============================ */
  else {

    // module nav first (top filter bar style)
  getLayoutRoot().appendChild(renderModuleNavBar(window.__QUEST_CACHE__));

    // quests
    window.__QUEST_CACHE__.forEach((quest, i) => {
      root.appendChild(renderQuest(quest, i === 0));
    });

    // ❌ NO sprint switch here
  }

  /* ============================
     INIT SYSTEMS
  ============================ */
  initLockedConditionDropdown();
  initCooldownTimers();
  initNoRetryPreviewBoxes();
  initQuestFilters();
  initSprintSwipe();
  initPreviewBoxRouting();
  initVoteCountdownChips();




  if (
    window.__FROM_SLUG_ROUTE__ &&
    window.__INIT_QUEST_UUID__ &&
    window.__INIT_SUBQUEST_UUID__
  ) {

   
    const initQuestUUID = window.__INIT_QUEST_UUID__;
    const initSubUUID   = window.__INIT_SUBQUEST_UUID__;
    window.__FROM_SLUG_ROUTE__   = false;
    window.__INIT_QUEST_UUID__   = null;
    window.__INIT_SUBQUEST_UUID__ = null;

    requestAnimationFrame(() => {

      const boxInit = document.querySelector(
        `.preview-box[data-quest="${initQuestUUID}"][data-subquest="${initSubUUID}"]`
      );

      if (!boxInit) {
        console.warn("❌ Auto-route preview-box not found");
        return;
      }

      document.querySelectorAll(".preview-box.active")
        .forEach(b => b.classList.remove("active"));

      boxInit.classList.add("active");

      const container = document.querySelector(".quest-complete");
      const layout    = document.querySelector(".layout-root");

      if (container) container.classList.remove("quest-hidden");
      if (layout) layout.classList.add("quest-open");

      routeToSubquest(boxInit);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          scrollToSubquestByUUID(initSubUUID);
        });
      });
    });
  }
  
  document.addEventListener("click", (e) => {
    const box = e.target.closest(".preview-box.try-again");
    if (!box) return;

    // cooldown active
    if (box.querySelector(".cooldown-retry")) {
      e.preventDefault();
      e.stopPropagation();
    }
  });
}


function initVoteCountdownChips(){
  const chips = document.querySelectorAll(".vote-countdown-chip");
  if (!chips.length) return;

  function update(){
    const now = Date.now();

    chips.forEach(chip => {
      const until = parseUtc(chip.dataset.voteUntil);
      const valueEl = chip.querySelector(".vote-countdown-value");
      if (!until || isNaN(until) || !valueEl) return;

      const diff = Math.floor((until.getTime() - now) / 1000);

      if (diff > 0) {
        valueEl.textContent = formatFullCountdown(diff);
        return;
      }

      if (chip.dataset.done === "1") return;
      chip.dataset.done = "1";

      const isEndsChip = chip.dataset.voteLabel === "ends";

      if (isEndsChip) {
        const box = chip.closest(".preview-box");

        // 🔥 remove the stale chip itself — don't leave "Ends in ended" behind
        chip.remove();

        if (box && !box.classList.contains("expired")) {
          box.classList.add("expired");

          const oldBadge = box.querySelector(".complete-main, .lock-main, .pending-reviews, .timer-main");
          if (oldBadge) oldBadge.remove();
          box.insertAdjacentHTML("beforeend", renderVotingEnded());

          if (box.tagName === "A") {
            const replacement = document.createElement("div");
            replacement.className = box.className;
            replacement.dataset.quest = box.dataset.quest;
            replacement.dataset.subquest = box.dataset.subquest;
            replacement.innerHTML = box.innerHTML;
            box.replaceWith(replacement);
          }
        }
      } else {
        // "starts" chip — just update text, no removal needed
        valueEl.textContent = __t("started");
      }
    });
  }

  update();
  setInterval(update, 1000);
}


function renderSprintSwitch(){
  const wrap = document.createElement("div");
  wrap.className = "sprint-switch-wrap";

  wrap.innerHTML = `
    <div class="sprint-switch">
      <div class="sprint-pill"></div>

      <button class="sprint-tab active" data-mode="all">
        ${__th("All time")}
      </button>

      <button class="sprint-tab" data-mode="sprint">
        ${__th("Sprint")}
      </button>
    </div>
  `;

  const root = wrap.querySelector(".sprint-switch");
  const pill = root.querySelector(".sprint-pill");
  const tabs = root.querySelectorAll(".sprint-tab");

  tabs.forEach((tab, i)=>{
    tab.addEventListener("click", ()=>{
      tabs.forEach(t=>t.classList.remove("active"));
      tab.classList.add("active");

      // move pill
      pill.style.transform = `translateX(${i * 100}%)`;

      const mode = tab.dataset.mode;

      // 🔥 APPLY SPRINT FILTER
      applySprintFilter(mode);
    });
  });

  return wrap;
}



function renderModuleNavBar(quests){
  const bar = document.createElement("div");
  bar.className = "module-nav-bar";

  const inner = document.createElement("div");
  inner.className = "module-nav-scroll";

  quests.forEach(q=>{
    const btn = document.createElement("button");
    btn.className = "module-nav-item";
    btn.dataset.quest = q.uuid;
    btn.innerText = q.title;

    // 🔥 detect sprint relevance
    const hasSprint = q.subquests?.some(sq => sq.is_in_current_sprint === true);
    btn.dataset.hasSprint = hasSprint ? "true" : "false";

    btn.addEventListener("click", ()=>{
      btn.classList.toggle("active");
      filterToModules();   // respects sprint mode
    });

    inner.appendChild(btn);
  });

  bar.appendChild(inner);
  return bar;
}


function syncModuleNavWithSprint(){
  let visible = 0;
  let droppedActive = false;

  document.querySelectorAll(".module-nav-item").forEach(btn => {
    const quest = window.__QUEST_CACHE__?.find(q => q.uuid === btn.dataset.quest);
    const completed = quest && getModuleState(quest.subquests) === "completed";
    const noSprint = window.__SPRINT_MODE__ === "sprint" && btn.dataset.hasSprint !== "true";
    const hide = completed || noSprint;

    btn.style.display = hide ? "none" : "";

    if (!hide) {
      visible++;
    } else if (btn.classList.contains("active")) {
      btn.classList.remove("active");
      droppedActive = true;
    }
  });

  document.querySelector(".module-nav-bar")?.classList.toggle("nav-empty", visible === 0);

  if (droppedActive) filterToModules();
}


/* ===============================
   MULTI FILTER LOGIC
================================ */

function filterToModules(){

  let scopeModules;

  // 🔥 scope to active view (mobile sprint/all)
  if (window.innerWidth <= 767) {
    const wrapper = document.querySelector(".sprint-view-wrapper");

    if (window.__SPRINT_MODE__ === "sprint") {
      scopeModules = wrapper.querySelectorAll(".sprint-view-sprint .all-content");
    } else {
      scopeModules = wrapper.querySelectorAll(".sprint-view-all .all-content");
    }
  } else {
    // desktop
    scopeModules = document.querySelectorAll(".all-content");
  }

  const activeBtns = document.querySelectorAll(".module-nav-item.active");
  const activeUUIDs = [...activeBtns].map(b => b.dataset.quest);

  /* ===========================
     NO MODULE SELECTED
  =========================== */
  if(activeUUIDs.length === 0){

    scopeModules.forEach(m=>{

      // ✅ sprint mode → respect sprint filter
      if(window.__SPRINT_MODE__ === "sprint"){
        // only show if module has sprint content
        const hasVisibleSprint = m.querySelector(
          '.preview-box:not(.sprint-hidden)'
        );

        if(hasVisibleSprint){
          m.classList.remove("module-hidden");
        }else{
          m.classList.add("module-hidden");
        }

      } 
      // all mode → show all
      else {
        m.classList.remove("module-hidden");
      }

    });

    return;
  }

  /* ===========================
     MODULES SELECTED
  =========================== */
  scopeModules.forEach(m=>{
    const isSelected = activeUUIDs.includes(m.dataset.questUuid);

    if(!isSelected){
      m.classList.add("module-hidden");
      return;
    }

    // selected module
    if(window.__SPRINT_MODE__ === "sprint"){
      // but only if it has sprint subquests
      const hasVisibleSprint = m.querySelector(
        '.preview-box:not(.sprint-hidden)'
      );

      if(hasVisibleSprint){
        m.classList.remove("module-hidden");
      }else{
        m.classList.add("module-hidden");
      }

    } else {
      m.classList.remove("module-hidden");
    }
  });
}



function utcHumanToLocalHuman(utcHumanStr){
  // "04 Feb 05:00 2026" (UTC human)
  if (!utcHumanStr) return "";

  const parts = utcHumanStr.split(" ");
  if (parts.length !== 4) return utcHumanStr;

  const [dayStr, monStr, timeStr, yearStr] = parts;
  const [hhStr, mmStr] = timeStr.split(":");

  const months = {
    Jan:0, Feb:1, Mar:2, Apr:3, May:4, Jun:5,
    Jul:6, Aug:7, Sep:8, Oct:9, Nov:10, Dec:11
  };

  if (!(monStr in months)) return utcHumanStr;

  // build UTC date
  const utcDate = new Date(Date.UTC(
    Number(yearStr),
    months[monStr],
    Number(dayStr),
    Number(hhStr),
    Number(mmStr),
    0, 0
  ));

  // convert to local
  const d = utcDate;
  const monthsArr = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const day   = String(d.getDate()).padStart(2,"0");
  const month = monthsArr[d.getMonth()];
  const year  = d.getFullYear();
  const min   = String(d.getMinutes()).padStart(2,"0");

  let h = d.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;               

  return `${day} ${month} ${year}, ${h}:${min} ${ampm}`;   
}
 

// instant, targeted: only quests wey depend on the one you just completed
function markQuestConditionDone(subUUID){
  let changed = false;

  (window.__QUEST_CACHE__ || []).forEach(q =>
    (q.subquests || []).forEach(sq =>
      (sq.conditions || []).forEach(c => {
        if (c.type === "Quest" && c.subquest_uuid === subUUID && !c.is_completed) {
          c.is_completed = true;
          changed = true;
        }
      })
    )
  );

  if (changed) evaluateLocks();   // only unlocks the matching boxes
}

// small call, and only when some quest still dey wait for a level
async function unlockLevelConditions(){
  const cache = window.__QUEST_CACHE__ || [];

  const hasPendingLevel = cache.some(q =>
    (q.subquests || []).some(sq =>
      (sq.conditions || []).some(c => c.type === "Level" && !c.is_completed)
    )
  );
  if (!hasPendingLevel) return;   // nothing to check, no network call

  try {
    const res = await fetch(`/api/${communityId}/level`);
    if (!res.ok) return;

    const { level } = await res.json();
    let changed = false;

    cache.forEach(q =>
      (q.subquests || []).forEach(sq =>
        (sq.conditions || []).forEach(c => {
          if (c.type === "Level" && !c.is_completed && Number(c.value) <= Number(level)) {
            c.is_completed = true;
            changed = true;
          }
        })
      )
    );

    if (changed) evaluateLocks();
  } catch (err) {
    console.warn("level check failed:", err);
  }
}

function onQuestCompletedUnlock(){
  const sub = window.__ACTIVE_SUBQUEST__?.subUUID;
  if (sub) markQuestConditionDone(sub);
  unlockLevelConditions();
}

function startLockWatcher(){
  // local only, no network: opens date-locked quests when the time reach
  const timer = setInterval(() => {
    if (!document.hidden) evaluateLocks();
  }, 3000);

  controller?.signal.addEventListener("abort", () => clearInterval(timer));

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) evaluateLocks();
  }, { signal: controller.signal });
}


function unlockSubquestBoxes(questUUID, sq){
  const olds = document.querySelectorAll(
    `.preview-box.locked[data-quest="${questUUID}"][data-subquest="${sq.uuid}"]`
  );
  const fresh = [];

  olds.forEach(old => {
    const el = renderSubquest(sq, questUUID);   // lock state is false now, so e render as open
    ["sprint-hidden", "hidden", "hiding", "active"].forEach(c => {
      if (old.classList.contains(c)) el.classList.add(c);
    });
    old.replaceWith(el);
    fresh.push(el);
  });

  return fresh;
}

function rerenderSubquestBoxes(questUUID, subUUID){
  const quest = window.__QUEST_CACHE__?.find(q => q.uuid === questUUID);
  const sq = quest?.subquests.find(s => s.uuid === subUUID);
  if (!sq) return;

  document.querySelectorAll(
    `.preview-box[data-quest="${questUUID}"][data-subquest="${subUUID}"]`
  ).forEach(old => {
    const el = renderSubquest(sq, questUUID);
    ["sprint-hidden", "hidden", "hiding", "active"].forEach(c => {
      if (old.classList.contains(c)) el.classList.add(c);
    });
    old.replaceWith(el);
  });

  syncArrowButtons();
  syncNextQuestButton();   
}

function updateQuestProgressAfterClaim() {
  if (!window.__ACTIVE_SUBQUEST__) return;

  const { questUUID, subUUID } = window.__ACTIVE_SUBQUEST__;
  const quest = window.__QUEST_CACHE__?.find(q => q.uuid === questUUID);
  if (!quest) return;

  const sq = quest.subquests.find(s => s.uuid === subUUID);
  if (!sq || sq.is_completed) return;

  sq.is_completed = true;
  const newDone = Math.min((quest.completed || 0) + 1, quest.total);
  const percent = Math.round((newDone / quest.total) * 100);
  quest.completed = newDone;
  quest.progress = percent;

  document.querySelectorAll(`.all-content[data-quest-uuid="${questUUID}"]`).forEach(root => {
    const countEl = root.querySelector(".counting-subquest");
    const fill = root.querySelector(".progress-fillstatic");
    if (countEl) countEl.textContent = `${newDone}/${quest.total}`;
    if (fill) fill.style.width = percent + "%";
  });

  rerenderSubquestBoxes(questUUID, subUUID);
  refreshModuleState(questUUID);
}

function refreshModuleState(questUUID){
  const q = window.__QUEST_CACHE__?.find(x => x.uuid === questUUID);
  if (!q) return;

  const state = getModuleState(q.subquests);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.querySelectorAll(`.all-content[data-quest-uuid="${questUUID}"]`).forEach(root => {
    if (root.dataset.completing) return;  

    const justCompleted = state === "completed" && !root.classList.contains("all-completed");

    if (justCompleted && !reduceMotion) animateModuleComplete(root, state);
    else applyModuleState(root, state);
  });
  syncModuleNavWithSprint();
}

function applyModuleState(root, state){
  const infoBox = root.querySelector(".info-box");
  root.classList.toggle("all-completed", state === "completed");

  const old = root.querySelector(":scope > .module-state");
  const isFirst = old
    ? old.classList.contains("module-state-first")
    : window.innerWidth > 767 && root === root.parentElement.querySelector(":scope > .all-content");

  if (old) old.remove();
  if (infoBox) infoBox.classList.remove("completed", "task-locked");
  if (!state) return;

  const badge = document.createElement("div");
  badge.className =
    "module-state " +
    (state === "completed" ? "module-completed" : "module-locked") +
    (isFirst ? " module-state-first" : "");
  badge.innerText = state === "completed" ? __t("Module Completed") : __t("Module Locked");

  if (infoBox) infoBox.classList.add(state === "completed" ? "completed" : "task-locked");
  root.insertBefore(badge, root.firstChild);
  if (state === "completed") moveCompletedModuleDown(root);
}


async function animateModuleComplete(root, state){
  root.dataset.completing = "1";
  const easing = "cubic-bezier(.22,.61,.36,1)";
  const content = root.querySelector(":scope > .content-block");
  let collapse;

  try {
    // 1) fold the quests up into the header
    if (content && content.offsetHeight) {
      content.style.overflow = "hidden";
      collapse = content.animate(
        [
          { height: content.offsetHeight + "px", opacity: 1, transform: "translateY(0)" },
          { height: "0px", opacity: 0, transform: "translateY(-24px)" }
        ],
        { duration: 450, delay: 400, easing, fill: "forwards" }   
      );
      await collapse.finished;
    }

    // 2) remember positions, apply the new state, then glide from old to new
    const cards = [...root.parentElement.querySelectorAll(":scope > .all-content")];
    const before = new Map(cards.map(el => [el, el.getBoundingClientRect().top]));

    applyModuleState(root, state);
    collapse?.cancel();
    if (content) content.style.overflow = "";

    root.style.zIndex = "2";
    const moves = cards.map(el => {
      const dy = before.get(el) - el.getBoundingClientRect().top;
      if (!dy) return null;
      return el.animate(
        [{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }],
        { duration: 600, easing }
      ).finished;
    });
    await Promise.all(moves);
  } finally {
    root.style.zIndex = "";
    delete root.dataset.completing;
  }
}

function evaluateLocks(){
  const cache = window.__QUEST_CACHE__;
  if (!Array.isArray(cache)) return;

  const touched = new Set();
  let needTimers = false;

  cache.forEach(q => {
    (q.subquests || []).forEach(sq => {
      if (computeLockState(sq)) return;          // still locked, skip
      const fresh = unlockSubquestBoxes(q.uuid, sq);
      if (!fresh.length) return;

      touched.add(q.uuid);
      if (fresh.some(el => el.querySelector(".vote-countdown-chip, .cooldown-retry"))) {
        needTimers = true;
      }
    });
  });

  if (!touched.size) return;

  touched.forEach(uuid => {
    refreshModuleState(uuid);
    const f = window.__QUEST_FILTER_STATE__[uuid];
    if (f && f.length) applyQuestFilters(uuid, f);
  });

  if (needTimers) { initCooldownTimers(); initVoteCountdownChips(); }
  syncArrowButtons();
}

function createConditionList(subquest) {
  const wrap = document.createElement("div");
  wrap.className = "condition-list";
  wrap.style.display = "flex";

  wrap.innerHTML = `
    <div class="info-how-too">
      <svg xmlns="http://www.w3.org/2000/svg" shape-rendering="geometricPrecision" text-rendering="geometricPrecision" image-rendering="optimizeQuality" fill-rule="evenodd" clip-rule="evenodd" viewBox="0 0 512 512"><path fill-rule="nonzero" d="M256 0c70.69 0 134.69 28.66 181.02 74.98C483.34 121.3 512 185.31 512 256c0 70.69-28.66 134.7-74.98 181.02C390.69 483.34 326.69 512 256 512c-70.69 0-134.69-28.66-181.02-74.98C28.66 390.69 0 326.69 0 256c0-70.69 28.66-134.69 74.98-181.02C121.31 28.66 185.31 0 256 0zm-9.96 161.03c0-4.28.76-8.26 2.27-11.91 1.5-3.63 3.77-6.94 6.79-9.91 3-2.95 6.29-5.2 9.84-6.7 3.57-1.5 7.41-2.28 11.52-2.28 4.12 0 7.96.78 11.49 2.27 3.54 1.51 6.78 3.76 9.75 6.73 2.95 2.97 5.16 6.26 6.64 9.91 1.49 3.63 2.22 7.61 2.22 11.89 0 4.17-.73 8.08-2.21 11.69-1.48 3.6-3.68 6.94-6.65 9.97-2.94 3.03-6.18 5.32-9.72 6.84-3.54 1.51-7.38 2.29-11.52 2.29-4.22 0-8.14-.76-11.75-2.26-3.58-1.51-6.86-3.79-9.83-6.79-2.94-3.02-5.16-6.34-6.63-9.97-1.48-3.62-2.21-7.54-2.21-11.77zm13.4 178.16c-1.11 3.97-3.35 11.76 3.3 11.76 1.44 0 3.27-.81 5.46-2.4 2.37-1.71 5.09-4.31 8.13-7.75 3.09-3.5 6.32-7.65 9.67-12.42 3.33-4.76 6.84-10.22 10.49-16.31.37-.65 1.23-.87 1.89-.48l12.36 9.18c.6.43.73 1.25.35 1.86-5.69 9.88-11.44 18.51-17.26 25.88-5.85 7.41-11.79 13.57-17.8 18.43l-.1.06c-6.02 4.88-12.19 8.55-18.51 11.01-17.58 6.81-45.36 5.7-53.32-14.83-5.02-12.96-.9-27.69 3.06-40.37l19.96-60.44c1.28-4.58 2.89-9.62 3.47-14.33.97-7.87-2.49-12.96-11.06-12.96h-17.45c-.76 0-1.38-.62-1.38-1.38l.08-.48 4.58-16.68c.16-.62.73-1.04 1.35-1.02l89.12-2.79c.76-.03 1.41.57 1.44 1.33l-.07.43-37.76 124.7zm158.3-244.93c-41.39-41.39-98.58-67-161.74-67-63.16 0-120.35 25.61-161.74 67-41.39 41.39-67 98.58-67 161.74 0 63.16 25.61 120.35 67 161.74 41.39 41.39 98.58 67 161.74 67 63.16 0 120.35-25.61 161.74-67 41.39-41.39 67-98.58 67-161.74 0-63.16-25.61-120.35-67-161.74z"/></svg>
      ${__th("How to unlock this quest?")}
    </div>
  `;

  if (!subquest.conditions || !subquest.conditions.length) {
    wrap.innerHTML += `<div style="font-size:13px;">${__th("No conditions")}</div>`;
    return wrap;
  }

  subquest.conditions.forEach(cond => {
    const item = document.createElement("div");
    item.className = "condition-items";

    const status = `
    <span class="cond-status">
      ${cond.is_completed ? SuccessAvgInitColored : "&middot;"}
    </span>
    `;

    /* ===== ROLE ===== */
    if (cond.type === "Role") {
      item.innerHTML = `
        <div class="condition-listers">
          ${status}
          <p>${__th("Must have role:")} <b>${cond.value || ""}</b></p>
        </div>
      `;
    }

    /* ===== FOLLOWERS ===== */
    else if (cond.type === "Followers") {
      item.innerHTML = `
        <div class="condition-listers">
          ${status}
          <p>${__th("Must have more than")} <b>${cond.value || 0}</b> ${__th("followers on X")}</p>
        </div>
      `;
    }

    /* ===== LEVEL ===== */
    else if (cond.type === "Level") {
      item.innerHTML = `
        <div class="condition-listers">
          ${status}
          <p>${__th("Reach level")} <b>${cond.value}</b></p>
        </div>
      `;
    }

    /* ===== QUEST ===== */
    else if (cond.type === "Quest") {
      item.innerHTML = `
        <div class="condition-listers">
          ${status}
          <p style="display: inline-flex; gap: 13px">
            ${__th("Complete quest:")}
            <a class="quest-link" href="/${communitySlug}/quest/${cond.quest_uuid}/${cond.subquest_uuid}">
              ${cond.value}
            </a>
          </p>
        </div>
      `;
    }

    /* ===== DATE ===== */
    else if (cond.type === "Date") {
      const localDate = utcHumanToLocalHuman(cond.value);

      item.innerHTML = `
        <div class="condition-listers">
          ${status}
          <p>${__th("Unlocks on")} <b>${localDate}</b></p>
        </div>
      `;
    }

    wrap.appendChild(item);
  });

  return wrap;
}

function initLockedConditionDropdown() {
  let activeConditionBox = null;

  // ===== CLOSE HELPER =====
  function closeActiveDropdown() {
    if (!activeConditionBox) return;
    activeConditionBox.remove();
    activeConditionBox = null;
  }

  // ===== OUTSIDE CLICK CLOSE =====
  document.addEventListener("click", (e) => {
    if (!activeConditionBox) return;
    if (!activeConditionBox.contains(e.target)) {
      closeActiveDropdown();
    }
  });

  // ===== WINDOW RESIZE CLOSE =====
  window.addEventListener("resize", () => {
    closeActiveDropdown();
  });

  // ===== WINDOW SCROLL CLOSE =====
  // use capture to catch scrolls from containers too
  window.addEventListener(
    "scroll",
    () => {
      closeActiveDropdown();
    },
    true
  );

  // ===== DIRECT BINDING =====
  const lockedPreviews = document.querySelectorAll(".preview-box.locked");

  lockedPreviews.forEach(box => {
    box.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();

      closeActiveDropdown();

      const questUUID = box.dataset.quest;
      const subUUID   = box.dataset.subquest;

      const quest = window.__QUEST_CACHE__?.find(q => q.uuid === questUUID);
      if (!quest) return;

      const subquest = quest.subquests.find(s => s.uuid === subUUID);
      if (!subquest) return;

      const dropdown = createConditionList(subquest);

      dropdown.style.position = "absolute";
      dropdown.style.zIndex = "9999";
      dropdown.style.visibility = "hidden";

      document.body.appendChild(dropdown);

      const rect = box.getBoundingClientRect();
      const dropRect = dropdown.getBoundingClientRect();

      const viewportH = window.innerHeight;
      const viewportW = window.innerWidth;

      const spaceBelow = viewportH - rect.bottom;
      const spaceAbove = rect.top;

      let top;
      let left = rect.left + window.scrollX;

      // ===== VERTICAL SMART LOGIC =====
      if (spaceBelow >= dropRect.height + 12) {
        top = rect.bottom + window.scrollY + 8;
      } else if (spaceAbove >= dropRect.height + 12) {
        top = rect.top + window.scrollY - dropRect.height - 8;
      } else {
        top = Math.max(
          8,
          Math.min(
            viewportH - dropRect.height - 8,
            rect.bottom + window.scrollY + 8
          )
        );
      }

      // ===== HORIZONTAL CLAMP =====
      if (left + dropRect.width > viewportW - 8) {
        left = viewportW - dropRect.width - 8;
      }
      if (left < 8) left = 8;

      dropdown.style.left = left + "px";
      dropdown.style.top  = top + "px";
      dropdown.style.visibility = "visible";

      activeConditionBox = dropdown;
    });
  });
}


function computeLockState(subquest){
  if (subquest.is_completed) return false;

  let locked = false;

  if (subquest.conditions && subquest.conditions.length) {
    for (const cond of subquest.conditions) {

      if (cond.type === "Date") {
        if (!isDateUnlocked(cond.value)) locked = true;
      }

      if (cond.type === "Level") {
        if (!cond.is_completed) locked = true;
      }

      if (cond.type === "Quest") {
        if (!cond.is_completed) locked = true;
      }

      if (cond.type === "Role" || cond.type === "Followers") {
        if (!cond.is_completed) locked = true;
      }

    }
  }

  return locked;
}

function isDateUnlocked(utcHumanStr){
  // "05 Feb 00:00 2026"  (UTC)
  if (!utcHumanStr) return false;

  const parts = utcHumanStr.split(" ");
  if (parts.length !== 4) return false;

  const [dayStr, monStr, timeStr, yearStr] = parts;
  const [hhStr, mmStr] = timeStr.split(":");

  const months = {
    Jan:0, Feb:1, Mar:2, Apr:3, May:4, Jun:5,
    Jul:6, Aug:7, Sep:8, Oct:9, Nov:10, Dec:11
  };

  if (!(monStr in months)) return false;

  const utcDate = new Date(Date.UTC(
    Number(yearStr),
    months[monStr],
    Number(dayStr),
    Number(hhStr),
    Number(mmStr),
    0, 0
  ));

  const now = new Date(); // user local time

  return now >= utcDate;
}





const INFOBOX_GRADIENTS = [
  // ===== DESIGN 1 (original clean)  ✅ DO NOT TOUCH
  (color) => `
    radial-gradient(
      120% 120% at 50% 0%,
      rgba(255,255,255,0.12),
      transparent 60%
    ),
    linear-gradient(
      90deg,
      #1e3a8a 0%,
      ${color} 100%
    )
  `,

  // ===== DESIGN 2 (curved flow)
  (color) => `
    radial-gradient(
      120% 140% at 10% 50%,
      ${hexToRgba(color, 0.55)},
      transparent 60%
    ),
    radial-gradient(
      140% 120% at 90% 40%,
      rgba(30, 58, 138, 0.75),
      transparent 65%
    ),
    radial-gradient(
      160% 160% at 50% 60%,
      ${hexToRgba(color, 0.35)},
      rgba(30, 58, 138, 0.35),
      transparent 70%
    ),
    linear-gradient(
      100deg,
      #1e3a8a,
      ${color}
    )
  `,

  // ===== DESIGN 3 (vertical glow)
  (color) => `
    radial-gradient(
      100% 140% at 50% 20%,
      ${hexToRgba(color, 0.45)},
      transparent 60%
    ),
    linear-gradient(
      180deg,
      #0f172a,
      ${color}
    )
  `,

  // ===== DESIGN 4 (🔥 PREMIUM FLOW — FIXED, COLOR-AWARE)
  (color) => `
    radial-gradient(
      120% 140% at 10% 50%,
      ${hexToRgba(color, 0.55)},
      transparent 60%
    ),
    radial-gradient(
      140% 120% at 90% 40%,
      rgba(30, 58, 138, 0.75),
      transparent 65%
    ),
    radial-gradient(
      160% 160% at 50% 60%,
      ${hexToRgba(color, 0.35)},
      rgba(30, 58, 138, 0.35),
      transparent 70%
    ),
    linear-gradient(
      100deg,
      #1e3a8a,
      ${color}
    )
  `,

  (color) => `
    conic-gradient(
      from 220deg at 50% 50%,
      ${hexToRgba(color, 0.45)} 0deg,
      rgba(30, 58, 138, 0.35) 60deg,
      ${hexToRgba(color, 0.30)} 120deg,
      rgba(255,255,255,0.10) 180deg,
      ${hexToRgba(color, 0.35)} 240deg,
      rgba(30, 58, 138, 0.40) 300deg,
      ${hexToRgba(color, 0.45)} 360deg
    ),
    radial-gradient(
      85% 85% at 50% 50%,
      rgba(0,0,0,0.45) 0%,
      rgba(0,0,0,0.25) 25%,
      rgba(0,0,0,0.12) 45%,
      transparent 65%
    ),
    radial-gradient(
      120% 120% at 50% 50%,
      rgba(0,0,0,0.25),
      transparent 70%
    ),
    linear-gradient(
      135deg,
      #020617,
      ${color}
    )
  `

];

function getModuleState(subquests){
  if (!subquests || subquests.length === 0) return null;

  let completedCount = 0;
  let lockedCount = 0;

  subquests.forEach(sq => {
    const isLocked = computeLockState(sq);   // ✅ single source of truth

    if (sq.is_completed) completedCount++;
    if (isLocked && !sq.is_completed) lockedCount++;
  });

  const total = subquests.length;

  // 🟢 All completed
  if (completedCount === total) return "completed";

  // 🔒 All either locked OR completed
  if (lockedCount + completedCount === total) return "locked";

  // 🟡 Mixed state
  return null;
}




function hexToRgba(hex, alpha = 1) {
  if (!hex || !hex.startsWith("#")) return `rgba(236,72,153,${alpha})`;
  const r = parseInt(hex.slice(1,3),16);
  const g = parseInt(hex.slice(3,5),16);
  const b = parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${alpha})`;
}


function hashString(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash += (hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24);
  }
  return hash >>> 0; // unsigned
}


function pickGradientIndex(seed, total) {
  const h1 = hashString(seed);
  const h2 = hashString(seed.split("").reverse().join(""));
  const mixed = (h1 ^ (h2 << 1)) >>> 0;
  return mixed % total;
}


function createQuestFilterDropdown(questUUID){
  const box = document.createElement("div");
  box.className = "quest-filter-dropdown";
  box.dataset.quest = questUUID;

  box.innerHTML = `
    <label><input type="checkbox" data-filter="completed"> ${__th("Completed")}</label>
    <label><input type="checkbox" data-filter="pending"> ${__th("Pending")}</label>
    <label><input type="checkbox" data-filter="locked"> ${__th("Locked")}</label>
    <label><input type="checkbox" data-filter="cooldown"> ${__th("Cooldown")}</label>
    <label><input type="checkbox" data-filter="no_retry"> ${__th("No Retry")}</label>
  `;

  return box;
}




let ACTIVE_FILTER_BOX = null;
let ACTIVE_FILTER_BTN = null;

function initQuestFilters() {

  let ACTIVE_FILTER_BOX = null;
  let ACTIVE_FILTER_BTN = null;

  // ===== CLOSE HELPER =====
  function closeActiveFilter() {
    if (!ACTIVE_FILTER_BOX) return;
    ACTIVE_FILTER_BOX.remove();
    ACTIVE_FILTER_BOX = null;
    ACTIVE_FILTER_BTN = null;
  }

  // ===== WINDOW RESIZE CLOSE =====
  window.addEventListener("resize", () => {
    closeActiveFilter();
  });

  // ===== WINDOW SCROLL CLOSE =====
  window.addEventListener(
    "scroll",
    () => {
      closeActiveFilter();
    },
    true
  );

  // ===== CLICK HANDLER =====
  document.addEventListener("click", (e) => {

    /* ===== TOGGLE FILTER ===== */
    const btn = e.target.closest(".quest-filter-btn");
    if (btn) {
      e.stopPropagation();

      // same button → close
      if (ACTIVE_FILTER_BOX && ACTIVE_FILTER_BTN === btn) {
        closeActiveFilter();
        return;
      }

      // another open → close first
      closeActiveFilter();

      // ===== OPEN NEW =====
      const questUUID = btn.dataset.quest;
      const dropdown = createQuestFilterDropdown(questUUID);

      /* ===== RESTORE STATE ===== */
      const saved = window.__QUEST_FILTER_STATE__[questUUID] || [];

      dropdown.querySelectorAll("input").forEach(input=>{
        if (saved.includes(input.dataset.filter)) {
          input.checked = true;
        }
      });

      dropdown.style.position = "absolute";
      dropdown.style.zIndex = "9999";
      dropdown.style.visibility = "hidden"; // ⬅️ measure first

      document.body.appendChild(dropdown);

      const rect = btn.getBoundingClientRect();
      const dropRect = dropdown.getBoundingClientRect();

      const viewportH = window.innerHeight;
      const viewportW = window.innerWidth;

      const spaceBelow = viewportH - rect.bottom;
      const spaceAbove = rect.top;

      let top;
      let left = rect.right - dropRect.width;

      // ===== SMART VERTICAL LOGIC =====
      if (spaceBelow >= dropRect.height + 12) {
        // drop down
        top = rect.bottom + window.scrollY + 8;
      } else if (spaceAbove >= dropRect.height + 12) {
        // flip up
        top = rect.top + window.scrollY - dropRect.height - 8;
      } else {
        // clamp inside viewport
        top = Math.max(
          8,
          Math.min(
            viewportH - dropRect.height - 8,
            rect.bottom + window.scrollY + 8
          )
        );
      }

      // ===== HORIZONTAL CLAMP =====
      if (left + dropRect.width > viewportW - 8) {
        left = viewportW - dropRect.width - 8;
      }
      if (left < 8) left = 8;

      dropdown.style.left = left + "px";
      dropdown.style.top  = top + "px";
      dropdown.style.visibility = "visible";

      ACTIVE_FILTER_BOX = dropdown;
      ACTIVE_FILTER_BTN = btn;
      return;
    }

    /* ===== OUTSIDE CLICK CLOSE ===== */
    if (ACTIVE_FILTER_BOX && !ACTIVE_FILTER_BOX.contains(e.target)) {
      closeActiveFilter();
    }
  });

  document.addEventListener("change", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const input = e.target;
    if (!input.closest(".quest-filter-dropdown")) return;

    const dropdown = input.closest(".quest-filter-dropdown");
    const questUUID = dropdown.dataset.quest;

    const activeFilters = [...dropdown.querySelectorAll("input:checked")]
      .map(i => i.dataset.filter);

    // ✅ persist state
    window.__QUEST_FILTER_STATE__[questUUID] = activeFilters;

    applyQuestFilters(questUUID, activeFilters);
  });

}


function applyQuestFilters(questUUID, filters){

  let scope;

  // 🔥 detect active view
  if (window.innerWidth <= 767) {
    const wrapper = document.querySelector(".sprint-view-wrapper");

    if (window.__SPRINT_MODE__ === "sprint") {
      scope = wrapper.querySelector(".sprint-view-sprint");
    } else {
      scope = wrapper.querySelector(".sprint-view-all");
    }
  } else {
    // desktop = single tree
    scope = document;
  }

  const questRoot = scope.querySelector(
    `.all-content[data-quest-uuid="${questUUID}"]`
  );

  if(!questRoot) return;

  const boxes = questRoot.querySelectorAll(".preview-box");

  boxes.forEach(box=>{
    let show = false;

    if(filters.length === 0){
      show = true;
    } else {
      filters.forEach(f=>{
        if(f === "completed" && box.classList.contains("completed")) show = true;
        if(f === "pending"   && box.classList.contains("pending")) show = true;
        if(f === "locked"    && box.classList.contains("locked")) show = true;
        if(f === "cooldown"  && box.classList.contains("try-again") && !box.dataset.noRetry) show = true;
        if(f === "no_retry"  && box.dataset.noRetry === "true") show = true;
      });
    }

    // ===== SHOW =====
    if(show){
      box.classList.remove("hidden");
      requestAnimationFrame(()=>{
        box.classList.remove("hiding");
      });
    }

    // ===== HIDE =====
    else{
      if(box.classList.contains("hidden")) return;

      box.classList.add("hiding");
      setTimeout(()=>{
        box.classList.add("hidden");
      }, 450);
    }
  });
}

function getScopeBoxes(){
  let scope = document;
  if (window.innerWidth <= 767) {
    const wrapper = document.querySelector(".sprint-view-wrapper");
    const view = wrapper?.querySelector(
      window.__SPRINT_MODE__ === "sprint" ? ".sprint-view-sprint" : ".sprint-view-all"
    );
    if (view) scope = view;
  }
  const seen = new Set();
  return [...scope.querySelectorAll(".preview-box")].filter(b => {
    const id = b.dataset.quest + ":" + b.dataset.subquest;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

function isNavigableBox(box){
  if (box.classList.contains("hidden")) return false;
  if (box.classList.contains("sprint-hidden")) return false;
  if (box.closest(".module-hidden")) return false;
  if (box.classList.contains("locked")) return false;
  if (box.classList.contains("completed")) return false;
  if (box.classList.contains("pending")) return false;
  if (box.classList.contains("try-again")) return false;
  if (box.classList.contains("expired")) return false;
  return true;
}

// nearest playable quest before / after the CURRENT one (by DOM position)
function getArrowTargets(){
  const boxes = getScopeBoxes();
  const active = window.__ACTIVE_SUBQUEST__;
  const curIdx = active
    ? boxes.findIndex(b =>
        b.dataset.quest === active.questUUID &&
        b.dataset.subquest === active.subUUID)
    : -1;

  let prev = null, next = null;
  for (let i = curIdx - 1; i >= 0; i--) {
    if (isNavigableBox(boxes[i])) { prev = boxes[i]; break; }
  }
  for (let i = curIdx + 1; i < boxes.length; i++) {
    if (isNavigableBox(boxes[i])) { next = boxes[i]; break; }
  }
  return { prev, next };
}

function setArrowState(btn, enabled){
  if (!btn) return;
  btn.disabled = !enabled;
  btn.classList.toggle("arrow-disabled", !enabled);
  btn.setAttribute("aria-disabled", String(!enabled));
}
 


function renderQuest(quest, isFirst = false) {
  const root = document.createElement("div");
  root.className = "all-content";
  root.dataset.questUuid = quest.uuid;

  /* ======================
     INFO BOX (HEADER)
  ====================== */
  const infoBox = document.createElement("div");
  infoBox.className = "info-box";

  if (quest.cover_url) {
    infoBox.style.background = `
      linear-gradient(
        rgba(0,0,0,0.45),
        rgba(0,0,0,0.45)
      ),
      url('${quest.cover_url}') center center / cover no-repeat
    `;
  } 
  else {
    const color = quest.color || "#ec4899";

    const index = pickGradientIndex(quest.uuid, INFOBOX_GRADIENTS.length);
    const gradientBuilder = INFOBOX_GRADIENTS[index];

    infoBox.style.background = gradientBuilder(color);   // ✅ APPLY
    infoBox.style.boxShadow = "";
  }




  const header = document.createElement("div");
  header.className = "preview-header";

  header.innerHTML = `
    <div class="preview-title">${quest.title}</div>
    <div class="preview-description">${quest.description || ""}</div>
    <p class="counting-subquest">${quest.completed}/${quest.total}</p>

    <div class="progress-bars">
      <div class="progress-fillstatic" style="width:${quest.progress}%"></div>
    </div>
  `;
  const filterBtn = document.createElement("div");
  filterBtn.className = "quest-filter-btn";
  filterBtn.innerHTML = `
    <svg 
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
    >
      <path
        d="M18 4H6c-1.105 0-2.026.91-1.753 1.98a8.018 8.018 0 0 0 4.298 5.238c.823.394 1.455 1.168 1.455 2.08v6.084a1 1 0 0 0 1.447.894l2-1a1 1 0 0 0 .553-.894v-5.084c0-.912.632-1.686 1.454-2.08a8.017 8.017 0 0 0 4.3-5.238C20.025 4.91 19.103 4 18 4z"
        stroke="currentColor"
        stroke-width="2"
      />
    </svg>

  `;
  filterBtn.dataset.quest = quest.uuid;

  infoBox.appendChild(filterBtn);

  infoBox.appendChild(header);

  /* ======================
    MODULE STATE OVERLAY
  ====================== */
  const moduleState = getModuleState(quest.subquests);


  if (moduleState === "completed") {
    infoBox.classList.add("completed");
    root.classList.add("all-completed"); 
    const badge = document.createElement("div");
    badge.className = "module-state module-completed" + (isFirst ? " module-state-first" : "");
    badge.innerText = __t("Module Completed");
    root.appendChild(badge);
  }

  if (moduleState === "locked") {
    infoBox.classList.add("task-locked");
    const badge = document.createElement("div");
    badge.className = "module-state module-locked" + (isFirst ? " module-state-first" : "");
    badge.innerText = __t("Module Locked");
    root.appendChild(badge);
  }


  /* ======================
     CONTENT BLOCK
  ====================== */
  const contentBlock = document.createElement("div");
  contentBlock.className = "content-block";

  const previewContent = document.createElement("div");
  previewContent.className = "preview-content";

  [...quest.subquests]
    .sort((a, b) => getSubquestRank(a) - getSubquestRank(b))
    .forEach(sq => {
      previewContent.appendChild(renderSubquest(sq, quest.uuid));
    });

  contentBlock.appendChild(previewContent);

  /* ======================
     FINAL TREE
  ====================== */
  root.appendChild(infoBox);
  root.appendChild(contentBlock);

  return root;
}


function renderVoteCountdownChip(subquest){
  if (!subquest.vote_start_date && !subquest.vote_end_date) return "";

  const voteTime = getVoteTimeState(subquest);

  if (voteTime.state === "active" && subquest.vote_end_date) {
    return `
      <span class="vote-countdown-chip" data-vote-until="${subquest.vote_end_date}" data-vote-label="ends">
        ${cooldownSvg} Ends in <span class="vote-countdown-value">--</span>
      </span>
    `;
  }

  if (voteTime.state === "not_started" && subquest.vote_start_date) {
    return `
      <span class="vote-countdown-chip" data-vote-until="${subquest.vote_start_date}" data-vote-label="starts">
        ${cooldownSvg} Starts in <span class="vote-countdown-value">--</span>
      </span>
    `;
  }

  return "";
}

function renderSubquest(subquest, questUUID) {

  const isLocked = computeLockState(subquest);

  const isBlocked =
    subquest.is_completed ||
    subquest.is_pending ||
    isLocked ||
    subquest.is_expired || 
    subquest.no_retry === true;

  let classes = ["preview-box"];
  if (subquest.is_completed) classes.push("completed");
  if (subquest.is_pending) classes.push("pending");
  if (isLocked) classes.push("locked");
  if (subquest.is_expired) classes.push("expired"); 
  if (subquest.no_retry === true) classes.push("try-again");
  if (subquest.cooldown_until) classes.push("try-again");

  // decide element type
  let el;

  if (isBlocked) {
    el = document.createElement("div");
  } else {
    el = document.createElement("a");
  }

  if (!isBlocked) {
    el.href = `${communitySlug}/quest/${questUUID}/${subquest.uuid}`; 
  }

  el.className = classes.join(" ");
  el.dataset.quest = questUUID;
  el.dataset.subquest = subquest.uuid;
  const isCoinHolderVote = (subquest.tasks || []).some(t => t.icon_color === "#F3B724");
  el.dataset.coinHolderVote = isCoinHolderVote ? "true" : "false";
  const rewardCount = (subquest.rewards || []).length;
  const textShrinkClass = rewardCount >= 2 ? "multi-reward" : "";

  el.innerHTML = `
    <div class="preview-text ${isLocked ? "task-locked" : ""} ${textShrinkClass}">
      <div class="subquest-name">${subquest.name}</div>
      <div class="preview-dec">${subquest.description || ""}</div>

      <div class="task-icons">
        ${renderTaskIcons(subquest.tasks)}
        ${subquest.recurrence ? renderRecurrence(subquest.recurrence) : ""}
        ${renderVoteCountdownChip(subquest)}
      </div>
    </div>

    <div class="badge-container ${isLocked ? "badge-locked" : ""}">
      ${renderRewards(subquest.rewards)}
    </div>

    ${renderStateBadge(subquest, isLocked)}
  `;

  return el;
}
function renderVotingEnded() {
  return `
    <div class="lock-main">
      <div class="lock-scount" style="display:flex; align-items:center; gap:4px;">
        <svg
          viewBox="0 0 24 24"
          fill="none" width="11" height="11"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 6v6l4 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <div class="lock-text">Voting Ended</div>
      </div>
    </div>
  `;
}
function renderStateBadge(subquest, isLocked) {
  const isCoinHolderVote = (subquest.tasks || []).some(t => t.icon_color === "#F3B724");
  if (subquest.is_completed) {
    return renderCompleted(isCoinHolderVote ? "Vote casted" : "Completed");
  }


  if (subquest.is_expired) {
    return renderVotingEnded();
  }

  // 2)  (permanent lock)
  if (subquest.no_retry === true) {
    return renderNoRetry();
  }

  // 3) Timed cooldown
  if (subquest.cooldown_until) {
    return renderCooldown(subquest);
  }

  // 4) Pending
  if (subquest.is_pending) {
    return renderPending();
  }

  // 5) Locked by conditions
  if (isLocked) {
    return renderLocked();
  }

  return "";
}

function getFcfsColor(claim, max) {
  if (!max || max === 0) return "#e67e22";

  const ratio = claim / max;

  // 0 → light, 1 → full color
  if (ratio === 0) return "#f6d2a2";   // very light orange
  if (ratio < 0.5) return "#f1b56b";   // light
  if (ratio < 1) return "#e89a3c";     // medium
  return "#e67e22";                    // full
}


function renderNoRetry() {
  return `
    <div class="timer-main no-retry">
      <div class="timer-scount-retry">
        <div class="cool-display">
          No retry
        </div>
      </div>
    </div>
  `;
}


function initNoRetryPreviewBoxes() {
  const noRetryTimers = document.querySelectorAll(".timer-main.no-retry");

  noRetryTimers.forEach(timerMain => {
    const previewBox = timerMain.closest(".preview-box");
    if (!previewBox) return;

    // same visual state as cooldown
    previewBox.classList.add("try-again");

    // but DO NOT auto-remove
    previewBox.dataset.noRetry = "true"; // state marker
  });
}

function buildFcfsGradientSvg(claim, max) {
  const ratio = max ? claim / max : 1;
  const percent = Math.max(0, Math.min(ratio * 100, 100));

  const gid = `fcfs-grad-${Math.floor(Math.random() * 1e9)}`;

  return `
<svg xmlns="http://www.w3.org/2000/svg"xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="19" height="19">
  <defs>
    <linearGradient id="${gid}" x1="0%" y1="100%" x2="0%" y2="0%">
      <!-- filled part -->
      <stop offset="${percent}%" stop-color="#ff7700"/>
      <!-- empty part = transparent orange -->
      <stop offset="${percent}%" stop-color="#ff7700cb"/>
    </linearGradient>
  </defs>

  <path
    d="M13 3 
       C12.6 2.5,12 2.5,11.7 3 
       L5.5 12.2 
       C5.2 12.7,5.5 13.3,6 13.3 
       H10 
       V21 
       C10 21.5,10.7 21.7,11.1 21.3 
       L18.2 12.3 
       C18.6 11.8,18.3 11.2,17.7 11.2 
       H13 
       V3 Z"
    fill="url(#${gid})"
    // stroke="url(#${gid})"
    stroke-width="4"
    stroke-linejoin="round"
    stroke-linecap="round"
  />
</svg>`;
}


const REWARD_ICONS = {
    ALL: `
        <svg viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="#4285f4">
          <path
            d="M232,128.00037A104.11767,104.11767,0,0,0,128.042,24.00086L128,23.96423l-.042.03663a103.99952,103.99952,0,0,0-.001,207.999l.043.0376.043-.0376A104.11763,104.11763,0,0,0,232,128.00037Zm-16.36768-8h-39.853c-1.5918-29.637-12.01123-57.01758-29.5044-78.08643A88.1919,88.1919,0,0,1,215.63232,120.00037Zm-119.37353,16h63.48242C157.93164,164.75623,146.44678,191.703,128,210.44177,109.55322,191.703,98.06836,164.75623,96.25879,136.00037Zm0-16C98.06836,91.24353,109.55322,64.29675,128,45.559c18.44678,18.73779,29.93164,45.68457,31.74121,74.44141Zm50.01562,94.08642c17.49317-21.06933,27.9126-48.45044,29.50489-78.08642h39.853A88.19181,88.19181,0,0,1,146.27441,214.08679Z"
            fill="#4285f4"
          />
        </svg>

`,
    

    FCFS:  `
<svg xmlns="http://www.w3.org/2000/svg"
     viewBox="0 0 24 24" style="flex-shrink: 0"
     width="16"
     height="16"
     fill="currentColor"
     stroke="currentColor"
     stroke-width="2"
     stroke-linejoin="round"
     stroke-linecap="round">
  <path d="M13 3 
           C12.6 2.5,12 2.5,11.7 3 
           L5.5 12.2 
           C5.2 12.7,5.5 13.3,6 13.3 
           H10 
           V21 
           C10 21.5,10.7 21.7,11.1 21.3 
           L18.2 12.3 
           C18.6 11.8,18.3 11.2,17.7 11.2 
           H13 
           V3 Z"/>
</svg> `,

    RAFFLE: 
    `

    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"
     width="16"
     height="16">
      <path fill-rule="evenodd" clip-rule="evenodd"
        d="M14.0079 19.0029L14.0137 17C14.0137 16.4477 14.4625 16 15.0162 16C15.5698 16 16.0187 16.4477 16.0187 17V18.9765C16.0187 19.458 16.0187 19.6988 16.1731 19.8464C16.3275 19.9941 16.5637 19.984 17.0362 19.964C18.8991 19.8852 20.0437 19.6332 20.8504 18.8284C21.6591 18.0218 21.911 16.8766 21.9894 15.0105C22.005 14.6405 22.0128 14.4554 21.9437 14.332C21.8746 14.2085 21.5987 14.0545 21.0469 13.7463C20.4341 13.4041 20.0199 12.7503 20.0199 12C20.0199 11.2497 20.4341 10.5959 21.0469 10.2537C21.5987 9.94554 21.8746 9.79147 21.9437 9.66803C22.0128 9.54458 22.005 9.35954 21.9894 8.98947C21.911 7.12339 21.6591 5.97823 20.8504 5.17157C19.9727 4.29604 18.6952 4.0748 16.5278 4.0189C16.2482 4.01169 16.0187 4.23718 16.0187 4.51618V7C16.0187 7.55228 15.5698 8 15.0162 8C14.4625 8 14.0137 7.55228 14.0137 7L14.0064 4.49855C14.0056 4.22298 13.7814 4 13.5052 4H9.99502C6.21439 4 4.32407 4 3.14958 5.17157C2.34091 5.97823 2.08903 7.12339 2.01058 8.98947C1.99502 9.35954 1.98724 9.54458 2.05634 9.66802C2.12545 9.79147 2.40133 9.94554 2.95308 10.2537C3.56586 10.5959 3.98007 11.2497 3.98007 12C3.98007 12.7503 3.56586 13.4041 2.95308 13.7463C2.40133 14.0545 2.12545 14.2085 2.05634 14.332C1.98724 14.4554 1.99502 14.6405 2.01058 15.0105C2.08903 16.8766 2.34091 18.0218 3.14958 18.8284C4.32407 20 6.21438 20 9.99502 20H13.0054C13.4767 20 13.7124 20 13.8591 19.8541C14.0058 19.7081 14.0065 19.4731 14.0079 19.0029ZM16.0187 13V11C16.0187 10.4477 15.5698 10 15.0162 10C14.4625 10 14.0137 10.4477 14.0137 11V13C14.0137 13.5523 14.4625 14 15.0162 14C15.5698 14 16.0187 13.5523 16.0187 13Z"
        fill="#8B5CF6"
      />
    </svg>

      `,
  



    VOTE:
         `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="rgb(0, 255, 0)"
            width="16"
            height="16" class="reward-icons" >
          <g transform="scale(0.0375)">
            <path d="M144 224C161.7 224 176 238.3 176 256L176 512C176 529.7 161.7 544 144 544L96 544C78.3 544 64 529.7 64 512L64 256C64 238.3 78.3 224 96 224L144 224zM334.6 80C361.9 80 384 102.1 384 129.4L384 133.6C384 140.4 382.7 147.2 380.2 153.5L352 224L512 224C538.5 224 560 245.5 560 272C560 291.7 548.1 308.6 531.1 316C548.1 323.4 560 340.3 560 360C560 383.4 543.2 402.9 521 407.1C525.4 414.4 528 422.9 528 432C528 454.2 513 472.8 492.6 478.3C494.8 483.8 496 489.8 496 496C496 522.5 474.5 544 448 544L360.1 544C323.8 544 288.5 531.6 260.2 508.9L248 499.2C232.8 487.1 224 468.7 224 449.2L224 262.6C224 247.7 227.5 233 234.1 219.7L290.3 107.3C298.7 90.6 315.8 80 334.6 80z"/>
          </g>
        </svg>
         `,
    
}






function renderTaskIcons(tasks = []) {
  const max = 2;
  let html = "";

  tasks.slice(0, max).forEach((t, i) => {
    const isLast = i === max - 1;
    const hasMore = tasks.length > max;

    html += `
      <div class="task-icon" style="background:${t.icon_color}">
        ${t.icon_svg}
        ${
          isLast && hasMore
            ? `<span class="more-icons">+${tasks.length - max}</span>`
            : ``
        }
      </div>
    `;
  });

  return html;
}


function renderRewards(rewards = []) {
  const maxRewards = window.innerWidth <= 430 ? 2 : 3;

  return rewards.slice(0, maxRewards).map(r => {
    const type = r.type;
    const data = r.data || {};
    const dist = (r.distribution_type || "ALL").toUpperCase();
    let icon = REWARD_ICONS[dist] || REWARD_ICONS.ALL;

    let setupStyle = "";

    if (r.fcfs) {
      const { claim_count, max_claim } = r.fcfs;
      icon = buildFcfsGradientSvg(claim_count, max_claim);
    }

    if (type === "xp") {
      return `
        <div class="badge-wrapper">
          <div class="badge-xp">
            <div class="badge-inner">
              <div class="xp">XP</div>
              <div class="points"><span>${data.amount || 0}</span></div>
              <div class="sparkle one"></div>
              <div class="sparkle two"></div>
              <div class="sparkle three"></div>
            </div>
          </div>
          <div class="setup-icon" ${setupStyle}>${icon}</div>
        </div>
      `;
    }

    if (type === "role") {
      return `
        <div class="badge-wrapper">
          <div class="badge-role">
            <div class="badge-inner">
              <img src="https://xpcqiovfesvllsljxhac.supabase.co/storage/v1/object/public/uploads/discord_reward.png">
              <div class="points"><span>${data.role || ""}</span></div>
              <div class="sparkle one"></div>
              <div class="sparkle two"></div>
              <div class="sparkle three"></div>
            </div>
          </div>
          <div class="setup-icon" ${setupStyle}>${icon}</div>
        </div>
      `;
    }

    if (type === "token") {
      return `
        <div class="badge-wrapper">
          <div class="badge-token">
            <div class="badge-inner">
              <div class="points">
                <span>${data.amount_per_winner || ""} ${data.symbol || ""}</span>
              </div>
              <div class="sparkle one"></div>
              <div class="sparkle two"></div>
              <div class="sparkle three"></div>
            </div>
          </div>
          <div class="setup-icon" ${setupStyle}>${icon}</div>
        </div>
      `;
    }

    if (type === "custom") {
      return `
        <div class="badge-wrapper">
          <div class="badge-custom">
            <div class="badge-inner">
              <div class="points">
                <span>${data.text || "Custom"}</span>
              </div>
              <div class="sparkle one"></div>
              <div class="sparkle two"></div>
              <div class="sparkle three"></div>
            </div>
          </div>
          <div class="setup-icon" ${setupStyle}>${icon}</div>
        </div>
      `;
    }

    return "";
  }).join("");
}


function renderCompleted(label = "Completed") {
  return `
    <div class="complete-main">
      <div class="complete-container">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="-5.0 -10.0 110.0 135.0" fill="currentColor" stroke="currentColor" width="13" height="13">
        <path d="m85.652 6.5938c-15.199 4.6992-33.309 28.609-50.668 53.164-7.3672-12.414-15.172-16.559-23.242-12.312-0.99609 0.52344-1.6523 1.5273-1.7344 2.6562-0.082031 1.1406 0.42969 2.2422 1.3555 2.918 5.8516 4.2734 11.922 11.848 19.141 23.84v-0.003906c1.2891 2.1758 3.6328 3.5039 6.1562 3.4883h0.11719c2.6016-0.023438 4.9844-1.4453 6.2461-3.7188 7.0234-12.734 14.738-25.07 23.109-36.957 6.8594-9.75 14.508-18.926 22.867-27.43 1.125-1.1016 1.332-2.8359 0.5-4.1719-0.77734-1.332-2.3789-1.9453-3.8477-1.4727z"/>
        </svg>
        <span class="completed-subquest" style="color: currentColor">${label}</span>
      </div>
    </div>
  `;
}


function renderPending() {
  return `
    <div class="pending-reviews">
      <div class="pending-scount">
        <div class="preview-display" style="font-size:11px;font-weight:550;">
          in review
        </div>
      </div>
    </div>
  `;
}



function renderLocked() {
  return `
    <div class="lock-main">
      <div class="lock-scount" style="display:flex; align-items:center; gap:4px;">

      <svg
        viewBox="0 0 24 24"
        fill="none" width="11" height="11"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 14.5V16.5M7 10.0288C7.47142 10 8.05259 10 8.8 10H15.2C15.9474 10 16.5286 10 17 10.0288M7 10.0288C6.41168 10.0647 5.99429 10.1455 5.63803 10.327C5.07354 10.6146 4.6146 11.0735 4.32698 11.638C4 12.2798 4 13.1198 4 14.8V16.2C4 17.8802 4 18.7202 4.32698 19.362C4.6146 19.9265 5.07354 20.3854 5.63803 20.673C6.27976 21 7.11984 21 8.8 21H15.2C16.8802 21 17.7202 21 18.362 20.673C18.9265 20.3854 19.3854 19.9265 19.673 19.362C20 18.7202 20 17.8802 20 16.2V14.8C20 13.1198 20 12.2798 19.673 11.638C19.3854 11.0735 18.9265 10.6146 18.362 10.327C18.0057 10.1455 17.5883 10.0647 17 10.0288M7 10.0288V8C7 5.23858 9.23858 3 12 3C14.7614 3 17 5.23858 17 8V10.0288"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>

        <div class="lock-text">Locked</div>
      </div>
    </div>
  `;
}


function renderCooldown(sq) {
  return `
    <div class="timer-main">
      <div class="timer-scount">
        <div class="cool-display" style="font-size:11px;font-weight:550;">
          Try again in:
          <span class="cooldown-retry" 
                data-cooldown-until="${sq.cooldown_until}">
            --
          </span>
        </div>
      </div>
    </div>
  `;
}

function formatCooldown(seconds) {
  if (seconds <= 0) return "0s";

  const minute = 60;
  const hour   = 60 * minute;
  const day    = 24 * hour;
  const week   = 7 * day;
  const month  = 30 * day; // logical month for cooldowns

  // seconds
  if (seconds < minute) {
    return `${seconds}s`;
  }

  // minutes
  if (seconds < hour) {
    const m = Math.floor(seconds / minute);
    return `${m}min`;
  }

  // hours + minutes ✅
  if (seconds < day) {
    const h = Math.floor(seconds / hour);
    const rem = seconds % hour;
    const m = Math.floor(rem / minute);

    if (m > 0) {
      return `${h}hr ${m}min`;   // 👉 2hr 20min
    }
    return `${h}hr`;             // 👉 2hr
  }

  // days
  if (seconds < week) {
    const d = Math.floor(seconds / day);
    return `${d}day${d > 1 ? "s" : ""}`;
  }

  // weeks
  if (seconds < month) {
    const w = Math.floor(seconds / week);
    return `${w}week${w > 1 ? "s" : ""}`;
  }

  // months
  const mo = Math.floor(seconds / month);
  return `${mo}month${mo > 1 ? "s" : ""}`;
}

function formatFullCountdown(seconds) {
  if (seconds <= 0) return "0s";

  const day = 86400, hour = 3600, minute = 60;

  const d = Math.floor(seconds / day);
  const h = Math.floor((seconds % day) / hour);
  const m = Math.floor((seconds % hour) / minute);
  const s = Math.floor(seconds % minute);

  let parts = [];
  if (d > 0) parts.push(`${d}d`);
  if (d > 0 || h > 0) parts.push(`${h}h`);
  parts.push(`${String(m).padStart(2, "0")}m`);
  parts.push(`${String(s).padStart(2, "0")}s`);

  return parts.join(" ");
}

function initCooldownTimers() {
  const timers = document.querySelectorAll(".cooldown-retry");
  if (!timers.length) return;

  function update() {
    const now = Date.now();

    timers.forEach(el => {
      const untilRaw = el.dataset.cooldownUntil;
      if (!untilRaw) return;

      const until = new Date(untilRaw).getTime();
      if (isNaN(until)) return;

      const diff = Math.floor((until - now) / 1000);

      const isVoteOpenTimer = el.classList.contains("vote-opens-timer");
      const isVoteEndTimer  = el.classList.contains("vote-ends-timer");

      const timerMain  = el.closest(".timer-main");
      const previewBox = el.closest(".preview-box");

      if (diff > 0) {
        el.innerText = (isVoteOpenTimer || isVoteEndTimer)
          ? formatFullCountdown(diff)
          : formatCooldown(diff);

        if (previewBox) previewBox.classList.add("try-again");
        return;
      }

      if (el.dataset.cooldownDone === "1") return;
      el.dataset.cooldownDone = "1";

      /* ---- VOTE-OPENS TIMER: unlock live (existing behavior) ---- */
      if (isVoteOpenTimer) {
        const wrap = el.closest(".vote-opens-wrap");
        if (wrap) wrap.remove();

        const tasksList = document.querySelector(".tasks-list.disabled-tasks");
        if (tasksList) tasksList.classList.remove("disabled-tasks");

        const claimBtn = document.querySelector("#claim-task");
        if (claimBtn && !claimBtn.classList.contains("disabled-task")) {
          claimBtn.removeAttribute("disabled");
          claimBtn.classList.remove("disable");
          claimBtn.classList.add("enabled");
          claimBtn.style.cursor = "pointer";
        }
        return;
      }

      /* ---- VOTE-ENDS TIMER: lock live, swap in "Voting Ended" ---- */
      if (isVoteEndTimer) {
        const wrap = el.closest(".vote-ends-wrap");
        if (wrap) {
          wrap.outerHTML = `<span class="span-con voting-ended-pill">${__th("Voting has ended")}</span>`;
        }

        const tasksList = document.querySelector(".tasks-list");
        if (tasksList) tasksList.classList.add("disabled-tasks");

        const claimBtn = document.querySelector("#claim-task");
        if (claimBtn) {
          claimBtn.textContent = __t("Voting Ended");
          claimBtn.setAttribute("disabled", "true");
          claimBtn.classList.remove("enabled");
          claimBtn.classList.add("disable", "disabled-task");
          claimBtn.style.cursor = "not-allowed";
        }
        return;
      }

      /* ---- NORMAL SUBQUEST COOLDOWN (existing, unchanged) ---- */
      if (timerMain) timerMain.remove();
      if (previewBox) previewBox.classList.remove("try-again");

      const claimSection = el.closest(".claim-button") || document.querySelector(".claim-button");
      if (!claimSection) return;

      const claimBtn2 = claimSection.querySelector("#claim-task");
      const coolDisplay = claimSection.querySelector(".cool-display");
      if (coolDisplay) coolDisplay.style.display = "none";
      if (claimBtn2) {
        claimBtn2.style.display = "flex";
        claimBtn2.classList.remove("enabled");
        claimBtn2.classList.add("disable");
        claimBtn2.setAttribute("disabled", "true");
        claimBtn2.style.cursor = "not-allowed";
      }
    });
  }

  update();
  setInterval(update, 1000);
}


function renderRecurrence(text){
  if (!text || text === "None") return "";

  return `
    <span style="
      display: inline-flex;
      align-items: center;
      gap: 4px;
      margin-left: 5px;
      border-radius: 12px;
      background: var(--bg-hover-hover);
      padding: 4px;
    ">
      <svg xmlns="http://www.w3.org/2000/svg" 
          width="12" height="12"
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor"
          stroke-width="1.7" 
          stroke-linecap="round" 
          stroke-linejoin="round">
        <path d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0
                3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25
                0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"/>
      </svg>
      <span style="font-size: 11px; font-weight: 630;">
        ${text}
      </span>
    </span>
  `;
}









window.__ACTIVE_SUBQUEST__ = null;  
window.__FETCH_LOCK__ = false;    
const recurrenceSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99" />
    </svg>
`;

const cooldownSvg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" fill="none" viewBox="0 0 24 24" stroke-width="1.5" stroke="currentColor" class="w-5 h-5">
  <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
`;
function pushSubquestURL(questUUID, subUUID){
 

  const newPath = `/${communitySlug}/quest/${questUUID}/${subUUID}`;
  const current = window.location.pathname.replace(/\/+$/, "");

  if(newPath !== current){
    window.history.pushState(
      { questUUID, subUUID },
      "",
      newPath
    );
  }
}
 

function parseInlineStyles(text){
  let t = text;

  // bold *text*
  t = t.replace(/\*(.*?)\*/g, "<b>$1</b>");

  // italic _text_
  t = t.replace(/_(.*?)_/g, "<i>$1</i>");

  // underline ~text~
  t = t.replace(/~(.*?)~/g, "<u>$1</u>");

  // strike !text!
  t = t.replace(/!(.*?)!/g, "<s>$1</s>");

  return t;
}



function parseInlineStyles(text){
  let t = text;

  t = t.replace(/\*(.*?)\*/g, "<b>$1</b>");
  t = t.replace(/_(.*?)_/g, "<i>$1</i>");
  t = t.replace(/~(.*?)~/g, "<u>$1</u>");
  t = t.replace(/!(.*?)!/g, "<s>$1</s>");

  return t;
}

/* =========================
   STRIP TRAILING PUNCTUATION
   FROM AUTO-DETECTED URLS

   Only strips punctuation found at the
   very end of the matched string, so
   query params (?foo=bar&baz=1) and
   in-path characters are NEVER touched —
   only a trailing , . ; : ! ? ) ] } etc.
   gets moved outside the <a> tag.
========================= */
function stripTrailingPunctuation(url){
  const trailingPunctRe = /[),.;:!?\]}'"*_~]+$/;
  const match = url.match(trailingPunctRe);

  if (!match) return { cleanUrl: url, trailing: "" };

  let trailing = match[0];
  let cleanUrl = url.slice(0, url.length - trailing.length);

  // don't strip a ")" if it's actually closing a "(" that's part of the URL
  while (trailing.startsWith(")")) {
    const opens  = (cleanUrl.match(/\(/g) || []).length;
    const closes = (cleanUrl.match(/\)/g) || []).length;
    if (opens > closes) {
      cleanUrl += ")";
      trailing = trailing.slice(1);
    } else {
      break;
    }
  }

  return { cleanUrl, trailing };
}


function parseQuestDescription(text){
  if(!text) return "";

  let out = text;

  /* =========================
     1) INLINE STYLES FIRST
  ========================= */
  out = parseInlineStyles(out);

  /* =========================
     2) ["Text" https://url]
  ========================= */
  out = out.replace(
    /\["([\s\S]*?)"\s+(https?:\/\/[^\s<>"']+)\]/g,
    (match, label, url) => {
      const { cleanUrl } = stripTrailingPunctuation(url.trim());
      return `<a href="${cleanUrl}" class="quest-link-init" target="_blank" rel="noopener noreferrer">${label}</a>`;
    }
  );

  /* =========================
     3) AUTO LINK FULL URLS
  ========================= */
  out = out.replace(
    /(^|[\s>])(https?:\/\/[^\s<>"']+)/g,
    (match, prefix, url) => {

      // prevent nested links
      if(url.includes('href="')) return match;

      const { cleanUrl, trailing } = stripTrailingPunctuation(url);

      return `${prefix}<a href="${cleanUrl}" class="quest-link-init" target="_blank" rel="noopener noreferrer">${cleanUrl}</a>${trailing}`;
    }
  );

  /* =========================
     4) AUTO LINK DOMAINS
  ========================= */
  out = out.replace(
    /(^|[\s>])((?:www\.)?[a-zA-Z0-9-]+\.(?:com|net|org|io|co|app|xyz|site|dev|ai)(?:\/[^\s<>"']*)?)/g,
    (match, prefix, domainAndPath) => {

      // skip if already linked
      if(domainAndPath.includes("href=")) return match;

      const { cleanUrl: cleanDomain, trailing } = stripTrailingPunctuation(domainAndPath);
      const url = `https://${cleanDomain}`;

      return `${prefix}<a href="${url}" class="quest-link-init" target="_blank" rel="noopener noreferrer">${cleanDomain}</a>${trailing}`;
    }
  );

  /* =========================
     5) KEEP LINE BREAKS
     - newlines next to block tags / <br> are dropped (they'd double the gap)
     - every other newline becomes <br>
  ========================= */
  out = out.replace(/\r\n?/g, "\n");
  out = out.replace(/\n*(<\/?(?:div|p|br)\b[^>]*>)\n*/gi, "$1");
  out = out.replace(/\n/g, "<br>");

  return out;
}

function initSocialTooltips(communitySlug) {

  const socialMessages = {
    twitter: "Twitter connection is enabled. Turn it off in ",
    github: "Github connection is enabled. Turn it off in ",
    discord: "Discord connection is enabled. Turn it off in ",
    youtube: "YouTube connection is enabled. Turn it off in ",
    telegram: "Telegram connection is enabled. Turn it off in "
  };

  /* ---------- ROOT CONTAINER ---------- */
  const viewportRoot = document.querySelector('.quest-complete') || document.body;

  /* ---------- CREATE ONE GLOBAL DROPDOWN ---------- */
  const dropdown = document.createElement("div");
  dropdown.className = "info-global-dropdown";

  const textSpan = document.createElement("span");

  const link = document.createElement("a");
  link.className = "settings-link";
  link.textContent = __t("settings.");
  link.target = "_blank";
  link.rel = "noopener noreferrer";

  // 🔥 IMPORTANT: prevent outside click handler from killing navigation
  link.addEventListener("click", (e) => {
    e.stopPropagation();
  });

  dropdown.appendChild(textSpan);
  dropdown.appendChild(link);
  document.body.appendChild(dropdown);

  let activeInfo = null;

  /* ---------- CLOSE ---------- */
  function closeDropdown() {
    dropdown.classList.remove("active");
    activeInfo = null;
  }

  /* ---------- POSITION ENGINE ---------- */
  function positionDropdown(infoEl) {
    const infoRect = infoEl.getBoundingClientRect();
    const rootRect = viewportRoot.getBoundingClientRect();

    const dropdownWidth = dropdown.offsetWidth || 260;
    const dropdownHeight = dropdown.offsetHeight || 60;
    const gap = 8;

    const viewportTop = rootRect.top + window.scrollY;
    const viewportBottom = rootRect.bottom + window.scrollY;
    const viewportLeft = rootRect.left + window.scrollX;
    const viewportRight = rootRect.right + window.scrollX;

    const infoTop = infoRect.top + window.scrollY;
    const infoBottom = infoRect.bottom + window.scrollY;
    const infoRight = infoRect.right + window.scrollX;

    dropdown.classList.remove("arrow-up", "arrow-down");

    let top;
    let direction = "up";

    const spaceAbove = infoTop - viewportTop;
    const spaceBelow = viewportBottom - infoBottom;

    if (spaceAbove >= dropdownHeight + gap) {
      top = infoTop - dropdownHeight - gap;
      direction = "up";
    } else if (spaceBelow >= dropdownHeight + gap) {
      top = infoBottom + gap;
      direction = "down";
    } else {
      top = viewportTop + 8;
      direction = "up";
    }

    let left = infoRight - dropdownWidth;

    if (left < viewportLeft) left = viewportLeft + 8;
    if (left + dropdownWidth > viewportRight) {
      left = viewportRight - dropdownWidth - 8;
    }

    dropdown.style.top = top + "px";
    dropdown.style.left = left + "px";

    dropdown.classList.add(direction === "up" ? "arrow-down" : "arrow-up");
  }

  /* ---------- BIND CARDS ---------- */
  document.querySelectorAll('.connect-card').forEach(card => {
    const info = card.querySelector('.info');
    const btn  = card.querySelector('.connect-btn');
    if (!info || !btn) return;

    let social = ["twitter", "discord", "youtube", "telegram"]
      .find(s => btn.classList.contains(s)) || "twitter";

    info.addEventListener("click", (e) => {
      e.stopPropagation();

      if (activeInfo === info) {
        closeDropdown();
        return;
      }

      activeInfo = info;

      textSpan.textContent = socialMessages[social];
      link.href = `/community/${communitySlug}/settings/security`;

      dropdown.classList.add("active");
      positionDropdown(info);
    });
  });

  /* ---------- GLOBAL CLOSE EVENTS ---------- */
  document.addEventListener("click", closeDropdown);
  window.addEventListener("resize", closeDropdown);

  document.addEventListener("scroll", closeDropdown, {
    passive: true,
    capture: true
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) closeDropdown();
  });
}

/* =========================
   INLINE STYLE PARSER
========================= */


function bindSocialConnectNext() {
  if (window.__SOCIAL_CONNECT_NEXT_BOUND__) return;
  window.__SOCIAL_CONNECT_NEXT_BOUND__ = true;

  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".js-social-connect-btn");
    if (!btn) return;

    if (btn.dataset.platform === "telegram") {
      try {
        sessionStorage.setItem("tg_next", window.location.pathname);
      } catch (_) {}
      return; 
    }

    e.preventDefault();
    const currentPath = window.location.pathname;
    const url = new URL(btn.href, window.location.origin);
    url.searchParams.set("next", currentPath);
    window.location.href = url.toString();
  }, true);
}

function renderSocialConnects(socials_to_show = {}, can_view_info = false) {
  if (!socials_to_show) return "";

  const platforms = ["twitter", "discord", "youtube", "telegram", "github", "tiktok"];
  const activePlatforms = platforms.filter(p => socials_to_show[p]);
  if (!activePlatforms.length) return "";

  // ⚠️ real paths, no Jinja — `next` is appended client-side on click
  const links = {
    twitter:  "/twitter-login",
    discord:  "/discord/connect",
    youtube:  "/youtube/login",
    github:   "/github/login",
    tiktok:   "/tiktok/login",
    telegram: `https://oauth.telegram.org/auth?bot_id=7686743241&origin=${window.location.origin}&return_to=${window.location.origin}/telegram/callback`
  };

  const labels = {
    twitter:  "Connect Twitter",
    discord:  "Connect Discord",
    youtube:  "Connect YouTube",
    github:   "Link Github",
    tiktok:   "Connect TikTok",
    telegram: "Connect Telegram"
  };

  return `
    <div class="logic-social">
      ${activePlatforms.map(platform => {
        const iconObj = PLATFORM_ICONS[platform] || {};
        const icon = iconObj.icon || "";
        const color = iconObj.color || "";

        return `
          <div class="connect-card">
            ${
              can_view_info
                ? `
                  <div class="info">
                    <i class="fa-solid fa-circle-question"></i>
                    Why am I seeing this?
                  </div>
                `
                : ""
            }

            <a href="${links[platform]}"
               class="connect-btn js-social-connect-btn ${platform}"
               data-platform="${platform}"
               style="${color ? `--platform-color:${color};` : ""}">
              ${icon}
              ${labels[platform]}
            </a>
          </div>
        `;
      }).join("")}
    </div>
  `;
}

function hasBlockingSocials(socials_to_show = {}) {
  return !!(
    socials_to_show.twitter ||
    socials_to_show.discord ||
    socials_to_show.github ||
    socials_to_show.youtube ||
    socials_to_show.telegram
  );
}


function renderQuestBlocks(blocks){
  if(!Array.isArray(blocks) || !blocks.length) return "";

  let html = "";

  blocks.forEach(block => {

    if(block.type === "text"){
      html += `
        <div class="desc-text">
          ${parseQuestDescription(block.html || "")}
        </div>
      `;
    }

    else if(block.type === "image"){
      if(!block.src) return;
      html += `
        <div class="desc-media">
          <img src="${block.src}" loading="lazy" />
        </div>
      `;
    }

    else if(block.type === "video"){
      if(!block.src) return;
      html += `
        <div class="desc-media">
          <video src="${block.src}" controls preload="metadata"></video>
        </div>
      `;
    }

  });

  return html;
}


function getQuestUUIDsFromURL() {
  const path = window.location.pathname.replace(/\/+$/, "");
  const match = path.match(/\/quest\/([^/]+)\/([^/]+)$/);

  if (!match) return { questUUID: null, subUUID: null };

  return { questUUID: match[1], subUUID: match[2] };
}

async function hookInviteTaskProgress(root = document) {
  const inviteCards = root.querySelectorAll('.card-container-quest.invite-task[data-task-id]');
  if (!inviteCards.length) return;

  const { questUUID, subUUID } = getQuestUUIDsFromURL();
  if (!questUUID || !subUUID) {
    console.warn("hookInviteTaskProgress: could not resolve quest/subquest UUID from URL");
    return;
  }

  await Promise.all([...inviteCards].map(async (card) => {
    const taskId = card.dataset.taskId;

    try {
      const res = await fetch(
        `/api/${communitySlug}/quest/${questUUID}/${subUUID}/invite-progress/${taskId}`,
        {
          method: "GET",
          headers: { "X-CSRFToken": csrfToken },
          credentials: "include"
        }
      );

      if (!res.ok) throw new Error("Failed to fetch invite progress");

      const data = await res.json();
      const invited  = data.invited_count  ?? 0;
      const required = data.required_count ?? 1;
      const percent  = Math.min(100, Math.round((invited / required) * 100));

      // progress bar
      const bar = card.querySelector(".progress-filled");
      if (bar) bar.style.width = percent + "%";

      // "N / M" count
      const countStrong = card.querySelector(".invite-count strong");
      if (countStrong) countStrong.textContent = invited;

      const totalSpan = card.querySelector(".quering-root");
      if (totalSpan) totalSpan.textContent = required;

      // "Invite X more friends to claim"
      const remainingStrong = card.querySelector(".invite-remaining strong");
      if (remainingStrong) remainingStrong.textContent = Math.max(0, required - invited);

      card.dataset.inviteCount    = invited;
      card.dataset.inviteRequired = required;

    } catch (err) {
      console.error("Invite progress fetch failed:", err);
    } finally {
      if (typeof validateAll === "function") validateAll();
    }
  }));
}


function renderQuestComplete(data){

  const subquest = data.subquest || {};
  const rewards  = data.rewards || [];
  const tasks    = data.tasks || [];

  const socials_to_show = data.security?.socials_to_show || {};
  const current_sprint  = data.sprint?.current || null;
  const ui = data.ui_state || {};

  const fcfs_claimed_count = ui.fcfs_claimed_count || {};
  const max_claimed_count  = 0; 

  const socialsBlocked = hasBlockingSocials(socials_to_show);

  const voteTime    = getVoteTimeState(subquest);
  const timeBlocked = subquest.is_expired || voteTime.state !== "active";

  // 🔥 combined — either reason disables the tasks section
  const tasksBlocked = socialsBlocked || timeBlocked;
  const isCoinHolderVoteQuest = tasks.some(t => t.type === "coin_holder_vote");

  return `
<div class="quest-content">

  <!-- ================= BACK HEADER ================= -->
  ${renderBackHeader()}

  <div class="render-content-init">

    <!-- Title -->
    <h1 style="margin-bottom:15px;">${subquest.title || ""}</h1>

    <!-- Meta info -->
    <div class="span-gap"
         style="display:flex;box-sizing:border-box;gap:12px;flex-wrap:wrap;">

    ${
      !isCoinHolderVoteQuest
        ? `
          <span class="span-con">
            ${cooldownSvg} Cooldown period: ${subquest.cooldown || "None"}
          </span>
        `
        : ``
    }

      <span class="span-con">
        ${recurrenceSvg} Recurrence: ${subquest.recurrence || "None"}
      </span>

      ${
        subquest.vote_start_date && subquest.vote_end_date
          ? `
            <span class="span-con">
              ${calendarSvg} ${formatQuestDateRange(subquest.vote_start_date, subquest.vote_end_date, subquest.user_timezone)}
            </span>
          `
          : ``
      }

      <!-- 🔥 NEW: show why tasks are locked -->
      ${
        voteTime.state === "not_started"
          ? `
            <span class="span-con vote-opens-wrap" data-vote-subquest="${subquest.uuid}">
              ${cooldownSvg} Opens in:
              <span class="cooldown-retry vote-opens-timer" data-cooldown-until="${voteTime.until.toISOString()}">--</span>
            </span>
          `
          : voteTime.state === "ended"
            ? `<span class="span-con voting-ended-pill">Voting has ended</span>`
            : ``
      }

      ${
        subquest.max_claim !== null && subquest.max_claim !== undefined
          ? `
            <span class="span-con">
      <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 50 50" fill="none" style="position: relative; top: -1.3px;">
        <g transform="scale(1) translate(5, 5)" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
          <!-- Four vertical tally lines -->
          <line x1="5" y1="40" x2="5" y2="10"/>
          <line x1="15" y1="40" x2="15" y2="10"/>
          <line x1="25" y1="40" x2="25" y2="10"/>
          <line x1="35" y1="40" x2="35" y2="10"/>
          
          <!-- Fifth diagonal line crossing the four -->
          <line x1="0" y1="10" x2="40" y2="40"/>
        </g>
      </svg>


              <span class="span-con cunter-sg-text">${subquest.claim_count ?? 0}/${subquest.max_claim}</span>
              
            </span>
          `
          : ``
      }

      ${
        subquest.streak_enabled && subquest.recurrence?.toLowerCase() === "daily"
          ? `
            <span class="span-con streak">
              <svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15.362 5.214A8.252 8.252 0 0 1 12 21 8.25 8.25 0 0 1 6.038 7.047 8.287 8.287 0 0 0 9 9.601a8.983 8.983 0 0 1 3.361-6.867 8.21 8.21 0 0 0 3 2.48Z" />
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 18a3.75 3.75 0 0 0 .495-7.468 5.99 5.99 0 0 0-1.925 3.547 5.975 5.975 0 0 1-2.133-1.001A3.75 3.75 0 0 0 12 18Z" />
              </svg>
              Streak
            </span>
            `
          : ``
      }
    </div>

    ${
      rewards.length
        ? `
          <div class="reward-label">Rewards</div>

          <div class="rewards-list" style="gap:10px;margin-top:10px;">
            ${rewards.map((reward, i) =>
              renderRewardCard(reward, i, fcfs_claimed_count)
            ).join("")}
          </div>
        `
        : ""
    }


    <!-- Description -->
    ${
      subquest.desc
      ? `
        <div class="quest-sdesc">
          ${renderQuestBlocks(subquest.desc)}
        </div>
      `
      : ""
    }
    <!-- Social connects -->
    ${renderSocialConnects(socials_to_show, data.community?.can_view_info)}

    <!-- Tasks header -->
    ${tasks.length === 1 
      ? `<div class="tasks-title ${!rewards.length ? "no-reward" : ""}">Task</div>` 
      : tasks.length > 1 
        ? `<div class="tasks-title ${!rewards.length ? "no-reward" : ""}">Tasks</div>` 
        : ""}


    <!-- Tasks list — 🔥 now also disabled when the vote window hasn't opened -->
    <div class="tasks-list ${tasksBlocked ? "disabled-tasks" : ""}" style="width: 100%;">
      ${tasks.map(task => renderTask(task)).join("")}
    </div>

    <!-- Claim section -->

  </div>
  ${renderClaimSection(subquest, ui, socials_to_show, tasks, timeBlocked)}

</div>
`;
}


function isNavigableBox(box){
  if (box.classList.contains("hidden")) return false;
  if (box.classList.contains("hiding")) return false;
  if (box.classList.contains("sprint-hidden")) return false;
  if (box.closest(".module-hidden")) return false;
  if (box.classList.contains("locked")) return false;
  if (box.classList.contains("completed")) return false;
  if (box.classList.contains("pending")) return false;
  if (box.classList.contains("try-again")) return false;
  if (box.classList.contains("expired")) return false;
  return true;
}

function getArrowTargets(){
  const boxes = getScopeBoxes();
  const active = window.__ACTIVE_SUBQUEST__;

  let curIdx = -1;
  if (active) {
    curIdx = boxes.findIndex(b =>
      b.dataset.quest === active.questUUID &&
      b.dataset.subquest === active.subUUID
    );
  }
  if (curIdx === -1) {
    curIdx = boxes.findIndex(b => b.classList.contains("active"));
  }

  let prev = null;
  let next = null;

  for (let i = curIdx - 1; i >= 0; i--) {
    if (isNavigableBox(boxes[i])) { prev = boxes[i]; break; }
  }
  for (let i = curIdx + 1; i < boxes.length; i++) {
    if (isNavigableBox(boxes[i])) { next = boxes[i]; break; }
  }

  return { prev, next };
}

function initPreviewKeyboardNav(){
  if (window.__KEYBOARD_NAV_BOUND__) return;
  window.__KEYBOARD_NAV_BOUND__ = true;

  document.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable='true']")) return;
    if (document.querySelector(".invite-overlay, .chv-vote-overlay")) return;

    const { prev, next } = getArrowTargets();
    const target = e.key === "ArrowDown" ? next : prev;
    if (!target) return;

    e.preventDefault();
    activatePreviewBox(target);
  });
}


function activatePreviewBox(box){
  if (!box) return;
  routeToSubquest(box);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      scrollToSubquestByUUID(box.dataset.subquest);
    });
  });
}




function createInviteOverlay(communitySlug, taskId) {
  const wrapper = document.createElement("div");

  wrapper.innerHTML = `
    <div class="invite-overlay">
      <div class="invite-modal">
        <button class="invite-close-btn" id="closeModalBtn">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
  
        </button>

        <h2>${__th("Invited friends")}</h2>

        <div class="invite-tabs">
          <button class="invite-tab invite-active"
            data-url="/${communitySlug}/${taskId}/active_invite">${__th("Active")}</button>

          <button class="invite-tab"
            data-url="/${communitySlug}/${taskId}/pending_invite">${__th("Pending")}</button>

          <button class="invite-tab"
            data-url="/${communitySlug}/${taskId}/consumed_invite">${__th("Consumed")}</button>
        </div>

        <div class="invite-content">${__th("Loading invites...")}</div>
      </div>
    </div>
  `;

  const overlay = wrapper.firstElementChild;

  // 🔒 hidden by default
  overlay.style.display = "none";

  document.body.appendChild(overlay);
  return overlay;
}



function destroyInviteOverlay(){
  document.querySelectorAll(".invite-overlay").forEach(o=>{
    o.remove();
  });
}

let __showInviteBound = false;

function bindShowInviteDelegate(){
  if(__showInviteBound) return;
  __showInviteBound = true;

  document.addEventListener("click", (e)=>{
    const btn = e.target.closest(".show-invite");
    if(!btn) return;

    e.preventDefault();
    e.stopPropagation();

    const inviteCard = btn.closest(".card-container-quest.invite-task");
    if(!inviteCard) return;

    const taskId = inviteCard.dataset.taskId;
    if(!taskId) return;

    destroyInviteOverlay();
    removeClaimLimitModal();

    const overlay = createInviteOverlay(communitySlug, taskId);
    initInviteModal(overlay);    

    overlay.style.display = "flex";
  });
}

function initInviteModal(overlay){

  if(!overlay) return;

  const inviteTabs     = overlay.querySelectorAll('.invite-tab');
  const inviterContent = overlay.querySelector('.invite-content');
  const closeBtn       = overlay.querySelector("#closeModalBtn");

  async function loadInviterContent(url, tab){
    inviterContent.innerHTML = "Loading...";

    try{
      const res = await fetch(url);
      if(!res.ok) throw new Error("HTTP error " + res.status);

      const html = await res.text();
      inviterContent.innerHTML = html;

      if(typeof initCopyButtons === "function") initCopyButtons();
      if(typeof initSubquestRedirects === "function") initSubquestRedirects();

    }catch(e){
      console.error("Invite load error:", e);
      inviterContent.innerHTML = "Error loading invites.";
    }

    inviteTabs.forEach(t=>t.classList.remove("invite-active"));
    if(tab) tab.classList.add("invite-active");
  }

  inviteTabs.forEach(tab=>{
    tab.addEventListener("click", ()=>{
      loadInviterContent(tab.dataset.url, tab);
    });
  });

  closeBtn.addEventListener("click", ()=>{
    destroyInviteOverlay();
  });

  overlay.addEventListener("click",(e)=>{
    if(e.target === overlay){
      destroyInviteOverlay();
    }
  });

  const defaultUrl = inviteTabs[0].dataset.url;
  loadInviterContent(defaultUrl, inviteTabs[0]);
}

function closeQuestPanel(){
  const container = document.querySelector(".quest-complete");
  const layout    = document.querySelector(".layout-root");

  destroyInviteOverlay();
  removeClaimLimitModal();

  document.querySelectorAll(".preview-box.active")
    .forEach(b => b.classList.remove("active"));

  if (container){
    container.classList.add("quest-hidden");
    container.innerHTML = "";
  }
  if (layout) layout.classList.remove("quest-open");

  window.__ACTIVE_SUBQUEST__ = null;
  window.__UI_STATE__ = {};
  window.__FETCH_LOCK__ = false;

  initResponsivePreviewGrid();
  initPreviewKeyboardNav();
  initArrowNavigation();
}

window.gobacktoquest = gobacktoquest;
function gobacktoquest(e){
  if (e){
    e.preventDefault();
    e.stopPropagation();
  }

  closeQuestPanel();
  history.pushState({}, "", `/${communitySlug}/quest`);

  const grid = document.querySelector(".preview-grid, .preview-container, .preview-root");
  if (grid) grid.scrollIntoView({ behavior: "smooth", block: "start" });
}





/* ============================
   TWITTER — helpers
   ============================ */

const VerifiedBadgeSVG = `<svg viewBox="0 0 22 22" width="14" height="14" fill="#1d9bf0" style="flex-shrink:0;vertical-align:middle;"><path d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.885-1.687-.47-.448-1.053-.754-1.687-.886-.633-.132-1.29-.084-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.886-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.446 1.054.752 1.687.884.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.293 2.136 2.136 4.949-4.95 1.293 1.294z"/></svg>`;

function getVerifiedBadgeSVG(verifiedType) {
  const colors = {
    blue: "#1d9bf0",
    business: "#ffd400",
    government: "#829aab",
  };
  const color = colors[verifiedType] || colors.blue;

  return `<svg viewBox="0 0 22 22" width="14" height="14" fill="${color}" style="flex-shrink:0;vertical-align:middle;"><path d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.885-1.687-.47-.448-1.053-.754-1.687-.886-.633-.132-1.29-.084-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.886-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.446 1.054.752 1.687.884.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.293 2.136 2.136 4.949-4.95 1.293 1.294z"/></svg>`;
}

const HeartSVGQ = `<svg viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg" fill="currentColor"><path d="M 983.384 381.465 c 0 -147.456 -119.467 -266.923 -266.923 -266.923 c -81.4649 0 -154.283 36.4089 -203.207 93.8662 c -48.9245 -57.4578 -121.856 -93.8662 -203.207 -93.8662 c -147.456 0 -266.923 119.467 -266.923 266.923 c 0 77.3689 35.6125 142.109 85.5609 195.811 L 514.275 947.964 l 378.994 -366.592 c 48.0142 -50.0622 90.112 -120.377 90.112 -199.907 Z"/></svg>`;

const RetweetSVGQ = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M17 1l4 4-4 4V6h-8a3 3 0 0 0-3 3v3H4V9a5 5 0 0 1 5-5h8V1zM7 23l-4-4 4-4v3h8a3 3 0 0 0 3-3v-3h2v3a5 5 0 0 1-5 5H7v3z"/></svg>`;

const NewaTabSVG = `<svg fill="currentColor" viewBox="0 0 24 24" width="16" height="16" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" d="M5,2 L7,2 C7.55228475,2 8,2.44771525 8,3 C8,3.51283584 7.61395981,3.93550716 7.11662113,3.99327227 L7,4 L5,4 C4.48716416,4 4.06449284,4.38604019 4.00672773,4.88337887 L4,5 L4,19 C4,19.5128358 4.38604019,19.9355072 4.88337887,19.9932723 L5,20 L19,20 C19.5128358,20 19.9355072,19.6139598 19.9932723,19.1166211 L20,19 L20,17 C20,16.4477153 20.4477153,16 21,16 C21.5128358,16 21.9355072,16.3860402 21.9932723,16.8833789 L22,17 L22,19 C22,20.5976809 20.75108,21.9036609 19.1762728,21.9949073 L19,22 L5,22 C3.40231912,22 2.09633912,20.75108 2.00509269,19.1762728 L2,19 L2,5 C2,3.40231912 3.24891996,2.09633912 4.82372721,2.00509269 L5,2 L7,2 L5,2 Z M21,2 L21.081,2.003 L21.2007258,2.02024007 L21.3121425,2.04973809 L21.4232215,2.09367336 L21.5207088,2.14599545 L21.6167501,2.21278596 L21.7071068,2.29289322 L21.8036654,2.40469339 L21.8753288,2.5159379 L21.9063462,2.57690085 L21.9401141,2.65834962 L21.9641549,2.73400703 L21.9930928,2.8819045 L22,3 L22,9 C22,9.55228475 21.5522847,10 21,10 C20.4477153,10 20,9.55228475 20,9 L20,5.414 L13.7071068,11.7071068 C13.3466228,12.0675907 12.7793918,12.0953203 12.3871006,11.7902954 L12.2928932,11.7071068 C11.9324093,11.3466228 11.9046797,10.7793918 12.2097046,10.3871006 L12.2928932,10.2928932 L18.584,4 L15,4 C14.4477153,4 14,3.55228475 14,3 C14,2.44771525 14.4477153,2 15,2 L21,2 Z"></path></svg>`;

const SpaceSVGQ = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 2a4 4 0 0 0-4 4v6a4 4 0 0 0 8 0V6a4 4 0 0 0-4-4z" fill="currentColor"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

const SetReminderSVG = `<svg width="16" height="16" fill="currentColor" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 122.88 118.68"><title>time-reminder</title><path d="M73.23,104.88a17,17,0,0,1-2,5.34,17.28,17.28,0,0,1-3.79,4.48,16.76,16.76,0,0,1-5.11,3,17.25,17.25,0,0,1-5.86,1,17.47,17.47,0,0,1-5.87-1,16.47,16.47,0,0,1-5.09-3,17.06,17.06,0,0,1-3.79-4.48,16.78,16.78,0,0,1-2-5.52,1.8,1.8,0,0,1,1.46-2.09l.32,0H71.5a1.8,1.8,0,0,1,1.81,1.81,2.64,2.64,0,0,1-.08.49ZM104.36,15A30.08,30.08,0,1,1,62.72,42.78a30.55,30.55,0,0,1,18.72-28,29.79,29.79,0,0,1,11.37-2.05A31.24,31.24,0,0,1,104.31,15l0,0ZM87.68,42.24a5.54,5.54,0,0,1,.71-.65l.37-.26V29.89a3.18,3.18,0,0,1,5.44-2.25,3.17,3.17,0,0,1,.94,2.25V41.33a6,6,0,0,1,.92.75,5.91,5.91,0,0,1,.74.9h7.8a3.18,3.18,0,0,1,2.25.93l.06.06a3.2,3.2,0,0,1,.87,2.2,3.19,3.19,0,0,1-3.18,3.18H96.79A5.77,5.77,0,0,1,91.94,52a5.81,5.81,0,0,1-4.26-9.73Zm21.89-15.76a23.89,23.89,0,0,0-21.09-6.73A23.35,23.35,0,0,0,75.9,26.21a23,23,0,0,0-4.6,6.59,23.7,23.7,0,0,0,38.27,26.73,23.56,23.56,0,0,0,6.94-16.76,23.83,23.83,0,0,0-.6-5.32,23.54,23.54,0,0,0-1.77-5v0a17.19,17.19,0,0,0-2-3.09,34.8,34.8,0,0,0-2.57-2.81ZM66.05,6.64A36.29,36.29,0,0,1,70.33,8c.89.35,1.76.74,2.62,1.15a38.09,38.09,0,0,0-5.5,4.09A31.45,31.45,0,0,0,63.15,12a3,3,0,0,1-2.56-2.58,4.23,4.23,0,0,0-1.12-2.73,4.3,4.3,0,0,0-2.81-.8,4.14,4.14,0,0,0-2.79.75,4.33,4.33,0,0,0-1.09,2.76h0A3,3,0,0,1,50.37,12,32.09,32.09,0,0,0,45,13.5a31.19,31.19,0,0,0-5,2.41,32.19,32.19,0,0,0-4.45,3.2A32.84,32.84,0,0,0,31.76,23h0a34,34,0,0,0-3.12,4.5,36.21,36.21,0,0,0-2.38,5,30,30,0,0,0-1.51,5.36,31.67,31.67,0,0,0-.49,5.7V57.65a57,57,0,0,1-.4,6.84,49.83,49.83,0,0,1-1.22,6.38l0,.14a38.69,38.69,0,0,1-2.3,6.32A41.65,41.65,0,0,1,17,83.17l-.12.18a36.12,36.12,0,0,1-5.16,5.83l-.08.07h89.83a36.76,36.76,0,0,1-5.15-5.78h0c-.39-.56-.76-1.11-1.11-1.68a38.47,38.47,0,0,0,6.58-.9,31.2,31.2,0,0,0,3.72,4,50.63,50.63,0,0,0,6.24,4.85,3,3,0,0,1-1.66,5.43H3a3,3,0,0,1-1.53-5.52,52.83,52.83,0,0,0,6.19-4.84A30,30,0,0,0,11.94,80a.76.76,0,0,1,.11-.14,36,36,0,0,0,2.86-5,30.06,30.06,0,0,0,1.93-5.33l0-.11a43.26,43.26,0,0,0,1.05-5.61,50.68,50.68,0,0,0,.37-6.12V43.57a37.49,37.49,0,0,1,.61-6.75,36.4,36.4,0,0,1,1.78-6.42,39.69,39.69,0,0,1,2.81-5.88,37.12,37.12,0,0,1,3.7-5.31l0,0h0a38.5,38.5,0,0,1,4.53-4.59A40.25,40.25,0,0,1,37,10.82,39.25,39.25,0,0,1,42.92,8,38.32,38.32,0,0,1,47.3,6.59a9,9,0,0,1,2.64-4.34A9.66,9.66,0,0,1,56.71,0a9.76,9.76,0,0,1,6.71,2.32,9,9,0,0,1,2.63,4.32Z"/></svg>`;

function truncateTweetText(text, max = 220){
  if(!text) return "";
  return text.length > max ? text.slice(0, max).trim() + "…" : text;
}

function formatTweetDate(iso){
  if(!iso) return "";
  const d = new Date(iso);
  if(isNaN(d)) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function formatSpaceDateTime(iso){
  if(!iso) return "";
  const d = new Date(iso);
  if(isNaN(d)) return "";
  const dateStr = d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  const timeStr = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${dateStr} · ${timeStr}`;
}

const SPACE_GRACE_PERIOD_MS = 60 * 60 * 1000; 

function getSpaceState(isLive, scheduledIso){
  if(isLive) return "live";
  if(!scheduledIso) return "ended";

  const d = new Date(scheduledIso);
  if(isNaN(d)) return "ended";

  const scheduledTime = d.getTime();
  const now = Date.now();

  // still in the future → upcoming
  if(scheduledTime > now) return "upcoming";

  // scheduled time has passed, but still inside the grace window →
  // treat it as live instead of immediately calling it ended
  if(now - scheduledTime < SPACE_GRACE_PERIOD_MS) return "live";

  return "ended";
}
function spaceCtaMeta(state){
  if(state === "live") {
    return { label: "Join Space Now", bg: "#1d9bf0", icon: SpaceSVGQ, disabled: false };
  }
  if(state === "upcoming") {
    return { label: "Set Reminder", bg: "#7856FF", icon: SetReminderSVG, disabled: false };
  }
  return { label: "Space Ended", bg: "#3a3a45", icon: "", disabled: true };
}

function buildEngageChip(type, tweetLink){
  const map = {
    like:    { svg: HeartSVGQ,   label: "Like" },
    retweet: { svg: RetweetSVGQ, label: "Retweet" }
  };
  const conf = map[type];
  if(!conf) return "";

  return `
    <a class="engage-chip ${type}" href="${tweetLink || '#'}" target="_blank" rel="noopener noreferrer">
      ${conf.svg}
      <span class="engage-chip-label">${conf.label}</span>
      ${NewaTabSVG}
    </a>
  `;
}

function buildReplyRow(value = ""){
  return `
    <div class="engage-reply-row js-engage-reply-row">
      <input
        type="text"
        class="engage-reply-input js-engage-reply-input input-wrapper-quest"
        placeholder="Paste the link to your reply"
        value="${value}"
      />
    </div>
  `;
}

function renderSpaceFace(data){
  const {
    link = "", title = "",
    hostName = "", hostHandle = "", hostAvatar = "",
    hostVerified = false, hostVerifiedType = "none",
    isLive = false, scheduledStart = ""
  } = data;

  const hasData = !!(title || hostName);
  if (!hasData) {
    return `<span class="tweet-preview-text centertxt">Preview.</span>`;
  }

  const state = getSpaceState(isLive, scheduledStart);
  const cta = spaceCtaMeta(state);
  const dateLabel = formatSpaceDateTime(scheduledStart);

  return `
    <div class="space-card">
      <div class="space-card-top">
        ${hostAvatar
          ? `<img class="space-host-avatar" src="${hostAvatar}">`
          : `<span class="space-host-avatar fallback-letter">${hostName ? hostName[0].toUpperCase() : "?"}</span>`
        }
        <div class="space-host-meta">
          <div class="space-host-name-row">
            <span class="space-host-name">${hostName || "Host"}</span>
            ${hostVerified ? getVerifiedBadgeSVG(hostVerifiedType) : ""}
            <span class="space-host-pill">Host</span>
          </div>
          ${hostHandle ? `<div class="space-host-handle">@${hostHandle}</div>` : ""}
        </div>
      </div>

      <div class="space-title">${title || "Space"}</div>

      <div class="space-meta-row">
        ${state === "live" ? `<span class="live-dot">● LIVE</span>` : ""}
        ${dateLabel ? `<span class="space-meta-date">${dateLabel}</span>` : ""}
      </div>
    </div>

    <a class="cta-quest space space-state-${state}"
      href="${link || "#"}"
      target="_blank"
      style="background:${cta.bg};${cta.disabled ? "opacity:.55;" : ""}">
      ${cta.icon}
      ${cta.label}
    </a>
  `;
}


function hookCoinHolderVoteTasks(root = document){
  root.addEventListener("click", (e) => {
    const btn = e.target.closest(".chv-project-item");
    if(!btn) return;

    const card = btn.closest(".card-container-quest.coin-holder-vote");
    if(!card) return;

    openCoinHolderVoteModal({
      card,
      zecPerVote: parseFloat(card.dataset.zecPerVote || "0"),
      projectIndex: btn.dataset.projectIndex,
      projectName: btn.dataset.projectName
    });
  });
}

function destroyCoinHolderVoteModal(){
  document.querySelectorAll(".chv-vote-overlay").forEach(o => o.remove());
}

function chvSkeletonHTML(){
  return `
    <div class="chv-vote-skeleton">
      <div class="chv-sk chv-sk-line" style="width:60%"></div>
      <div class="chv-sk chv-sk-line" style="width:40%"></div>
      <div class="chv-sk chv-sk-row"></div>
    </div>
  `;
}


function chvVoteBodyHTML({ projectName, zecPerVote, balance, balanceError }){
  const balanceText = balanceError
    ? "Couldn't load balance"
    : `${balance.toFixed(4)} ZEC available`;
 
  return `
    <div class="chv-vote-project-name">${escapeHtmlChv(projectName)}</div>
 
    <div class="chv-vote-info-row">
      <span class="chv-vote-label">Your balance</span>
      <span class="chv-vote-value ${balanceError ? "chv-err" : ""}">${balanceText}</span>
    </div>
 
    <div class="chv-vote-info-row">
      <span class="chv-vote-label">Minimum to vote</span>
      <span class="chv-vote-value">${zecPerVote} ZEC</span>
    </div>
 
    <div class="chv-vote-amount-wrap">
      <label class="chv-vote-amount-label" for="chv-vote-amount-input">Vote amount</label>
      <div class="chv-vote-amount-input-row">
        <input
          type="number"
          id="chv-vote-amount-input"
          class="chv-vote-amount-input"
          placeholder="${zecPerVote}"
          min="${zecPerVote}"
          step="0.0001"
          inputmode="decimal"
          autocomplete="off"
        />
        <span class="chv-vote-amount-suffix">ZEC</span>
      </div>
    </div>
 
    <div class="chv-vote-amount-error" style="display:none;"></div>
 
    <button type="button" class="chv-vote-deposit-btn">
      Deposit ZEC
    </button>
  `;
}
 
 
/* ---------------------------------------------------------
   3) openCoinHolderVoteModal() — wires up live validation:
      - amount must be a number > 0
      - amount must be >= zecPerVote (the minimum)
      - amount must be <= balance, else show insufficient-funds
        message + a "Deposit ZEC" CTA
--------------------------------------------------------- */
async function openCoinHolderVoteModal({ card, zecPerVote, projectIndex, projectName }){
  destroyCoinHolderVoteModal();
 
  const overlay = document.createElement("div");
  overlay.className = "chv-vote-overlay";
  overlay.innerHTML = `
    <div class="chv-vote-modal">
      <div class="chv-vote-header">
        <h2>${__th("Vote")}</h2>
        <button class="chv-vote-close" aria-label="Close">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="chv-vote-body">${chvSkeletonHTML()}</div>
      <div class="chv-vote-footer">
        <button class="chv-vote-cancel">${__th("Cancel")}</button>
        <button class="chv-vote-select" disabled>${__th("Select")}</button>
      </div>
    </div>
  `;
 
  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add("show"));
 
  const close = () => {
    overlay.classList.remove("show");
    setTimeout(() => overlay.remove(), 200);
  };
 
  overlay.querySelector(".chv-vote-close").addEventListener("click", close);
  overlay.querySelector(".chv-vote-cancel").addEventListener("click", close);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
 
  const body = overlay.querySelector(".chv-vote-body");
  const selectBtn = overlay.querySelector(".chv-vote-select");
 
  let balance = null;
  let balanceError = false;
 
  try {
    const res = await fetch(`/api/wallet/zec/balance`, { credentials: "include" });
    if (!res.ok) throw new Error("balance fetch failed");
    const data = await res.json();
    balance = parseFloat(data.balance) || 0;
  } catch (err) {
    console.error("ZEC balance fetch failed:", err);
    balanceError = true;
  }
 
  if (!document.body.contains(overlay)) return; // closed while loading
 
  body.innerHTML = chvVoteBodyHTML({ projectName, zecPerVote, balance, balanceError });
 
  const amountInput = body.querySelector(".chv-vote-amount-input");
  const amountRow    = body.querySelector(".chv-vote-amount-input-row");
  const amountError  = body.querySelector(".chv-vote-amount-error");
  const depositBtn   = body.querySelector(".chv-vote-deposit-btn");
 
  function clearAmountState(){
    amountRow.classList.remove("chv-input-error");
    amountInput.classList.remove("chv-input-error");
    amountError.style.display = "none";
    amountError.textContent = "";
    depositBtn.style.display = "none";
    selectBtn.disabled = true;
    selectBtn.classList.remove("chv-lit");
  }
 
  function showAmountError(msg, { withDeposit = false } = {}){
    amountRow.classList.add("chv-input-error");
    amountInput.classList.add("chv-input-error");
    amountError.textContent = msg;
    amountError.style.display = "block";
    depositBtn.style.display = withDeposit ? "inline-flex" : "none";
    selectBtn.disabled = true;
    selectBtn.classList.remove("chv-lit");
  }
 
  function validateAmount(){
    const raw = amountInput.value.trim();
    const amount = parseFloat(raw);
 
    clearAmountState();
 
    if (!raw || isNaN(amount) || amount <= 0) {
      return; // no error shown yet, just keep Select disabled
    }
 
    if (amount < zecPerVote) {
      showAmountError(`Minimum vote is ${zecPerVote} ZEC`);
      return;
    }
 
    if (balanceError) {
      // can't verify balance — block to be safe rather than let an
      // unaffordable vote through
      showAmountError("Couldn't verify your balance. Please try again.");
      return;
    }
 
    if (amount > balance) {
      showAmountError(
        "Insufficient ZEC balance for this amount. Please deposit more ZEC to continue.",
        { withDeposit: true }
      );
      return;
    }
 
    // ✅ valid amount
    selectBtn.disabled = false;
    selectBtn.classList.add("chv-lit");
  }
 
  amountInput.addEventListener("input", validateAmount);
 
  depositBtn.addEventListener("click", () => {
    close();
    if (typeof window.openDepositModal === "function") {
      window.openDepositModal();
    } else {
      window.location.href = "/wallet";
    }
  });
 
  selectBtn.addEventListener("click", () => {
    if (selectBtn.disabled) return;
 
    const amount = parseFloat(amountInput.value);
    if (isNaN(amount) || amount < zecPerVote) return; // guard, shouldn't happen
    if (!balanceError && amount > balance) return;      // guard, shouldn't happen
 
    const hiddenProject = card.querySelector(".chv-selected-project-index");
    if (hiddenProject) hiddenProject.value = projectIndex;
 
    const hiddenAmount = card.querySelector(".chv-selected-vote-amount");
    if (hiddenAmount) hiddenAmount.value = amount;
 
    card.querySelectorAll(".chv-project-item").forEach(el => {
      el.classList.remove("chv-selected");
      const amtLabel = el.querySelector(".chv-project-vote-amount");
      if (amtLabel) amtLabel.textContent = "";
    });
 
    const selectedItem = card.querySelector(
      `.chv-project-item[data-project-index="${projectIndex}"]`
    );
    if (selectedItem) {
      selectedItem.classList.add("chv-selected");
      const amtLabel = selectedItem.querySelector(".chv-project-vote-amount");
      if (amtLabel) amtLabel.textContent = `Voting ${amount} ZEC`;
    }
 
    const voteBtn = document.querySelector("#claim-task");
    if (voteBtn) {
      voteBtn.classList.add("enabled");
      voteBtn.classList.remove("disable");
      voteBtn.removeAttribute("disabled");
      voteBtn.style.cursor = "pointer";
    }
 
    close();
    if (typeof validateAll === "function") {
      validateAll();
    }

  });
}



function renderTask(task){
  if(!task || !task.type) return "";
  /* ============================
     INPUT TASKS (UI ONLY)
     ============================ */
  if(task.type === "url" || task.type === "text" || task.type === "numbers"){

    let inputType = "text";
    let title = "";
    let desc = "";
    let placeholder = "";

    if(task.type === "url"){
      inputType = "url";
      title = "URL";
      desc = "Paste a public link.";
      placeholder = "https://example.com";
    }

    if(task.type === "numbers"){
      inputType = "text";
      title = "Number";
      desc = "Enter a numeric value.";
      placeholder = "12345";
    }

    if(task.type === "text"){
      inputType = "text";
      title = "Text";
      desc = "Enter required text.";
      placeholder = "Type here...";
    }

    return `
<div class="card-container-quest input-task ${task.type}" style="color: var(--accent-${task.type})" data-task-id="${task.id}">

  <div class="badge-quest">
    <span class="badge-icon-quest">
      ${PLATFORM_ICONS[task.type]?.icon || "📝"}
    </span>
    <span>${title}</span>
  </div>

  <div class="card-wrapper-quest">
    <div class="card-quest">
      <div class="content-quest-none">

        <div class="title-quest">${task.config?.title || title}</div>

        <div class="description-quest">
          ${task.config?.description || desc}
        </div>

        <div class="input-wrapper-quest">
          <input
            type="${inputType}"
            placeholder="${task.config?.placeholder || placeholder}"
            ${task.type === "numbers" 
              ? `inputmode="numeric" pattern="[0-9]*"` 
              : ""}
          />

        </div>

        <p style="display:none" class="${task.type}-error"></p>

      </div>
    </div>
  </div>

</div>`;
  }
else if (task.type === "coin_holder_vote") {
 
  const zecPerVote = task.config?.zecPerVote || "0"; // ← this is now the MINIMUM per vote
  const projects = task.config?.projects || [];
 
  return `
<div class="card-container-quest coin-holder-vote"
     data-type="coin_holder_vote"
     data-task-id="${task.id}"
     data-zec-per-vote="${zecPerVote}"
     style="color:#F3B724">
 
  <div class="badge-quest">
    <span class="badge-icon-quest">${PLATFORM_ICONS["coin_holder_vote"]?.icon || ""}</span>
    <span>Coin Holder Vote</span>
  </div>
 
  <div class="card-wrapper-quest">
    <div class="card-quest">
      <div class="content-quest chv-live-root">
 
        <div class="chv-meta-row">
          <span class="chv-meta-item">Min ${zecPerVote} ZEC / vote</span>
        </div>
 
        <div class="chv-projects-list">
          ${projects.map((p, i) => `
            <button type="button" class="chv-project-item"
                    data-project-index="${i}"
                    data-project-name="${escapeHtmlChv(p.name || '')}">
              <span class="chv-project-name">${escapeHtmlChv(p.name || `Project ${i+1}`)}</span>
              ${p.description ? `<span class="chv-project-desc">${escapeHtmlChv(p.description)}</span>` : ""}
              <span class="chv-project-vote-amount"></span>
              <span class="chv-project-check"></span>
            </button>
          `).join("")}
        </div>
 
        <input type="hidden" class="chv-selected-project-index" value="">
        <input type="hidden" class="chv-selected-vote-amount" value="">
        <p style="display:none" class="coin_holder_vote-error"></p>
 
      </div>
    </div>
  </div>
 
</div>`;
}

  /* ============================
     DISCORD
     ============================ */
  if(task.type === "discord"){
    return `
<div class="card-container-quest discord" style="color: var(--accent-discord)" data-task-id="${task.id}">
  <div class="badge-quest">
    <span class="badge-icon-quest">${PLATFORM_ICONS.discord.icon}</span>
    <span>Discord</span>
  </div>

  <div class="card-wrapper-quest">
    <div class="card-quest">
      <div class="content-quest">
        <div class="avatar-quest">
          <img src="${task.config?.icon || ""}">
        </div>
        <h2>${task.config?.name || "Discord"}</h2>
        <a class="cta-quest"
           href="${task.config?.link || "#"}"
           target="_blank"
           style="background: var(--accent-discord-text)">
          Join ${task.config?.name || "Server"}
        </a>

        <p style="display: none;" class="discord-errir" >Join the Discord server to claim this task</p>

      </div>
    </div>
  </div>
</div>`;
  }
  else if (task.type === "github") {

    const repoUrl   = task.config?.link || "";
    const repoName  = task.config?.repo_name || "";
    const repoOwner = task.config?.repo_owner || "";
    const repoAvatar= task.config?.owner_avatar || "";
    const doStar    = task.config?.star !== false;
    const doFork    = !!task.config?.fork;

    const ctaLabel = doStar && doFork
      ? "Star & Fork this repo"
      : doFork
        ? "Fork this repo"
        : "Star this repo";

    return `

    <div class="card-container-quest social-task github"
        style="color: var(--accent-github)"  data-task-id="${task.id}">

      <div class="badge-quest">
        <span class="badge-icon-quest">
          ${PLATFORM_ICONS["github"]?.icon || `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z"/></svg>`}
        </span>
        <span>GitHub</span>
      </div>

      <div class="card-wrapper-quest">
        <div class="card-quest">
          <div class="content-quest">

            <div class="avatar-quest">
              <img src="${repoAvatar}" style="${repoAvatar ? '' : 'display:none'}">
              <span class="fallback-letter" style="${repoAvatar ? 'display:none' : ''}">
                ${repoOwner ? repoOwner[0].toUpperCase() : ''}
              </span>
            </div>

            <h2 class="community_name">${repoName || "Repository"}</h2>

            <div class="description-parnership" style="font-size:12px;opacity:.6">
              ${repoOwner ? `@${repoOwner}` : ""}
            </div>

            <a class="cta-quest js-github-cta"
              href="${repoUrl}"
              target="_blank"
              style="background: var(--accent-github-text)">
              ${ctaLabel}
            </a>
            <p style="display:none" class="github-error">
            </p>
          </div>
        </div>
      </div>
    </div>
  `;
  }
  /* ============================
     YOUTUBE
     ============================ */
  else if(task.type === "youtube"){
    return `
<div class="card-container-quest youtube" style="color: var(--accent-youtube)" data-task-id="${task.id}">
  <div class="badge-quest">
    <span class="badge-icon-quest">${PLATFORM_ICONS.youtube.icon}</span>
    <span>YouTube</span>
  </div>

  <div class="card-wrapper-quest">
    <div class="card-quest">
      <div class="content-quest">
        <div class="avatar-quest">
          <img src="${task.config?.icon || ""}">
        </div>
        <h2>${task.config?.name || "YouTube"}</h2>
        <a class="cta-quest"
           href="${task.config?.link || "#"}?sub_confirmation=1"
           target="_blank"
           style="background: var(--accent-youtube-text)">
          Subscribe to ${task.config?.name || "Channel"}
        </a>

        <div style="display: none;" class="yotube-error">Subcribe to the channel to claim this task</div>

      </div>
    </div>
  </div>
</div>`;
  }

  /* ============================
     TELEGRAM
     ============================ */
  else if(task.type === "telegram"){
    return `
<div class="card-container-quest telegram" style="color: var(--accent-telegram)" data-task-id="${task.id}">
  <div class="badge-quest">
      <span class="badge-icon-quest">${PLATFORM_ICONS.telegram.icon}</span>
      <span>Telegram</span>
    </div>

    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest">
          <div class="avatar-quest">
            <img src="${task.config?.icon || ""}">
          </div>
          <h2>${task.config?.name || "Telegram"}</h2>
          <a class="cta-quest"
            href="${task.config?.link || "#"}"
            target="_blank"
            style="background: var(--accent-telegram-text)">
            Join ${task.config?.name || "Channel"}
          </a>
          <p class="telegram-error" style="display: none;"></p>

        </div>
      </div>
    </div>
  </div>`;
  }
  /* ============================
   PARTNERSHIP
   ============================ */
  else if (task.type === "partnership") {

    return `
  <div class="card-container-quest partnership" data-type="partnership" data-task-id="${task.id}" style="color: var(--accent-partnership)">

    <div class="badge-quest">
      <span class="badge-icon-quest">
        ${PLATFORM_ICONS.partnership?.icon || "🤝"}
      </span>
      <span>Partnership</span>
    </div>

    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest">

          <div class="avatar-quest">
            <img 
              src="https://images.seeklogo.com/logo-png/46/1/nativa-fm-logo-png_seeklogo-464973.png"
            />
            <span class="partnerFallback fallback-letter"></span>
          </div>

          <h2 class="community_name">
            ${task.config?.community_name || "Community"}
          </h2>

          <div class="description-parnership">
            ${task.config?.about || ""}
          </div>

          <a href="${task.config?.link || "#"}"
            class="cta-quest"
            target="_blank"
            rel="noopener noreferrer"
            style="background: var(--accent-partnership-text)">
            Join
          </a>

          <p class="partnership-error" style="color: red; display: none;">
            Join the community to claim this task
          </p>

        </div>
      </div>
    </div>

  </div>`;
  }


  else if (task.type === "partnership_quest") {


    return `
  <div class="card-container-quest partnership_quest" data-type="partnership_quest" data-task-id="${task.id}" style="color: var(--accent-p-quest)">

    <div class="badge-quest">
      <span class="badge-icon-quest">
        ${PLATFORM_ICONS.partnership?.icon || "🤝"}
      </span>
      <span>Partnership Quest</span>
    </div>

    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest">

          <div class="avatar-quest">
            <img 
              src="https://images.seeklogo.com/logo-png/46/1/chatgpt-logo-png_seeklogo-465219.png"
              alt="Profile picture"
              style="display: block !important;" 
            />
            <span class="partnerFallback fallback-letter"></span>
          </div>

          <h2 class="community_name">
            ${task.config?.community_name || "Community"}
          </h2>

          <div class="description-parnership">
            ${task.config?.subquest_name || ""}
          </div>

          <a href="${task.config?.link || "#"}"
            class="cta-quest"
            target="_blank"
            rel="noopener noreferrer"
            style="background: var(--accent-p-quest-text)">
            Go to quest
          </a>

          <p class="partnership-error" style="color: red; display: none;">
            
          </p>

        </div>
      </div>
    </div>

  </div>`;
  }



  /* ============================
    OPTIONSCALE (STAR)
    ============================ */
  else if(task.type === "Optionscale(star)"){

    const starCount = task.config?.starCount || 5;

    return `
  <div class="card-container-quest optionscale-star" 
      data-type="Optionscale(star)" 
      data-task-id="${task.id}"
      style="color: var(--accent-star)">

    <!-- Badge -->
    <div class="badge-quest">
      <span class="badge-icon-quest">
        ${PLATFORM_ICONS["optionscale(star)"]?.icon || "⭐"}
      </span>
      <span>Star Take</span>
    </div>

    <!-- Wrapper -->
    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest star">

          <!-- Title -->
          <div class="polltits">
            ${task.title || task.config?.title || "Rate this"}
          </div>

          <!-- Description -->
          <div class="polldescs">
            ${task.description || task.config?.description || ""}
          </div>

          <!-- Stars -->
          <div class="stars js-stars-container" data-count="${starCount}">
            ${Array.from({ length: starCount }).map((_, i) => `
          <svg viewBox="0 0 24 24" width="30" height="30"   xmlns="http://www.w3.org/2000/svg" stroke="currentColor" fill="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9.15316 5.40838C10.4198 3.13613 11.0531 2 12 2C12.9469 2 13.5802 3.13612 14.8468 5.40837L15.1745 5.99623C15.5345 6.64193 15.7144 6.96479 15.9951 7.17781C16.2757 7.39083 16.6251 7.4699 17.3241 7.62805L17.9605 7.77203C20.4201 8.32856 21.65 8.60682 21.9426 9.54773C22.2352 10.4886 21.3968 11.4691 19.7199 13.4299L19.2861 13.9372C18.8096 14.4944 18.5713 14.773 18.4641 15.1177C18.357 15.4624 18.393 15.8341 18.465 16.5776L18.5306 17.2544C18.7841 19.8706 18.9109 21.1787 18.1449 21.7602C17.3788 22.3417 16.2273 21.8115 13.9243 20.7512L13.3285 20.4768C12.6741 20.1755 12.3469 20.0248 12 20.0248C11.6531 20.0248 11.3259 20.1755 10.6715 20.4768L10.0757 20.7512C7.77268 21.8115 6.62118 22.3417 5.85515 21.7602C5.08912 21.1787 5.21588 19.8706 5.4694 17.2544L5.53498 16.5776C5.60703 15.8341 5.64305 15.4624 5.53586 15.1177C5.42868 14.773 5.19043 14.4944 4.71392 13.9372L4.2801 13.4299C2.60325 11.4691 1.76482 10.4886 2.05742 9.54773C2.35002 8.60682 3.57986 8.32856 6.03954 7.77203L6.67589 7.62805C7.37485 7.4699 7.72433 7.39083 8.00494 7.17781C8.28555 6.96479 8.46553 6.64194 8.82547 5.99623L9.15316 5.40838Z" />
          </svg>
            `).join("")}
          </div>

        </div>
      </div>
    </div>

  </div>`;
  }


  else if(task.type === "Optionscale(numbers)") {
    const start = parseInt(task.config?.scale?.from) || 1;
    const end = parseInt(task.config?.scale?.to) || 10;
    const numbers = Array.from({length: end - start + 1}, (_, i) => start + i);

    return `
  <div class="card-container-quest optionscale-numbers" 
      data-type="Optionscale(numbers)" 
      data-task-id="${task.id}"
      style="color: var(--accent-numbers)">

    <!-- Badge -->
    <div class="badge-quest">
      <span class="badge-icon-quest">
        ${PLATFORM_ICONS["optionscale(numbers)"]?.icon || "🔢"}
      </span>
      <span>Number Scale</span>
    </div>

    <!-- Wrapper -->
    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest numbers">

          <!-- Title and description -->
          <div class="polltitn">${task.title || "Your Take"}</div>
          <div class="polldescn">${task.description || ""}</div>

          <!-- Numbers container -->
          <div class="number-container js-number-container">
            ${numbers.map(num => `<div class="number-box">${num}</div>`).join('')}
          </div>

          <!-- Left & Right labels -->
          <div class="containersters">
            <div class="left-div js-left-label">${task.labels?.left || ""}</div>
            <div class="right-div js-right-label">${task.labels?.right || ""}</div>
          </div>

        </div>
      </div>
    </div>
  </div>
    `;
  }


  else if (task.type === "visit-link") {

    const link = task.config?.link || "#";
    const preview = task.config?.preview || {};

    return `
  <a href="${link}"
    target="_blank"
    rel="noopener noreferrer"
    class="card-container-quest visit-link"
    data-type="visit-link"
    data-task-id="${task.id}"
    style="color: var(--accent-link)">

    <!-- Badge -->
    <div class="badge-quest">
      <span class="badge-icon-quest">
        ${PLATFORM_ICONS["visit-link"]?.icon || "🔗"}
      </span>
      <span>Visit Link</span>
    </div>

    <!-- Wrapper -->
    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest link-root">

          <div class="js-link-preview">

            <div class="js-link-preview-inner"
                style="display:flex; gap:12px; align-items:center;
                ${(!preview.image && !preview.title && !preview.description) ? "display:none;" : ""}">

              ${
                preview.image
                ? `<img class="js-link-preview-img"
                        src="${preview.image}"
                        style="width:120px;height:120px;border-radius:10px;object-fit:cover;">`
                : ``
              }

              <div class="link-text-wrap">
                <div class="js-link-preview-title">
                  ${preview.title || "Visit link"}
                </div>

                <div class="js-link-preview-desc">
                  ${preview.description || ""}
                </div>
              </div>

            </div>

          </div>

        </div>
      </div>
    </div>

  </a>`;
  }

  /* ============================
    QUIZ
    ============================ */
  else if(task.type === "quiz") {

    const allowMulti = !!task.config?.allowMultipleSelection;
    const options = task.config?.options || [];

    return `
  <div class="card-container-quest quiz" 
      data-type="quiz" 
      data-task-id="${task.id}"
      style="color: var(--accent-quiz)">

    <!-- Badge -->
    <div class="badge-quest">
      <span class="badge-icon-quest">${PLATFORM_ICONS["quiz"]?.icon || "🧠"}</span>
      <span>Quiz</span>
    </div>

    <!-- Wrapper -->
    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest quiz-root">

          <div class="polltitq">
            ${task.config?.title || "Quiz"}
          </div>

          <div class="polldescq">
            ${task.config?.description || ""}
          </div>

          <div class="radio-group">
            ${options.map((opt, i) => `
              <label class="custom-radio">
                <input 
                  type="${allowMulti ? "checkbox" : "radio"}"
                  name="${allowMulti ? "" : "quiz-${task.id}"}"
                  value="${i}"
                  data-task-id="${task.id}"
                />
                <span class="radio-ui"></span>
                <span class="radio-text">${opt || `Option ${i+1}`}</span>
              </label>
            `).join("")}
          </div>

          <div class="wrong-anser">
            Almost there! Try another answer.
          </div>

        </div>
      </div>
    </div>

  </div>`;
  }


  else if (task.type === "poll") {

    const allowMulti = !!task.config?.multiple;
    const options = task.config?.options || [];
    const allowOther = !!task.config?.other;

    return `
  <div class="card-container-quest poll" 
      data-type="poll" 
      data-task-id="${task.id}"
      style="color: var(--accent-poll)">

    <!-- Badge -->
    <div class="badge-quest">
      <span class="badge-icon-quest">
        ${PLATFORM_ICONS["poll"]?.icon || "📊"}
      </span>
      <span>Poll</span>
    </div>

    <!-- Wrapper -->
    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest quiz-root">

          <!-- Title -->
          <div class="polltitq">
            ${task.config?.title || "Poll"}
          </div>

          <!-- Description -->
          <div class="polldescq">
            ${task.config?.description || ""}
          </div>

          <!-- Options -->
          <div class="radio-group">
            ${options.map((opt, i) => `
              <label class="custom-radio">
                <input
                  type="${allowMulti ? "checkbox" : "radio"}"
                  name="${allowMulti ? "" : `poll-${task.id}`}"
                  value="${i}"
                  data-task-id="${task.id}"
                />
                <span class="radio-ui"></span>
                <span class="radio-text">${opt}</span>
              </label>
            `).join("")}

            ${allowOther ? `
              <div class="custom-radio other-option">
                <label class="other-radio">
                  <input
                    type="${allowMulti ? "checkbox" : "radio"}"
                    name="${allowMulti ? "" : `poll-${task.id}`}"
                    value="other"
                  />
                  <span class="radio-ui"></span>
                </label>

                <input 
                  type="text"
                  class="other-input"
                  placeholder="Other (please specify)"
                  onfocus="this.previousElementSibling.querySelector('input').checked = true"
                />
              </div>
            ` : ""}

          </div>

        </div>
      </div>
    </div>

  </div>`;
  }

  else if (task.type === "file-upload") {

    const fileCount = task.config?.fileCount || 1;
    const fileTypes = task.config?.fileTypes || [];
    const accept = buildAcceptString(fileTypes);

    return `
  <div class="card-container-quest file-upload"
      data-type="file-upload"
      data-task-id="${task.id}"
      style="color: var(--accent-upload)">

    <!-- Badge -->
    <div class="badge-quest">
      <span class="badge-icon-quest">
       ${PLATFORM_ICONS["file-upload"].icon}
      </span>
      <span>File Upload</span>
    </div>

    <!-- Wrapper -->
    <div class="card-wrapper-quest file-up">
      <div class="card-quest">
        <div class="content-quest uploader-root"
            data-file-count="${fileCount}"
            data-file-types="${fileTypes.join(",")}">

          <!-- Upload UI -->
          <div class="upload-box-init-q">

            <div class="dragPrompt">
              <span class="initialPrompt">
                <span class="choose-file">Choose a file</span>
              </span>
              <span> or </span>
              <strong>drag & drop here</strong>
            </div>

            <div class="divers">
              <div class="chosenFilesContainer"></div>
              <div class="file-preview"></div>


              

              <input 
                type="file"
                class="fileUpload-init-makein"
                name="files"
                ${fileCount > 1 ? "multiple" : ""}
                ${accept ? `accept="${accept}"` : ""}
                hidden
              />

            </div>

          </div>

        </div>
      </div>
    </div>

  </div>`;
  }
else if (task.type === "puzzle") {

  const title = task.config?.title || "Puzzle";
  const desc = task.config?.description || "";
  const placeholder = task.config?.placeholder || "";

  return `
  <div class="card-container-quest input-task puzzle"
       data-task-id="${task.id}"
       style="color: var(--accent-puzzle)">

    <!-- Badge -->
    <div class="badge-quest">
      <span class="badge-icon-quest">
        ${PLATFORM_ICONS["puzzle"]?.icon || "🧩"}
      </span>
      <span class="position-pp-zle">Puzzle</span>
    </div>

    <!-- Wrapper -->
    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest-none">

          <div class="title-quest">${title}</div>

          <div class="description-quest">
            ${desc}
          </div>

          <div class="input-wrapper-quest puzzle-input">
            <input
              type="text"
              class="puzzle-answer-input"
              placeholder="${placeholder}"
              autocomplete="off"
              spellcheck="false"
            />
          </div>

          <p style="display:none" class="puzzle-error"></p>

        </div>
      </div>
    </div>
  </div>`;
}

  else if (task.type === "invite") {

    const numInvites = task.config?.numInvites || 1;
    const activeInvites = task.progress?.active_invites || 0;
    const inviteCode = task.config?.invite_code || "";
    const percentComplete = numInvites > 0 
      ? Math.min(100, Math.round((activeInvites / numInvites) * 100)) 
      : 0;

    const xpForValidInvite = task.config?.xp_for_valid_invite || 0;

    const subquestName = task.config?.subquest_name || null;
    const subquestUUID = task.config?.subquest_uuid || null;

    const requireTwitterMatch = !!task.config?.require_twitter_match;

    const questUUID = task.config?.subquest_quest_uuid || null;


    const inviteLink = `${window.location.origin}/${communitySlug}/invite/${inviteCode}`;

    // 🔥 dynamic step numbering — blocks 1 & 2 are always shown,
    // so conditional blocks pick up numbering from 3 onward,
    // adjusting automatically based on which ones are actually present
    let stepNum = 3;

    const subquestBlock = (subquestName && subquestUUID) ? `
      <div class="content-block-quest">
        <div class="text-bold">
          ${stepNum++}. Complete "${subquestName}" quest
        </div>
        <div class="text-small-invite">
          Complete 
          <a class="subquest-named"
            href="/${communitySlug}/quest/${questUUID}/${subquestUUID}" target="_blank">
            ${subquestName}
            <svg xmlns="http://www.w3.org/2000/svg" 
                width="13" height="13" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke-width="1.5" 
                stroke="currentColor" 
                class="icon-inline">
              <path stroke-linecap="round" stroke-linejoin="round" 
                d="M9 8.25H7.5a2.25 2.25 0 0 0-2.25 2.25v9a2.25 2.25 0 0 0 2.25 2.25h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25H15m0-3-3-3m0 0-3 3m3-3V15" />
            </svg>
          </a>  
          quest to count for this quest.
        </div>
      </div>
    ` : ``;

    const twitterBlock = requireTwitterMatch ? `
      <div class="content-block-quest">
        <div class="text-bold">
          ${stepNum++}. Tag & connect on X
        </div>
        <div class="text-small-invite">
          Tag your friends' X handles in a post using the
          <span class="xp-together">URL task</span> (may be on a different quest) —
          each tagged friend must then join this community and
          connect their X account in
          <a class="subquest-named" href="/settings/linked-accounts">
            settings
            <svg xmlns="http://www.w3.org/2000/svg" 
                width="13" height="13" 
                fill="none" 
                viewBox="0 0 24 24" 
                stroke-width="1.5" 
                stroke="currentColor" 
                class="icon-inline">
              <path stroke-linecap="round" stroke-linejoin="round" 
                d="M9 8.25H7.5a2.25 2.25 0 0 0-2.25 2.25v9a2.25 2.25 0 0 0 2.25 2.25h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25H15m0-3-3-3m0 0-3 3m3-3V15" />
            </svg>
          </a>
          — otherwise the invite won't count.
        </div>
      </div>
    ` : ``;

    return `
  <div class="card-container-quest invite-task"
      data-type="invite"
      data-task-id="${task.id}"
      style="color: var(--accent-invite)">

    <!-- Badge -->
    <div class="badge-quest">
      <span class="badge-icon-quest">
        ${PLATFORM_ICONS["invite"]?.icon || "✉️"}
      </span>
      <span>Invite</span>
    </div>

    <!-- Wrapper -->
    <div class="card-wrapper-quest">
      <div class="card-quest">
        <div class="content-quest invite-root">

          <!-- Header -->
          <div class="invite-header">

            <div class="progress-header">
              <span class="invite-count">
                <strong>${activeInvites}</strong> /
                <span class="quering-root">${numInvites}</span>
              </span>

              <span class="invite-remaining">
                Invite <strong>${Math.max(0, numInvites - activeInvites)}</strong> more friends to claim
              </span>
            </div>

            <div class="progress-bared">
              <div class="progress-filled" style="width:${percentComplete}%;"></div>
            </div>

          </div>

          <!-- Invite Link -->
          <div class="invite-link-wrapper">
            <div class="invite-link-box">
              <div class="invite-link" data-invite-link="${inviteLink}">
                ${inviteLink}
              </div>
            </div>
            <button class="copy-btn-quest" data-copy-link="${inviteLink}" onclick="copyInviteLink(this)">Copy</button>
          </div>

          <!-- Conditions -->
          <div class="conditon-invite">

            <div class="invite-text-title">How to invite?</div>

            <div class="content-block-quest">
              <div class="text-bold">1. Recruits join through link</div>
              <div class="text-small-invite">
                New member signs up using your unique invite link.
              </div>
            </div>

            <div class="content-block-quest">
              <div class="text-bold">
                2. Reach <span class="xp-together">${xpForValidInvite} XP</span>
              </div>
              <div class="text-small-invite">
                Recruits earn at least <span class="xp-together">${xpForValidInvite} XP</span> through quests.
              </div>
            </div>

            ${subquestBlock}
            ${twitterBlock}

          </div>

          <!-- Footer -->
          <button class="show-invite" data-task-id="${task.id}">
            <span style="margin-left:4px;">Show my invites</span>
          </button>

        </div>
      </div>
    </div>

  </div>`;
  }

else if (task.type === "twitter") {

  const mode = task.config?.mode || "follow";

  const profileLink   = task.config?.profile_link   || "";
  const profileName   = task.config?.profile_name   || "";
  const profileHandle = task.config?.profile_handle || "";
  const profileAvatar = task.config?.profile_avatar || "";
  const isProfileVerified   = !!task.config?.verified;
  const profileVerifiedType = task.config?.verified_type || "none";

  const tweetLink         = task.config?.tweet_link    || "";
  const tweetText         = task.config?.tweet_preview || "";
  const tweetAuthor       = task.config?.tweet_author  || "";
  const tweetHandle       = task.config?.tweet_handle  || "";
  const tweetAvatar       = task.config?.tweet_avatar  || "";
  const tweetDate         = formatTweetDate(task.config?.tweet_date || "");
  const tweetVerified     = !!task.config?.tweet_verified;
  const tweetVerifiedType = task.config?.tweet_verified_type || "none";

  const doLike    = task.config?.like    !== false;
  const doRetweet = !!task.config?.retweet;
  const doReply   = !!task.config?.reply;
  const replyVal  = task.config?.reply_text || "";

  const spaceLink             = task.config?.space_link  || "";
  const spaceTitle            = task.config?.space_title || "";
  const spaceHostName         = task.config?.space_host_name || "";
  const spaceHostHandle       = task.config?.space_host_handle || "";
  const spaceHostAvatar       = task.config?.space_host_avatar || "";
  const spaceHostVerified     = task.config?.space_host_verified === true || task.config?.space_host_verified === "1";
  const spaceHostVerifiedType = task.config?.space_host_verified_type || "none";
  const spaceIsLive           = task.config?.space_is_live === true || task.config?.space_is_live === "1";
  const spaceScheduledStart   = task.config?.space_scheduled_start || "";

  let faceHTML = "";

  if (mode === "follow") {
    faceHTML = `
      <div class="avatar-quest">
        <img src="${profileAvatar}" style="${profileAvatar ? '' : 'display:none'}">
        <span class="fallback-letter" style="${profileAvatar ? 'display:none' : ''}">
          ${profileName ? profileName[0].toUpperCase() : ''}
        </span>
      </div>
      <h2 class="community_name" style="display:flex;align-items:center;gap:4px;justify-content:center;">
        ${profileName || "X Profile"} ${isProfileVerified ? getVerifiedBadgeSVG(profileVerifiedType) : ""}
      </h2>
      <div class="description-parnership" style="font-size:12px;opacity:.6">
        ${profileHandle ? `@${profileHandle}` : ""}
      </div>
      <a class="cta-quest"
        href="${profileLink || '#'}"
        target="_blank"
        style="background: #e05526db">
        Follow on X
      </a>
    `;
  }

  else if (mode === "engage") {
    const previewInner = tweetText
      ? `
        <div class="tweet-preview-header">
          <img class="tweet-preview-avatar-img" src="${tweetAvatar}" style="${tweetAvatar ? '' : 'display:none'}">
          <div class="tweet-preview-meta">
            <span class="tweet-preview-author">${tweetAuthor}${tweetVerified ? getVerifiedBadgeSVG(tweetVerifiedType) : ""}</span>
            <span class="tweet-preview-handle-date">${tweetHandle ? '@'+tweetHandle : ''}${tweetDate ? ' · '+tweetDate : ''}</span>
          </div>
        </div>
        <span class="tweet-preview-text">${truncateTweetText(tweetText, 220)}</span>
      `
      : `<span class="tweet-preview-text centertxt">Preview.</span>`;

    faceHTML = `
      ${tweetLink
        ? `<a class="tweet-preview-mini" href="${tweetLink}" target="_blank" style="cursor:pointer;">${previewInner}</a>`
        : `<div class="tweet-preview-mini">${previewInner}</div>`
      }
      <div class="engage-icons-row js-engage-icons">
        ${doLike    ? buildEngageChip("like", tweetLink)    : ""}
        ${doRetweet ? buildEngageChip("retweet", tweetLink) : ""}
      </div>
      ${doReply ? buildReplyRow(replyVal) : ""}
    `;
  }

  else {
    faceHTML = renderSpaceFace({
      link: spaceLink,
      title: spaceTitle,
      hostName: spaceHostName,
      hostHandle: spaceHostHandle,
      hostAvatar: spaceHostAvatar,
      hostVerified: spaceHostVerified,
      hostVerifiedType: spaceHostVerifiedType,
      isLive: spaceIsLive,
      scheduledStart: spaceScheduledStart
    });
  }

  return `
<div class="card-container-quest social-task twitter"
    data-type="twitter"
    data-mode="${mode}"
    data-space-state="${mode === "space" ? getSpaceState(spaceIsLive, spaceScheduledStart) : ""}"
    data-task-id="${task.id}"
    style="color: #e05526db">

  <div class="badge-quest">
    <span class="badge-icon-quest">
      ${PLATFORM_ICONS["twitter"]?.icon || "𝕏"}
    </span>
    <span>Twitter</span>
  </div>

  <div class="card-wrapper-quest">
    <div class="card-quest">
      <div class="content-quest">
        ${faceHTML}
      </div>
    <p style="display:none" class="twitter-error"></p>
    </div>

  </div>


</div>`;
}
/* ============================
   PROOF OF HUMANITY (P.O.H)
   ============================ */
else if (task.type === "p.o.h") {

  return `
<div class="card-container-quest poh"
     data-type="p.o.h"
     data-task-id="${task.id}"
     style="color: var(--accent-poh)">

  <!-- Badge -->
  <div class="badge-quest">
    <span class="badge-icon-quest">
      ${PLATFORM_ICONS["p.o.h"]?.icon || "🧍"}
    </span>
    <span>Proof of Humanity</span>
  </div>

  <!-- Wrapper -->
  <div class="card-wrapper-quest">
    <div class="card-quest">
      <div class="content-quest poh-root">


        <!-- Title -->
        <div class="poh-title">
          Verify Your Humanity
        </div>

        <!-- Subtitle -->
        <div class="poh-subtitle">
          Click below to prove you’re real"
        </div>

        <!-- CTA -->
        <button type="button" class="cta-quest poh-btn">
          Claim Verification
        </button>

        <!-- Error / status -->
        <p class="prove-self" style="display:none;">
          Verification required to continue
        </p>

      </div>
    </div>
  </div>

</div>`;
}


/* ============================
     DEFAULT
     ============================ */
  else {
    return `
<div class="card-container-quest default">
  <div class="badge-quest">
    <span class="badge-icon-quest">Task</span>
    <span>${task.type}</span>
  </div>

  <div class="card-wrapper-quest">
    <div class="card-quest">
      <div class="content-quest">
        <div class="avatar-quest">
          ${task.config?.icon ? `<img src="${task.config.icon}">` : ""}
        </div>
        <h2>${task.config?.name || task.type}</h2>
        <a class="cta-quest"
           href="${task.config?.link || "#"}"
           target="_blank">
          Open
        </a>
      </div>
    </div>
  </div>
</div>`;
  }
}




function safeClassName(str){
  return String(str || "")
    .toLowerCase()
    .replace(/\s+/g, "-")      // spaces → dash
    .replace(/[^\w-]/g, "");   // remove () * etc
}


function setArrowState(btn, enabled){
  if (!btn) return;
  btn.removeAttribute("disabled");
  btn.disabled = false;
  btn.classList.toggle("arrow-disabled", !enabled);
  btn.setAttribute("aria-disabled", String(!enabled));
}

function syncArrowButtons(){
  const left  = document.querySelector(".claim-button .arrow-btn.left");
  const right = document.querySelector(".claim-button .arrow-btn.right");
  if (!left && !right) return;
  const { prev, next } = getArrowTargets();
  console.log("ARROWS", {
    total: getScopeBoxes().length,
    active: window.__ACTIVE_SUBQUEST__,
    prev: prev && prev.dataset.subquest,
    next: next && next.dataset.subquest,
    mode: window.__SPRINT_MODE__,
    width: window.innerWidth
  });
  setArrowState(left,  !!prev);
  setArrowState(right, !!next);
}

function initArrowNavigation(){
  if (window.__ARROW_NAV_BOUND__) return;
  window.__ARROW_NAV_BOUND__ = true;

  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".arrow-btn");
    if (!btn) return;

    e.preventDefault();
    e.stopPropagation();

    const { prev, next } = getArrowTargets();
    const target = btn.classList.contains("left") ? prev : next;
    if (!target) return;

    activatePreviewBox(target);
  }, true);

  const watch = () => {
    const container = document.querySelector(".quest-complete");
    if (!container) return;
    new MutationObserver(() => syncArrowButtons())
      .observe(container, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
  };
  watch();
}


function renderClaimSection(subquest, ui, socials_to_show, tasks = [], votingEnded = false) {
  const remaining = ui?.remaining?.[subquest.id] ?? 0;
  const cooldownTs = ui?.cooldowns?.[subquest.id] ?? 0;
  const completed = ui?.completed_subquests?.includes(subquest.id);

  const socialsBlocked = hasBlockingSocials(socials_to_show);
  const isLoggedIn = currentUserId && currentUserId !== "None";
  const isCoinHolderVote = (tasks || []).some(t => t.type === "coin_holder_vote");
  const claimLabel = votingEnded ? "Voting Ended" : (isCoinHolderVote ? "Vote" : "Claim");
  const isDisabled = socialsBlocked || votingEnded;

  return `
    <div class="claim-button">

      <button class="arrow-btn left" style="outline:none;">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" />
        </svg>
      </button>

      <!-- Completed badge -->
      <div class="forquest-main" style="${!completed ? "display:none" : ""}">
        <div class="forquest-container">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="-5.0 -10.0 110.0 135.0" fill="currentColor" stroke="currentColor">
            <path d="m85.652 6.5938c-15.199 4.6992-33.309 28.609-50.668 53.164-7.3672-12.414-15.172-16.559-23.242-12.312-0.99609 0.52344-1.6523 1.5273-1.7344 2.6562-0.082031 1.1406 0.42969 2.2422 1.3555 2.918 5.8516 4.2734 11.922 11.848 19.141 23.84v-0.003906c1.2891 2.1758 3.6328 3.5039 6.1562 3.4883h0.11719c2.6016-0.023438 4.9844-1.4453 6.2461-3.7188 7.0234-12.734 14.738-25.07 23.109-36.957 6.8594-9.75 14.508-18.926 22.867-27.43 1.125-1.1016 1.332-2.8359 0.5-4.1719-0.77734-1.332-2.3789-1.9453-3.8477-1.4727z"/>
          </svg>
          <span class="completed-forquest">Completed</span>
        </div>
      </div>

      <!-- Cooldown / Claim button -->
      <div class="cool-display claim-ppqq" style="display: none">
        Try again in:
        <span class="cooldown-retry">3s</span>
      </div>

      ${!completed ? `
        ${
          !isLoggedIn
            ? `
              <button
                style="outline:none; ${remaining > 0 ? "display:none;" : ""}"
                class="claim-task login"
                onclick="openAuthModal()">
                Log in
              </button>
            `
            : `
              <button id="claim-task" 
                      data-subquest-id="${subquest.id}"
                      style="outline:none; ${remaining > 0 ? "display:none;" : ""}"
                      class="claim-task disable ${isDisabled ? "disabled-task" : ""}"
                      ${isDisabled ? "disabled aria-disabled='true'" : ""}>
                ${claimLabel}
              </button>
            `
        }
      ` : ``}

      <button class="arrow-btn right" style="outline:none;">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor">
          <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
        </svg>
      </button>

    </div>
  `;
}







function renderRewardCard(reward, index, fcfs_claimed_count = {}, has_any_role = true){
  const d   = reward.reward_data || {};
  const sub = d.subcontent || {};

  /* =========================
     ICON + HEADER TEXT
  ========================= */
  const iconSvg = REWARD_ICONS[reward.distribution_type] || REWARD_ICONS.ALL;

  let extra = "";
  if (reward.distribution_type === "RAFFLE") {
    extra = `(${sub.num_rewards || 0})`;
  } 
  else if (reward.distribution_type === "VOTE") {
    extra = `(${sub.num_rewards || 0})`;
  } 
  else if (reward.distribution_type === "FCFS") {
    const claimed = fcfs_claimed_count[reward.id] || 0;
    const max = sub.max_supply || 0;
    extra = `(${claimed}/${max})`;
  }

  /* =========================
     BODY CONTENT
  ========================= */
  let bodyHTML = "";
  let cardTypeClass = "";

  if (reward.reward_type === "xp") {

    cardTypeClass = "card-xp";
    bodyHTML = `
      <h1 class="xp-com">XP</h1>
      <div class="xp-value">${d.amount || 0}</div>
    `;
  } 
  else if (reward.reward_type === "role") {
    cardTypeClass = "card-role";
    bodyHTML = `
      <img 
        src="https://xpcqiovfesvllsljxhac.supabase.co/storage/v1/object/public/uploads/discord_reward.png"
        alt="Discord Reward"
        draggable="false"
        oncontextmenu="return false;"
      >
      <div class="xp-value">${d.role || ""}</div>
    `;
  } 
  else if (reward.reward_type === "token") {
    cardTypeClass = "card-token";
    bodyHTML = `
      <div class="xp-value">
        ${d.amount_per_winner || ""} ${d.symbol || ""}
      </div>
    `;
  } 
  else {
    cardTypeClass = "card-custom";
    bodyHTML = `
      <div class="xp-value">${d.text || "Custom"}</div>
    `;
  }

  /* =========================
     DISABLED STATE
  ========================= */
  const disabledClass = has_any_role ? "" : "disabled-card";
  const cursorStyle   = has_any_role ? "cursor:pointer;" : "";

  /* =========================
     FINAL TEMPLATE
  ========================= */
  return `
    <div class="all-container">
      <div class="card ${disabledClass}" 
           onclick="openModal(${index})"
           style="${cursorStyle}">
        
        <div class="card-header">
          <span class="setup-complete reward-icon">
            ${iconSvg}
          </span>

          <span class="distribution-type">
            ${reward.distribution_type}
          </span>

          <span class="reward-extra">
            ${extra}
          </span>
        </div>

        <div class="${cardTypeClass}">
          ${bodyHTML}

          <div class="sparkle one"></div>
          <div class="sparkle two"></div>
          <div class="sparkle three"></div>
        </div>

      </div>
    </div>
  `;
}

let __PREVIEW_RESIZE_OBSERVER__ = null;
let __PREVIEW_RESIZE_HANDLER__ = null;


function initPreviewBoxRouting(){

  document.addEventListener("click", (e)=>{
    const box = e.target.closest(".preview-box");
    if(!box) return;

    e.preventDefault();
    e.stopPropagation();

    if (box.classList.contains("pending")) {
      console.log("⛔ [click] Blocked — quest is pending");
      return;
    }

    routeToSubquest(box);  
  });

}

window.goToNextQuest = goToNextQuest;

function goToNextQuest(){
  const boxes = getScopeBoxes();
  if (!boxes.length) return;

  const active = window.__ACTIVE_SUBQUEST__;
  let cur = active
    ? boxes.findIndex(b =>
        b.dataset.quest === active.questUUID &&
        b.dataset.subquest === active.subUUID)
    : -1;
  if (cur === -1) cur = boxes.findIndex(b => b.classList.contains("active"));

  const ordered = [
    ...boxes.slice(cur + 1),
    ...boxes.slice(0, Math.max(cur, 0))
  ];

  const target = ordered.find(isNavigableBox);
  if (target) activatePreviewBox(target);
}


function syncNextQuestButton(){
  const activeBox = document.querySelector(".preview-box.active");
  const show = hasNextPlayableQuest(activeBox);

  document
    .querySelectorAll(".quest-complete [data-next-quest], .quest-complete .next-quest-btn, .quest-complete .next-quest")
    .forEach(btn => { btn.style.display = show ? "" : "none"; });
}





function renderMobileModuleStrip(){
  // 📱 mobile only
  if(window.innerWidth > 1059) return;

  const strip = document.getElementById("mobile-module-strip");
  if(!strip) return;
  if(!window.__QUEST_CACHE__) return;

  strip.innerHTML = "";

  window.__QUEST_CACHE__.forEach(q=>{
    const pill = document.createElement("div");
    pill.className = "mobile-module-item";
    pill.dataset.quest = q.uuid;
    pill.innerText = q.title;

    pill.addEventListener("click", ()=>{
      activateMobileModule(q.uuid);
    });

    strip.appendChild(pill);
  });

  // 🔥 set active immediately from route state
  syncMobileModuleActive()


}


function syncMobileModuleActive(){
  if(window.innerWidth > 1059) return;
  if(!window.__ACTIVE_SUBQUEST__) return;

  const { questUUID } = window.__ACTIVE_SUBQUEST__;
  const strip = document.getElementById("mobile-module-strip");
  if(!strip) return;

  strip.querySelectorAll(".mobile-module-item")
    .forEach(i=>i.classList.remove("active"));

  const el = strip.querySelector(
    `.mobile-module-item[data-quest="${questUUID}"]`
  );

  if(el) el.classList.add("active");
}




function activateMobileModule(questUUID){
  if(window.innerWidth > 1059) return;
  if(!window.__QUEST_CACHE__) return;

  const quest = window.__QUEST_CACHE__.find(q=>q.uuid === questUUID);
  if(!quest) return;

  // 🔥 single active UI
  const strip = document.getElementById("mobile-module-strip");
  if(strip){
    strip.querySelectorAll(".mobile-module-item")
      .forEach(i=>i.classList.remove("active"));

    const el = strip.querySelector(
      `.mobile-module-item[data-quest="${questUUID}"]`
    );
    if(el) el.classList.add("active");
  }

  // 🔥 find first valid subquest in that module
  let targetBox = null;

  for(const sq of quest.subquests){

    // sprint respect
    if(window.__SPRINT_MODE__ === "sprint" && !sq.is_in_current_sprint) continue;

    const box = document.querySelector(
      `.preview-box[data-quest="${questUUID}"][data-subquest="${sq.uuid}"]`
    );

    if(!box) continue;

    // same guards as everywhere else
    if (box.classList.contains("hidden")) continue;
    if (box.closest(".module-hidden")) continue;
    if (box.classList.contains("locked")) continue;
    if (box.classList.contains("completed")) continue;
    if (box.classList.contains("pending")) continue;
    if (box.classList.contains("try-again")) continue;

    targetBox = box;
    break;
  }

  if(targetBox){
    activatePreviewBox(targetBox); // 🔥 unified router
  }
}


function parseUtc(dateString) {
  if (!dateString) return null;

  // If it already has timezone info, trust it
  if (dateString.endsWith("Z") || /[+-]\d\d:\d\d$/.test(dateString)) {
    return new Date(dateString);
  }

  // Otherwise, force UTC
  return new Date(dateString.replace(" ", "T") + "Z");
}


function hasNextPlayableQuest(currentBox){
  const boxes = getScopeBoxes();  
  const idOf = b => b.dataset.quest + ":" + b.dataset.subquest;
  const curId = currentBox ? idOf(currentBox) : null;

  return boxes.some(b => idOf(b) !== curId && isNavigableBox(b));
}




function sleep(ms){
  return new Promise(resolve => setTimeout(resolve, ms));
}


function createQuestCompleteSkeleton(container) {
  if (!container) return;

  const skeleton = document.createElement("div");

  skeleton.className = "render-content-init";
  skeleton.innerHTML = `
    <div class="sqsk-container">

      <!-- TOP BAR -->
      <div class="sqsk-topbar">
        <div class="sqsk sqsk-back"></div>
        <div class="sqsk sqsk-pill"></div>
      </div>

      <!-- TITLE -->
      <div class="sqsk sqsk-title"></div>

      <!-- META -->
      <div class="sqsk-meta">
        <div class="sqsk sqsk-meta-item"></div>
        <div class="sqsk sqsk-meta-item"></div>
      </div>

      <div class="sqsk-main">

        <!-- LEFT -->
        <div class="sqsk-left">
          <div class="sqsk sqsk-section"></div>

          <div class="sqsk-reward-card">
            <div class="sqsk sqsk-card-label"></div>
            <div class="sqsk sqsk-reward"></div>
          </div>
        </div>

      </div>

      <!-- RIGHT -->
      <div class="sqsk-right">
        <div class="sqsk sqsk-section"></div>

        <div class="sqsk-tab"></div>

        <div class="sqsk-quest-card">
          <div class="sqsk sqsk-question"></div>
          <div class="sqsk sqsk-input"></div>
        </div>
      </div>

      <!-- ACTION -->
      <div class="sqsk-bottom-bar">
        <div class="sqsk sqsk-circle"></div>
        <div class="sqsk sqsk-btn"></div>
        <div class="sqsk sqsk-circle"></div>
      </div>

    </div>
  `;

  // ✅ clear + append
  container.innerHTML = "";
  container.appendChild(skeleton);
}

function renderBackHeader() {
  return `
    <div class="backto-main-quest-sec">
      <div class="init-things">
        <button class="init-back-btn-q"
                onclick="gobacktoquest(event)"
                style="font-size:14px;display:flex;align-items:center;gap:4px; cursor: pointer;">
          <svg viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg" width="14" height="14">
            <polyline points="328 112 184 256 328 400"
                      fill="none" stroke="currentColor"
                      stroke-linecap="round" stroke-linejoin="round"
                      stroke-width="48"/>
          </svg>
          Back
        </button>
        <div class="module-section-back" id="mobile-module-strip"></div>
      </div>
    </div>
  `;
}

async function routeToSubquest(box){
  if (!box) return;

  const questUUID = box.dataset.quest;
  const subUUID   = box.dataset.subquest;
  if (!questUUID || !subUUID) return;

  const container = document.querySelector(".quest-complete");
  const layout    = document.querySelector(".layout-root");
  if (!container || !layout) return;

  const isPending   = box.classList.contains("pending");
  const isCompleted = box.classList.contains("completed");
  const isLocked    = box.classList.contains("locked");
  const isNoRetry   = box.dataset.noRetry === "true";
  const isCoinHolderVote = box.dataset.coinHolderVote === "true";
  const isStateView = isPending || isCompleted || isLocked || isNoRetry;

  if (
    !isStateView &&
    window.__ACTIVE_SUBQUEST__ &&
    window.__ACTIVE_SUBQUEST__.questUUID === questUUID &&
    window.__ACTIVE_SUBQUEST__.subUUID === subUUID
  ) {
    return;
  }

  if (window.__FETCH_LOCK__) return;

  const showNext = hasNextPlayableQuest(box);

  pushSubquestURL(questUUID, subUUID);
  initResponsivePreviewGrid();

  document.querySelectorAll(".preview-box.active")
    .forEach(b => b.classList.remove("active"));
  box.classList.add("active");

  container.classList.remove("quest-hidden");
  layout.classList.add("quest-open");

  if (isStateView) {
    let stateUI = "";

    if (isPending) {
      stateUI = renderQuestStateUI({
        img: "https://zupdpwnloewdkjqsymdm.supabase.co/storage/v1/object/public/uploads/5/channels/21/191680b9-5075-4765-80dd-1982f28297bf.png",
        text: "Quest in review",
        showNext
      });
    } else if (isCompleted) {
      stateUI = renderQuestStateUI({
        img: "https://zupdpwnloewdkjqsymdm.supabase.co/storage/v1/object/public/uploads/5/channels/21/7509f516-d6bd-4ac1-927f-816a3e3ececa.png",
        text: isCoinHolderVote ? "Vote casted" : "Quest Completed",
        showNext
      });
    } else if (isNoRetry) {
      stateUI = renderQuestStateUI({
        img: "https://zupdpwnloewdkjqsymdm.supabase.co/storage/v1/object/public/uploads/5/channels/21/f227963b-ff82-4ea7-acaf-954ef84e5701.png",
        text: "You cannot retry this quest",
        showNext: false
      });
    } else {
      stateUI = renderQuestStateUI({
        img: "https://zupdpwnloewdkjqsymdm.supabase.co/storage/v1/object/public/uploads/5/channels/21/f227963b-ff82-4ea7-acaf-954ef84e5701.png",
        text: "Quest locked",
        showNext: false
      });
    }

    container.innerHTML = stateUI;
    syncNextQuestButton();

    const scrollTargetState =
      document.querySelector(".quest-complete.quest-content") ||
      document.querySelector(".quest-content");
    if (scrollTargetState) scrollTargetState.scrollTop = 0;

    window.__ACTIVE_SUBQUEST__ = { questUUID, subUUID };
    container.innerHTML = `<div class="quest-content">${renderBackHeader()}${stateUI}</div>`;
    renderMobileModuleStrip();
    syncMobileModuleActive();
    syncNextQuestButton();
    syncArrowButtons();
    initPreviewKeyboardNav();
    initArrowNavigation();
    return;
  }

  window.__FETCH_LOCK__ = true;
  createQuestCompleteSkeleton(container);

  try {
    const res = await fetch(`/api/qdata/${communitySlug}/quest/${questUUID}/${subUUID}`);
    const data = await res.json();

    if (!res.ok) {
      container.innerHTML = `<div class="quest-error">${__th("Failed to load quest")}</div>`;
      window.__ACTIVE_SUBQUEST__ = { questUUID, subUUID };
      syncArrowButtons();
      return;
    }

    container.innerHTML = renderQuestComplete(data);
    injectClaimLimitModal(data); 
    
    initCooldownTimers();

    const scrollTarget = window.innerWidth <= 767
      ? document.querySelector(".quest-complete.quest-content")
      : document.querySelector(".quest-content");
    if (scrollTarget) scrollTarget.scrollTop = 0;

    initSocialTooltips(communitySlug);

    const cooldownUntilDate = parseUtc(data.subquest.cooldown_until || null);

    if (cooldownUntilDate && cooldownUntilDate.getTime() > Date.now()) {
      updateActivePreviewBoxState("cooldown", {
        cooldown_until: cooldownUntilDate.toISOString()
      });
      updateClaimButtonCooldown(cooldownUntilDate);
      initCooldownTimers();
    }

    initRewardModals(data.rewards);
    initSubquestTasks();
    hookCoinHolderVoteTasks(document);

    const inviteTask = document.querySelector(".card-container-quest.invite-task");
    if (inviteTask) {
      const taskId = inviteTask.dataset.taskId;
      const overlay = createInviteOverlay(communitySlug, taskId);
      initInviteModal(overlay);
      hookInviteTaskProgress(container);
    }

    window.__ACTIVE_SUBQUEST__ = { questUUID, subUUID };
    window.__UI_STATE__ = data.ui_state || {};

    renderMobileModuleStrip(); 
    syncMobileModuleActive();
    syncArrowButtons();
    initPreviewKeyboardNav();
    initArrowNavigation();

  } catch (err) {
    console.error(err);

    if (err instanceof TypeError) {
      container.innerHTML = `
        <div class="quest-error">
          ${__th("Couldn't load this quest — an ad-blocker or privacy extension (uBlock Origin, Brave Shields, AdGuard, etc.) may be blocking it. Try disabling it for this site and refreshing the page.")}
        </div>
      `;
    } else {
      container.innerHTML = `<div class="quest-error">${__th("Network error")}</div>`;
    }

    window.__ACTIVE_SUBQUEST__ = { questUUID, subUUID };
    syncArrowButtons();

  } finally {
    window.__FETCH_LOCK__ = false;
  }
}



 

function updateActivePreviewBoxState(state, options = {}) {
  const activeBox = document.querySelector(".preview-box.active");
  const questUUID = activeBox?.dataset.quest || window.__ACTIVE_SUBQUEST__?.questUUID;
  const subUUID = activeBox?.dataset.subquest || window.__ACTIVE_SUBQUEST__?.subUUID;

  const quest = window.__QUEST_CACHE__?.find(q => q.uuid === questUUID);
  const sq = quest?.subquests.find(s => s.uuid === subUUID);

  if (sq && state !== "completed") {
    if (state === "cooldown" && options.cooldown_until) {
      const d = parseUtc(String(options.cooldown_until));
      sq.cooldown_until = d && !isNaN(d) ? d.toISOString() : options.cooldown_until;
    } else if (state === "no_retry") {
      sq.no_retry = true;
    } else if (state === "pending") {
      sq.is_pending = true;
    }

    if (state === "cooldown" || state === "no_retry" || state === "pending") {
      rerenderSubquestBoxes(questUUID, subUUID);
      if (state === "no_retry") initNoRetryPreviewBoxes();
    }
  }

  syncArrowButtons();
  syncNextQuestButton();
}





async function updateXpUI(communityId) {
  const res = await fetch(`/api/${communityId}/level`);
  if (!res.ok) return;

  const data = await res.json();

  document.querySelector(".level").textContent = `Level ${data.level}`;
  document.querySelector(".xp-amt").textContent = `${data.current_xp} / ${data.next_level_xp} XP`;

  const percent = (data.current_xp / data.next_level_xp) * 100;
  document.querySelector(".xp-fill").style.width = percent + "%";
}



window.launchConfetti = function () {
  if (!window.confetti) return;

  const container = document.querySelector(".quest-complete");
  if (!container) return;

  const canvas = container.querySelector(".confetti-canvas");
  if (!canvas) return;

  const myConfetti = confetti.create(canvas, {
    resize: true,
    useWorker: true
  });

  const colors = ["#facc15", "#fde68a", "#ffffff", "#22c55e"];

  const floatDefaults = {
    spread: 140,
    ticks: 1200,          
    gravity: 0.02,       
    decay: 0.995,        
    startVelocity: 0.6,   
    scalar: 0.3,           
    shapes: ["circle"],
    colors
  };

  let running = true;

  // 🌫 floating emission
  const interval = setInterval(() => {

    // left float
    myConfetti({
      ...floatDefaults,
      particleCount: 4,
      angle: 20,
      origin: { x: 0.05, y: 0.75 }
    });

    // right float
    myConfetti({
      ...floatDefaults,
      particleCount: 4,
      angle: 160,
      origin: { x: 0.95, y: 0.75 }
    });

    // top float mist
    myConfetti({
      ...floatDefaults,
      particleCount: 6,
      angle: 90,
      spread: 160,
      startVelocity: 0.4,
      gravity: 0.015,
      origin: { x: 0.5, y: -0.05 }
    });

  }, 700); // slow emission

  // ⏱ stop after 10s
  setTimeout(() => {
    running = false;
    clearInterval(interval);

    // 🧹 fade out clean
    setTimeout(() => {
      myConfetti.reset();
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }, 3000);

  }, 10000); // 🔥 total duration = 10s
};



const reviewBadgeEl = () => document.querySelector(".reviews-init");

function updateReviewBadgeDelta(delta) {
  const el = reviewBadgeEl();
  if (!el) return;

  if (delta > 0) {
    BadgeManager.increment(el, delta);
  } else if (delta < 0) {
    BadgeManager.decrement(el, Math.abs(delta));
  }
}


function updateClaimButtonCooldown(cooldownUntil) {
  const claimSection = document.querySelector(".claim-button");
  if (!claimSection) return;

  const cooldownDisplay = claimSection.querySelector(".cool-display");
  const claimBtn = claimSection.querySelector("#claim-task");

  if (cooldownDisplay) {
    cooldownDisplay.style.display = "flex";   // ✅ force show
    const span = cooldownDisplay.querySelector(".cooldown-retry");
    if (span) {
      span.dataset.cooldownUntil = cooldownUntil;
      span.textContent = "--";
    }
  }

  if (claimBtn) {
    claimBtn.style.display = "none";       
    claimBtn.classList.remove("enabled");
    claimBtn.setAttribute("disabled", "true");
  }
}




function scrollToFirstTaskError() {
  const container = document.querySelector(".quest-content");
  if (!container) return;

  // find first visible error inside quest container
  const errorEl = container.querySelector(
    ".prove-self," +
    ".wrong-anser," +
    ".partnership-error," +
    ".partnership-quest-error," +
    ".discord-errir," +
    ".yotube-error," +
    ".telegram-error," +
    ".numbers-error," +
    ".text-error," +
    ".url-error"
  );

  if (!errorEl) return;

  const taskCard = errorEl.closest(".card-container-quest");
  if (!taskCard) return;

  // smooth scroll inside quest container
  const containerRect = container.getBoundingClientRect();
  const taskRect = taskCard.getBoundingClientRect();

  const scrollTop =
    container.scrollTop +
    (taskRect.top - containerRect.top) -
    40; // offset padding

  container.scrollTo({
    top: scrollTop,
    behavior: "smooth"
  });
}



async function handleClaim(subquestId, claimBtn){
  if (window.__CLAIM_LIMIT_REACHED__) return; 
  if (!claimBtn.classList.contains("enabled")) return;
  const originalHTML = claimBtn.innerHTML;    

  claimBtn.innerHTML = IsloadingInit;      
  claimBtn.setAttribute("disabled", "true");
  claimBtn.style.cursor = "wait";

  claimBtn.setAttribute("disabled", "true");
  claimBtn.style.cursor = "wait";
  const isCoinHolderVote = !!document.querySelector('.card-container-quest.coin-holder-vote');
  const claimLabel = isCoinHolderVote ? "Vote" : "Claim";
  const disableClaimButton = () => {
    claimBtn.classList.remove("enabled");
    claimBtn.classList.add("disable");
    claimBtn.setAttribute("disabled", "true");
  };
  try {
    const quizAnswers = {};

    document.querySelectorAll('.card-container-quest.quiz').forEach(card => {
      const taskId = card.dataset.taskId;
      if(!taskId) return;

      const selectedIndexes = [];
      const selectedTexts = [];

      const inputs = card.querySelectorAll(
        'input[type="radio"], input[type="checkbox"]'
      );

      inputs.forEach(input => {
        if(input.checked){
          const label = input.closest("label");
          const text = label?.querySelector(".radio-text")?.textContent?.trim() || "";

          const index = parseInt(input.value, 10); // <-- your renderer sets value=i

          selectedIndexes.push(index);
          selectedTexts.push(text);
        }
      });

      quizAnswers[taskId] = {
        selected_indexes: selectedIndexes,
        selected_texts: selectedTexts
      };
    });

    const taskAnswers = {};

    document.querySelectorAll('.card-container-quest.input-task').forEach(card => {
      const taskId = card.dataset.taskId;
      if(!taskId) return;

      const input = card.querySelector('input');
      if(!input) return;

      const value = input.value.trim();

      taskAnswers[taskId] = {
        type: card.classList.contains("url") ? "url" :
              card.classList.contains("numbers") ? "numbers" :
              card.classList.contains("text") ? "text" : "unknown",
        value: value
      };
    });


    const optionscaleAnswers = {};

    // Number boxes (Optionscale numbers)
    document.querySelectorAll(".js-number-container").forEach(container => {
        const taskId = container.closest(".card-container-quest").dataset.taskId;
        const activeBox = container.querySelector(".number-box.active");
        const allBoxes = Array.from(container.querySelectorAll(".number-box"))
                              .map(b => parseInt(b.textContent));

        const leftLabel = container.closest(".card-container-quest").querySelector(".js-left-label")?.textContent || "";
        const rightLabel = container.closest(".card-container-quest").querySelector(".js-right-label")?.textContent || "";

        const minValue = Math.min(...allBoxes);
        const maxValue = Math.max(...allBoxes);

        optionscaleAnswers[taskId] = {
            selected: activeBox ? parseInt(activeBox.textContent) : null,
            min: minValue,
            max: maxValue,
            left_label: leftLabel,
            right_label: rightLabel
        };
    });

    // Star scales (Optionscale stars)
    document.querySelectorAll(".js-stars-container").forEach(container => {
        const taskId = container.closest(".card-container-quest").dataset.taskId;
        const stars = container.querySelectorAll("svg.active");
        const totalStars = parseInt(container.dataset.count) || container.querySelectorAll("svg").length;

        optionscaleAnswers[taskId] = {
            selected: stars.length,
            min: 1,
            max: totalStars
        };
    });

    const twitterReplyAnswers = {};

    document.querySelectorAll('.card-container-quest.twitter[data-mode="engage"]').forEach(card => {
      const taskId = card.dataset.taskId;
      if (!taskId) return;

      const replyInput = card.querySelector(".js-engage-reply-input");
      if (!replyInput) return; // reply not enabled on this task, nothing to send

      const value = replyInput.value.trim();
      if (value) {
        twitterReplyAnswers[taskId] = value;
      }
    });
            
    const pollAnswers = {};
    const pollOtherAnswers = {};

    document.querySelectorAll(".card-container-quest.poll").forEach(card => {
      const taskId = card.dataset.taskId;

      const inputs = card.querySelectorAll(
        'input[type="radio"], input[type="checkbox"]'
      );

      const selected = [];

      inputs.forEach(input => {
        if (!input.checked) return;

        // OTHER OPTION
        if (input.value === "other") {
          const otherInput = card.querySelector(".other-input");
          const otherValue = otherInput?.value.trim() || "";

          if (otherValue) {
            selected.push({
              type: "other",
              value: otherValue
            });

            pollOtherAnswers[taskId] = otherValue;
          }

          return;
        }

        // NORMAL OPTION
        const label = input.closest(".custom-radio");
        const text = label?.querySelector(".radio-text")?.textContent.trim() || "";

        selected.push({
          type: "option",
          index: parseInt(input.value, 10),
          text: text
        });
      });

      pollAnswers[taskId] = {
        selected: selected   // unified structure
      };
    });

    /* =========================
      🧩 Puzzle Answers
    ========================= */
    const puzzleAnswers = {};

    document.querySelectorAll(".card-container-quest.puzzle").forEach(card => {
      const taskId = card.dataset.taskId;
      const input  = card.querySelector(".puzzle-answer-input");

      if (!taskId || !input) return;

      const value = input.value.trim();

      // always send (backend decides validity)
      puzzleAnswers[taskId] = value;
    });


    const visitLinkAnswers = {};

    // root = real task card (same pattern as quiz, poll, optionscale, file, input)
    document.querySelectorAll(".card-container-quest.visit-link").forEach(card => {
      const taskId = card.dataset.taskId;

      // main URL (real source of truth = <a href>)
      const url = card.getAttribute("href") || "";

      // preview container
      const previewInner = card.querySelector(".js-link-preview-inner");

      let title = "";
      let description = "";
      let image = "";

      if (previewInner) {
        title = previewInner.querySelector(".js-link-preview-title")?.textContent.trim() || "";
        description = previewInner.querySelector(".js-link-preview-desc")?.textContent.trim() || "";
        image = previewInner.querySelector(".js-link-preview-img")?.getAttribute("src") || "";
      }

      visitLinkAnswers[taskId] = {
        url: url,
        title: title,
        description: description,
        image: image,
        clicked: card.dataset.clicked === "true"   // ✅ validation state
      };
    });

    const coinHolderVoteAnswers = {};
    
    document.querySelectorAll('.card-container-quest.coin-holder-vote').forEach(card => {
      const taskId = card.dataset.taskId;
      if (!taskId) return;
    
      const projectIndex = card.querySelector(".chv-selected-project-index")?.value ?? "";
      const voteAmount    = card.querySelector(".chv-selected-vote-amount")?.value ?? "";
    
      if (projectIndex === "" || voteAmount === "") return;
    
      coinHolderVoteAnswers[taskId] = {
        project_index: projectIndex,
        amount: voteAmount
      };
    });

    const subquestId = claimBtn.dataset.subquestId;

    // ✅ Use FormData instead of JSON
    const formData = new FormData();

    // Add JSON-like answers
    formData.append("quiz_answers", JSON.stringify(quizAnswers));
    formData.append("task_answers", JSON.stringify(taskAnswers));
    formData.append("optionscale_answers", JSON.stringify(optionscaleAnswers));
    formData.append("poll_answers", JSON.stringify(pollAnswers));
    formData.append("poll_other_answers", JSON.stringify(pollOtherAnswers));
    formData.append("puzzle_answers", JSON.stringify(puzzleAnswers)); 
    formData.append("visit_link_answers", JSON.stringify(visitLinkAnswers));
    formData.append("twitter_reply_answers", JSON.stringify(twitterReplyAnswers));
    formData.append("coin_holder_vote_answers", JSON.stringify(coinHolderVoteAnswers));




    document.querySelectorAll(".card-container-quest.file-upload").forEach(card=>{
      if(card.__files && card.__files.length){
        card.__files.forEach(file=>{
          formData.append("files", file);   // multiple files supported
        });
      }
    });



  const res = await fetch(`/claim/${subquestId}`, {
    method: "POST",
    headers: {
      "X-CSRFToken": csrfToken
    },
    body: formData   // ❌ no headers, browser sets multipart automatically
  });
    const data = await res.json();
      console.log("DATA:", data);

      const hasNoRetry  = !data.success && data.no_retry;
      const hasCooldown = !data.success && data.cooldown_until;
      const hasErrors   = data.errors && Object.keys(data.errors).length > 0;

      /* ============================
        1) RESTRICTIONS (UI only)
      ============================ */

      if (hasNoRetry) {
        setQuestState("no_retry");
        updateActivePreviewBoxState("no_retry");
        disableClaimButton();
      }

      if (hasCooldown) {
        updateActivePreviewBoxState("cooldown", {
          cooldown_until: data.cooldown_until
        });

        updateClaimButtonCooldown(data.cooldown_until);
        initCooldownTimers();
        disableClaimButton();
      }

      if (hasErrors) {

        for (const [taskId, errorMsg] of Object.entries(data.errors)) {

          const card = document.querySelector(
            `.card-container-quest[data-task-id="${taskId}"]`
          );
          if (!card) continue;

          const errorEl =
            card.querySelector(".prove-self") ||
            card.querySelector(".wrong-anser") ||
            card.querySelector(".partnership-error") ||
            card.querySelector(".partnership-quest-error") ||
            card.querySelector(".discord-errir") ||
            card.querySelector(".puzzle-error") ||
            card.querySelector(".github-error") ||
            card.querySelector(".yotube-error") ||
            card.querySelector(".twitter-error") ||
            card.querySelector(".telegram-error") ||
            card.querySelector(".numbers-error") ||
            card.querySelector(".text-error") ||
            card.querySelector(".url-error");


            if (errorEl) {

              if (errorMsg?.type === "HTML" && errorMsg.error_html) {
                errorEl.innerHTML = errorMsg.error_html;  
              } else {
                errorEl.textContent = errorMsg.error || errorMsg;  
              }

              errorEl.style.display = "block";
            }
        }

        scrollToFirstTaskError();
        disableClaimButton();
        return; 
      }
      
      if (!data.success && data.message) {
        showToast(data.message);
        return;
      }

      if (data?.error_code === "RECURRENCE_BLOCKED") {
        window.clearQuestTaskState?.();
        // preview box
        updateActivePreviewBoxState("completed");
        updateQuestProgressAfterClaim();   
        onQuestCompletedUnlock();

        // claim button section
        const claimBtn = document.querySelector("#claim-task");
        if (claimBtn) {
          claimBtn.style.display = "none";
        }

        const completedBox = document.querySelector(".forquest-main");
        if (completedBox) {
          completedBox.style.display = "flex";
        }

        return; 
      }


      // 🚫 MAX CLAIM REACHED
      if (!data.success && data.error_code === "MAX_CLAIM_REACHED") {
        showError(data.toast || __t("Max number of claims reached"));
        disableClaimButton();
        return; 
      }


      // 📘 PENDING REVIEW
      if (data.success && data.pending_review) {
        window.clearQuestTaskState?.();
        setQuestState("pending");
        updateActivePreviewBoxState("pending");
        updateReviewBadgeDelta(+1);
        disableClaimButton();
        return; 
      }


      if (data.success) {
        window.clearQuestTaskState?.();
        window.updateXpUI(communityId);
        updateActivePreviewBoxState("completed");
        updateQuestProgressAfterClaim();
        onQuestCompletedUnlock();
        setQuestState("completed", {
          text: isCoinHolderVote ? "Vote casted" : "Quest Completed"
        });
        syncNextQuestButton();
        disableClaimButton();
        return;
      }


      /* ===== FAILED (NO ERRORS OBJECT) ===== */
      if (!data.success && (!data.errors || Object.keys(data.errors).length === 0)) {
        setQuestState("failed", { message: data.message });
        disableClaimButton();
        return; 
      }




  } catch (err) {
    console.error(err);
    disableClaimButton();
  } finally {
    claimBtn.innerHTML = claimLabel;
  }
}








function createRewardModal(reward, index) {
  let modalHTML = "";
  const distInfo = getDistributionInfo(reward.distribution_type);
  const distExtra = getDistributionExtra(reward);

  if (reward.reward_type === "xp") {
    modalHTML = `
      <div class="xp-modal-overlay reward-modal" id="modal-${index}" style="display: none;">
        <div class="xp-modal-box">
          <div class="xp-modal-header">
            <h2>XP Reward</h2>
            <span class="modal-close" data-index="${index}">
              <svg class="modal-close-icon" viewBox="0 0 24 24"
                  stroke="currentColor" stroke-width="2" fill="none"
                  stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/>
                <line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </span>
          </div>
          <div class="xp-image-wrapper">
            <div class="xp-modal-bg"></div>
            <h1 class="xp-big-text">XP</h1>
            <div class="xp-sparkle one"></div>
            <div class="xp-sparkle two"></div>
            <div class="xp-sparkle three"></div>
          </div>
          <div class="xp-modal-content">
            <div class="xp-reward-title">${reward.reward_data.amount || 0} XP</div>
            <div class="xp-reward-info">
              <div class="xp-reward-col">
                <div class="xp-reward-method-label">Reward method</div>
                <div class="xp-reward-method">
                  <span class="dist-text">${distInfo.text}</span>
                </div>
              </div>
              ${distExtra}
            </div>
          </div>
        </div>
      </div>`;
  }

  else if (reward.reward_type === "role") {
    modalHTML = `
      <div class="role-modal-overlay reward-modal" id="modal-${index}"  style="display: none;">
        <div class="role-modal-box">
          <div class="role-modal-header">
            <h2>Role Reward</h2>
            <span class="modal-close" data-index="${index}">
              <svg class="modal-close-icon" viewBox="0 0 24 24"
                  stroke="currentColor" stroke-width="2" fill="none"
                  stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/>
                <line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </span>
          </div>
          <div class="role-image-wrapper">
            <div class="role-modal-bg"></div>
            <img src="https://xpcqiovfesvllsljxhac.supabase.co/storage/v1/object/public/uploads/discord_reward.png" alt="Discord Reward">
          </div>
          <div class="role-modal-content">
            <div class="role-reward-title">${reward.reward_data.role || ""}</div>
            <div class="xp-reward-info">
              <div class="xp-reward-col">
                <div class="xp-reward-method-label">Reward method</div>
                <div class="xp-reward-method">
                  <span class="dist-text">${distInfo.text}</span>
                </div>
              </div>
              ${distExtra}
            </div>
          </div>
        </div>
      </div>`;
  }

  else if (reward.reward_type === "token") {
      modalHTML = `
        <div class="modal-overlay reward-modal" id="modal-${index}" style="display: none;">
          <div class="modal">
            <div class="modal-header">
              <h2>Token Reward</h2>
              <span class="modal-close" data-index="${index}">
                <svg class="modal-close-icon" viewBox="0 0 24 24"
                    stroke="currentColor" stroke-width="2" fill="none"
                    stroke-linecap="round" stroke-linejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
              </span>
            </div>
            <div class="image-wrapper">
              <div class="token-modal-image-bg"></div>
              <div class="sparkle one"></div>
              <div class="sparkle two"></div>
              <div class="sparkle three"></div>
            </div>
            <div class="modal-content">
              <div class="reward-title">
                ${reward.reward_data.amount_per_winner || ""} ZEC
              </div>
              <div class="xp-reward-info token-extra-info">
                <div class="xp-reward-col">
                  <div class="xp-reward-method-label">Network</div>
                  <div class="xp-reward-method">Zcash</div>
                </div>
                <div class="xp-reward-col">
                  <div class="xp-reward-method-label">Privacy</div>
                  <div class="xp-reward-method">Shielded</div>
                </div>
              </div>
              <div class="xp-reward-info">
                <div class="xp-reward-col">
                  <div class="xp-reward-method-label">Reward method</div>
                  <div class="xp-reward-method">
                    <span class="dist-text">${distInfo.text}</span>
                  </div>
                </div>
                ${distExtra}
              </div>
            </div>
          </div>
        </div>`;
    }

  else if (reward.reward_type === "custom") {
    modalHTML = `
      <div class="modal-overlay reward-modal" id="modal-${index}" style="display: none;">
        <div class="modal">
          <div class="modal-header">
            <h2>Custom Reward</h2>
            <span class="modal-close" data-index="${index}">
              <svg class="modal-close-icon" viewBox="0 0 24 24"
                  stroke="currentColor" stroke-width="2" fill="none"
                  stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"/>
                <line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </span>
          </div>
          <div class="image-wrapper">
            <div class="custom-modal-image-bg"></div>
            <div class="sparkle one"></div>
            <div class="sparkle two"></div>
            <div class="sparkle three"></div>
          </div>
          <div class="modal-content">
            <div class="reward-title">${reward.reward_data.text || "Custom"}</div>
            <div class="xp-reward-info">
              <div class="xp-reward-col">
                <div class="xp-reward-method-label">Reward method</div>
                <div class="xp-reward-method">
                  <span class="dist-text">${distInfo.text}</span>
                </div>
              </div>
              ${distExtra}
            </div>
          </div>
        </div>
      </div>`;
  }

  return modalHTML;
}

function initRewardModals(subquestRewards) {
  const container = document.getElementById("reward-container");

  container.innerHTML = ""; 

  subquestRewards.forEach((reward, index) => {
    container.insertAdjacentHTML("beforeend", createRewardModal(reward, index));
  });

  // Keep your open/close logic
  window.openModal = function(index) {
    const modal = document.getElementById("modal-" + index);
    if (modal) modal.style.display = "flex";
  };

document.body.addEventListener("click", (e) => {

  // Close button
  const closeBtn = e.target.closest(".modal-close");
  if (closeBtn) {
    const i = closeBtn.getAttribute("data-index");
    const modal = document.getElementById("modal-" + i);
    if (modal) modal.style.display = "none";
    return;
  }

  // Overlay click (outside modal box)
  const overlay = e.target.classList.contains("reward-modal") 
    ? e.target 
    : null;

  if (overlay) {
    overlay.style.display = "none";
  }

});

}


function getDistributionExtra(reward) {
  const distType = (reward.distribution_type || "").toUpperCase();
  const rd = reward.reward_data?.subcontent || {};

  const ui = window.__UI_STATE__ || {};
  const fcfsMap = ui.fcfs_claimed_count || {};

  if (distType === "FCFS") {
    // reward.id is the canonical key (API contract)
    const rewardKey = String(reward.id);
    const claimed = fcfsMap[rewardKey] || 0;

    console.log("FCFS:", rewardKey, claimed);

    return `
      <div class="xp-reward-col">
        <div class="xp-reward-method-label">Reward won</div>
        <div class="xp-reward-method">
          (${claimed}/${rd.max_supply || "0"})
        </div>
      </div>
    `;
  }

  if (distType === "RAFFLE") {
    return `
      <div class="xp-reward-col">
        <div class="xp-reward-method-label">Total Reward</div>
        <div class="xp-reward-method"
          (${rd.num_rewards || 0})
        </div>
      </div>
    `;
  }

  return "";
}



function getDistributionInfo(distType) {
  if (!distType) distType = "ALL";
  distType = distType.toUpperCase();

  const iconSvg = REWARD_ICONS[distType] || REWARD_ICONS.ALL;

  const text = (distType === "FCFS")
    ? "FCFS"
    : distType.charAt(0) + distType.slice(1).toLowerCase();

  return {
    text
  };
}







  window.PQUESTModule = {
    init: LetsitQuestUp,
    destroy() { controller?.abort(); controller = null; }
  };

})();