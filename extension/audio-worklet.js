class Pcm16WorkletProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetSampleRate = options.processorOptions?.targetSampleRate ?? 16000;
    this.chunkMs = options.processorOptions?.chunkMs ?? 100;
    this.sourceSampleRate = sampleRate;
    this.ratio = this.sourceSampleRate / this.targetSampleRate;
    this.chunkSamples = Math.round(this.targetSampleRate * this.chunkMs / 1000);
    this.pending = [];
    this.pendingSampleCount = 0;
    this.resampleBuffer = new Float32Array(0);
    this.resamplePosition = 0;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];

    if (output?.[0]) {
      output[0].fill(0);
    }

    if (!input || input.length === 0 || input[0].length === 0) {
      return true;
    }

    const mono = this.mixToMono(input);
    const resampled = this.resample(mono);
    if (resampled.length > 0) {
      this.queueSamples(resampled);
    }

    return true;
  }

  mixToMono(channels) {
    if (channels.length === 1) {
      return channels[0];
    }

    const frameCount = channels[0].length;
    const mono = new Float32Array(frameCount);
    for (let channelIndex = 0; channelIndex < channels.length; channelIndex += 1) {
      const channel = channels[channelIndex];
      for (let i = 0; i < frameCount; i += 1) {
        mono[i] += channel[i] / channels.length;
      }
    }
    return mono;
  }

  resample(input) {
    if (this.sourceSampleRate === this.targetSampleRate) {
      return input;
    }

    const combined = new Float32Array(this.resampleBuffer.length + input.length);
    combined.set(this.resampleBuffer, 0);
    combined.set(input, this.resampleBuffer.length);

    const output = [];
    let position = this.resamplePosition;

    while (position + this.ratio <= combined.length - 1) {
      const lower = Math.floor(position);
      const upper = lower + 1;
      const weight = position - lower;
      output.push(combined[lower] * (1 - weight) + combined[upper] * weight);
      position += this.ratio;
    }

    const consumed = Math.min(Math.floor(position), combined.length);
    this.resampleBuffer = combined.slice(consumed);
    this.resamplePosition = position - consumed;

    return Float32Array.from(output);
  }

  queueSamples(samples) {
    this.pending.push(samples);
    this.pendingSampleCount += samples.length;

    while (this.pendingSampleCount >= this.chunkSamples) {
      const chunk = this.takeChunk(this.chunkSamples);
      const peak = this.getPeak(chunk);
      const buffer = this.floatToPcm16(chunk);
      this.port.postMessage({
        type: "pcm-chunk",
        buffer,
        peak
      }, [buffer]);
    }
  }

  takeChunk(sampleCount) {
    const chunk = new Float32Array(sampleCount);
    let offset = 0;

    while (offset < sampleCount && this.pending.length > 0) {
      const head = this.pending[0];
      const needed = sampleCount - offset;
      const available = Math.min(needed, head.length);
      chunk.set(head.subarray(0, available), offset);
      offset += available;

      if (available === head.length) {
        this.pending.shift();
      } else {
        this.pending[0] = head.subarray(available);
      }
    }

    this.pendingSampleCount -= sampleCount;
    return chunk;
  }

  floatToPcm16(samples) {
    const buffer = new ArrayBuffer(samples.length * 2);
    const view = new DataView(buffer);

    for (let i = 0; i < samples.length; i += 1) {
      const sample = Math.max(-1, Math.min(1, samples[i]));
      const value = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(i * 2, value, true);
    }

    return buffer;
  }

  getPeak(samples) {
    let peak = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const value = Math.abs(samples[i]);
      if (value > peak) {
        peak = value;
      }
    }
    return peak;
  }
}

registerProcessor("pcm16-worklet", Pcm16WorkletProcessor);
