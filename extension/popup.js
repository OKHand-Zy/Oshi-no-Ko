import { bindSettings } from "./settings-form.js";
import { bindModelPicker } from "./model-picker.js";
import { showStatus } from "./status.js";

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

function setAction(button, label, icon) {
  button.querySelector("span").textContent = label;
  button.querySelector("use").setAttribute("href", `assets/icons.svg#${icon}`);
}

options.addEventListener("click", () => chrome.runtime.openOptionsPage());
toggle.addEventListener("click", () => void refresh({ type: "TOGGLE_TRANSLATION" }));
pause.addEventListener("click", () => void refresh({ type: "SET_PAUSED", paused: !paused }));
clear.addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage({ type: "CLEAR_CAPTIONS" }).catch(() => null);
  if (response?.ok) showStatus(status, "success", "Captions cleared");
  else showStatus(status, "error", "Could not clear captions.");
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
      showStatus(status, "error", response?.error || "Could not read translation status.");
      return;
    }
    const { active, keyStorage, targetLanguageCode, tabId } = response;
    const here = active && tabId === tab?.id;
    translatingHere = here;
    canToggle = Boolean(keyStorage || active);
    paused = response.paused;
    updateToggle();
    if (here) setAction(toggle, "Stop", "stop");
    else if (active) setAction(toggle, "Switch tab", "switch");
    else setAction(toggle, "Start", "play");
    pause.disabled = clear.disabled = !active;
    setAction(pause, paused ? "Resume" : "Pause", paused ? "play" : "pause");
    const state = active ? (paused ? "paused" : "active") : "inactive";
    showStatus(sessionStatus, state, active
      ? `${paused ? "Paused" : "Active"} · ${here ? targetLanguageCode : "other tab"}`
      : "Inactive");
    setAction(options, keyStorage ? "Settings" : "Set up key", keyStorage ? "settings" : "external");
    options.classList.toggle("primary", !keyStorage);
    options.classList.toggle("quiet", Boolean(keyStorage));
    keyStatus.textContent = keyStorage
      ? `API key · ${keyStorage === "local" ? "This device" : "This session"}`
      : "Gemini API key required";
    showStatus(status, response.error ? "error" : "idle", response.error || "");
  } catch {
    if (id === refreshId) showStatus(status, "error", "Reopen the extension to try again.");
  }
}

bindModelPicker(updateToggle);
await Promise.all([bindSettings(), refresh()]);
