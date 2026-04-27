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

const FALLBACK_CARD_SELECTORS = [
  "[data-lead-id]",
  "[id*='lead']",
  "[class*='lead']",
  "[class*='Lead']",
  "li",
  "article",
  ".card"
];

const FALLBACK_TITLE_SELECTORS = [
  "b",
  "strong",
  "h1",
  "h2",
  "h3",
  "[class*='title']",
  "[class*='Title']",
  "[class*='product']",
  "[class*='Product']"
];

const FALLBACK_CONTACT_SELECTORS = [
  "button",
  "a",
  "[role='button']"
];

let settings = { ...DEFAULT_SETTINGS };
let timerId = null;
let processing = false;
let processedLeadIds = new Set();

bootstrap();

async function bootstrap() {
  const stored = await chrome.storage.local.get(["settings", "processedLeadIds"]);
  settings = { ...DEFAULT_SETTINGS, ...(stored.settings || {}) };
  processedLeadIds = new Set(stored.processedLeadIds || []);
  schedule();

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes.settings) {
      settings = { ...DEFAULT_SETTINGS, ...(changes.settings.newValue || {}) };
      schedule();
    }
    if (changes.processedLeadIds) {
      processedLeadIds = new Set(changes.processedLeadIds.newValue || []);
    }
  });
}

function schedule() {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }

  if (!settings.enabled || !settings.running) {
    log("info", "Automation is paused.");
    return;
  }

  const intervalMs = clamp(Number(settings.scanIntervalSeconds) || 20, 10, 30) * 1000;
  log("info", `Automation running. Scan interval: ${intervalMs / 1000}s.`);
  scanVisibleLeads();
  timerId = setInterval(scanVisibleLeads, intervalMs);
}

async function scanVisibleLeads() {
  if (processing || !settings.enabled || !settings.running) return;
  processing = true;

  try {
    const cards = getVisibleLeadCards();
    log("debug", `Scanning ${cards.length} visible lead card(s).`);

    let processedThisScan = 0;
    for (const card of cards) {
      if (processedThisScan >= Number(settings.maxLeadsPerScan || 3)) break;

      const lead = extractLead(card);
      if (!lead.title) continue;

      const leadId = getLeadId(card, lead);
      if (processedLeadIds.has(leadId)) continue;

      const match = getLeadMatch(lead);
      if (!match.ok) {
        log("debug", `Skipped: ${lead.title}`, match.reason);
        continue;
      }

      lead.id = leadId;
      lead.matchedKeyword = match.matchedKeyword;
      lead.pageUrl = location.href;
      lead.processedTime = new Date().toISOString();

      markCard(card, "matched");
      await processLead(card, lead);
      await rememberLead(leadId);
      processedThisScan += 1;
      await wait((Number(settings.actionDelaySeconds) || 4) * 1000);
    }

    if (settings.autoScroll) {
      window.scrollBy({ top: Math.round(window.innerHeight * 0.85), left: 0, behavior: "smooth" });
    }
  } catch (error) {
    log("error", "Scan failed.", error.message);
  } finally {
    processing = false;
  }
}

function getVisibleLeadCards() {
  const customSelector = settings.cardSelector?.trim();
  const selectors = customSelector ? [customSelector] : FALLBACK_CARD_SELECTORS;
  const cards = [];
  const seen = new Set();

  for (const selector of selectors) {
    for (const element of document.querySelectorAll(selector)) {
      if (seen.has(element)) continue;
      seen.add(element);

      const text = normalizedText(element);
      if (text.length < 25) continue;
      if (!/buy|lead|require|requirement|quantity|order|gst|posted|buyer/i.test(text)) continue;
      if (!isVisible(element)) continue;

      const rect = element.getBoundingClientRect();
      if (rect.height < 40 || rect.width < 160) continue;
      cards.push(element);
    }
  }

  return dedupeNestedCards(cards).slice(0, 80);
}

function dedupeNestedCards(cards) {
  return cards.filter((card) => {
    return !cards.some((other) => other !== card && other.contains(card) && normalizedText(other).length < normalizedText(card).length * 2.8);
  });
}

function extractLead(card) {
  const title = findTitle(card);
  const text = normalizedText(card);

  return {
    title,
    details: extractDetails(card, title),
    location: extractByLabels(text, ["Location", "State", "City"]) || findLocation(text),
    timePosted: extractByLabels(text, ["Posted", "Time", "Date"]) || findTimePosted(text),
    quantity: extractByLabels(text, ["Quantity", "Qty"]) || findQuantity(text),
    orderValue: extractByLabels(text, ["Order Value", "Approx Value", "Value"]) || findOrderValue(text),
    category: extractByLabels(text, ["Category", "Product Category"]) || "",
    gstVerified: /gst\s*(verified|available)|verified\s*gst/i.test(text),
    rawText: text
  };
}

function findTitle(card) {
  const customSelector = settings.titleSelector?.trim();
  const selectors = customSelector ? [customSelector] : FALLBACK_TITLE_SELECTORS;

  for (const selector of selectors) {
    const candidates = [...card.querySelectorAll(selector)]
      .filter(isVisible)
      .map((element) => normalizedText(element))
      .filter((text) => text.length >= 3 && text.length <= 160);

    const likely = candidates.find((text) => /buy|require|looking|need|want|purchase|supplier/i.test(text));
    if (likely) return likely;
    if (candidates[0]) return candidates[0];
  }

  return normalizedText(card).split(/\n| {2,}/).find((line) => line.length >= 3 && line.length <= 160) || "";
}

function extractDetails(card, title) {
  const lines = normalizedText(card)
    .split(/\n| {2,}/)
    .map((line) => line.trim())
    .filter(Boolean);

  const useful = lines.filter((line) => line !== title && !/contact|call|reply|view/i.test(line));
  return useful.slice(0, 8).join(" | ");
}

function getLeadMatch(lead) {
  const title = lead.title.toLowerCase();
  const rawText = lead.rawText.toLowerCase();
  const positives = cleanList(settings.positiveKeywords);
  const negatives = cleanList(settings.negativeKeywords);

  if (positives.length === 0) {
    return { ok: false, reason: "No positive keywords configured." };
  }

  const matchedKeyword = positives.find((keyword) => title.includes(keyword.toLowerCase()));
  if (!matchedKeyword) {
    return { ok: false, reason: "Title does not contain a positive keyword." };
  }

  const negative = negatives.find((keyword) => title.includes(keyword.toLowerCase()));
  if (negative) {
    return { ok: false, reason: `Title contains negative keyword: ${negative}` };
  }

  const states = cleanList(settings.states);
  if (states.length && !states.some((state) => rawText.includes(state.toLowerCase()))) {
    return { ok: false, reason: "State filter did not match." };
  }

  const categories = cleanList(settings.categories);
  if (categories.length && !categories.some((category) => `${lead.category} ${lead.rawText}`.toLowerCase().includes(category.toLowerCase()))) {
    return { ok: false, reason: "Category filter did not match." };
  }

  if (settings.gstVerifiedOnly && !lead.gstVerified) {
    return { ok: false, reason: "GST verified filter did not match." };
  }

  const minQuantity = parseNumber(settings.minQuantity);
  if (minQuantity && parseNumber(lead.quantity) < minQuantity) {
    return { ok: false, reason: "Quantity is below minimum." };
  }

  const minOrderValue = parseNumber(settings.minOrderValue);
  if (minOrderValue && parseNumber(lead.orderValue) < minOrderValue) {
    return { ok: false, reason: "Order value is below minimum." };
  }

  return { ok: true, matchedKeyword };
}

async function processLead(card, lead) {
  log("info", `Processing matching lead: ${lead.title}`, lead);

  const exportResult = await chrome.runtime.sendMessage({ type: "EXPORT_LEAD", lead });
  if (!exportResult?.ok) {
    log("warn", "Lead export did not complete.", exportResult?.error || "Unknown error");
  }

  const mode = settings.clickMode || "contact";
  if (mode === "none") return;

  const target = mode === "open" ? findOpenTarget(card) : findContactTarget(card);
  if (target) {
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    await wait(600);
    target.click();
    markCard(card, "processed");
    log("info", `Clicked ${mode} action for lead: ${lead.title}`);
  } else {
    markCard(card, "processed");
    log("warn", `No ${mode} action found for lead: ${lead.title}`);
  }
}

function findContactTarget(card) {
  const customSelector = settings.contactButtonSelector?.trim();
  const selectors = customSelector ? [customSelector] : FALLBACK_CONTACT_SELECTORS;
  const actionPattern = /contact|reply|quote|buy now|view buyer|send|call|purchase/i;

  for (const selector of selectors) {
    const targets = [...card.querySelectorAll(selector)].filter(isVisible);
    const match = targets.find((element) => actionPattern.test(normalizedText(element)) || actionPattern.test(element.getAttribute("aria-label") || ""));
    if (match) return match;
  }

  return null;
}

function findOpenTarget(card) {
  return [...card.querySelectorAll("a")].find((element) => isVisible(element) && element.href) || card;
}

async function rememberLead(leadId) {
  processedLeadIds.add(leadId);
  const next = [...processedLeadIds].slice(-1000);
  processedLeadIds = new Set(next);
  await chrome.storage.local.set({ processedLeadIds: next });
}

function getLeadId(card, lead) {
  const explicit = card.getAttribute("data-lead-id") || card.id || card.querySelector("[data-lead-id]")?.getAttribute("data-lead-id");
  return explicit || stableHash(`${lead.title}|${lead.location}|${lead.timePosted}|${lead.quantity}`);
}

function extractByLabels(text, labels) {
  for (const label of labels) {
    const regex = new RegExp(`${label}\\s*[:\\-]?\\s*([^|\\n]{2,80})`, "i");
    const match = text.match(regex);
    if (match) return match[1].trim();
  }
  return "";
}

function findLocation(text) {
  const match = text.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*,\s*[A-Z][a-z]+)\b/);
  return match?.[1] || "";
}

function findTimePosted(text) {
  const match = text.match(/\b(\d+\s*(?:min|mins|hour|hours|day|days)\s*ago|today|yesterday)\b/i);
  return match?.[1] || "";
}

function findQuantity(text) {
  const match = text.match(/\b(?:qty|quantity)\s*[:\-]?\s*([0-9,.]+\s*[a-zA-Z]*)/i);
  return match?.[1] || "";
}

function findOrderValue(text) {
  const match = text.match(/(?:rs\.?|inr|₹)\s*([0-9,.]+)|(?:order value|value)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([0-9,.]+)/i);
  return match?.[1] || match?.[2] || "";
}

function parseNumber(value) {
  if (!value) return 0;
  const normalized = String(value).toLowerCase();
  const number = Number((normalized.match(/[0-9,.]+/) || ["0"])[0].replace(/,/g, ""));
  if (normalized.includes("lakh")) return number * 100000;
  if (normalized.includes("crore")) return number * 10000000;
  if (normalized.includes("k")) return number * 1000;
  return number;
}

function cleanList(list) {
  return Array.isArray(list) ? list.map((item) => String(item).trim()).filter(Boolean) : [];
}

function normalizedText(element) {
  return (element?.innerText || element?.textContent || "").replace(/\s+/g, " ").trim();
}

function isVisible(element) {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
}

function markCard(card, state) {
  card.dataset.imAutomationState = state;
  card.style.outline = state === "matched" ? "2px solid #1a73e8" : "2px solid #188038";
  card.style.outlineOffset = "2px";
}

function stableHash(text) {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash << 5) - hash + text.charCodeAt(index);
    hash |= 0;
  }
  return `lead-${Math.abs(hash)}`;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function log(level, text, data = null) {
  const prefix = "[IndiaMART Lead Automation]";
  if (level === "error") console.error(prefix, text, data || "");
  else if (level === "warn") console.warn(prefix, text, data || "");
  else console.info(prefix, text, data || "");

  chrome.runtime.sendMessage({ type: "LOG", level, text, data }).catch(() => {});
}
