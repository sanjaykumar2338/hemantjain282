const DEFAULT_SETTINGS = {
  enabled: false,
  running: false,
  positiveKeywords: [],
  negativeKeywords: [],
  states: [],
  categories: [],
  minQuantity: "",
  minOrderValue: "",
  gstVerifiedOnly: false,
  scanIntervalSeconds: 20,
  actionDelaySeconds: 4,
  autoScroll: true,
  googleSheetWebhookUrl: "",
  clickMode: "contact",
  maxLeadsPerScan: 3,
  cardSelector: "",
  titleSelector: "",
  contactButtonSelector: ""
};

const tagLists = {
  positiveKeywords: [],
  negativeKeywords: [],
  states: [],
  categories: []
};

const fields = [
  "enabled",
  "minQuantity",
  "minOrderValue",
  "gstVerifiedOnly",
  "scanIntervalSeconds",
  "actionDelaySeconds",
  "autoScroll",
  "googleSheetWebhookUrl",
  "clickMode",
  "maxLeadsPerScan",
  "cardSelector",
  "titleSelector",
  "contactButtonSelector"
];

document.addEventListener("DOMContentLoaded", init);

async function init() {
  await loadSettings();
  wireTagInputs();
  wireActions();
  await renderLogs();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.logs) renderLogs();
  });
}

async function loadSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  const next = { ...DEFAULT_SETTINGS, ...(settings || {}) };

  for (const listName of Object.keys(tagLists)) {
    tagLists[listName] = Array.isArray(next[listName]) ? next[listName] : [];
    renderTags(listName);
  }

  for (const field of fields) {
    const element = document.getElementById(field);
    if (!element) continue;
    if (element.type === "checkbox") element.checked = Boolean(next[field]);
    else element.value = next[field] ?? "";
  }

  setStatus(next.running ? "Running" : "Stopped");
}

function wireTagInputs() {
  for (const wrapper of document.querySelectorAll(".tag-input")) {
    const listName = wrapper.dataset.list;
    const input = wrapper.querySelector("input");

    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      addTag(listName, input.value);
      input.value = "";
    });

    input.addEventListener("blur", () => {
      if (!input.value.trim()) return;
      addTag(listName, input.value);
      input.value = "";
    });
  }
}

function wireActions() {
  document.getElementById("settingsForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    await saveSettings();
  });

  document.getElementById("startButton").addEventListener("click", async () => {
    await saveSettings({ running: true, enabled: true });
  });

  document.getElementById("stopButton").addEventListener("click", async () => {
    await saveSettings({ running: false });
  });

  document.getElementById("clearLogsButton").addEventListener("click", async () => {
    await chrome.storage.local.set({ logs: [] });
    await renderLogs();
    setStatus("Logs cleared");
  });

  document.getElementById("clearProcessedButton").addEventListener("click", async () => {
    await chrome.storage.local.set({ processedLeadIds: [] });
    setStatus("Processed lead history cleared");
  });
}

async function saveSettings(overrides = {}) {
  const current = await chrome.storage.local.get("settings");
  const settings = { ...DEFAULT_SETTINGS, ...(current.settings || {}) };

  for (const listName of Object.keys(tagLists)) {
    settings[listName] = [...new Set(tagLists[listName].map((item) => item.trim()).filter(Boolean))];
  }

  for (const field of fields) {
    const element = document.getElementById(field);
    if (!element) continue;
    if (element.type === "checkbox") settings[field] = element.checked;
    else settings[field] = element.value.trim();
  }

  settings.scanIntervalSeconds = clamp(Number(settings.scanIntervalSeconds) || 20, 10, 30);
  settings.actionDelaySeconds = clamp(Number(settings.actionDelaySeconds) || 4, 2, 60);
  settings.maxLeadsPerScan = clamp(Number(settings.maxLeadsPerScan) || 3, 1, 20);

  Object.assign(settings, overrides);
  await chrome.storage.local.set({ settings });
  document.getElementById("enabled").checked = settings.enabled;
  document.getElementById("scanIntervalSeconds").value = settings.scanIntervalSeconds;
  document.getElementById("actionDelaySeconds").value = settings.actionDelaySeconds;
  document.getElementById("maxLeadsPerScan").value = settings.maxLeadsPerScan;
  setStatus(settings.running ? "Saved and running" : "Saved");
}

function addTag(listName, value) {
  const item = value.trim();
  if (!item || !tagLists[listName]) return;
  if (!tagLists[listName].some((existing) => existing.toLowerCase() === item.toLowerCase())) {
    tagLists[listName].push(item);
    renderTags(listName);
  }
}

function removeTag(listName, index) {
  tagLists[listName].splice(index, 1);
  renderTags(listName);
}

function renderTags(listName) {
  const container = document.getElementById(`${listName}Tags`);
  if (!container) return;
  container.innerHTML = "";

  tagLists[listName].forEach((item, index) => {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = item;

    const button = document.createElement("button");
    button.type = "button";
    button.setAttribute("aria-label", `Remove ${item}`);
    button.textContent = "x";
    button.addEventListener("click", () => removeTag(listName, index));
    tag.appendChild(button);
    container.appendChild(tag);
  });
}

async function renderLogs() {
  const { logs = [] } = await chrome.storage.local.get("logs");
  const output = document.getElementById("logsOutput");
  if (!output) return;

  output.textContent = logs
    .slice(0, 120)
    .map((log) => {
      const data = log.data ? ` ${JSON.stringify(log.data)}` : "";
      return `${log.time} [${String(log.level).toUpperCase()}] ${log.text}${data}`;
    })
    .join("\n");
}

function setStatus(text) {
  document.getElementById("statusText").textContent = text;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
