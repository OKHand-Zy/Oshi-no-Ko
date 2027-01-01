import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// The injected toolbar and GitHub banner must work without external SVG resources.
test("inline artwork stays in sync with the extension's star and waveform", () => {
  const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8").replace(/\s+/g, " ");
  const artwork = name => read(`extension/assets/${name}.svg`).match(/<svg [^>]+>(.*)<\/svg>/)[1].trim();
  const banner = read("docs/banner.svg");
  const star = artwork("star");
  assert.ok(read("extension/content-script.js").includes(star), "Update the floating toolbar star");
  assert.ok(banner.includes(star), "Update the README banner star");
  assert.ok(banner.includes(artwork("signal")), "Update the README banner waveform");
});
