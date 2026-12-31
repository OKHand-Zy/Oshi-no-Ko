import { isTranslationModel } from "./models.js";
import { TARGET_LANGUAGE_GROUPS } from "./target-languages.js";

const targetLanguages = new Set(Object.values(TARGET_LANGUAGE_GROUPS).flat());

export const OVERLAY_DEFAULTS = {
  overlayOpacity: 82,
  overlayPosition: "top",
  maxCaptionLines: 40,
  overlayBounds: null,
  historyRetentionMinutes: 30,
  showOriginal: true,
  fontScale: 100,
  overlayLocked: false
};

export const DEFAULT_SETTINGS = {
  ...OVERLAY_DEFAULTS,
  model: "gemini-3.5-live-translate-preview",
  targetLanguageCode: "zh-Hant",
  echoTargetLanguage: false
};

// Use the same ranges for synced values and both settings forms.
export const SETTING_LIMITS = {
  overlayOpacity: { min: 35, max: 95, step: 1 },
  fontScale: { min: 75, max: 150, step: 5 },
  maxCaptionLines: { min: 8, max: 80, step: 1 },
  historyRetentionMinutes: { min: 1, max: 240, step: 1 }
};

export function normalizeModel(value) {
  return isTranslationModel(value) ? value : DEFAULT_SETTINGS.model;
}

export function normalizeTargetLanguage(value) {
  return targetLanguages.has(value) ? value : DEFAULT_SETTINGS.targetLanguageCode;
}

export function normalizeSetting(name, value) {
  const fallback = DEFAULT_SETTINGS[name];
  if (name === "model") return normalizeModel(value);
  if (name === "targetLanguageCode") return normalizeTargetLanguage(value);
  if (name === "overlayPosition") return ["top", "center", "bottom"].includes(value) ? value : fallback;
  if (name === "overlayBounds") {
    const { left, top, width, height } = value ?? {};
    return [left, top, width, height].every(Number.isFinite) && width > 0 && height > 0
      ? { left, top, width, height } : null;
  }
  if (typeof fallback === "boolean") return typeof value === "boolean" ? value : fallback;
  if (!SETTING_LIMITS[name] || !Number.isFinite(value)) return fallback;
  const { min, max, step } = SETTING_LIMITS[name];
  const rounded = min + Math.round((value - min) / step) * step;
  return Math.max(min, Math.min(max, rounded));
}

export async function getSettings() {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  for (const name of Object.keys(DEFAULT_SETTINGS)) {
    settings[name] = normalizeSetting(name, settings[name]);
  }
  return settings;
}
