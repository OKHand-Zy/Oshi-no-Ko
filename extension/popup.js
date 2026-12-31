import { bindSettings } from "./settings-form.js";
import { bindModelPicker } from "./model-picker.js";

const status = document.querySelector("#status");
const sessionStatus = document.querySelector("#sessionStatus");
const keyStatus = document.querySelector("#keyStatus");
const toggle = document.querySelector("#toggle");
const pause = document.querySelector("#pause");
const clear = document.querySelector("#clear");
const options = document.querySelector("#options");
const model = document.querySelector("#model");
let paused = false;
let canToggle = false;
let translatingHere = false;
let refreshId = 0;

function updateToggle() {
  toggle.disabled = !canToggle || (!translatingHere && model.disabled);
}

options.addEventListener("click", () => chrome.runtime.openOptionsPage());
toggle.addEventListener("click", () => void refresh({ type: "TOGGLE_TRANSLATION" }));
pause.addEventListener("click", () => void refresh({ type: "SET_PAUSED", paused: !paused }));
clear.addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage({ type: "CLEAR_CAPTIONS" }).catch(() => null);
  status.textContent = response?.ok ? "Captions cleared" : "Could not clear captions.";
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === "OFFSCREEN_STOPPED" && sender.url === chrome.runtime.getURL("offscreen.html")) {
    void refresh();
  }
});

async function refresh(message = { type: "GET_STATUS" }) {
  const id = ++refreshId;
  canToggle = false;
  toggle.disabled = pause.disabled = clear.disabled = true;
  try {
    const [response, [tab]] = await Promise.all([
      chrome.runtime.sendMessage(message),
      chrome.tabs.query({ active: true, currentWindow: true })
    ]);
    if (id !== refreshId) return;
    if (!response?.ok) {
      status.textContent = response?.error || "Could not read translation status.";
      return;
    }
    const { active, keyStorage, targetLanguageCode, tabId } = response;
    const here = active && tabId === tab?.id;
    translatingHere = here;
    canToggle = Boolean(keyStorage || active);
    paused = response.paused;
    updateToggle();
    toggle.textContent = here ? "Stop" : active ? "Switch tab" : "Start";
    pause.disabled = clear.disabled = !active;
    pause.textContent = paused ? "Resume" : "Pause";
    sessionStatus.textContent = active
      ? `${paused ? "Paused" : "Active"} · ${here ? targetLanguageCode : "other tab"}`
      : "Inactive";
    options.textContent = keyStorage ? "Settings" : "Set up key";
    options.classList.toggle("secondary", Boolean(keyStorage));
    keyStatus.textContent = keyStorage
      ? `API key · ${keyStorage === "local" ? "This device" : "This session"}`
      : "Gemini API key required";
    status.textContent = response.error || "";
  } catch {
    if (id === refreshId) status.textContent = "Reopen the extension to try again.";
  }
}

bindModelPicker(updateToggle);
await Promise.all([bindSettings(), refresh()]);
