import { INVALID_KEY_MESSAGE, normalizeApiKey } from "./api-key.js";

const LIST_URL = "https://generativelanguage.googleapis.com/v1beta/models";

// Live audio/chat models also advertise bidiGenerateContent. Only the dedicated
// Live Translate family supports the translationConfig used by this extension.
export function isTranslationModel(id) {
  return typeof id === "string" && id.length <= 128 &&
    /^gemini-(?:[a-z0-9.]+-)*live-translate(?:-[a-z0-9.]+)*$/.test(id);
}

export function modelLabel(id) {
  return id.replace(/^gemini-/, "Gemini ").replace("-live-translate", " Live Translate")
    .replace("-preview", " (Preview)").replaceAll("-", " ");
}

function listError(status) {
  if (status === 400 || status === 401) return "Gemini rejected this key. Check the API key and try again.";
  if (status === 403) return "Access denied. Check your key restrictions and Gemini API permissions.";
  if (status === 429) return "Model request limit reached. Wait a moment and refresh.";
  return "Gemini could not list models. Please refresh and try again.";
}

export async function listTranslationModels(value, signal) {
  const apiKey = normalizeApiKey(value);
  if (!apiKey) return { error: INVALID_KEY_MESSAGE };

  const timeout = AbortSignal.timeout(12000);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const url = new URL(LIST_URL);
  url.searchParams.set("pageSize", "1000");
  const models = new Map();
  const tokens = new Set();
  try {
    while (true) {
      const response = await fetch(url.href, {
        headers: { "x-goog-api-key": apiKey },
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        signal: requestSignal
      });
      if (!response.ok) return { error: listError(response.status) };
      const page = await response.json();
      if (!page || !Array.isArray(page.models ?? [])) return { error: listError() };
      for (const item of page.models ?? []) {
        if (typeof item?.name !== "string" || !item.name.startsWith("models/")) continue;
        const id = item.name.slice("models/".length);
        if (!isTranslationModel(id)) continue;
        const methods = item.supportedGenerationMethods;
        if (methods != null && (!Array.isArray(methods) ||
            !methods.some(method => /^bidiGenerateContent$/i.test(method)))) continue;
        const label = typeof item.displayName === "string" ? item.displayName.trim() : "";
        models.set(id, { id, label: label || modelLabel(id) });
      }
      const token = page.nextPageToken;
      if (!token) return { models: [...models.values()] };
      if (typeof token !== "string" || tokens.has(token)) return { error: listError() };
      tokens.add(token);
      url.searchParams.set("pageToken", token);
    }
  } catch {
    if (signal?.aborted) return { cancelled: true };
    if (timeout.aborted) return { error: "Loading models timed out. Check your network and refresh." };
    return { error: "Could not load models. Check your network and refresh." };
  }
}
