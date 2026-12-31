import assert from "node:assert/strict";
import test from "node:test";

function area() {
  const data = {};
  return {
    data,
    async get(query) {
      if (typeof query === "string") return { [query]: data[query] };
      return Object.fromEntries(Object.keys(query).map(k => [k, data[k] ?? query[k]]));
    },
    async set(changes) { Object.assign(data, changes); },
    async remove(name) { delete data[name]; },
    async setAccessLevel({ accessLevel }) { this.access = accessLevel; }
  };
}

const storage = { local: area(), session: area(), sync: area() };
globalThis.chrome = { storage };
const { saveCredential, readCredential, removeCredential } = await import("../extension/credentials.js");
const { getSettings } = await import("../extension/settings.js");

test("missing or incompatible model preferences use the existing Live Translate default", async () => {
  assert.equal((await getSettings()).model, "gemini-3.5-live-translate-preview");
  for (const model of ["gemini-4-live", "constructor", ["gemini-4-live-translate"]]) {
    await storage.sync.set({ model });
    assert.equal((await getSettings()).model, "gemini-3.5-live-translate-preview");
  }
  await storage.sync.remove("model");
});

test("switching storage removes the old copy and never syncs a key", async () => {
  assert.equal(storage.local.access, "TRUSTED_CONTEXTS");
  await assert.rejects(saveCredential("   ", true));
  await assert.rejects(saveCredential("key with spaces", true));
  await saveCredential(" example ");
  assert.deepEqual(await readCredential(), { key: "example", area: "session" });
  assert.deepEqual(storage.local.data, {});
  await saveCredential("persistent", true);
  assert.deepEqual(await readCredential(), { key: "persistent", area: "local" });
  assert.deepEqual(storage.session.data, {});
  await saveCredential("temporary", false);
  assert.deepEqual(storage.local.data, {});
  await removeCredential();
  assert.equal(await readCredential(), null);
  assert.deepEqual(storage.sync.data, {});
});

test("worker requires a key before capture and discloses it only to its own offscreen document", async () => {
  const messages = [];
  let optionsOpened = 0;
  let listener;
  const getURL = path => "chrome-extension://test/" + path;
  const noop = () => {};
  let onChanged;
  let onInstalled;
  storage.onChanged = { addListener(fn) { onChanged = fn; } };
  Object.assign(chrome, {
    runtime: {
      id: "test", getURL,
      onInstalled: { addListener(fn) { onInstalled = fn; } },
      onMessage: { addListener(fn) { listener = fn; } },
      getContexts: async () => [],
      openOptionsPage: async () => { optionsOpened++; },
      sendMessage: async message => { messages.push(message); return { ok: true }; }
    },
    commands: { onCommand: { addListener: noop } },
    action: { setBadgeText: noop, setBadgeBackgroundColor: noop },
    tabs: {
      query: async () => [{ id: 42 }],
      sendMessage: async (_, msg) => { messages.push(msg); }
    },
    scripting: { executeScript: async () => messages.push("injected") },
    offscreen: { createDocument: noop },
    tabCapture: { getMediaStreamId: async () => "stream" }
  });
  await import("../extension/service-worker.js");
  await storage.sync.set({ targetLanguageCode: "zh-TW" });
  assert.equal((await getSettings()).targetLanguageCode, "zh-Hant");
  await onInstalled();
  assert.equal(storage.sync.data.targetLanguageCode, "zh-Hant");
  await storage.sync.set({ targetLanguageCode: "zh-Hans" });
  await onInstalled();
  assert.equal(storage.sync.data.targetLanguageCode, "zh-Hans");
  function send(type, path = "popup.html", extra = {}) {
    return new Promise(resolve => {
      const accepted = listener({ type }, { id: "test", url: getURL(path), ...extra }, resolve);
      if (!accepted) resolve(null);
    });
  }
  await send("TOGGLE_TRANSLATION");
  assert.equal(optionsOpened, 1);
  assert.deepEqual(messages, []);

  const secret = "example-private-key";
  await saveCredential(secret, true);
  await storage.sync.set({ model: "gemini-4-live-translate" });
  const status = await send("TOGGLE_TRANSLATION");
  assert.equal(messages.find(m => m.type === "START_CAPTURE").model, "gemini-4-live-translate");
  assert.equal(messages.find(m => m.type === "START_CAPTURE").targetLanguageCode, "zh-Hans");
  chrome.runtime.getContexts = async () => [{}];
  onChanged({ model: { newValue: "gemini-3.5-live-translate-preview" } }, "sync");
  await send("GET_STATUS");
  assert.equal(messages.find(m => m.type === "SET_MODEL").model, "gemini-3.5-live-translate-preview");
  assert(!JSON.stringify([messages, status, await send("GET_STATUS")]).includes(secret));
  assert.equal((await send("GET_GEMINI_KEY")).ok, false);
  assert.equal(await send("GET_GEMINI_KEY", "offscreen.html", { tab: { id: 42 } }), null);
  assert.equal(await send("GET_GEMINI_KEY", "offscreen.html", { id: "other" }), null);
  assert.equal((await send("GET_GEMINI_KEY", "offscreen.html")).apiKey, secret);
  await storage.sync.remove("model");
  await storage.sync.remove("targetLanguageCode");
  await removeCredential();
});
