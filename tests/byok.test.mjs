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

test("invalid synced preferences cannot break overlay layout or retention", async () => {
  const values = {
    overlayBounds: { left: "bad", top: 0, width: 500, height: 200 },
    overlayOpacity: 150, fontScale: 103, overlayPosition: "hidden",
    historyRetentionMinutes: "never", maxCaptionLines: -1,
    showOriginal: "false", overlayLocked: "true", echoTargetLanguage: "true"
  };
  await storage.sync.set(values);
  try {
    const settings = await getSettings();
    assert.equal(settings.overlayBounds, null);
    assert.equal(settings.overlayOpacity, 95);
    assert.equal(settings.fontScale, 105);
    assert.equal(settings.overlayPosition, "top");
    assert.equal(settings.historyRetentionMinutes, 30);
    assert.equal(settings.maxCaptionLines, 8);
    assert.equal(settings.showOriginal, true);
    assert.equal(settings.overlayLocked, false);
    assert.equal(settings.echoTargetLanguage, false);
  } finally {
    for (const key of Object.keys(values)) await storage.sync.remove(key);
  }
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

async function mockWorker() {
  const messages = [];
  let optionsOpened = 0;
  let listener;
  let capture;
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
      getContexts: async () => capture ? [{}] : [],
      openOptionsPage: async () => { optionsOpened++; },
      async sendMessage(message) {
        messages.push(message);
        if (message.type === "START_CAPTURE") capture = message;
        if (message.type === "STOP_CAPTURE") capture = null;
        if (message.type === "GET_CAPTURE_STATUS") return { running: !!capture, ...capture };
        return { ok: true };
      }
    },
    commands: { onCommand: { addListener: noop } },
    action: { setBadgeText: noop, setBadgeBackgroundColor: noop },
    tabs: {
      query: async () => [{ id: 42 }],
      sendMessage: async (_, msg) => { messages.push(msg); return { ok: true }; }
    },
    scripting: { executeScript: async ({ files }) => messages.push({ files }) },
    offscreen: { createDocument: noop },
    tabCapture: { getMediaStreamId: async () => "stream" }
  });
  await import("../extension/service-worker.js");
  function send(type, path = "popup.html", extra = {}) {
    return new Promise(resolve => {
      const accepted = listener({ type }, { id: "test", url: getURL(path), ...extra }, resolve);
      if (!accepted) resolve(null);
    });
  }
  return { messages, onChanged, onInstalled, send, get optionsOpened() { return optionsOpened; } };
}

const worker = await mockWorker();

test("installation migrates only the legacy Chinese language code", async () => {
  await storage.sync.set({ targetLanguageCode: "zh-TW" });
  assert.equal((await getSettings()).targetLanguageCode, "zh-Hant");
  await worker.onInstalled();
  assert.equal(storage.sync.data.targetLanguageCode, "zh-Hant");
  await storage.sync.set({ targetLanguageCode: "zh-Hans" });
  await worker.onInstalled();
  assert.equal(storage.sync.data.targetLanguageCode, "zh-Hans");
  await storage.sync.remove("targetLanguageCode");
});

test("worker requires a key before capture and discloses it only to its own offscreen document", async () => {
  const { messages, send } = worker;
  await send("TOGGLE_TRANSLATION");
  assert.equal(worker.optionsOpened, 1);
  assert.deepEqual(messages, []);

  const secret = "example-private-key";
  await saveCredential(secret, true);
  await storage.sync.set({ model: "gemini-4-live-translate", targetLanguageCode: "zh-Hans" });
  const status = await send("TOGGLE_TRANSLATION");
  assert.deepEqual(messages[0].files, ["captions.js", "content-script.js"]);
  assert.equal(status.active, true);
  assert.equal(status.model, "gemini-4-live-translate");
  assert.equal(status.targetLanguageCode, "zh-Hans");
  assert(!JSON.stringify([messages, status, await send("GET_STATUS")]).includes(secret));
  assert.equal((await send("GET_GEMINI_KEY")).ok, false);
  assert.equal(await send("GET_GEMINI_KEY", "offscreen.html", { tab: { id: 42 } }), null);
  assert.equal(await send("GET_GEMINI_KEY", "offscreen.html", { id: "other" }), null);
  assert.equal((await send("GET_GEMINI_KEY", "offscreen.html")).apiKey, secret);
  await send("TOGGLE_TRANSLATION");
  await storage.sync.remove("model");
  await storage.sync.remove("targetLanguageCode");
  await removeCredential();
});

test("the worker applies synced preferences even after the popup closes", async () => {
  const { messages, send, onChanged } = worker;
  await saveCredential("example");
  await send("TOGGLE_TRANSLATION");
  messages.length = 0;
  const model = "gemini-4-live-translate";
  await storage.sync.set({ model, fontScale: 125, targetLanguageCode: "en" });
  onChanged({ model: { newValue: model }, fontScale: { newValue: 125 } }, "sync");
  const status = await send("GET_STATUS");
  assert.equal(messages.find(m => m.type === "SET_MODEL").model, model);
  assert.equal(messages.find(m => m.type === "TRANSLATOR_SETTINGS_UPDATED").settings.fontScale, 125);
  assert.equal(status.targetLanguageCode, "zh-Hant", "language changes take effect on next start");
  await send("TOGGLE_TRANSLATION");
  for (const key of ["model", "fontScale", "targetLanguageCode"]) await storage.sync.remove(key);
  await removeCredential();
});

test("navigation between script injection and startup prevents audio capture", async t => {
  const { messages, send } = worker;
  messages.length = 0;
  await saveCredential("example");
  t.mock.method(chrome.tabs, "sendMessage", async () => { throw new Error("Tab closed"); });
  const result = await send("TOGGLE_TRANSLATION");
  assert.equal(result.active, false);
  assert.match(result.error, /captions/);
  assert(!messages.some(m => m.type === "START_CAPTURE"));
  await removeCredential();
});

test("a failed key read does not poison the cached model list", async t => {
  const { send } = worker;
  await saveCredential("example");
  const read = t.mock.method(storage.session, "get");
  read.mock.mockImplementationOnce(async () => { throw new Error("Storage unavailable"); });
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({
    models: [{ name: "models/gemini-4-live-translate" }]
  }));
  assert.equal((await send("LIST_MODELS")).ok, false);
  const result = await send("LIST_MODELS");
  assert.equal(result.models[0].id, "gemini-4-live-translate");
  assert.deepEqual(await send("LIST_MODELS"), result);
  assert.equal(fetch.mock.callCount(), 1);
  await removeCredential();
  worker.onChanged({ geminiApiKey: {} }, "session");
  assert.equal((await send("LIST_MODELS")).missingKey, true);
});
