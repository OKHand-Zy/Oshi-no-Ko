import { INVALID_KEY_MESSAGE, normalizeApiKey } from "./api-key.js";
import { API_KEY, readCredential, removeCredential, saveCredential } from "./credentials.js";
import { testGeminiConnection } from "./gemini-live.js";
import { getSettings } from "./settings.js";
import { bindModelPicker } from "./model-picker.js";
import { bindSettings } from "./settings-form.js";

const form = document.querySelector("#keyForm");
const field = document.querySelector("#apiKey");
const remember = document.querySelector("#rememberKey");
const keyState = document.querySelector("#keyState");
const status = document.querySelector("#keyStatus");
const save = document.querySelector("#saveKey");
const remove = document.querySelector("#removeKey");
const model = document.querySelector("#model");
const language = document.querySelector("#targetLanguageCode");
const testButton = document.querySelector("#testConnection");
const testLabel = testButton.querySelector("span");
const testStatus = document.querySelector("#connectionStatus");
const testHint = testStatus.textContent;
let pendingTest = null;

function showTestStatus(state, text) {
  testStatus.dataset.state = state;
  testStatus.textContent = text;
}

function resetTest() {
  pendingTest?.abort();
  pendingTest = null;
  testButton.disabled = save.disabled || model.disabled;
  testLabel.textContent = "Test connection";
  showTestStatus("idle", testHint);
}

testButton.addEventListener("click", async () => {
  if (pendingTest || model.disabled || !model.value) return;
  const controller = new AbortController();
  pendingTest = controller;
  const { signal } = controller;
  const selectedModel = model.value;
  const label = model.selectedOptions[0].text;
  const draft = field.value;
  testButton.disabled = true;
  testLabel.textContent = "Testing…";
  showTestStatus("pending", `Connecting to ${label}…`);
  try {
    const apiKey = draft || (await readCredential())?.key;
    const { echoTargetLanguage } = await getSettings();
    if (signal.aborted) return;
    const result = await testGeminiConnection({
      apiKey, model: selectedModel, targetLanguageCode: language.value, echoTargetLanguage, signal
    });
    if (signal.aborted) return;
    if (result.ok) {
      const source = draft ? "the entered key. Save it to use it for translation." : "the saved key.";
      showTestStatus("success", `Connected to ${label} with ${source}`);
    } else {
      showTestStatus("error", result.error);
    }
  } catch {
    if (!signal.aborted) showTestStatus("error", "Could not test the connection. Please try again.");
  } finally {
    if (pendingTest === controller) {
      pendingTest = null;
      testButton.disabled = false;
      testLabel.textContent = "Test connection";
    }
  }
});

model.addEventListener("change", resetTest);
language.addEventListener("change", resetTest);
document.querySelector("#resetDefaults").addEventListener("click", resetTest);
window.addEventListener("pagehide", resetTest);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && (changes.model || changes.targetLanguageCode || changes.echoTargetLanguage)) {
    resetTest();
  }
  if ((area === "local" || area === "session") && changes[API_KEY] && !save.disabled && !field.value) {
    picker.reload();
    void refreshKeyState();
  }
});

async function refreshKeyState() {
  const response = await chrome.runtime.sendMessage({ type: "GET_STATUS" }).catch(() => null);
  if (!response?.ok) {
    status.textContent = "Could not read key status. Reload settings and try again.";
    return false;
  }
  const { keyStorage, active } = response;
  keyState.dataset.saved = String(Boolean(keyStorage));
  remember.checked = keyStorage === "local";
  remove.disabled = !keyStorage;
  save.textContent = keyStorage ? "Replace key" : "Save key";
  field.placeholder = keyStorage ? "Paste a new key to replace the saved one" : "Paste your Gemini API key";
  keyState.textContent = keyStorage
    ? (remember.checked ? "Saved on this device" : "Saved for this browser session")
    : "No key saved";
  status.textContent = active ? "Changing the key stops translation." : "";
  return true;
}

async function updateKey(action, confirmation, selection) {
  let reuseList = false;
  let keyUpdated = false;
  save.disabled = remove.disabled = field.disabled = remember.disabled = true;
  model.disabled = true;
  picker.cancel();
  resetTest();
  try {
    await action();
    keyUpdated = true;
    field.value = "";
    if (selection) {
      await chrome.storage.sync.set({ model: selection });
      reuseList = true;
    }
    if (await refreshKeyState()) status.textContent = confirmation;
  } catch {
    await refreshKeyState();
    status.textContent = keyUpdated
      ? "Key saved, but the model could not be saved. Select the model again."
      : "Could not update the key. Check the saved key status and try again.";
  } finally {
    save.disabled = field.disabled = remember.disabled = false;
    if (reuseList) picker.useSavedSelection();
    else picker.reload({ force: true });
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const key = normalizeApiKey(field.value);
  if (!key) {
    status.textContent = INVALID_KEY_MESSAGE;
    return;
  }
  void updateKey(() => saveCredential(key, remember.checked), "Key saved. Start translation to use it.", model.value);
});

remove.addEventListener("click", () => void updateKey(removeCredential, "Key removed."));

const picker = bindModelPicker(resetTest);
await Promise.all([bindSettings(), refreshKeyState()]);
