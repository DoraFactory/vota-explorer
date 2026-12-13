// Display exact chain durations without rounding a fractional day up or down.
export function durationLabel(value: string | undefined, locale: string) {
  if (!value) return '—';
  if (!/^\d+(?:\.\d+)?s$/.test(value)) return value;
  const seconds = Number(value.slice(0, -1));
  if (!Number.isSafeInteger(seconds)) return value;
  const units = [[86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']] as const;
  const [scale, unit] = units.find(([scale]) => seconds > 0 && seconds % scale === 0) ?? units[3];
  const lang = locale === 'cn' ? 'zh-CN' : locale === 'id' ? 'id' : 'en';
  return new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: lang === 'zh-CN' ? 'short' : 'long' }).format(seconds / scale);
}
