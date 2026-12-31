class Pcm16WorkletProcessor extends AudioWorkletProcessor {
  constructor({ processorOptions = {} }) {
    super();
    this.targetRate = processorOptions.targetSampleRate ?? 16000;
    const chunkMs = processorOptions.chunkMs ?? 100;
    this.chunkSamples = Math.round(this.targetRate * chunkMs / 1000);
    this.phase = 0;
    this.previous = 0;
    this.beginChunk();
  }

  beginChunk() {
    this.pcm = new DataView(new ArrayBuffer(this.chunkSamples * 2));
    this.count = 0;
    this.peak = 0;
  }

  process(inputs, outputs) {
    outputs[0]?.[0]?.fill(0);
    const channels = inputs[0];
    if (!channels?.length) return true;

    // Each input frame advances targetRate ticks. Output samples are sampleRate
    // ticks apart. Keep the phase and one sample across render calls.
    for (let i = 0; i < channels[0].length; i++) {
      let mono = 0;
      for (let c = 0; c < channels.length; c++) mono += channels[c][i];
      mono /= channels.length;

      while (this.phase <= 0) {
        const weight = -this.phase / this.targetRate;
        this.writeSample(mono + (this.previous - mono) * weight);
        this.phase += sampleRate;
      }
      this.phase -= this.targetRate;
      this.previous = mono;
    }
    return true;
  }

  writeSample(value) {
    this.peak = Math.max(this.peak, Math.abs(value));
    const sample = Math.max(-1, Math.min(1, value));
    this.pcm.setInt16(this.count * 2, sample * (sample < 0 ? 0x8000 : 0x7fff), true);
    this.count++;
    if (this.count === this.chunkSamples) {
      const { buffer } = this.pcm;
      this.port.postMessage({ type: "pcm-chunk", buffer, peak: this.peak }, [buffer]);
      this.beginChunk();
    }
  }
}

registerProcessor("pcm16-worklet", Pcm16WorkletProcessor);
