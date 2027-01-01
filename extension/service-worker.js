import { API_KEY, readCredential } from "./credentials.js";
import { listTranslationModels } from "./models.js";
import { DEFAULT_SETTINGS, OVERLAY_DEFAULTS, getSettings, normalizeModel } from "./settings.js";

const OFFSCREEN_PATH = "offscreen.html";
const OFFSCREEN_URL = chrome.runtime.getURL(OFFSCREEN_PATH);
const UI_URLS = [chrome.runtime.getURL("popup.html"), chrome.runtime.getURL("options.html")];
const LAST_ERROR = "lastTranslationError";

// Keep the saved key out of popup messages. Reuse the result for quick popup reopens.
let catalog = null;

async function getSavedModels(refresh) {
  if (catalog && (!catalog.expires || (!refresh && Date.now() < catalog.expires))) {
    return catalog.result;
  }
  const controller = new AbortController();
  const result = readCredential().then(credential => credential
    ? listTranslationModels(credential.key, controller.signal)
    : { missingKey: true });
  const request = { controller, result, expires: null };
  catalog = request;
  try {
    const response = await result;
    if (response.models) request.expires = Date.now() + 60000;
    return response;
  } finally {
    if (catalog === request && !request.expires) catalog = null;
  }
}

// Serialize controls, but let the offscreen document request its key during startup.
let controls = Promise.resolve();

function enqueue(action) {
  const next = controls.then(action);
  controls = next.catch(() => undefined);
  return next;
}

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.sync.remove("tokenBrokerUrl");
  const { targetLanguageCode } = await chrome.storage.sync.get("targetLanguageCode");
  if (targetLanguageCode === "zh-TW") {
    await chrome.storage.sync.set({ targetLanguageCode: DEFAULT_SETTINGS.targetLanguageCode });
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  // A popup may close as soon as it saves. Apply synced changes from the worker.
  if (area === "sync") {
    const overlayChanged = Object.keys(OVERLAY_DEFAULTS).some(name => changes[name]);
    if (!changes.model && !overlayChanged) return;
    void enqueue(() => applySessionSettings(changes.model, overlayChanged));
    return;
  }
  if ((area === "local" || area === "session") && changes[API_KEY]) {
    catalog?.controller.abort();
    catalog = null;
    void enqueue(async () => {
      await stopSession();
      await chrome.storage.session.remove(LAST_ERROR);
      await updateBadge(null);
    });
  }
});

async function applySessionSettings(modelChange, overlayChanged) {
  const session = await getCapture();
  if (!session) return;
  if (modelChange) {
    await sendToOffscreen({ type: "SET_MODEL", model: normalizeModel(modelChange.newValue) });
  }
  if (overlayChanged) {
    await sendToTab(session.tabId, {
      type: "TRANSLATOR_SETTINGS_UPDATED", settings: await getSettings()
    });
  }
}

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "toggle-live-translation" && tab?.id) {
    void enqueue(() => toggleSession(tab.id));
  }
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !message?.type || message.target === "offscreen") return false;

  let response;
  if (sender.url === OFFSCREEN_URL && !sender.tab) {
    response = handleOffscreenMessage(message);
  } else if (UI_URLS.includes(sender.url)) {
    response = message.type === "LIST_MODELS"
      ? getSavedModels(message.refresh)
      : enqueue(() => handleControls(message));
  } else if (message.type === "USER_STOP" && sender.tab?.id) {
    response = enqueue(() => stopSession(sender.tab.id));
  } else {
    return false;
  }

  response.then((result) => respond(result ?? { ok: true })).catch(() => {
    respond({ ok: false, error: "Could not complete the translation request." });
  });
  return true;
});

async function handleOffscreenMessage(message) {
  switch (message.type) {
    case "GET_GEMINI_KEY": {
      // Reply only to the requesting offscreen document. Never broadcast the key.
      const credential = await readCredential();
      return { apiKey: credential?.key ?? null };
    }
    case "OFFSCREEN_STATUS":
      return sendToTab(message.tabId, {
        type: "TRANSLATOR_STATUS", status: message.status, detail: message.detail
      });
    case "OFFSCREEN_INPUT_TRANSCRIPT":
    case "OFFSCREEN_OUTPUT_TRANSCRIPT":
      return sendToTab(message.tabId, {
        type: message.type === "OFFSCREEN_INPUT_TRANSCRIPT"
          ? "TRANSLATOR_INPUT_TRANSCRIPT" : "TRANSLATOR_OUTPUT_TRANSCRIPT",
        text: message.text,
        languageCode: message.languageCode
      });
    case "OFFSCREEN_STOPPED":
      return finishSession(message.tabId, message.error);
    default:
      return { ok: false };
  }
}

async function handleControls(message) {
  switch (message.type) {
    case "GET_STATUS":
      return getSessionStatus();
    case "TOGGLE_TRANSLATION": {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) return { ok: false, error: "No active tab." };
      await toggleSession(tab.id);
      return getSessionStatus();
    }
    case "SET_PAUSED": {
      const session = await getCapture();
      if (!session) return getSessionStatus();
      await sendToOffscreen({ type: "SET_PAUSED", paused: Boolean(message.paused) });
      return getSessionStatus();
    }
    case "CLEAR_CAPTIONS": {
      const session = await getCapture();
      if (!session) return { ok: false, error: "No active session." };
      return { ok: await sendToTab(session.tabId, { type: "TRANSLATOR_CLEAR_CAPTIONS" }) };
    }
    default:
      return { ok: false, error: "Unknown action." };
  }
}

async function toggleSession(tabId) {
  const current = await getCapture();
  if (current) {
    await sendToOffscreen({ type: "STOP_CAPTURE" });
    if (current.tabId === tabId) return;
  }

  if (!await readCredential()) {
    await chrome.runtime.openOptionsPage();
    return;
  }

  const settings = await getSettings();
  await chrome.storage.session.remove(LAST_ERROR);
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["captions.js", "content-script.js"] });
  } catch {
    await finishSession(tabId, "Open a regular webpage and try again.");
    return;
  }

  const delivered = await sendToTab(tabId, {
    type: "TRANSLATOR_SESSION_STARTED",
    targetLanguageCode: settings.targetLanguageCode,
    settings
  });
  if (!delivered) {
    await finishSession(tabId, "Could not open captions. Reload the tab and try again.");
    return;
  }

  try {
    if (!await hasOffscreenDocument()) {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_PATH,
        reasons: ["USER_MEDIA"],
        justification: "Capture and process current tab audio for live translation."
      });
    }
    const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
    await updateBadge({ paused: false });
    const result = await sendToOffscreen({
      type: "START_CAPTURE",
      tabId,
      streamId,
      model: settings.model,
      targetLanguageCode: settings.targetLanguageCode,
      echoTargetLanguage: settings.echoTargetLanguage
    });
    if (!result?.ok) throw new Error("Capture failed");
  } catch {
    await finishSession(tabId, "Could not capture audio. Reload the tab and try again.");
  }
}

async function stopSession(requestingTabId) {
  const current = await getCapture();
  if (current && (!requestingTabId || requestingTabId === current.tabId)) {
    await sendToOffscreen({ type: "STOP_CAPTURE" });
  }
}

async function finishSession(tabId, error) {
  if (error) await chrome.storage.session.set({ [LAST_ERROR]: error });
  await updateBadge(null, error);
  await sendToTab(tabId, { type: "TRANSLATOR_SESSION_STOPPED", error });
}

async function hasOffscreenDocument() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: [OFFSCREEN_URL]
  });
  return contexts.length > 0;
}

// The audio document survives worker restarts and owns the live session.
async function getCapture() {
  if (!await hasOffscreenDocument()) return null;
  const status = await sendToOffscreen({ type: "GET_CAPTURE_STATUS" });
  return status?.running ? status : null;
}

function sendToOffscreen(message) {
  return chrome.runtime.sendMessage({ target: "offscreen", ...message });
}

async function sendToTab(tabId, message) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, message);
    return response?.ok === true;
  } catch {
    // The tab may navigate or close between injection and the first message.
    return false;
  }
}

async function getSessionStatus() {
  const [session, credential, stored] = await Promise.all([
    getCapture(), readCredential(), chrome.storage.session.get(LAST_ERROR)
  ]);
  const error = session ? null : stored[LAST_ERROR];
  await updateBadge(session, error);
  return {
    ok: true,
    active: Boolean(session),
    paused: Boolean(session?.paused),
    tabId: session?.tabId ?? null,
    model: session?.model ?? null,
    targetLanguageCode: session?.targetLanguageCode ?? null,
    keyStorage: credential?.area ?? null,
    error
  };
}

async function updateBadge(session, error) {
  const text = session ? (session.paused ? "PAUS" : "ON") : (error ? "!" : "");
  await chrome.action.setBadgeText({ text });
  if (text) {
    const color = error ? "#b83a54" : session.paused ? "#815913" : "#176173";
    await chrome.action.setBadgeBackgroundColor({ color });
  }
}
