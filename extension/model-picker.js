import { listTranslationModels } from "./models.js";
import { getSettings, normalizeModel } from "./settings.js";

export function bindModelPicker(onReset = () => {}) {
  const select = document.querySelector("#model");
  const field = document.querySelector("#apiKey");
  const status = document.querySelector("#modelStatus");
  const refresh = document.querySelector("#refreshModels");
  let request;
  let timer;

  function display(state, text, placeholder) {
    if (status) {
      status.dataset.state = state;
      status.textContent = text;
    }
    if (placeholder) select.replaceChildren(new Option(placeholder, ""));
    select.disabled = Boolean(placeholder);
    select.title = text;
    if (refresh) refresh.disabled = state === "loading" || state === "missing";
    onReset();
  }

  function cancel() {
    clearTimeout(timer);
    request?.abort();
    if (refresh) refresh.disabled = true;
  }

  function ready(draft) {
    const count = select.options.length;
    const source = draft ? "entered" : "saved";
    display("ready", `${count} Live Translate model${count === 1 ? "" : "s"} listed for the ${source} key.`);
  }

  function reload({ delay = 0, preferred, force = false } = {}) {
    cancel();
    request = new AbortController();
    display("loading", "Checking Gemini for Live Translate models…", "Loading models…");
    const { signal } = request;
    timer = setTimeout(() => void load(signal, preferred, force), delay);
  }

  async function load(signal, preferred, force) {
    try {
      const draft = field?.value;
      const result = draft
        ? await listTranslationModels(draft, signal)
        : await chrome.runtime.sendMessage({ type: "LIST_MODELS", refresh: force });
      if (signal.aborted) return;
      if (result?.missingKey) {
        display("missing", "Enter a Gemini API key above to load models.", "API key required");
        return;
      }
      if (!result?.models) {
        display("error", result?.error || "Could not load models. Refresh and try again.", "Could not load models");
        return;
      }
      const { models } = result;
      if (!models.length) {
        display("error", "Gemini listed no Live Translate models for this key.", "No compatible models");
        return;
      }
      const settings = await getSettings();
      if (signal.aborted) return;
      select.replaceChildren(...models.map(({ id, label }) => new Option(label, id)));
      const choice = [preferred, settings.model].find(value => models.some(m => m.id === value));
      select.value = choice ?? models[0].id;
      // A draft key must never change the active session's model.
      if (!draft && select.value !== settings.model) {
        await chrome.storage.sync.set({ model: select.value });
        if (signal.aborted) return;
      }
      ready(draft);
    } catch {
      if (!signal.aborted) display("error", "Could not load models. Refresh and try again.", "Could not load models");
    }
  }

  field?.addEventListener("input", () => reload({ delay: 500 }));
  refresh?.addEventListener("click", () => reload({ preferred: select.value, force: true }));
  select.addEventListener("change", async () => {
    if (field?.value || !select.value) return;
    try {
      await chrome.storage.sync.set({ model: select.value });
    } catch {
      reload();
    }
  });
  chrome.storage.sync.onChanged.addListener(({ model }) => {
    if (!model || field?.value || select.disabled) return;
    const id = normalizeModel(model.newValue);
    if (Array.from(select.options).some(option => option.value === id)) select.value = id;
  });
  window.addEventListener("pagehide", cancel);
  reload({ force: Boolean(field) });
  return { reload, cancel, useSavedSelection: () => ready(false) };
}
