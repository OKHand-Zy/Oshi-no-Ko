import assert from "node:assert/strict";
import test from "node:test";
import { listTranslationModels, isTranslationModel } from "../extension/models.js";
import { normalizeModel } from "../extension/settings.js";

const key = "fake-private+key";
const preview = "gemini-3.5-live-translate-preview";
const stable = "gemini-4-live-translate";
const future = "gemini-9-live-translate-preview-01";
const item = id => ({ name: "models/" + id, supportedGenerationMethods: ["bidiGenerateContent"] });

test("lists only Live Translate models across pages and keeps keys out of URLs", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(input);
    assert.equal(url.origin, "https://generativelanguage.googleapis.com");
    assert.equal(url.pathname, "/v1beta/models");
    assert.equal(url.searchParams.get("pageSize"), "1000");
    assert(!url.searchParams.has("key") && !input.includes(key));
    assert.equal(init.headers["x-goog-api-key"], key);
    assert.equal(init.redirect, "error");
    if (!url.searchParams.has("pageToken")) {
      return Response.json({
        models: [
          item("gemini-4-live"), item("gemini-3-flash"), item("gemini-live-1"),
          { ...item(stable), supportedGenerationMethods: ["generateContent"] },
          { ...item(preview), displayName: "Preview" },
          null, { name: "malformed" }
        ],
        nextPageToken: "abc+/="
      });
    }
    assert.equal(url.searchParams.get("pageToken"), "abc+/=");
    return Response.json({
      models: [
        { ...item(preview), displayName: "Preview" },
        { ...item(stable), supportedGenerationMethods: ["BidiGenerateContent"] },
        { name: "models/" + future, displayName: "New translation model" }
      ]
    });
  });
  const result = await listTranslationModels(key);
  assert.deepEqual(result.models, [
    { id: preview, label: "Preview" },
    { id: stable, label: "Gemini 4 Live Translate" },
    { id: future, label: "New translation model" }
  ]);
  assert.equal(normalizeModel(future), future);
  assert.equal(fetch.mock.callCount(), 2);
});

test("no compatible models yields an empty list without built-in choices", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    models: [item("gemini-4-live"), item("gemini-live-translate/other"), item("text-translate")]
  }));
  assert.deepEqual(await listTranslationModels(key), { models: [] });
  for (const invalid of ["gemini-4-live", "models/" + stable, stable + "?key=abc", [stable]]) {
    assert.equal(isTranslationModel(invalid), false);
  }
});

test("list failures never echo response data or request secrets", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw new Error(key); });
  for (const blank of ["", "a b"]) assert((await listTranslationModels(blank)).error);
  assert.equal(fetch.mock.callCount(), 0);
  assert(!JSON.stringify(await listTranslationModels(key)).includes(key));
  for (const status of [400, 401, 403, 429, 503]) {
    fetch.mock.mockImplementation(async () => new Response(key, { status }));
    const result = await listTranslationModels(key);
    assert(result.error && !result.error.includes(key));
  }
});

test("cancels obsolete queries and stops repeated page tokens", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async (_, { signal }) => {
    signal.throwIfAborted();
    return Response.json({ models: [item(stable)], nextPageToken: "loop" });
  });
  const controller = new AbortController();
  controller.abort();
  assert((await listTranslationModels(key, controller.signal)).cancelled);
  assert((await listTranslationModels(key)).error);
  assert.equal(fetch.mock.callCount(), 3);
});
