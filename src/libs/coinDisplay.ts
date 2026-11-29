// Keep Cosmos integer balances and decimal rewards as strings through unit conversion.
function shiftDecimal(input: string, places: number) {
  const parts = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(input);
  if (!parts) return undefined;
  const digits = parts[1] + (parts[2] || '');
  const point = parts[1].length + Number(parts[3] || 0) - places;
  if (!Number.isSafeInteger(point) || Math.abs(point) > 512) return undefined;
  const whole = digits.slice(0, Math.max(0, point)).padEnd(Math.max(0, point), '0');
  const fraction = ('0'.repeat(Math.max(0, -point)) + digits.slice(Math.max(0, point))).replace(/0+$/, '');
  return (whole.replace(/^0+/, '') || '0') + (fraction ? '.' + fraction : '');
}

function grouped(value: string) {
  const [whole, fraction] = value.split('.');
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction ? '.' + fraction : '');
}

export function displayCoin(raw: string, base: string, symbol: string, exponent: number, withDenom = true, pattern?: string) {
  const display = shiftDecimal(String(raw), exponent);
  if (display === undefined) return '—';
  let value = display;
  let unit = symbol;
  let label: string;
  if (withDenom && exponent > 0 && /^0\.0{6}/.test(display)) {
    value = shiftDecimal(String(raw), 0)!;
    unit = base;
    label = grouped(value);
  } else if (pattern) {
    const decimals = pattern.split('.')[1] || '';
    const min = (decimals.split('[')[0].match(/0/g) || []).length;
    const max = (decimals.match(/0/g) || []).length;
    const firstDigit = /^0\.(0*)[1-9]/.exec(value);
    const precision = Math.max(max, firstDigit ? firstDigit[1].length + 1 : 0);
    if (precision > 20) label = grouped(value);
    else {
      // Modern Intl accepts exact decimal strings; the project's TS lib types predate this overload.
      label = new Intl.NumberFormat('en-US', {
        minimumFractionDigits: min, maximumFractionDigits: precision,
        useGrouping: pattern.includes(','), notation: pattern.endsWith('a') ? 'compact' : 'standard',
      }).format(value as unknown as number);
    }
  } else label = grouped(value);
  return withDenom ? label + ' ' + unit : label;
}
