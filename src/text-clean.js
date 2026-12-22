// Models garble the escape of a dash or quote now and then: "\u2014" comes
// out as a control character and the rest of the digits ("Plant \u00042
// Controls"). A control character is invalid in the XML of a slide, a .pptx
// and a .docx, so none may get past here.
const GARBLED = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]\d{1,2}(?=\s)/g;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g;

export function cleanText(text) {
  return text.replace(GARBLED, "\u2014").replace(CONTROL, "");
}

// Every string in a parsed value, cleaned; the value itself when none needs it.
export function cleanStrings(value) {
  if (typeof value === "string") return cleanText(value);
  if (Array.isArray(value)) return value.map(cleanStrings);
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cleanStrings(v)]));
  }
  return value;
}
