const DEFAULT_SETTINGS = {
  enabled: false,
  running: false
};

document.addEventListener("DOMContentLoaded", init);

async function init() {
  const toggleRun = document.getElementById("toggleRun");
  const openSettings = document.getElementById("openSettings");

  await render();

  toggleRun.addEventListener("click", async () => {
    const { settings = DEFAULT_SETTINGS } = await chrome.storage.local.get("settings");
    const running = !settings.running;
    await chrome.storage.local.set({
      settings: {
        ...settings,
        enabled: running ? true : settings.enabled,
        running
      }
    });
    await render();
  });

  openSettings.addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.settings) render();
  });
}

async function render() {
  const { settings = DEFAULT_SETTINGS, processedLeadIds = [] } = await chrome.storage.local.get(["settings", "processedLeadIds"]);
  const state = document.getElementById("popupState");
  const button = document.getElementById("toggleRun");
  const hint = document.getElementById("popupHint");

  const enabled = Boolean(settings.enabled);
  const running = Boolean(settings.running);

  state.textContent = running ? "Automation is running." : enabled ? "Automation is enabled but stopped." : "Automation is disabled.";
  button.textContent = running ? "Stop" : "Start";
  hint.textContent = `${processedLeadIds.length} lead(s) remembered as processed.`;
}
