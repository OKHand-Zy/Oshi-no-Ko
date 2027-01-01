import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { DEFAULT_SETTINGS } from "../extension/settings.js";

class Element {
  children = [];
  dataset = {};
  style = { setProperty() {} };
  listeners = {};
  scrollTop = 0;
  scrollHeight = 0;
  clientHeight = 0;
  addEventListener(type, fn) { this.listeners[type] = fn; }
  removeEventListener(type) { delete this.listeners[type]; }
  setPointerCapture() {}
  getBoundingClientRect() {
    return Object.fromEntries(["left", "top", "width", "height"].map(key => [key, parseInt(this.style[key], 10)]));
  }
  appendChild(child) { this.children.push(child); child.parentElement = this; }
  replaceChildren() { this.children = []; }
  remove() {
    const siblings = this.parentElement.children;
    siblings.splice(siblings.indexOf(this), 1);
  }
  set textContent(value) { this.text = value; this.replaceChildren(); }
  get textContent() { return this.text; }
}

function mount(t, settings = {}) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 10000 });
  const elements = {};
  const query = selector => elements[selector] ??= new Element();
  const root = new Element();
  const window = Object.assign(new Element(), { innerWidth: 1200, innerHeight: 800 });
  const document = {
    documentElement: root,
    createElement: () => Object.assign(new Element(), { attachShadow: () => ({ querySelector: query }) })
  };
  query(".captions").appendChild(query("[data-lines]"));
  const writes = [];
  let receive;
  const chrome = {
    storage: { sync: { set: async values => writes.push(values) } },
    runtime: { onMessage: { addListener(fn) { receive = fn; }, removeListener() { receive = null; } } }
  };
  const context = { chrome, document, window, Date, setTimeout, clearTimeout };
  for (const file of ["captions.js", "content-script.js"]) {
    const source = readFileSync(new URL("../extension/" + file, import.meta.url), "utf8");
    runInNewContext(source, context, { filename: file });
  }
  const send = (type, data) => receive({ type: "TRANSLATOR_" + type, ...data }, {}, response => {
    assert.equal(response.ok, true);
  });
  const start = () => send("SESSION_STARTED", { settings: { ...DEFAULT_SETTINGS, ...settings } });
  start();
  return {
    send, start, window, writes, root, query,
    panel: query(".panel"), lines: query("[data-lines]"),
    input: text => send("INPUT_TRANSCRIPT", { text }),
    output: text => send("OUTPUT_TRANSCRIPT", { text })
  };
}

test("initial transcript, translation and cumulative updates share one row", t => {
  const { lines, input, output, send } = mount(t);
  input("Good");
  input("Good morning!");
  output("早安！");
  assert.equal(lines.children.length, 1);
  assert.deepEqual(lines.children[0].children.map(el => el.textContent), ["Good morning!", "早安！"]);
  const first = lines.children[0];
  input("Next");
  output("下一句");
  assert.equal(lines.children.length, 2);
  assert.equal(lines.children[0], first, "earlier rows are not rebuilt for each partial transcript");
  send("CLEAR_CAPTIONS");
  assert.equal(lines.children.length, 0);
  output("先收到譯文");
  input("Translation first");
  assert.equal(lines.children.length, 1);
});

test("caption history expires during silence and obeys the configured block count", t => {
  const { lines, input } = mount(t, { maxCaptionLines: 8, historyRetentionMinutes: 1 });
  for (let i = 1; i <= 10; i++) input(i + "!");
  assert.equal(lines.children.length, 8);
  assert.equal(lines.children[0].children[0].textContent, "3!");
  t.mock.timers.tick(2000);
  input("More");
  t.mock.timers.tick(58000);
  assert.equal(lines.children.length, 1);
  t.mock.timers.tick(2000);
  assert.equal(lines.children.length, 0);
});

test("a delayed translation pairs with its source without resetting the source pause", t => {
  const { input, output, lines } = mount(t);
  input("First sentence");
  t.mock.timers.tick(2000);
  output("第一句");
  input("Second sentence");
  assert.equal(lines.children.length, 2);
  assert.deepEqual(lines.children[0].children.map(el => el.textContent), ["First sentence", "第一句"]);
  assert.equal(lines.children[1].children[0].textContent, "Second sentence");
});

test("restoring originals keeps the latest caption visible without pulling readers out of history", t => {
  const { send, query, panel } = mount(t, { showOriginal: false });
  const viewport = query(".captions");
  viewport.clientHeight = 200;
  let top = 300;
  Object.defineProperties(viewport, {
    scrollHeight: { get: () => panel.dataset.showOriginal === "true" ? 900 : 500 },
    scrollTop: {
      get: () => top,
      set(value) { top = Math.min(value, viewport.scrollHeight - viewport.clientHeight); }
    }
  });
  send("SETTINGS_UPDATED", { settings: DEFAULT_SETTINGS });
  assert.equal(top, 700);
  viewport.scrollTop = 150;
  send("SETTINGS_UPDATED", { settings: { ...DEFAULT_SETTINGS, showOriginal: false } });
  assert.equal(top, 150);
});

test("overlay status styling follows warnings, recovery, pause, errors and a fresh session", t => {
  const { send, query, start } = mount(t);
  const status = query("[data-status]");
  const session = query("[data-session-state]");
  for (const state of ["warning", "reconnecting", "connected", "paused"]) {
    send("STATUS", { status: state, detail: "Example" });
    assert.equal(status.dataset.state, state);
    assert.equal(session.dataset.state, state === "paused" ? "paused" : "active");
  }
  send("SESSION_STOPPED", { error: "Failed" });
  assert.equal(status.dataset.state, "error");
  start();
  assert.equal(status.dataset.state, "idle");
  assert.equal(session.dataset.state, "active");
});

test("temporary viewport resizes preserve saved bounds and keep the panel visible", t => {
  const overlayBounds = { left: 400, top: 250, width: 600, height: 300 };
  const { window, panel, writes } = mount(t, { overlayBounds });
  window.innerWidth = 320;
  window.innerHeight = 170;
  window.listeners.resize();
  assert.equal(panel.style.left, "8px");
  assert.equal(panel.style.top, "8px");
  assert.equal(panel.style.width, "304px");
  assert.equal(panel.style.height, "154px");
  window.innerWidth = 1200;
  window.innerHeight = 800;
  window.listeners.resize();
  assert.equal(panel.style.width, "600px");
  assert.equal(panel.style.left, "400px");
  assert.equal(writes.length, 0);
});

test("overlapping fragments preserve word boundaries and long lines keep surrogate pairs intact", t => {
  const { input, lines } = mount(t);
  input("Hello");
  input(" our");
  input("our world!");
  assert.equal(lines.children[0].children[0].textContent, "Hello our world!");
  const long = "長".repeat(71) + "🎵音樂";
  input(long);
  assert.equal(lines.children[1].children[0].textContent, long.slice(0, -2));
  assert.equal(lines.children[2].children[0].textContent, "音樂");
});

test("drag and resize save once per interaction and respect window locking", t => {
  const overlayBounds = { left: 80, top: 40, width: 600, height: 300 };
  const { panel, query, writes, send } = mount(t, { overlayBounds });
  function move(selector) {
    const handle = query(selector);
    const event = { currentTarget: handle, target: handle, pointerId: 3, button: 0, clientX: 0, clientY: 0 };
    handle.listeners.pointerdown(event);
    handle.listeners.pointermove({ ...event, clientX: 30, clientY: 10, preventDefault() {} });
    handle.listeners.pointerup(event);
    handle.listeners.lostpointercapture(event);
  }
  move(".toolbar");
  move("[data-resize-handle]");
  assert.equal(panel.style.left, "110px");
  assert.equal(panel.style.top, "50px");
  assert.equal(panel.style.width, "630px");
  assert.equal(panel.style.height, "310px");
  send("SETTINGS_UPDATED", { settings: { ...DEFAULT_SETTINGS, overlayLocked: true } });
  move(".toolbar");
  move("[data-resize-handle]");
  assert.equal(writes.length, 2);
  assert.equal(panel.dataset.customBounds, "false");
});

test("a quick restart cancels every pending overlay removal", t => {
  const { send, root, start, input, lines } = mount(t);
  input("Before");
  send("SESSION_STOPPED", { error: "Failed" });
  send("SESSION_STOPPED");
  start();
  input("After");
  t.mock.timers.tick(10000);
  assert.equal(root.children.length, 1);
  assert.equal(lines.children[0].children[0].textContent, "After");
  send("SESSION_STOPPED");
  t.mock.timers.tick(500);
  assert.equal(root.children.length, 0);
});
