const LOG_LIMIT = 250;

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(["settings", "processedLeadIds", "logs"]);
  if (!existing.settings) {
    await chrome.storage.local.set({
      settings: getDefaultSettings(),
      processedLeadIds: [],
      logs: []
    });
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "LOG") {
    addLog(message.level || "info", message.text || "", message.data || null);
    sendResponse({ ok: true });
    return true;
  }

  if (message?.type === "EXPORT_LEAD") {
    exportLead(message.lead)
      .then((result) => sendResponse(result))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  return false;
});

function getDefaultSettings() {
  return {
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
}

async function addLog(level, text, data) {
  const item = {
    level,
    text,
    data,
    time: new Date().toISOString()
  };
  const { logs = [] } = await chrome.storage.local.get("logs");
  logs.unshift(item);
  await chrome.storage.local.set({ logs: logs.slice(0, LOG_LIMIT) });
}

async function exportLead(lead) {
  const { settings } = await chrome.storage.local.get("settings");
  const webhookUrl = settings?.googleSheetWebhookUrl?.trim();

  if (!webhookUrl) {
    await addLog("warn", "Google Sheet webhook URL is not configured. Lead was processed but not exported.", lead);
    return { ok: false, error: "Google Sheet webhook URL is not configured." };
  }

  const response = await fetch(webhookUrl, {
    method: "POST",
    mode: "no-cors",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify(lead)
  });

  await addLog("info", "Lead sent to Google Sheet webhook.", {
    title: lead?.title,
    matchedKeyword: lead?.matchedKeyword,
    status: response.status || "no-cors"
  });

  return { ok: true };
}
