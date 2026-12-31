import { normalizeApiKey } from "./api-key.js";

export const API_KEY = "geminiApiKey";

// Restrict persistent storage before any reads or writes, including on worker restart.
// Session storage is already restricted to trusted extension contexts by default.
const localReady = chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

export async function readCredential() {
  await localReady;
  for (const area of ["session", "local"]) {
    const record = await chrome.storage[area].get(API_KEY);
    const key = normalizeApiKey(record[API_KEY]);
    if (key) return { key, area };
  }
  return null;
}

export async function saveCredential(value, remember) {
  const key = normalizeApiKey(value);
  if (!key) throw new Error("Invalid API key");
  await localReady;
  const destination = remember ? "local" : "session";
  const other = remember ? "session" : "local";
  await chrome.storage[destination].set({ [API_KEY]: key });
  await chrome.storage[other].remove(API_KEY);
}

export async function removeCredential() {
  await localReady;
  await chrome.storage.local.remove(API_KEY);
  await chrome.storage.session.remove(API_KEY);
}
