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
        border: 1px solid #b3dbff6b;
        border-radius: 16px;
        overflow: hidden;
        color: #f6faff;
        background: rgb(7 13 34 / var(--opacity, .82));
        box-shadow: 0 16px 40px #00071c59, 0 1px 2px #1115292f;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        pointer-events: auto;
        backdrop-filter: blur(12px);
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
        background: linear-gradient(111deg, #172f48df, #192543e0 42%, #1c2042df);
        border-bottom: 1px solid #a0dffa29;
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
        gap: 7px;
        font-size: 17px;
        font-weight: 720;
        letter-spacing: -.035em;
        white-space: nowrap;
      }

      .brand svg { filter: drop-shadow(0 0 5px #59e2fe55); }

      .session-state {
        flex: 0 0 auto;
        border: 1px solid #bcdaff23;
        border-radius: 999px;
        padding: 5px 9px;
        color: #b1bfdf;
        background: #0c1428c9;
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
        background: #102532b5;
        border-color: #7ef0dc3d;
        color: #96fae7;
      }

      .session-state[data-state="active"]::before { box-shadow: 0 0 8px currentColor; }

      .session-state[data-state="paused"] {
        background: #ffe2a91c;
        border-color: #ffe2a93d;
        color: #ffe2a9;
      }

      .status {
        margin-left: auto;
        color: #d3e2ff;
        font-size: 13px;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .status[data-state="connecting"] { color: #b6d9ff; }
      .status:is([data-state="paused"], [data-state="warning"], [data-state="backpressure"], [data-state="reconnecting"]) {
        color: #ffe2a9;
      }
      .status[data-state="error"] { color: #ffb8b8; }

      .close {
        display: inline-grid;
        flex: none;
        place-items: center;
        padding: 0;
        width: 34px;
        height: 34px;
        border: 0;
        border-radius: 6px;
        color: inherit;
        background: transparent;
        cursor: pointer;
        font: 24px/1 system-ui, sans-serif;
        line-height: 1;
      }

      .close:hover {
        color: #9bf5ff;
        background: #8fdfff21;
      }
      .close:focus-visible { outline: 2px solid #9bf5ff; }

      .captions {
        box-sizing: border-box;
        padding: 16px 22px 24px;
        overflow: auto;
        height: calc(100% - 48px);
        overscroll-behavior: contain;
        scroll-padding-bottom: 24px;
      }
      .captions::-webkit-scrollbar { width: 8px; }
      .captions::-webkit-scrollbar-thumb { background: #b4dffc61; border-radius: 5px; }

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
        border-right: 2px solid #b4dffc93;
        border-bottom: 2px solid #b4dffc93;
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
        position: relative;
        padding-left: 16px;
        margin-bottom: 17px;
        text-shadow: 0 1px 4px #070d22;
      }

      .caption-block::before {
        content: "";
        position: absolute;
        inset: 2px auto 1px 0;
        width: 3px;
        border-radius: 2px;
        background: #b0cfff47;
      }

      /* A new source may arrive before its translation. Highlight the last visible row. */
      .panel[data-show-original="true"] .caption-block:last-child,
      .panel[data-show-original="false"] .caption-block:nth-last-child(1 of :has(> .translation:not(:empty))) {
        margin-bottom: 0;

        &::before {
          top: 4px;
          background: linear-gradient(#fff2d1, #9af4fc 20%, #8bcfff 58%, #ab9aff);
          box-shadow: 0 0 8px #8bd9ff52;
        }

        &::after {
          content: "";
          position: absolute;
          top: -2px;
          left: -4px;
          width: 11px;
          height: 15px;
          background: #ffe2a9;
          clip-path: polygon(50% 0, 59% 39%, 100% 50%, 59% 60%, 50% 100%, 41% 60%, 0 50%, 41% 39%);
        }
      }

      .source {
        color: #d6e6ff;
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
          <!-- Inline assets/star.svg so the host page needs no access to extension files. -->
          <svg aria-hidden="true" width="32" height="32" viewBox="0 0 128 128">
            <defs>
              <linearGradient id="prism" x1=".1" y1=".25" x2=".95" y2=".7">
                <stop stop-color="#72eaff"/>
                <stop offset=".28" stop-color="#61c4ff"/>
                <stop offset=".58" stop-color="#8275ff"/>
                <stop offset=".81" stop-color="#8cb7ff"/>
                <stop offset="1" stop-color="#a585ff"/>
              </linearGradient>
              <radialGradient id="core">
                <stop offset=".18" stop-color="white"/>
                <stop offset=".45" stop-color="#fffbfe" stop-opacity=".8"/>
                <stop offset=".79" stop-color="#d3e3ff" stop-opacity=".12"/>
                <stop offset="1" stop-color="#d3e3ff" stop-opacity="0"/>
              </radialGradient>
              <linearGradient id="orbit" x2=".98" y2=".2">
                <stop stop-color="#ffce87"/>
                <stop offset=".28" stop-color="#fff9df"/>
                <stop offset=".55" stop-color="#fff"/>
                <stop offset=".84" stop-color="#ffd58b"/>
                <stop offset="1" stop-color="#fff1cf"/>
              </linearGradient>
              <linearGradient id="comet" x2=".4" y2="1">
                <stop stop-color="#74d9ff"/>
                <stop offset=".5" stop-color="#b4fffb"/>
                <stop offset=".76" stop-color="#f3ffff"/>
                <stop offset="1" stop-color="#69e7ff"/>
              </linearGradient>
            </defs>
            <path fill="url(#prism)" stroke="#dbfdff" stroke-width="1.3" stroke-linejoin="round"
              d="M64 14C72 53 73 53 107 41C79 63 79 66 105 89C72 76 70 78 64 116C57 78 55 76 21 88C48 66 48 63 20 41C54 53 56 53 64 14Z"/>
            <path fill="#fff" opacity=".4" d="M64 17L65 66L24 44L58 55ZM104 43L65 66L100 84L76 65ZM63 112L62 70L27 85L54 69Z"/>
            <circle cx="64" cy="64" r="29" fill="url(#core)"/>
            <path fill="white" d="M64 32C67 57 69 60 86 64C70 68 67 72 64 98C61 73 57 70 41 65C58 61 61 58 64 32Z"/>
            <path fill="url(#orbit)" d="M72 47C126 16 136 47 78 66C51 75-7 96 11 111C-13 94 49 71 76 63C124 48 130 21 72 47Z"/>
            <path fill="url(#comet)" d="M69 2C91 14 81 26 57 39L41 49L50 40C75 25 86 19 69 2ZM43 57C11 91 49 103 61 123C46 105 2 95 43 57Z"/>
            <path fill="#c4fff9" d="M99 14Q100 23 109 24Q100 25 99 34Q98 25 89 24Q98 23 99 14ZM91 90Q92 96 97 97Q92 98 91 104Q90 98 85 97Q90 96 91 90Z"/>
            <path d="M21 74h.1M16 79h.1M116 24h.1M109 60h.1M14 106h.1" stroke="#f7ffff" stroke-width="1.6" stroke-linecap="round"/>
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
        setStatus(formatStatus(message.status, message.detail), message.status);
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
        setStatus(message.error || "Stopped", message.error ? "error" : "idle");
        clearTimeout(removeTimer);
        removeTimer = setTimeout(removeOverlay, message.error ? 8000 : 500);
        break;
      default:
        return;
    }
    respond({ ok: true });
  }

  function applySettings(nextSettings) {
    // Changing font size or restoring originals can push the latest line out of view.
    const follow = captions.isAtBottom();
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
    if (follow) captions.scrollToBottom();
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
      setStatus("Could not save window position.", "error");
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

  function setStatus(text, state = "idle") {
    statusEl.dataset.state = state;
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
