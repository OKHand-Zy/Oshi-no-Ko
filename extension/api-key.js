// Pure validation also used by the offscreen document, which has no storage API.
export const INVALID_KEY_MESSAGE = "Enter a Gemini API key without spaces.";

export function normalizeApiKey(value) {
  const key = typeof value === "string" ? value.trim() : "";
  return /\s/.test(key) ? "" : key;
}
