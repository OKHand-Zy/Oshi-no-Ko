import { DEFAULT_SETTINGS, SETTING_LIMITS, getSettings, normalizeSetting } from "./settings.js";
import { showStatus } from "./status.js";
import { populateTargetLanguages } from "./target-languages.js";

export async function bindSettings() {
  const status = document.querySelector("#status");
  const model = document.querySelector("#model");
  const language = document.querySelector("#targetLanguageCode");
  populateTargetLanguages(language);
  const fields = Object.keys(DEFAULT_SETTINGS)
    .filter(name => name !== "model")
    .map((name) => document.getElementById(name))
    .filter(Boolean);
  for (const field of fields) {
    if (SETTING_LIMITS[field.id]) Object.assign(field, SETTING_LIMITS[field.id]);
  }

  const opacity = document.querySelector("#overlayOpacity");
  const fontScale = document.querySelector("#fontScale");
  const position = document.querySelector("#overlayPosition");
  const original = document.querySelector("#showOriginal");
  const preview = document.querySelector(".preview");
  const previewSource = preview?.querySelector(".source");
  const ranges = [
    [opacity, document.querySelector("#opacityValue")],
    [fontScale, document.querySelector("#fontScaleValue")]
  ];

  function updateAppearance() {
    for (const [input, label] of ranges) {
      const { min, max } = SETTING_LIMITS[input.id];
      input.style.setProperty("--progress", `${(input.valueAsNumber - min) / (max - min) * 100}%`);
      label.textContent = `${input.value}%`;
    }
    if (preview) {
      preview.style.setProperty("--opacity", opacity.valueAsNumber / 100);
      preview.style.setProperty("--scale", fontScale.valueAsNumber / 100);
      preview.dataset.position = position.value;
      previewSource.hidden = !original.checked;
    }
  }

  function render(settings) {
    for (const field of fields) {
      if (!Object.hasOwn(settings, field.id)) continue;
      if (field.type === "checkbox") field.checked = settings[field.id];
      else field.value = settings[field.id];
    }
    updateAppearance();
  }

  chrome.storage.sync.onChanged.addListener((changes) => {
    const updates = {};
    for (const { id } of fields) {
      if (changes[id]) updates[id] = normalizeSetting(id, changes[id].newValue);
    }
    render(updates);
  });

  async function save(changes, confirmation) {
    try {
      await chrome.storage.sync.set(changes);
      showStatus(status, "success", confirmation);
    } catch {
      render(await getSettings());
      showStatus(status, "error", "Could not update settings. Please try again.");
    }
  }

  render(await getSettings());
  for (const field of fields) {
    if (field.type === "range") field.addEventListener("input", updateAppearance);
    field.addEventListener("change", () => {
      if (!field.reportValidity()) return;
      updateAppearance();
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
