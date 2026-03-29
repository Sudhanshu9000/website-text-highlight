// ─── Storage helpers (duplicated from utils/ — popup can't use ES modules) ───

const STORAGE_KEY = "hs_highlights";

async function getHighlights() {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (r) => resolve(r[STORAGE_KEY] ?? []));
  });
}

async function deleteHighlight(id) {
  const all = await getHighlights();
  const updated = all.filter((h) => h.id !== id);
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: updated }, resolve);
  });
}

async function getApiKey() {
  return new Promise((resolve) => {
    chrome.storage.local.get("openai_key", (r) => resolve(r.openai_key ?? ""));
  });
}

async function saveApiKeyToStorage(key) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ openai_key: key }, resolve);
  });
}

// ─── Time formatting ──────────────────────────────────────────────────────────

function relativeTime(ts) {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

// ─── OpenAI summarise call ────────────────────────────────────────────────────

async function fetchSummary(text, apiKey) {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-3.5-turbo",
      max_tokens: 120,
      messages: [
        {
          role: "system",
          content:
            "Summarise the following text in 1-2 sentences. Be concise and clear. No preamble.",
        },
        { role: "user", content: text },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message ?? `API error ${res.status}`);
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content?.trim() ?? "No summary returned.";
}

// ─── DOM builders ─────────────────────────────────────────────────────────────

function buildEmptyState() {
  const el = document.createElement("div");
  el.className = "hs-empty";
  el.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" xmlns="http://www.w3.org/2000/svg">
      <path stroke-linecap="round" stroke-linejoin="round" d="M3.75 9h16.5m-16.5 6.75h16.5M9 3.75L7.5 20.25M16.5 3.75L15 20.25"/>
    </svg>
    <p>No highlights yet.<br/>Select text on any page to get started.</p>
  `;
  return el;
}

function buildCard(highlight) {
  const card = document.createElement("div");
  card.className = "hs-card";
  card.dataset.id = highlight.id;

  const text = document.createElement("p");
  text.className = "hs-card__text";
  text.textContent = highlight.text;

  const meta = document.createElement("div");
  meta.className = "hs-card__meta";

  const source = document.createElement("button");
  source.className = "hs-card__source";
  source.textContent = highlight.pageTitle || new URL(highlight.url).hostname;
  source.title = highlight.url;
  source.addEventListener("click", () => chrome.tabs.create({ url: highlight.url }));

  const time = document.createElement("span");
  time.className = "hs-card__time";
  time.textContent = relativeTime(highlight.timestamp);

  meta.append(source, time);

  const actions = document.createElement("div");
  actions.className = "hs-card__actions";

  const summariseBtn = document.createElement("button");
  summariseBtn.className = "hs-btn hs-btn--ghost";
  summariseBtn.textContent = "Summarize";
  summariseBtn.addEventListener("click", () => handleSummarise(highlight, card, summariseBtn));

  const deleteBtn = document.createElement("button");
  deleteBtn.className = "hs-btn hs-btn--danger";
  deleteBtn.textContent = "Delete";
  deleteBtn.addEventListener("click", async () => {
    await deleteHighlight(highlight.id);
    card.remove();
    checkEmpty();
  });

  actions.append(summariseBtn, deleteBtn);
  card.append(text, meta, actions);
  return card;
}

// ─── Summarise handler ────────────────────────────────────────────────────────

async function handleSummarise(highlight, card, btn) {
  const apiKey = await getApiKey();

  if (!apiKey) {
    showSettings();
    return;
  }

  // Remove any existing summary
  card.querySelector(".hs-summary")?.remove();

  const summaryEl = document.createElement("div");
  summaryEl.className = "hs-summary hs-summary--loading";
  summaryEl.textContent = "Summarising…";
  card.appendChild(summaryEl);

  btn.disabled = true;

  try {
    const result = await fetchSummary(highlight.text, apiKey);
    summaryEl.className = "hs-summary";
    summaryEl.textContent = result;
  } catch (err) {
    summaryEl.className = "hs-summary hs-summary--error";
    summaryEl.textContent = `Error: ${err.message}`;
  } finally {
    btn.disabled = false;
  }
}

// ─── Render list ──────────────────────────────────────────────────────────────

async function renderHighlights() {
  const list = document.getElementById("highlightsList");
  list.innerHTML = "";

  const highlights = await getHighlights();

  if (highlights.length === 0) {
    list.appendChild(buildEmptyState());
    return;
  }

  highlights.forEach((h) => list.appendChild(buildCard(h)));
}

function checkEmpty() {
  const list = document.getElementById("highlightsList");
  if (list.children.length === 0) {
    list.appendChild(buildEmptyState());
  }
}

// ─── Settings panel ───────────────────────────────────────────────────────────

function showSettings() {
  const panel = document.getElementById("settingsPanel");
  panel.hidden = false;
  document.getElementById("apiKeyInput").focus();
}

function toggleSettings() {
  const panel = document.getElementById("settingsPanel");
  panel.hidden = !panel.hidden;
  if (!panel.hidden) document.getElementById("apiKeyInput").focus();
}

// ─── Init ─────────────────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {
  await renderHighlights();

  // Pre-fill saved API key
  const key = await getApiKey();
  if (key) document.getElementById("apiKeyInput").value = key;

  document.getElementById("settingsToggle").addEventListener("click", toggleSettings);

  document.getElementById("saveApiKey").addEventListener("click", async () => {
    const key = document.getElementById("apiKeyInput").value.trim();
    await saveApiKeyToStorage(key);
    document.getElementById("settingsPanel").hidden = true;
  });
});
