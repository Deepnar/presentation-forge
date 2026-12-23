// The choices of a theme list: the person's own first, then the built-in ones.
// A saved theme removed since still names what is chosen now.
export default function ThemeOptions({ themes, value = "", removedLabel = "A theme you removed" }) {
  const own = themes.filter((t) => t.mine), built = themes.filter((t) => !t.mine);
  const option = (t) => <option key={t.name} value={t.name}>{t.label ?? t.name}</option>;
  const gone = value.startsWith("my:") && !own.some((t) => t.name === value);
  if (!own.length && !gone) return built.map(option);
  return (
    <>
      <optgroup label="Your themes">
        {gone && <option value={value}>{removedLabel}</option>}
        {own.map(option)}
      </optgroup>
      <optgroup label="Built-in themes">{built.map(option)}</optgroup>
    </>
  );
}
