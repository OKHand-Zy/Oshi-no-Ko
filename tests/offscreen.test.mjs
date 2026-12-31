import assert from "node:assert/strict";
import test from "node:test";

let listener;
const messages = [];
const tracks = [];
const contexts = [];
const sockets = [];
let node;

globalThis.chrome = {
  runtime: {
    id: "test",
    onMessage: { addListener(fn) { listener = fn; } },
    async sendMessage(message) {
      messages.push(message);
      return message.type === "GET_GEMINI_KEY" ? { apiKey: "example" } : { ok: true };
    }
  }
};
navigator.mediaDevices = {
  async getUserMedia() {
    const track = { readyState: "live", stop() { this.readyState = "ended"; } };
    tracks.push(track);
    return { getTracks: () => [track] };
  }
};
globalThis.AudioContext = class {
  constructor() { contexts.push(this); }
  audioWorklet = { addModule: async () => {} };
  createMediaStreamSource() { return { connect() {} }; }
  async close() { this.closed = true; }
};
globalThis.AudioWorkletNode = class {
  port = {};
  constructor() { node = this; }
  connect() {}
};
globalThis.WebSocket = class {
  constructor() { sockets.push(this); }
  send(json) { this.setup = JSON.parse(json).setup; }
  close() { this.closed = true; }
};
await import("../extension/offscreen.js");

function send(type, params) {
  return new Promise(resolve => listener({ target: "offscreen", type, ...params }, { id: "test" }, resolve));
}

const session = { tabId: 42, streamId: "id", model: "gemini-4-live-translate", targetLanguageCode: "ja" };
test.afterEach(async () => {
  await send("STOP_CAPTURE");
  messages.length = tracks.length = contexts.length = sockets.length = 0;
});

test("pausing keeps the tab audible and applies a changed model only on resume", async () => {
  assert.equal((await send("START_CAPTURE", session)).ok, true);
  await send("SET_PAUSED", { paused: true });
  const model = "gemini-3.5-live-translate-preview";
  await send("SET_MODEL", { model });
  assert.equal(sockets[0].closed, true);
  assert.equal(sockets.length, 1);
  assert.equal(tracks[0].readyState, "live");
  await send("SET_PAUSED", { paused: false });
  sockets[1].onopen();
  assert.equal(sockets[1].setup.model, "models/" + model);
  await send("STOP_CAPTURE");
  assert.equal(tracks[0].readyState, "ended");
  assert.equal(contexts[0].closed, true);
  assert.equal(node.port.onmessage, null);
  assert.equal(messages.at(-1).type, "OFFSCREEN_STOPPED");
});

test("an ended track during worklet loading must not open a connection", async t => {
  const get = navigator.mediaDevices.getUserMedia;
  t.mock.method(navigator.mediaDevices, "getUserMedia", async () => {
    const stream = await get();
    stream.getTracks()[0].stop();
    return stream;
  });
  assert.equal((await send("START_CAPTURE", session)).ok, false);
  assert.equal(sockets.length, 0);
  assert.equal(contexts[0].closed, true);
  assert.equal((await send("GET_CAPTURE_STATUS")).running, false);
});

test("late callbacks cannot stop a new session and processor errors release all resources", async () => {
  await send("START_CAPTURE", session);
  const ended = tracks[0].onended;
  await send("START_CAPTURE", { ...session, tabId: 43 });
  ended();
  assert.equal((await send("GET_CAPTURE_STATUS")).tabId, 43);
  node.onprocessorerror();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((await send("GET_CAPTURE_STATUS")).running, false);
  assert.equal(tracks[1].readyState, "ended");
  assert.equal(contexts[1].closed, true);
  assert.equal(sockets[1].closed, true);
  assert.equal(messages.at(-1).tabId, 43);
  assert.match(messages.at(-1).error, /audio/i);
});
