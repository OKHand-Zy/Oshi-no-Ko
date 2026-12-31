import assert from "node:assert/strict";
import test from "node:test";
import { createGeminiLive, testGeminiConnection } from "../extension/gemini-live.js";
import { TARGET_LANGUAGE_GROUPS, targetLanguageLabel } from "../extension/target-languages.js";

const testKey = "test+key&extra=1#fake";
const audio = new Uint8Array([1, 2, 3]).buffer;

function mockSockets(t) {
  const sockets = [];
  const original = globalThis.WebSocket;
  globalThis.WebSocket = class {
    static OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    sent = [];

    constructor(url) {
      this.url = new URL(url);
      sockets.push(this);
    }

    send(json) { this.sent.push(JSON.parse(json)); }
    close() { this.readyState = 3; }
    receive(message) { this.onmessage({ data: JSON.stringify(message) }); }
  };
  t.after(() => { globalThis.WebSocket = original; });
  return sockets;
}

function setup(t) {
  const sockets = mockSockets(t);
  const events = [];
  const live = createGeminiLive({
    apiKey: testKey,
    targetLanguageCode: "zh-Hant",
    echoTargetLanguage: false,
    onStatus: (...args) => events.push(args),
    onTranscript: (type, transcript) => events.push([type, transcript.text]),
    onError: (detail) => events.push(["error", detail])
  });
  t.after(() => live.close());
  live.connect();
  return { live, events, sockets, ws: sockets[0] };
}

const probe = {
  apiKey: testKey,
  model: "gemini-4-live-translate",
  targetLanguageCode: "ja",
  echoTargetLanguage: false
};

test("target language choices are unique and reach Gemini setup unchanged", async (t) => {
  const codes = Object.values(TARGET_LANGUAGE_GROUPS).flat();
  assert.equal(new Set(codes).size, codes.length);
  assert.deepEqual(Intl.getCanonicalLocales(codes), codes);
  assert.deepEqual(codes.filter(code => code.startsWith("zh")), ["zh-Hant", "zh-Hans"]);
  assert.equal(targetLanguageLabel("zh-Hant"), "Traditional Chinese(zh-Hant)");
  assert.equal(targetLanguageLabel("zh-Hans"), "Simplified Chinese(zh-Hans)");
  for (const code of ["en", "ja", "ko", "es", "fr", "de", "pt-BR", "pt-PT", "vi", "th", "fil"]) {
    assert(codes.includes(code), code);
  }
  const sockets = mockSockets(t);
  for (const targetLanguageCode of codes) {
    assert(targetLanguageLabel(targetLanguageCode).endsWith(`(${targetLanguageCode})`));
    const result = testGeminiConnection({ ...probe, targetLanguageCode });
    const ws = sockets.at(-1);
    ws.onopen();
    const config = ws.sent[0].setup.generationConfig.translationConfig;
    assert.equal(config.targetLanguageCode, targetLanguageCode);
    ws.receive({ setupComplete: {} });
    assert.equal((await result).ok, true);
  }
});

test("connection test waits for setupComplete, sends only setup and closes immediately", async (t) => {
  const sockets = mockSockets(t);
  const result = testGeminiConnection(probe);
  const [ws] = sockets;
  assert.equal(ws.url.searchParams.get("key"), testKey);
  ws.onopen();
  assert.equal(ws.sent[0].setup.model, "models/gemini-4-live-translate");
  assert.deepEqual(ws.sent[0].setup.generationConfig.translationConfig, {
    targetLanguageCode: "ja", echoTargetLanguage: false
  });
  ws.receive({ serverContent: {} });
  assert.equal(ws.readyState, 1);
  ws.onmessage({ data: new TextEncoder().encode('{"setupComplete":{}}').buffer });
  assert.deepEqual(await result, { ok: true });
  assert.equal(ws.readyState, 3);
  assert.equal(ws.sent.length, 1);
  assert.deepEqual(Object.keys(ws.sent[0]), ["setup"]);
});

test("connection test rejects missing keys and unknown models without a socket", async (t) => {
  const sockets = mockSockets(t);
  for (const invalid of [{ apiKey: "" }, { apiKey: "a b" }, { model: "unsupported" }]) {
    assert.equal((await testGeminiConnection({ ...probe, ...invalid })).ok, false);
  }
  assert.equal(sockets.length, 0);
});

test("a newly listed Live Translate ID reaches both test and translation setup unchanged", async (t) => {
  const { live, sockets } = setup(t);
  const model = "gemini-9-live-translate-preview-01";
  const result = testGeminiConnection({ ...probe, model });
  const check = sockets.at(-1);
  check.onopen();
  check.receive({ setupComplete: {} });
  assert.equal((await result).ok, true);
  live.connect(model);
  const streaming = sockets.at(-1);
  streaming.onopen();
  assert.equal(check.sent[0].setup.model, "models/" + model);
  assert.equal(streaming.sent[0].setup.model, "models/" + model);
});

test("connection test reports failures without disclosing the key or retrying", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sockets = mockSockets(t);
  for (const [code, expected] of [[401, /API key/], [403, /denied/], [404, /model/], [429, /quota/], [503, /temporarily/]]) {
    const result = testGeminiConnection(probe);
    const ws = sockets.at(-1);
    ws.onopen();
    ws.receive({ error: { code, message: testKey } });
    const response = await result;
    assert.equal(response.ok, false);
    assert.match(response.error, expected);
    assert(!response.error.includes(testKey));
    assert.equal(ws.readyState, 3);
  }
  const result = testGeminiConnection(probe);
  sockets.at(-1).onclose({ code: 1008, reason: "API key not valid " + testKey });
  assert.deepEqual(await result, { ok: false, error: "Gemini rejected the API key. Check the key in Google AI Studio." });
  t.mock.timers.tick(30000);
  assert.equal(sockets.length, 6);
});

test("connection tests release sockets on both timeouts and cancellation", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sockets = mockSockets(t);
  const opening = testGeminiConnection(probe);
  t.mock.timers.tick(10000);
  assert.match((await opening).error, /in time/);
  const waiting = testGeminiConnection(probe);
  sockets[1].onopen();
  t.mock.timers.tick(12000);
  assert.match((await waiting).error, /in time/);
  const controller = new AbortController();
  const cancelled = testGeminiConnection({ ...probe, signal: controller.signal });
  controller.abort();
  assert.equal((await cancelled).cancelled, true);
  t.mock.timers.tick(30000);
  assert.equal(sockets.length, 3);
  assert(sockets.every(ws => ws.readyState === 3 && ws.onmessage === null));
});

test("uses only the Gemini key parameter and waits for setup before streaming", (t) => {
  const { ws, live, events } = setup(t);
  assert.equal(ws.url.origin, "wss://generativelanguage.googleapis.com");
  assert.match(ws.url.pathname, /\.BidiGenerateContent$/);
  assert.deepEqual([...ws.url.searchParams], [["key", testKey]]);
  assert.equal(ws.url.hash, "");
  ws.onopen();
  const { setup: config } = ws.sent[0];
  assert.equal(config.model, "models/gemini-3.5-live-translate-preview");
  assert.deepEqual(config.generationConfig.translationConfig, {
    targetLanguageCode: "zh-Hant", echoTargetLanguage: false
  });
  assert.equal(live.sendAudio(audio), false);
  ws.onmessage({ data: new TextEncoder().encode('{"setupComplete":{}}').buffer });
  assert.equal(live.sendAudio(audio), true);
  assert.deepEqual(ws.sent[1].realtimeInput.audio, { mimeType: "audio/pcm;rate=16000", data: "AQID" });
  ws.receive({ serverContent: { inputTranscription: { text: "Hello" }, outputTranscription: { text: "你好" } } });
  assert.deepEqual(events.slice(-2), [
    ["OFFSCREEN_INPUT_TRANSCRIPT", "Hello"], ["OFFSCREEN_OUTPUT_TRANSCRIPT", "你好"]
  ]);
  assert(!JSON.stringify([events, ws.sent]).includes(testKey));
});

test("switching models closes the previous socket and retries with the selected model", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { live, sockets, ws } = setup(t);
  ws.onopen();
  ws.receive({ setupComplete: {} });
  live.connect("gemini-4-live-translate");
  assert.equal(ws.readyState, 3);
  assert.equal(live.sendAudio(audio), false);
  sockets[1].onopen();
  const expected = { ...ws.sent[0].setup, model: "models/gemini-4-live-translate" };
  assert.deepEqual(sockets[1].sent[0].setup, expected);
  sockets[1].onclose({ code: 1006 });
  t.mock.timers.tick(500);
  sockets[2].onopen();
  assert.deepEqual(sockets[2].sent[0].setup, expected);
});

test("rejected credentials and quota errors stop without echoing server details", (t) => {
  const { live, ws, sockets, events } = setup(t);
  ws.onclose({ code: 1008, reason: "Invalid key " + testKey });
  assert.equal(ws.readyState, 3);
  assert.equal(events.at(-1)[0], "error");
  live.connect();
  sockets[1].receive({ error: { code: 429, message: testKey } });
  assert.match(events.at(-1)[1], /quota/);
  assert(!JSON.stringify(events).includes(testKey));
  assert(!events.some(([type]) => type === "reconnecting"));
});

test("transient failures retry with a limit and manual close cancels pending retries", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { live, events, sockets, ws } = setup(t);
  ws.onclose({ code: 1006 });
  live.close();
  t.mock.timers.tick(30000);
  assert.equal(sockets.length, 1);

  live.connect();
  for (let i = 0; i < 6; i++) {
    sockets.at(-1).onclose?.({ code: 1006 });
    t.mock.timers.tick(5000);
  }
  assert.equal(events.at(-1)[0], "error");
  assert.equal(sockets.length, 6);
});

test("the backpressure warning clears on recovery and resets between bursts", t => {
  const { ws, live, events } = setup(t);
  ws.onopen();
  ws.receive({ setupComplete: {} });
  for (let i = 0; i < 2; i++) {
    ws.bufferedAmount = 600 * 1024;
    assert.equal(live.sendAudio(audio), false);
    assert.equal(events.at(-1)[0], "backpressure");
    ws.bufferedAmount = 0;
    assert.equal(live.sendAudio(audio), true);
    assert.equal(events.at(-1)[0], "connected");
  }
});

test("failed audio sends use normal retries without exposing connection details", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { ws, live, sockets, events } = setup(t);
  ws.onopen();
  ws.receive({ setupComplete: {} });
  ws.send = () => { throw new Error(testKey); };
  assert.equal(live.sendAudio(audio), false);
  assert.equal(events.at(-1)[0], "reconnecting");
  assert(!JSON.stringify(events).includes(testKey));
  t.mock.timers.tick(500);
  assert.equal(sockets.length, 2);
});
