import { createGeminiLive } from "./gemini-live.js";

const SILENCE_PEAK_THRESHOLD = 0.0005;
const SILENCE_WARNING_CHUNKS = 50;
let capture = null;

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.target !== "offscreen" || sender.id !== chrome.runtime.id || sender.tab) {
    return false;
  }

  handleMessage(message).then(respond, async () => {
    if (message.type === "START_CAPTURE") await releaseCapture();
    respond({ ok: false });
  });
  return true;
});

async function handleMessage(message) {
  switch (message.type) {
    case "START_CAPTURE":
      await startCapture(message);
      return { ok: true };
    case "STOP_CAPTURE":
      await stopCapture(capture);
      return { ok: true };
    case "SET_PAUSED":
      setPaused(Boolean(message.paused));
      return { ok: true };
    case "SET_MODEL":
      if (capture && capture.model !== message.model) {
        capture.model = message.model;
        if (!capture.paused) capture.live.connect(capture.model);
      }
      return { ok: true };
    case "GET_CAPTURE_STATUS":
      return {
        ok: true,
        running: Boolean(capture),
        paused: capture?.paused ?? false,
        tabId: capture?.tabId ?? null,
        model: capture?.model ?? null,
        targetLanguageCode: capture?.targetLanguageCode ?? null
      };
    default:
      return { ok: false };
  }
}

async function startCapture({ tabId, streamId, model, targetLanguageCode, echoTargetLanguage }) {
  await releaseCapture();
  // Offscreen documents only have the runtime extension API, not chrome.storage.
  const { apiKey } = await chrome.runtime.sendMessage({ type: "GET_GEMINI_KEY" });
  if (!apiKey) throw new Error("No key");

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
    video: false
  });
  const session = { tabId, model, targetLanguageCode, stream, paused: false, silentChunks: 0 };
  capture = session;
  const context = new AudioContext({ latencyHint: "interactive" });
  session.context = context;
  const source = context.createMediaStreamSource(stream);
  // Keep the original tab audible even while translation is paused.
  source.connect(context.destination);
  await context.audioWorklet.addModule("audio-worklet.js");

  const tracks = stream.getTracks();
  if (!tracks.length || tracks.some(track => track.readyState === "ended")) {
    throw new Error("Tab audio ended during startup");
  }
  for (const track of tracks) track.onended = () => void stopCapture(session);

  const worklet = new AudioWorkletNode(context, "pcm16-worklet", {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    processorOptions: { targetSampleRate: 16000, chunkMs: 100 }
  });
  session.worklet = worklet;
  worklet.onprocessorerror = () => void stopCapture(session, "Audio processing failed. Restart translation.");
  source.connect(worklet);
  // The processor outputs silence. Connect it so the audio graph keeps pulling frames.
  worklet.connect(context.destination);

  session.live = createGeminiLive({
    apiKey,
    targetLanguageCode,
    echoTargetLanguage,
    onStatus: sendStatus,
    onTranscript(type, transcript) {
      void chrome.runtime.sendMessage({
        type, tabId, text: transcript.text,
        languageCode: transcript.languageCode ?? transcript.language_code
      });
    },
    onError: (error) => void stopCapture(session, error)
  });

  worklet.port.onmessage = ({ data }) => {
    if (session.paused || data?.type !== "pcm-chunk" || !session.live.sendAudio(data.buffer)) return;
    if (data.peak <= SILENCE_PEAK_THRESHOLD) {
      session.silentChunks += 1;
      if (session.silentChunks === SILENCE_WARNING_CHUNKS) {
        sendStatus("warning", "Check that the tab is playing audible speech.");
      }
    } else {
      if (session.silentChunks >= SILENCE_WARNING_CHUNKS) sendStatus("connected", "Streaming audio");
      session.silentChunks = 0;
    }
  };
  session.live.connect(session.model);
}

function setPaused(paused) {
  if (!capture || capture.paused === paused) return;
  capture.paused = paused;
  if (paused) {
    capture.live.close();
    capture.silentChunks = 0;
    sendStatus("paused", "Translation paused");
  } else {
    capture.live.connect(capture.model);
  }
}

function sendStatus(status, detail) {
  if (capture) {
    void chrome.runtime.sendMessage({ type: "OFFSCREEN_STATUS", tabId: capture.tabId, status, detail });
  }
}

async function releaseCapture() {
  const previous = capture;
  capture = null;
  if (!previous) return;
  previous.live?.close();
  if (previous.worklet) {
    previous.worklet.port.onmessage = null;
    previous.worklet.onprocessorerror = null;
  }
  for (const track of previous.stream.getTracks()) {
    track.onended = null;
    track.stop();
  }
  await previous.context?.close().catch(() => undefined);
}

async function stopCapture(session, error) {
  if (!session || capture !== session) return;
  // Notify the worker immediately, before an asynchronous context close can
  // delay this stop event until after the next capture has started.
  await Promise.all([
    releaseCapture(),
    chrome.runtime.sendMessage({ type: "OFFSCREEN_STOPPED", tabId: session.tabId, error })
  ]);
}
