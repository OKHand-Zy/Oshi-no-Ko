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
        box-sizing: border-box;
        left: 18px;
        top: 18px;
        width: calc(100vw - 36px);
        height: min(70vh, 520px);
        z-index: 2147483647;
        min-height: min(180px, 100vh - 16px);
        min-width: min(360px, 100vw - 16px);
        max-width: calc(100vw - 16px);
        max-height: calc(100vh - 16px);
        border: 1px solid rgba(211, 194, 255, .23);
        border-radius: 15px;
        overflow: hidden;
        color: #f7f5ff;
        background: rgb(16 15 30 / var(--opacity, .82));
        box-shadow: 0 14px 38px rgba(6, 4, 21, .36);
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
        box-sizing: border-box;
        align-items: center;
        gap: 12px;
        height: 48px;
        padding: 0 10px 0 16px;
        background: linear-gradient(105deg, #3f274ae8, #24213ee8 42%, #1d1b30e8);
        border-bottom: 1px solid #ffffff16;
        user-select: none;
        cursor: move;
        touch-action: none;
      }

      .panel[data-locked="true"] .toolbar {
        cursor: default;
      }

      .brand {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 17px;
        font-weight: 720;
        letter-spacing: -.035em;
        white-space: nowrap;
      }

      .session-state {
        flex: 0 0 auto;
        border-radius: 999px;
        padding: 5px 9px;
        color: #c5bfd6;
        background: #ffffff12;
        font-size: 12px;
        font-weight: 620;
        line-height: 1;
      }

      .session-state::before {
        content: "";
        display: inline-block;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        vertical-align: 2px;
        background: currentColor;
        margin-right: 6px;
      }

      .session-state[data-state="active"] {
        background: #76eac718;
        color: #84f6d5;
      }

      .session-state[data-state="paused"] {
        background: #ffcf941c;
        color: #ffcf94;
      }

      .status {
        margin-left: auto;
        color: #d7d3eb;
        font-size: 13px;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .close {
        display: inline-grid;
        flex: none;
        place-items: center;
        padding: 0;
        width: 34px;
        height: 34px;
        border: 0;
        border-radius: 6px;
        color: #f5f5f7;
        background: transparent;
        cursor: pointer;
        font: 24px/1 system-ui, sans-serif;
        line-height: 1;
      }

      .close:hover {
        color: #ffb0d8;
        background: #ff9bc821;
      }
      .close:focus-visible { outline: 2px solid #ceafff; }

      .captions {
        box-sizing: border-box;
        padding: 16px 22px 24px;
        overflow: auto;
        height: calc(100% - 48px);
        overscroll-behavior: contain;
        scroll-padding-bottom: 24px;
      }
      .captions::-webkit-scrollbar { width: 8px; }
      .captions::-webkit-scrollbar-thumb { background: #d4c1ff61; border-radius: 5px; }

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
        border-right: 2px solid #dfceff99;
        border-bottom: 2px solid #dfceff99;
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
        padding-left: 13px;
        border-left: 3px solid #d5c8fe30;
        margin-bottom: 17px;
        text-shadow: 0 1px 4px #0e0618;
      }

      .caption-block:last-child {
        margin-bottom: 0;
        border-color: #ff99ce;
      }

      .source {
        color: #e2dff3;
        font-size: var(--source-font-size, 21px);
        font-weight: 500;
        line-height: 1.35;
        overflow-wrap: anywhere;
      }

      .panel[data-show-original="false"] .source,
      .panel[data-show-original="false"] .caption-block:has(.translation:empty) {
        display: none;
      }

      .translation {
        margin-top: 4px;
        color: #fff;
        font-size: var(--translation-font-size, 24px);
        font-weight: 700;
        line-height: 1.4;
        overflow-wrap: anywhere;
      }

      @media (max-width: 720px) {
        .toolbar { gap: 7px; padding: 0 6px 0 11px; }
        .brand { font-size: 15px; gap: 5px; }
        .captions { padding: 12px 14px 20px; }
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
        <div class="brand">
          <svg aria-hidden="true" width="25" height="25" viewBox="0 0 64 64">
            <path fill="#ff97ce" d="M30 1C33 21 35 22 53 16C39 29 39 32 52 45C35 40 33 40 29 62C26 41 23 39 6 45C20 32 20 29 7 16C24 22 26 21 30 1Z"/>
            <path fill="#fff" d="M30 18Q31 28 39 30Q31 32 30 42Q28 32 20 30Q28 28 30 18"/>
            <path fill="#c6acff" d="M53 45Q54 53 62 54Q54 55 53 63Q52 55 44 54Q52 53 53 45"/>
          </svg>
          Oshi-no-Ko
        </div>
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
    panelEl.style.setProperty("--opacity", String(alpha));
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
    if (detail && (status === "connected" || status === "paused")) return detail;
    const label = status.charAt(0).toUpperCase() + status.slice(1);
    return detail ? `${label} · ${detail}` : label;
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
