(() => {
  const ROOT_ID = "live-page-translator-root";
  const MAX_ACTIVE_CHARS = 72;
  const IDLE_SEGMENT_MS = 1400;
  const MAX_HISTORY_BLOCKS = 80;
  const MIN_PANEL_WIDTH = 360;
  const MIN_PANEL_HEIGHT = 180;
  const STRONG_ENDING = /[。！？!?]\s*$/;
  const SOFT_ENDING = /[，、；;：:]\s*$/;

  if (window.__livePageTranslatorMounted) {
    return;
  }

  window.__livePageTranslatorMounted = true;

  const host = document.createElement("div");
  host.id = ROOT_ID;
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host {
        all: initial;
      }

      .panel {
        position: fixed;
        left: 18px;
        top: 18px;
        width: calc(100vw - 36px);
        height: min(70vh, 520px);
        z-index: 2147483647;
        min-height: 180px;
        min-width: 360px;
        max-width: calc(100vw - 16px);
        max-height: calc(100vh - 16px);
        border-radius: 8px;
        overflow: hidden;
        color: #f7f7f7;
        background: rgba(28, 26, 27, 0.82);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.32);
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        pointer-events: auto;
        backdrop-filter: blur(8px);
      }

      .panel[data-position="bottom"] {
        top: auto;
        bottom: 18px;
      }

      .panel[data-position="center"] {
        top: 50%;
        bottom: auto;
        transform: translateY(-50%);
      }

      .panel[data-custom-bounds="true"] {
        right: auto;
        bottom: auto;
        transform: none;
      }

      .toolbar {
        display: flex;
        align-items: center;
        gap: 12px;
        height: 52px;
        padding: 0 18px;
        background: rgba(46, 42, 43, 0.88);
        user-select: none;
        cursor: move;
        touch-action: none;
      }

      .panel[data-locked="true"] .toolbar {
        cursor: default;
      }

      .brand {
        font-size: 22px;
        font-weight: 800;
        letter-spacing: 0;
      }

      .session-state {
        flex: 0 0 auto;
        border-radius: 999px;
        padding: 4px 9px;
        color: #f3f3f4;
        background: rgba(255, 255, 255, 0.12);
        font-size: 12px;
        font-weight: 800;
        line-height: 1;
        text-transform: uppercase;
      }

      .session-state[data-state="active"] {
        background: rgba(57, 171, 115, 0.28);
        color: #bff4d9;
      }

      .session-state[data-state="paused"] {
        background: rgba(209, 177, 62, 0.28);
        color: #ffe69b;
      }

      .session-state[data-state="inactive"] {
        background: rgba(255, 255, 255, 0.1);
        color: #b9b9bf;
      }

      .status {
        margin-left: auto;
        color: #d7d7dc;
        font-size: 13px;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .close {
        display: inline-grid;
        place-items: center;
        width: 34px;
        height: 34px;
        border: 0;
        border-radius: 6px;
        color: #f5f5f7;
        background: transparent;
        cursor: pointer;
        font-size: 28px;
        line-height: 1;
      }

      .close:hover {
        background: rgba(255, 255, 255, 0.12);
      }

      .captions {
        padding: 18px 22px 56px;
        overflow: auto;
        height: calc(100% - 52px);
        scroll-behavior: smooth;
        scroll-padding-bottom: 56px;
      }

      .resize-handle {
        position: absolute;
        right: 0;
        bottom: 0;
        width: 22px;
        height: 22px;
        cursor: nwse-resize;
        touch-action: none;
      }

      .panel[data-locked="true"] .resize-handle {
        display: none;
      }

      .resize-handle::before,
      .resize-handle::after {
        content: "";
        position: absolute;
        right: 5px;
        bottom: 5px;
        border-right: 2px solid rgba(255, 255, 255, 0.62);
        border-bottom: 2px solid rgba(255, 255, 255, 0.62);
      }

      .resize-handle::before {
        width: 14px;
        height: 14px;
      }

      .resize-handle::after {
        width: 8px;
        height: 8px;
      }

      .caption-block {
        padding: 0 0 14px;
      }

      .caption-block + .caption-block {
        padding-top: 2px;
      }

      .caption-block:last-child {
        margin-bottom: 12px;
      }

      .source {
        color: rgba(245, 245, 247, 0.72);
        font-size: var(--source-font-size, 21px);
        font-weight: 650;
        line-height: 1.35;
        overflow-wrap: anywhere;
      }

      .panel[data-show-original="false"] .source {
        display: none;
      }

      .translation {
        margin-top: 6px;
        color: #fff;
        font-size: var(--translation-font-size, 24px);
        font-weight: 750;
        line-height: 1.4;
        overflow-wrap: anywhere;
      }

      @media (max-width: 720px) {
        .panel {
          left: 8px;
          top: 8px;
          width: calc(100vw - 16px);
          min-width: 280px;
        }

        .panel[data-position="bottom"] {
          top: auto;
          bottom: 8px;
        }

        .panel[data-position="center"] {
          top: 50%;
          bottom: auto;
        }

        .translation {
          font-size: var(--translation-font-size-mobile, 19px);
        }

        .source {
          font-size: var(--source-font-size-mobile, 17px);
        }
      }
    </style>
    <section class="panel" role="region" aria-label="Live translation captions">
      <div class="toolbar">
        <div class="brand">Live Translate</div>
        <div class="session-state" data-session-state="inactive">Inactive</div>
        <div class="status" data-status>Idle</div>
        <button class="close" type="button" aria-label="Stop live translation">×</button>
      </div>
      <div class="captions">
        <div data-lines></div>
      </div>
      <div class="resize-handle" data-resize-handle aria-hidden="true"></div>
    </section>
  `;

  const statusEl = shadow.querySelector("[data-status]");
  const sessionStateEl = shadow.querySelector("[data-session-state]");
  const captionsEl = shadow.querySelector(".captions");
  const linesEl = shadow.querySelector("[data-lines]");
  const closeButton = shadow.querySelector(".close");
  const panelEl = shadow.querySelector(".panel");
  const toolbarEl = shadow.querySelector(".toolbar");
  const resizeHandleEl = shadow.querySelector("[data-resize-handle]");

  const blocks = [];
  let activeBlock = null;
  let activeSourceTranscript = "";
  let activeTranslationTranscript = "";
  let lastOutputAt = 0;
  let lastInputAt = 0;
  let clearedAt = 0;
  let settings = {};
  let removeTimer = null;
  let overlayBounds = null;
  let interaction = null;

  // Tab capture can outlive the document. Stop when its controls disappear.
  closeButton.addEventListener("click", closeOverlay);
  window.addEventListener("pagehide", closeOverlay);

  toolbarEl.addEventListener("pointerdown", startDrag);
  resizeHandleEl.addEventListener("pointerdown", startResize);
  window.addEventListener("resize", clampPanelToViewport);

  chrome.runtime.onMessage.addListener(handleMessage);

  function handleMessage(message) {
    switch (message?.type) {
      case "TRANSLATOR_SESSION_STARTED":
        clearTimeout(removeTimer);
        removeTimer = null;
        clearCaptions();
        applySettings(message.settings);
        setSessionState("active");
        setStatus(`Target ${message.targetLanguageCode}`);
        break;
      case "TRANSLATOR_SETTINGS_UPDATED":
        applySettings(message.settings);
        break;
      case "TRANSLATOR_STATUS":
        if (message.status === "paused") {
          setSessionState("paused");
        } else if (message.status === "connected" || message.status === "warning" || message.status === "backpressure") {
          setSessionState("active");
        } else if (message.status === "error") {
          setSessionState("inactive");
        }
        setStatus(formatStatus(message.status, message.detail));
        break;
      case "TRANSLATOR_CLEAR_CAPTIONS":
        clearCaptions();
        break;
      case "TRANSLATOR_INPUT_TRANSCRIPT":
        updateInput(message.text);
        break;
      case "TRANSLATOR_OUTPUT_TRANSCRIPT":
        updateOutput(message.text);
        break;
      case "TRANSLATOR_SESSION_STOPPED":
        setSessionState("inactive");
        setStatus(message.error || "Stopped");
        removeTimer = setTimeout(removeOverlay, message.error ? 8000 : 500);
        break;
      default:
        break;
    }
  }

  function applySettings(nextSettings = {}) {
    settings = {
      ...settings,
      ...nextSettings
    };
    if (Object.prototype.hasOwnProperty.call(nextSettings, "overlayBounds")) {
      overlayBounds = normalizeBounds(nextSettings.overlayBounds);
    } else if (!overlayBounds && settings.overlayBounds) {
      overlayBounds = normalizeBounds(settings.overlayBounds);
    }
    const opacity = Math.min(95, Math.max(35, Number(settings.overlayOpacity) || 82));
    const alpha = opacity / 100;
    const fontScale = Math.min(150, Math.max(75, Number(settings.fontScale) || 100)) / 100;
    panelEl.style.background = `rgba(28, 26, 27, ${alpha})`;
    panelEl.style.setProperty("--source-font-size", `${Math.round(21 * fontScale)}px`);
    panelEl.style.setProperty("--translation-font-size", `${Math.round(24 * fontScale)}px`);
    panelEl.style.setProperty("--source-font-size-mobile", `${Math.round(17 * fontScale)}px`);
    panelEl.style.setProperty("--translation-font-size-mobile", `${Math.round(19 * fontScale)}px`);
    panelEl.dataset.showOriginal = String(settings.showOriginal !== false);
    panelEl.dataset.locked = String(Boolean(settings.overlayLocked));
    if (overlayBounds) {
      applyPanelBounds(overlayBounds);
    } else {
      clearPanelBounds();
    }
    trimHistory();
    renderCaptions();
  }

  function startDrag(event) {
    if (settings.overlayLocked) {
      return;
    }
    if (event.button !== 0 || event.target === closeButton) {
      return;
    }

    const rect = panelEl.getBoundingClientRect();
    interaction = {
      type: "drag",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height
    };
    toolbarEl.setPointerCapture(event.pointerId);
    toolbarEl.addEventListener("pointermove", handlePointerMove);
    toolbarEl.addEventListener("pointerup", finishInteraction);
    toolbarEl.addEventListener("pointercancel", finishInteraction);
  }

  function startResize(event) {
    if (settings.overlayLocked) {
      return;
    }
    if (event.button !== 0) {
      return;
    }

    const rect = panelEl.getBoundingClientRect();
    interaction = {
      type: "resize",
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height
    };
    resizeHandleEl.setPointerCapture(event.pointerId);
    resizeHandleEl.addEventListener("pointermove", handlePointerMove);
    resizeHandleEl.addEventListener("pointerup", finishInteraction);
    resizeHandleEl.addEventListener("pointercancel", finishInteraction);
  }

  function handlePointerMove(event) {
    if (!interaction || event.pointerId !== interaction.pointerId) {
      return;
    }

    event.preventDefault();
    const deltaX = event.clientX - interaction.startX;
    const deltaY = event.clientY - interaction.startY;

    if (interaction.type === "drag") {
      overlayBounds = clampBounds({
        left: interaction.left + deltaX,
        top: interaction.top + deltaY,
        width: interaction.width,
        height: interaction.height
      });
    } else {
      overlayBounds = clampBounds({
        left: interaction.left,
        top: interaction.top,
        width: interaction.width + deltaX,
        height: interaction.height + deltaY
      });
    }

    applyPanelBounds(overlayBounds);
  }

  function finishInteraction(event) {
    if (!interaction || event.pointerId !== interaction.pointerId) {
      return;
    }

    const target = interaction.type === "drag" ? toolbarEl : resizeHandleEl;
    target.releasePointerCapture(event.pointerId);
    target.removeEventListener("pointermove", handlePointerMove);
    target.removeEventListener("pointerup", finishInteraction);
    target.removeEventListener("pointercancel", finishInteraction);
    interaction = null;

    if (overlayBounds) {
      void chrome.storage.sync.set({ overlayBounds });
    }
  }

  function applyPanelBounds(bounds) {
    const clamped = clampBounds(bounds);
    overlayBounds = clamped;
    panelEl.dataset.customBounds = "true";
    panelEl.dataset.position = "custom";
    panelEl.style.left = `${clamped.left}px`;
    panelEl.style.top = `${clamped.top}px`;
    panelEl.style.width = `${clamped.width}px`;
    panelEl.style.height = `${clamped.height}px`;
  }

  function clearPanelBounds() {
    panelEl.dataset.customBounds = "false";
    panelEl.dataset.position = ["top", "bottom", "center"].includes(settings.overlayPosition)
      ? settings.overlayPosition
      : "top";
    panelEl.style.left = "";
    panelEl.style.top = "";
    panelEl.style.width = "";
    panelEl.style.height = "";
  }

  function clampPanelToViewport() {
    if (!overlayBounds) {
      return;
    }
    applyPanelBounds(overlayBounds);
    void chrome.storage.sync.set({ overlayBounds });
  }

  function clampBounds(bounds) {
    const margin = 8;
    const maxWidth = Math.max(MIN_PANEL_WIDTH, window.innerWidth - margin * 2);
    const maxHeight = Math.max(MIN_PANEL_HEIGHT, window.innerHeight - margin * 2);
    const width = Math.min(Math.max(bounds.width, Math.min(MIN_PANEL_WIDTH, maxWidth)), maxWidth);
    const height = Math.min(Math.max(bounds.height, Math.min(MIN_PANEL_HEIGHT, maxHeight)), maxHeight);
    const left = Math.min(Math.max(bounds.left, margin), window.innerWidth - width - margin);
    const top = Math.min(Math.max(bounds.top, margin), window.innerHeight - height - margin);
    return {
      left: Math.round(left),
      top: Math.round(top),
      width: Math.round(width),
      height: Math.round(height)
    };
  }

  function normalizeBounds(bounds) {
    if (!bounds || typeof bounds !== "object") {
      return null;
    }
    const values = ["left", "top", "width", "height"].map((key) => Number(bounds[key]));
    if (values.some((value) => !Number.isFinite(value))) {
      return null;
    }
    return clampBounds({
      left: values[0],
      top: values[1],
      width: values[2],
      height: values[3]
    });
  }

  function setStatus(text) {
    statusEl.textContent = text || "";
    statusEl.title = statusEl.textContent;
  }

  function setSessionState(state) {
    const normalized = ["active", "paused", "inactive"].includes(state) ? state : "inactive";
    sessionStateEl.dataset.state = normalized;
    sessionStateEl.textContent = normalized[0].toUpperCase() + normalized.slice(1);
  }

  function updateInput(text) {
    const incoming = normalizeCaptionText(text);
    if (!incoming) {
      return;
    }

    const now = Date.now();
    if (clearedAt && now - clearedAt < IDLE_SEGMENT_MS) {
      activeBlock = pushBlock(now);
      activeSourceTranscript = incoming;
      activeTranslationTranscript = "";
      clearedAt = 0;
    } else if (!activeBlock || shouldStartSourceBlock(activeSourceTranscript, incoming, now)) {
      activeBlock = pushBlock(now);
      activeSourceTranscript = incoming;
      activeTranslationTranscript = "";
    } else {
      activeSourceTranscript = mergeCaptionText(activeSourceTranscript, incoming);
    }

    activeBlock.sourceText = activeSourceTranscript;
    lastInputAt = now;
    renderCaptions({ follow: shouldAutoFollow() });
  }

  function updateOutput(text) {
    const incoming = normalizeCaptionText(text);
    if (!incoming) {
      return;
    }

    const now = Date.now();
    const shouldStart = !activeBlock || shouldStartTranslationBlock(activeTranslationTranscript, incoming, now);

    if (clearedAt && now - clearedAt < IDLE_SEGMENT_MS) {
      activeBlock = pushBlock(now);
      activeSourceTranscript = "";
      activeTranslationTranscript = incoming;
      clearedAt = 0;
    } else if (shouldStart) {
      activeBlock = pushBlock(now);
      activeSourceTranscript = "";
      activeTranslationTranscript = incoming;
    } else {
      activeTranslationTranscript = mergeCaptionText(activeTranslationTranscript, incoming);
    }

    activeBlock.translatedText = activeTranslationTranscript;
    lastOutputAt = now;
    renderCaptions({ follow: shouldAutoFollow() });
  }

  function shouldStartSourceBlock(current, incoming, now) {
    if (now - lastInputAt > IDLE_SEGMENT_MS && activeBlock?.sourceText) {
      return true;
    }
    if (current.length >= MAX_ACTIVE_CHARS * 2 && !incoming.startsWith(current)) {
      return true;
    }
    if (STRONG_ENDING.test(current) && !incoming.startsWith(current)) {
      return true;
    }
    return false;
  }

  function shouldStartTranslationBlock(current, incoming, now) {
    if (now - lastOutputAt > IDLE_SEGMENT_MS) {
      return true;
    }
    if (current.length >= MAX_ACTIVE_CHARS * 2 && !incoming.startsWith(current)) {
      return true;
    }
    if (STRONG_ENDING.test(current) && !incoming.startsWith(current)) {
      return true;
    }
    return false;
  }

  function mergeCaptionText(current, incoming) {
    if (incoming === current || current.endsWith(incoming)) {
      return current;
    }
    if (incoming.startsWith(current)) {
      return incoming;
    }

    const overlap = findOverlap(current, incoming);
    if (overlap > 0) {
      return current + incoming.slice(overlap);
    }

    return `${current}${needsSpace(current, incoming) ? " " : ""}${incoming}`;
  }

  function splitCaptionText(text) {
    const output = [];
    let remaining = text;

    while (remaining.length > MAX_ACTIVE_CHARS) {
      const cutAt = findSegmentCut(remaining, MAX_ACTIVE_CHARS);
      output.push(remaining.slice(0, cutAt).trim());
      remaining = remaining.slice(cutAt).trim();
    }

    if (remaining) {
      output.push(remaining);
    }

    return output;
  }

  function findSegmentCut(text, maxLength) {
    const windowText = text.slice(0, maxLength + 1);
    const strongIndex = Math.max(
      windowText.lastIndexOf("。"),
      windowText.lastIndexOf("！"),
      windowText.lastIndexOf("？"),
      windowText.lastIndexOf("!"),
      windowText.lastIndexOf("?")
    );
    if (strongIndex >= Math.floor(maxLength * 0.45)) {
      return strongIndex + 1;
    }

    const softIndexes = ["，", "、", "；", ";", "：", ":"].map((mark) => windowText.lastIndexOf(mark));
    const softIndex = Math.max(...softIndexes);
    if (softIndex >= Math.floor(maxLength * 0.65)) {
      return softIndex + 1;
    }

    const spaceIndex = windowText.lastIndexOf(" ");
    if (spaceIndex >= Math.floor(maxLength * 0.65)) {
      return spaceIndex + 1;
    }

    return maxLength;
  }

  function pushBlock(createdAt = Date.now()) {
    const block = {
      sourceText: "",
      translatedText: "",
      createdAt
    };
    blocks.push(block);
    trimHistory();
    return block;
  }

  function findOverlap(left, right) {
    const max = Math.min(left.length, right.length);
    for (let size = max; size > 0; size -= 1) {
      if (left.slice(-size) === right.slice(0, size)) {
        return size;
      }
    }
    return 0;
  }

  function needsSpace(left, right) {
    const leftChar = left[left.length - 1] ?? "";
    const rightChar = right[0] ?? "";
    return /[A-Za-z0-9]/.test(leftChar) && /[A-Za-z0-9]/.test(rightChar);
  }

  function trimHistory() {
    const maxBlocks = Math.min(
      MAX_HISTORY_BLOCKS,
      Math.max(8, Number(settings.maxCaptionLines) || MAX_HISTORY_BLOCKS)
    );
    const retentionMs = Math.max(
      1,
      Number(settings.historyRetentionMinutes) || 30
    ) * 60 * 1000;
    const oldestAllowed = Date.now() - retentionMs;
    while (blocks.length > 1 && blocks[0].createdAt < oldestAllowed) {
      blocks.shift();
    }
    const removeCount = Math.max(0, blocks.length - maxBlocks);
    if (removeCount > 0) {
      blocks.splice(0, removeCount);
    }
  }

  function renderCaptions(options = {}) {
    trimHistory();
    linesEl.textContent = "";
    for (const block of blocks) {
      const sourceLines = splitCaptionText(block.sourceText);
      const translatedLines = splitCaptionText(block.translatedText);
      const maxRows = Math.max(sourceLines.length, translatedLines.length, 1);

      for (let index = 0; index < maxRows; index += 1) {
        const sourceText = sourceLines[index] ?? "";
        const translatedText = translatedLines[index] ?? "";
        if (!sourceText && !translatedText) {
          continue;
        }

        const blockEl = document.createElement("div");
        blockEl.className = "caption-block";

        const sourceEl = document.createElement("div");
        sourceEl.className = "source";
        sourceEl.textContent = sourceText || " ";
        blockEl.appendChild(sourceEl);

        const translationEl = document.createElement("div");
        translationEl.className = "translation";
        translationEl.textContent = translatedText || " ";
        blockEl.appendChild(translationEl);

        linesEl.appendChild(blockEl);
      }
    }

    if (options.follow) {
      captionsEl.scrollTop = captionsEl.scrollHeight;
    }
  }

  function shouldAutoFollow() {
    const distanceFromBottom = captionsEl.scrollHeight - captionsEl.scrollTop - captionsEl.clientHeight;
    return distanceFromBottom < 80;
  }

  function normalizeCaptionText(text) {
    return String(text ?? "").replace(/\s+/g, " ").trim();
  }

  function formatStatus(status, detail) {
    if (!detail) {
      return status;
    }
    return `${status}: ${detail}`;
  }

  function closeOverlay() {
    if (!removeTimer) {
      void chrome.runtime.sendMessage({ type: "USER_STOP" });
    }
    removeOverlay();
  }

  function removeOverlay() {
    clearTimeout(removeTimer);
    window.removeEventListener("pagehide", closeOverlay);
    chrome.runtime.onMessage.removeListener(handleMessage);
    window.removeEventListener("resize", clampPanelToViewport);
    host.remove();
    window.__livePageTranslatorMounted = false;
  }

  function clearCaptions() {
    blocks.length = 0;
    activeBlock = null;
    activeSourceTranscript = "";
    activeTranslationTranscript = "";
    lastInputAt = 0;
    lastOutputAt = 0;
    clearedAt = Date.now();
    renderCaptions();
  }
})();
