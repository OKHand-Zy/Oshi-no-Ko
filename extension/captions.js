// Loaded before content-script.js in the extension's isolated world.
function createCaptionHistory(lines) {
  const MAX_LINE_LENGTH = 72;
  const IDLE_MS = 1400;
  const SENTENCE_END = "。！？!?";
  const viewport = lines.parentElement;
  const blocks = [];
  let maxBlocks;
  let retentionMs;
  let expiry;

  function setLimits({ maxCaptionLines, historyRetentionMinutes }) {
    maxBlocks = maxCaptionLines;
    retentionMs = historyRetentionMinutes * 60000;
    prune();
  }

  function prune() {
    clearTimeout(expiry);
    const cutoff = Date.now() - retentionMs;
    while (blocks.length && (blocks.length > maxBlocks || blocks[0].createdAt <= cutoff)) {
      for (const row of blocks.shift().rows) row.element.remove();
    }
    // Expire the oldest block even when playback is paused or silent.
    if (blocks.length) expiry = setTimeout(prune, blocks[0].createdAt - cutoff);
  }

  function clear() {
    clearTimeout(expiry);
    blocks.length = 0;
    lines.replaceChildren();
  }

  function isAtBottom(tolerance = 1) {
    return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight < tolerance;
  }

  function scrollToBottom() {
    viewport.scrollTop = viewport.scrollHeight;
  }

  function startsBlock(block, side, incoming, now) {
    if (!block) return true;
    const current = block[side];
    // The first translation belongs to its source even if it arrived later.
    if (!current) return false;
    if (now - block.updatedAt[side] > IDLE_MS) return true;
    if (incoming.startsWith(current)) return false;
    return current.length >= MAX_LINE_LENGTH * 2 || SENTENCE_END.includes(current.at(-1));
  }

  function update(side, text) {
    const normalized = String(text ?? "").replace(/\s+/g, " ");
    const incoming = normalized.trim();
    if (!incoming || !maxBlocks) return;

    const now = Date.now();
    const follow = isAtBottom(80);
    let block = blocks.at(-1);
    if (startsBlock(block, side, incoming, now)) {
      block = { source: "", translation: "", createdAt: now, updatedAt: {}, rows: [] };
      blocks.push(block);
      prune();
    }

    block.updatedAt[side] = now;
    const merged = mergeText(block[side], incoming, normalized.startsWith(" "));
    if (merged === block[side]) return;
    block[side] = merged;
    renderBlock(block);
    if (follow) scrollToBottom();
  }

  function mergeText(current, incoming, leadingSpace) {
    const wordBoundary = /[a-z0-9]$/i.test(current) && /^[a-z0-9]/i.test(incoming);
    if (wordBoundary && leadingSpace) return current + " " + incoming;
    if (incoming.startsWith(current)) return incoming;
    if (current.endsWith(incoming)) return current;
    const minOverlap = wordBoundary ? 2 : 1;
    for (let size = Math.min(current.length, incoming.length); size >= minOverlap; size--) {
      if (current.endsWith(incoming.slice(0, size))) return current + incoming.slice(size);
    }
    return current + (wordBoundary ? " " : "") + incoming;
  }

  function splitLines(text) {
    if (text.length <= MAX_LINE_LENGTH) return text ? [text] : [];
    // Split by code point so emoji and supplementary characters stay intact.
    const chars = Array.from(text);
    const result = [];
    let start = 0;
    while (chars.length - start > MAX_LINE_LENGTH) {
      const segment = chars.slice(start, start + MAX_LINE_LENGTH);
      let cut = segment.findLastIndex(ch => SENTENCE_END.includes(ch));
      if (cut < MAX_LINE_LENGTH * 0.45) {
        cut = segment.findLastIndex(ch => "，、；;：:".includes(ch));
        if (cut < MAX_LINE_LENGTH * 0.65) cut = segment.lastIndexOf(" ");
        if (cut < MAX_LINE_LENGTH * 0.65) cut = MAX_LINE_LENGTH - 1;
      }
      result.push(segment.slice(0, cut + 1).join("").trim());
      start += cut + 1;
    }
    const tail = chars.slice(start).join("").trim();
    if (tail) result.push(tail);
    return result;
  }

  function createRow() {
    const element = document.createElement("div");
    element.className = "caption-block";
    const source = document.createElement("div");
    source.className = "source";
    const translation = document.createElement("div");
    translation.className = "translation";
    element.appendChild(source);
    element.appendChild(translation);
    lines.appendChild(element);
    return { element, source, translation };
  }

  function renderBlock({ source, translation, rows }) {
    const originals = splitLines(source);
    const translations = splitLines(translation);
    const count = Math.max(originals.length, translations.length);
    while (rows.length > count) rows.pop().element.remove();
    for (let i = 0; i < count; i++) {
      const row = rows[i] ??= createRow();
      row.source.textContent = originals[i] ?? "";
      row.translation.textContent = translations[i] ?? "";
    }
  }

  return { setLimits, update, clear, isAtBottom, scrollToBottom };
}
