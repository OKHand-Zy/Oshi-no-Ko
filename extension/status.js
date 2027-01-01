export function showStatus(element, state, text) {
  element.dataset.state = state;
  element.textContent = text;
}
