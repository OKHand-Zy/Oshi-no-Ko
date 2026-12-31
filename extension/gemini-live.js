import { INVALID_KEY_MESSAGE, normalizeApiKey } from "./api-key.js";
import { normalizeModel } from "./settings.js";
import { isTranslationModel, modelLabel } from "./models.js";

const ENDPOINT = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";
const MAX_RETRIES = 4;
const SOFT_BACKPRESSURE_BYTES = 512 * 1024;
const HARD_BACKPRESSURE_BYTES = 2 * 1024 * 1024;
const ACCESS_ERROR = "Gemini rejected the session. Check your API key and model access.";
const QUOTA_ERROR = "Gemini quota reached. Check your project usage and try again later.";
const NETWORK_ERROR = "Cannot connect to Gemini. Check your network and API key.";
const TIMEOUT_ERROR = "Gemini did not respond in time. Check your network and try again.";
const SERVICE_ERROR = "Gemini is temporarily unavailable. Please try again later.";

// Never display a raw server message or socket close reason. Either may contain the key.
function rejection({ code, status, message, reason }) {
  const detail = message || reason || "";
  if (code === 429 || status === "RESOURCE_EXHAUSTED" || /quota|resource.exhausted|rate.limit/i.test(detail)) {
    return QUOTA_ERROR;
  }
  if (code === 401 || status === "UNAUTHENTICATED" || /api.key[ _](?:not valid|expired|invalid)|invalid api.key|unauthenticated/i.test(detail)) {
    return "Gemini rejected the API key. Check the key in Google AI Studio.";
  }
  if (code === 404 || status === "NOT_FOUND" || /model.*(?:not found|not supported|unavailable)/i.test(detail)) {
    return "The selected model is unavailable. Choose another Live Translate model.";
  }
  if (code === 403 || status === "PERMISSION_DENIED" || /permission.denied/i.test(detail)) {
    return "Access denied. Check the key restrictions and your project's model access.";
  }
  if (code === 1008 || /api.key/i.test(detail)) return ACCESS_ERROR;
  return null;
}

// Use the real Live Translate setup, but never start audio capture or retry.
export function testGeminiConnection({ apiKey: value, model, targetLanguageCode, echoTargetLanguage, signal }) {
  const apiKey = normalizeApiKey(value);
  if (!apiKey) return Promise.resolve({ ok: false, error: INVALID_KEY_MESSAGE });
  if (!isTranslationModel(model)) {
    return Promise.resolve({ ok: false, error: "Select a Live Translate model." });
  }
  return new Promise((resolve) => {
    const live = createGeminiLive({
      apiKey, targetLanguageCode, echoTargetLanguage, maxRetries: 0,
      onStatus(status) {
        if (status === "connected") finish({ ok: true });
      },
      onError: (error) => finish({ ok: false, error })
    });
    function finish(result) {
      signal?.removeEventListener("abort", cancel);
      live.close();
      resolve(result);
    }
    function cancel() {
      finish({ ok: false, cancelled: true });
    }
    if (signal?.aborted) return cancel();
    signal?.addEventListener("abort", cancel);
    live.connect(model);
  });
}

export function createGeminiLive({
  apiKey, targetLanguageCode, echoTargetLanguage, onStatus, onTranscript, onError, maxRetries = MAX_RETRIES
}) {
  const url = new URL(ENDPOINT);
  const decoder = new TextDecoder();
  url.searchParams.set("key", apiKey);
  const config = {
    generationConfig: {
      responseModalities: ["AUDIO"],
      translationConfig: { targetLanguageCode, echoTargetLanguage }
    },
    inputAudioTranscription: {},
    outputAudioTranscription: {}
  };

  let model;
  let socket = null;
  let ready = false;
  let timer = null;
  let retries = 0;
  let backpressure = false;

  function close() {
    clearTimeout(timer);
    ready = false;
    backpressure = false;
    if (!socket) return;
    socket.onopen = socket.onmessage = socket.onclose = null;
    socket.close(1000);
    socket = null;
  }

  function fail(detail) {
    close();
    onError(detail);
  }

  function reconnect(detail = NETWORK_ERROR) {
    close();
    if (retries >= maxRetries) {
      onError(detail);
      return;
    }
    const delay = 500 * 2 ** retries;
    retries += 1;
    onStatus("reconnecting", `Retrying Gemini (${retries}/${maxRetries})`);
    timer = setTimeout(openSocket, delay);
  }

  function connect(selectedModel = model) {
    model = normalizeModel(selectedModel);
    retries = 0;
    openSocket();
  }

  function send(message) {
    try {
      socket.send(JSON.stringify(message));
      return true;
    } catch {
      reconnect();
      return false;
    }
  }

  function openSocket() {
    close();
    onStatus("connecting", `Opening ${modelLabel(model)}`);
    try {
      socket = new WebSocket(url.href);
    } catch {
      // Browser errors and service-provided close reasons can include the entire URL.
      fail("Could not open a secure connection to Gemini.");
      return;
    }
    socket.binaryType = "arraybuffer";
    timer = setTimeout(() => reconnect(TIMEOUT_ERROR), 10000);
    socket.onopen = () => {
      clearTimeout(timer);
      timer = setTimeout(() => reconnect(TIMEOUT_ERROR), 12000);
      send({ setup: { model: `models/${model}`, ...config } });
    };
    socket.onmessage = ({ data }) => {
      let message;
      try {
        const text = typeof data === "string" ? data : decoder.decode(data);
        message = JSON.parse(text);
      } catch {
        return;
      }
      if (message?.error) {
        const { code, status } = message.error;
        const detail = rejection(message.error);
        if (code >= 500 || status === "UNAVAILABLE") reconnect(SERVICE_ERROR);
        else if (detail) fail(detail);
        else if (code === 400 || status === "INVALID_ARGUMENT") fail("Gemini rejected the setup. Check your key, model and target language.");
        else fail(ACCESS_ERROR);
        return;
      }
      if (message?.goAway || message?.go_away) {
        reconnect();
        return;
      }
      if (message?.setupComplete || message?.setup_complete) {
        clearTimeout(timer);
        ready = true;
        retries = 0;
        onStatus("connected", modelLabel(model));
        return;
      }
      const content = message?.serverContent ?? message?.server_content;
      if (!ready || !content) return;
      const input = content.inputTranscription ?? content.input_transcription;
      const output = content.outputTranscription ?? content.output_transcription;
      if (input?.text) onTranscript("OFFSCREEN_INPUT_TRANSCRIPT", input);
      if (output?.text) onTranscript("OFFSCREEN_OUTPUT_TRANSCRIPT", output);
    };
    // A failed handshake emits an error followed by close. Handle it once here.
    socket.onclose = (event) => {
      const detail = rejection(event);
      if (detail) fail(detail);
      else reconnect();
    };
  }

  function sendAudio(buffer) {
    if (!ready || socket?.readyState !== WebSocket.OPEN) return false;
    if (socket.bufferedAmount > HARD_BACKPRESSURE_BYTES) {
      reconnect();
      return false;
    }
    if (socket.bufferedAmount > SOFT_BACKPRESSURE_BYTES) {
      if (!backpressure) onStatus("backpressure", "Dropping delayed audio");
      backpressure = true;
      return false;
    }
    const data = btoa(String.fromCharCode(...new Uint8Array(buffer)));
    const sent = send({ realtimeInput: { audio: { data, mimeType: "audio/pcm;rate=16000" } } });
    if (sent && backpressure) {
      backpressure = false;
      onStatus("connected", modelLabel(model));
    }
    return sent;
  }

  return { connect, close, sendAudio };
}
