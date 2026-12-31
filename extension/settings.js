import { isTranslationModel } from "./models.js";
import { TARGET_LANGUAGE_GROUPS } from "./target-languages.js";

const targetLanguages = new Set(Object.values(TARGET_LANGUAGE_GROUPS).flat());

// Only these preferences can be synced and sent to the caption overlay.
export const DEFAULT_SETTINGS = {
  model: "gemini-3.5-live-translate-preview",
  targetLanguageCode: "zh-Hant",
  echoTargetLanguage: false,
  overlayOpacity: 82,
  overlayPosition: "top",
  maxCaptionLines: 40,
  overlayBounds: null,
  historyRetentionMinutes: 30,
  showOriginal: true,
  fontScale: 100,
  overlayLocked: false
};

export function normalizeModel(value) {
  return isTranslationModel(value) ? value : DEFAULT_SETTINGS.model;
}

export function normalizeTargetLanguage(value) {
  return targetLanguages.has(value) ? value : DEFAULT_SETTINGS.targetLanguageCode;
}

export async function getSettings() {
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  settings.model = normalizeModel(settings.model);
  settings.targetLanguageCode = normalizeTargetLanguage(settings.targetLanguageCode);
  return settings;
}
