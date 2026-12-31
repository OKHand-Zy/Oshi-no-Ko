// https://aistudio.google.com/docs/live-api/live-translate#supported-languages
export const TARGET_LANGUAGE_GROUPS = {
  "Common languages": [
    "zh-Hant", "zh-Hans", "en", "ja", "ko",
    "ar", "bn", "nl", "fil", "fr", "de", "hi", "id", "it", "ms",
    "pt-BR", "pt-PT", "ru", "es", "th", "tr", "vi"
  ],
  "More languages": [
    "af", "ak", "sq", "am", "hy", "az", "eu", "be", "bg", "my", "ca",
    "hr", "cs", "da", "et", "fi", "gl", "ka", "el", "gu", "ha", "he",
    "hu", "is", "jv", "kn", "kk", "km", "rw", "lo", "lv", "lt", "mk",
    "ml", "mr", "mn", "ne", "no", "fa", "pl", "pa", "ro", "sr", "sd",
    "si", "sk", "sl", "su", "sw", "sv", "ta", "te", "uk", "ur", "uz", "zu"
  ]
};

const names = new Intl.DisplayNames("en", { type: "language" });
const labels = {
  bn: "Bengali",
  "pt-BR": "Portuguese (Brazil)",
  "pt-PT": "Portuguese (Portugal)"
};

export function targetLanguageLabel(code) {
  return `${labels[code] ?? names.of(code)}(${code})`;
}

export function populateTargetLanguages(select) {
  const groups = Object.entries(TARGET_LANGUAGE_GROUPS).map(([label, codes]) => {
    const group = document.createElement("optgroup");
    group.label = label;
    for (const code of codes) {
      group.append(new Option(targetLanguageLabel(code), code));
    }
    return group;
  });
  select.replaceChildren(...groups);
}
