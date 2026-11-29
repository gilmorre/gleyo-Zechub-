(function () {

  /* ---------- Telegram helpers ---------- */

  // Clicking any Telegram OAuth link on THIS page means the user wants to
  // come back here, so drop any stale "next" left over from a quest page.
  // Delegated, so it also works for links whose href was swapped after a disconnect.
  let tgClearBound = false;
  function bindTelegramNextClear() {
    if (tgClearBound) return;
    tgClearBound = true;

    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href*="oauth.telegram.org"]');
      if (!a) return;
      try { sessionStorage.removeItem("tg_next"); } catch (_) {}
    });
  }

  // Show the outcome stored by /telegram/callback
  function showTelegramResult() {
    let raw = null;
    try {
      raw = sessionStorage.getItem("tg_result");
      sessionStorage.removeItem("tg_result");
    } catch (_) {}
    if (!raw) return;

    try {
      const { ok, message } = JSON.parse(raw);
      if (!message) return;
      if (ok) showSuccess(message);
      else showError(message);
    } catch (_) {}
  }

  /* ---------- Disconnect handling ---------- */

  function initSocialDisconnects() {

    document.querySelectorAll(".connection-card").forEach(card => {

      const btn = card.querySelector(".btn");
      if (!btn) return;

      if (!btn.classList.contains("disconnect")) return;

      const link = btn.closest("a");
      if (!link) return;

      // avoid double-binding if init is called more than once
      if (link.dataset.disconnectBound === "1") return;
      link.dataset.disconnectBound = "1";

      link.addEventListener("click", async (e) => {
        // if the button is now "Connect", let the link navigate normally
        if (!btn.classList.contains("disconnect")) return;

        e.preventDefault();

        const url = link.href;

        btn.disabled = true;
        btn.textContent = "Disconnecting...";

        try {
          const res = await fetch(url, {
            method: "GET",
            headers: { "X-Requested-With": "XMLHttpRequest" }
          });

          let data = {};
          try { data = await res.json(); } catch (_) {}

          if (!res.ok || !data.success) {
            throw new Error(data.message || data.error || "Disconnect failed");
          }

          const status = card.querySelector(".connected-as");
          if (status) {
            status.classList.remove("connected-as", "init-connected");
            status.classList.add("not-connected");
            status.textContent = "Not connected";
          }

          // swap the link to the connect URL (Telegram now has one too)
          const connectUrl = link.getAttribute("data-connect-url");
          if (connectUrl) {
            link.href = connectUrl;
          }

          btn.classList.remove("disconnect");
          btn.classList.add("connect");
          btn.textContent = "Connect";
          btn.disabled = false;

          showSuccess("Account disconnected successfully");
        } catch (err) {
          console.error(err);
          btn.disabled = false;
          btn.textContent = "Disconnect";
          showError(err.message || "Failed to disconnect account");
        }
      });

    });

    bindTelegramNextClear();
    showTelegramResult();
  }

  window.initSocialDisconnects = initSocialDisconnects;
})();