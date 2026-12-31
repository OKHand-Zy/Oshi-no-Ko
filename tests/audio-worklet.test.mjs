import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../extension/audio-worklet.js", import.meta.url), "utf8");

function createProcessor(sampleRate) {
  const chunks = [];
  let processor;
  runInNewContext(source, {
    sampleRate,
    AudioWorkletProcessor: class {
      port = { postMessage: (data, transfer) => chunks.push(structuredClone(data, { transfer })) };
    },
    registerProcessor(name, Processor) {
      assert.equal(name, "pcm16-worklet");
      processor = new Processor({ processorOptions: { targetSampleRate: 16000, chunkMs: 100 } });
    }
  });
  return { processor, chunks };
}

test("each 100 ms produces exactly one mono PCM16 chunk across render boundaries", () => {
  for (const rate of [48000, 44100, 16000]) {
    const { processor, chunks } = createProcessor(rate);
    for (let frame = 0; frame < rate; frame += 128) {
      const length = Math.min(128, rate - frame);
      const channel = Float32Array.from({ length }, (_, i) => (frame + i) / rate);
      const output = new Float32Array(length).fill(1);
      assert.equal(processor.process([[channel]], [[output]]), true);
      assert(output.every(sample => sample === 0));
    }
    assert.equal(chunks.length, 10, rate + " Hz");
    for (const [i, chunk] of chunks.entries()) {
      assert.equal(chunk.type, "pcm-chunk");
      assert.equal(chunk.buffer.byteLength, 3200);
      const pcm = new DataView(chunk.buffer);
      for (let j = 0; j < 1600; j++) {
        const expected = (i * 1600 + j) / 16000 * 32767;
        assert(Math.abs(pcm.getInt16(2 * j, true) - expected) <= 1.01, "sample discontinuity");
      }
    }
  }
});

test("reused audio inputs are consumed immediately, mixed, clipped and measured per chunk", () => {
  const { processor, chunks } = createProcessor(16000);
  const channel = new Float32Array(800);
  for (const value of [1, -1, 0]) {
    channel.fill(value);
    processor.process([[channel]], []);
  }
  processor.process([[channel, new Float32Array(800).fill(0.5)]], []);
  assert.equal(chunks.length, 2);
  const first = new DataView(chunks[0].buffer);
  assert.equal(first.getInt16(0, true), 32767);
  assert.equal(first.getInt16(1600, true), -32768);
  assert.equal(chunks[0].peak, 1);
  assert.equal(chunks[1].peak, 0.25);
  assert.equal(new DataView(chunks[1].buffer).getInt16(1600, true), 8191);
});
