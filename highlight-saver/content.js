(() => {
  // Bail if already injected (e.g. in iframes)
  if (window.__highlightSaverActive) return;
  window.__highlightSaverActive = true;

  let tooltipHost = null;

  function buildTooltip() {
    const host = document.createElement("div");
    host.id = "hs-tooltip-host";

    // Shadow DOM keeps our styles isolated from the page
    const shadow = host.attachShadow({ mode: "closed" });

    const style = document.createElement("style");
    style.textContent = `
      :host {
        all: initial;
      }
      .hs-tip {
        position: fixed;
        z-index: 2147483647;
        background: #1a1a1a;
        color: #fff;
        padding: 6px 12px;
        border-radius: 6px;
        font: 13px/1.4 system-ui, sans-serif;
        box-shadow: 0 4px 16px rgba(0,0,0,0.22);
        display: flex;
        align-items: center;
        gap: 8px;
        opacity: 0;
        transform: translateY(4px);
        transition: opacity 150ms ease, transform 150ms ease;
        pointer-events: auto;
      }
      .hs-tip.visible {
        opacity: 1;
        transform: translateY(0);
      }
      .hs-save-btn {
        background: #6c63ff;
        border: none;
        color: #fff;
        padding: 4px 10px;
        border-radius: 4px;
        font: 12px/1 system-ui, sans-serif;
        cursor: pointer;
        transition: background 150ms ease;
      }
      .hs-save-btn:hover {
        background: #574fd6;
      }
      .hs-saved-msg {
        font-size: 12px;
        color: #a5f3a5;
      }
    `;

    const tip = document.createElement("div");
    tip.className = "hs-tip";
    tip.innerHTML = `<span>Save highlight?</span><button class="hs-save-btn">Save</button>`;

    shadow.appendChild(style);
    shadow.appendChild(tip);

    return { host, shadow, tip };
  }

  function positionTip(tip, x, y) {
    const vw = window.innerWidth;
    const tipWidth = 200;
    const left = Math.min(x, vw - tipWidth - 12);
    tip.style.left = `${left}px`;
    tip.style.top = `${y + 14}px`;
  }

  function removeTooltip() {
    if (tooltipHost) {
      tooltipHost.remove();
      tooltipHost = null;
    }
  }

  document.addEventListener("mouseup", async (e) => {
    // Small delay so selection is finalised
    await new Promise((r) => setTimeout(r, 10));

    const selection = window.getSelection();
    const text = selection?.toString().trim();

    if (!text || text.length <= 5) {
      removeTooltip();
      return;
    }

    removeTooltip();

    const { host, shadow, tip } = buildTooltip();
    positionTip(tip, e.clientX, e.clientY);
    document.body.appendChild(host);
    tooltipHost = host;

    // Animate in
    requestAnimationFrame(() => tip.classList.add("visible"));

    const saveBtn = shadow.querySelector(".hs-save-btn");
    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";

      try {
        await saveHighlight({
          text,
          url: location.href,
          pageTitle: document.title,
        });

        const msg = document.createElement("span");
        msg.className = "hs-saved-msg";
        msg.textContent = "✓ Saved";
        tip.innerHTML = "";
        tip.appendChild(msg);
      } catch {
        saveBtn.textContent = "Failed";
      }

      selection.removeAllRanges();
      setTimeout(removeTooltip, 1200);
    });
  });

  // Dismiss on outside click
  document.addEventListener("mousedown", (e) => {
    if (tooltipHost && !tooltipHost.contains(e.target)) {
      removeTooltip();
    }
  });

  // ------------------------------------
  // Inline storage (no ES module import
  // available in content scripts)
  // ------------------------------------
  const STORAGE_KEY = "hs_highlights";

  function generateId() {
    return `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  async function saveHighlight(data) {
    const current = await new Promise((resolve) => {
      chrome.storage.local.get(STORAGE_KEY, (r) => resolve(r[STORAGE_KEY] ?? []));
    });
    const entry = { id: generateId(), ...data, timestamp: Date.now() };
    current.unshift(entry);
    return new Promise((resolve) => {
      chrome.storage.local.set({ [STORAGE_KEY]: current }, () => resolve(entry));
    });
  }
})();
