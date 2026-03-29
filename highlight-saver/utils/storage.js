const STORAGE_KEY = "hs_highlights";

function generateId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

async function getHighlights() {
  return new Promise((resolve) => {
    chrome.storage.local.get(STORAGE_KEY, (result) => {
      resolve(result[STORAGE_KEY] ?? []);
    });
  });
}

async function saveHighlight(data) {
  const highlights = await getHighlights();
  const entry = { id: generateId(), ...data, timestamp: Date.now() };
  highlights.unshift(entry);
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: highlights }, () => resolve(entry));
  });
}

async function deleteHighlight(id) {
  const highlights = await getHighlights();
  const updated = highlights.filter((h) => h.id !== id);
  return new Promise((resolve) => {
    chrome.storage.local.set({ [STORAGE_KEY]: updated }, resolve);
  });
}

async function getApiKey() {
  return new Promise((resolve) => {
    chrome.storage.local.get("openai_key", (result) => {
      resolve(result.openai_key ?? "");
    });
  });
}

async function saveApiKey(key) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ openai_key: key }, resolve);
  });
}
