(() => {
  const ROOT_ID = "oshi-no-ko-root";
  const MIN_PANEL_WIDTH = 360;
  const MIN_PANEL_HEIGHT = 180;

  if (window.__oshiNoKoMounted) {
    return;
  }

  window.__oshiNoKoMounted = true;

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
        min-height: min(180px, 100vh - 16px);
        min-width: min(360px, 100vw - 16px);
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
        box-sizing: border-box;
        padding: 18px 22px 56px;
        overflow: auto;
        height: calc(100% - 52px);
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

      .panel[data-show-original="false"] .source,
      .panel[data-show-original="false"] .caption-block:has(.translation:empty) {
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
          min-width: min(280px, 100vw - 16px);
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
    <section class="panel" role="region" aria-label="Oshi-no-Ko captions">
      <div class="toolbar">
        <div class="brand">Oshi-no-Ko</div>
        <div class="session-state" data-session-state data-state="inactive">Inactive</div>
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
  const captions = createCaptionHistory(shadow.querySelector("[data-lines]"));
  const closeButton = shadow.querySelector(".close");
  const panelEl = shadow.querySelector(".panel");
  const toolbarEl = shadow.querySelector(".toolbar");
  const resizeHandleEl = shadow.querySelector("[data-resize-handle]");

  let settings = {};
  let removeTimer = null;
  let interaction = null;

  // Tab capture can outlive the document. Stop when its controls disappear.
  closeButton.addEventListener("click", closeOverlay);
  window.addEventListener("pagehide", closeOverlay);

  for (const handle of [toolbarEl, resizeHandleEl]) {
    handle.addEventListener("pointerdown", startInteraction);
    handle.addEventListener("pointermove", handlePointerMove);
    handle.addEventListener("pointerup", finishInteraction);
    handle.addEventListener("pointercancel", finishInteraction);
    handle.addEventListener("lostpointercapture", finishInteraction);
  }
  window.addEventListener("resize", renderPanelBounds);

  chrome.runtime.onMessage.addListener(handleMessage);

  function handleMessage(message, _sender, respond) {
    switch (message?.type) {
      case "TRANSLATOR_SESSION_STARTED":
        clearTimeout(removeTimer);
        removeTimer = null;
        captions.clear();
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
        captions.clear();
        break;
      case "TRANSLATOR_INPUT_TRANSCRIPT":
        captions.update("source", message.text);
        break;
      case "TRANSLATOR_OUTPUT_TRANSCRIPT":
        captions.update("translation", message.text);
        break;
      case "TRANSLATOR_SESSION_STOPPED":
        setSessionState("inactive");
        setStatus(message.error || "Stopped");
        clearTimeout(removeTimer);
        removeTimer = setTimeout(removeOverlay, message.error ? 8000 : 500);
        break;
      default:
        return;
    }
    respond({ ok: true });
  }

  function applySettings(nextSettings) {
    settings = nextSettings;
    const alpha = settings.overlayOpacity / 100;
    const fontScale = settings.fontScale / 100;
    panelEl.style.background = `rgba(28, 26, 27, ${alpha})`;
    panelEl.style.setProperty("--source-font-size", `${Math.round(21 * fontScale)}px`);
    panelEl.style.setProperty("--translation-font-size", `${Math.round(24 * fontScale)}px`);
    panelEl.style.setProperty("--source-font-size-mobile", `${Math.round(17 * fontScale)}px`);
    panelEl.style.setProperty("--translation-font-size-mobile", `${Math.round(19 * fontScale)}px`);
    panelEl.dataset.showOriginal = String(settings.showOriginal);
    panelEl.dataset.locked = String(settings.overlayLocked);
    captions.setLimits(settings);
    renderPanelBounds();
  }

  function startInteraction(event) {
    if (interaction || settings.overlayLocked || event.button !== 0 || event.target === closeButton) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    interaction = {
      resize: event.currentTarget === resizeHandleEl,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      rect: panelEl.getBoundingClientRect()
    };
  }

  function handlePointerMove(event) {
    if (event.pointerId !== interaction?.pointerId || settings.overlayLocked) return;
    event.preventDefault();
    const { rect, startX, startY, resize } = interaction;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    interaction.bounds = {
      left: resize ? rect.left : rect.left + dx,
      top: resize ? rect.top : rect.top + dy,
      width: resize ? rect.width + dx : rect.width,
      height: resize ? rect.height + dy : rect.height
    };
    renderPanelBounds();
  }

  function finishInteraction(event) {
    if (event.pointerId !== interaction?.pointerId) return;
    const { bounds } = interaction;
    interaction = null;
    if (!bounds) return;
    settings.overlayBounds = clampBounds(bounds);
    void chrome.storage.sync.set({ overlayBounds: settings.overlayBounds }).catch(() => {
      setStatus("Could not save window position.");
    });
  }

  function renderPanelBounds() {
    // A temporary viewport resize must not overwrite the user's preferred bounds.
    const bounds = interaction?.bounds ?? settings.overlayBounds;
    const rect = bounds && clampBounds(bounds);
    panelEl.dataset.customBounds = String(Boolean(rect));
    panelEl.dataset.position = rect ? "custom" : settings.overlayPosition;
    for (const key of ["left", "top", "width", "height"]) {
      panelEl.style[key] = rect ? rect[key] + "px" : "";
    }
  }

  function clampBounds(bounds) {
    const margin = 8;
    const maxWidth = Math.max(1, window.innerWidth - margin * 2);
    const maxHeight = Math.max(1, window.innerHeight - margin * 2);
    const width = Math.min(Math.max(bounds.width, MIN_PANEL_WIDTH), maxWidth);
    const height = Math.min(Math.max(bounds.height, MIN_PANEL_HEIGHT), maxHeight);
    return {
      left: Math.round(Math.max(margin, Math.min(bounds.left, window.innerWidth - width - margin))),
      top: Math.round(Math.max(margin, Math.min(bounds.top, window.innerHeight - height - margin))),
      width: Math.round(width),
      height: Math.round(height)
    };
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
    window.removeEventListener("resize", renderPanelBounds);
    captions.clear();
    host.remove();
    window.__oshiNoKoMounted = false;
  }
})();
