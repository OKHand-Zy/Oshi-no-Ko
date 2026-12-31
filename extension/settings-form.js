import { DEFAULT_SETTINGS, getSettings, normalizeTargetLanguage } from "./settings.js";
import { populateTargetLanguages } from "./target-languages.js";

export async function bindSettings() {
  const status = document.querySelector("#status");
  const model = document.querySelector("#model");
  const language = document.querySelector("#targetLanguageCode");
  populateTargetLanguages(language);
  chrome.storage.sync.onChanged.addListener((changes) => {
    if (changes.targetLanguageCode) {
      language.value = normalizeTargetLanguage(changes.targetLanguageCode.newValue);
    }
  });
  const fields = Object.keys(DEFAULT_SETTINGS)
    .filter(name => name !== "model")
    .map((name) => document.getElementById(name))
    .filter(Boolean);

  function showPercentages() {
    document.querySelector("#opacityValue").textContent = `${document.querySelector("#overlayOpacity").value}%`;
    document.querySelector("#fontScaleValue").textContent = `${document.querySelector("#fontScale").value}%`;
  }

  function render(settings) {
    for (const field of fields) {
      if (field.type === "checkbox") {
        field.checked = settings[field.id];
      } else {
        field.value = settings[field.id];
      }
    }
    showPercentages();
  }

  async function save(changes, confirmation) {
    try {
      await chrome.storage.sync.set(changes);
      await chrome.runtime.sendMessage({ type: "SETTINGS_UPDATED" });
      status.textContent = confirmation;
    } catch {
      render(await getSettings());
      status.textContent = "Could not update settings. Please try again.";
    }
  }

  render(await getSettings());
  for (const field of fields) {
    if (field.type === "range") field.addEventListener("input", showPercentages);
    field.addEventListener("change", () => {
      if (!field.reportValidity()) return;
      const value = field.type === "checkbox" ? field.checked
        : typeof DEFAULT_SETTINGS[field.id] === "number" ? field.valueAsNumber
        : field.value;
      const changes = { [field.id]: value };
      if (field.id === "overlayPosition") changes.overlayBounds = null;
      const confirmation = field.id === "targetLanguageCode" ? "Language saved for the next session." : "Saved";
      void save(changes, confirmation);
    });
  }

  document.querySelector("#resetWindow").addEventListener("click", () => {
    void save({ overlayBounds: null }, "Window reset");
  });
  document.querySelector("#resetDefaults")?.addEventListener("click", () => {
    const { model: defaultModel, ...defaults } = DEFAULT_SETTINGS;
    if (!model.disabled && !document.querySelector("#apiKey").value) {
      model.value = defaultModel;
      if (!model.value) model.selectedIndex = 0;
      defaults.model = model.value;
    }
    render(defaults);
    void save(defaults, "Defaults restored");
  });
}
