import { durationLabel } from '../components/explorer/duration';
import { displayCoin } from './coinDisplay';

export function percentText(value: string) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return value;
  const fraction = (match[2] || '').padEnd(2, '0');
  const whole = (match[1] + fraction.slice(0, 2)).replace(/^0+(?=\d)/, '');
  const tail = fraction.slice(2).replace(/0+$/, '');
  return whole + (tail ? '.' + tail : '') + '%';
}

export function parameterText(key: string, value: unknown, locale: string): string {
  if (value == null || value === '') return '—';
  if (Array.isArray(value)) return value.map(v => parameterText(key, v, locale)).join(', ') || '—';
  if (typeof value === 'object') {
    const coin = value as {denom?: string; amount?: string};
    if (typeof coin.denom === 'string' && typeof coin.amount === 'string') {
      return coin.denom === 'peaka'
        ? displayCoin(coin.amount, 'peaka', 'DORA', 18)
        : displayCoin(coin.amount, coin.denom, coin.denom, 0);
    }
    return Object.entries(value).map(([k,v]) => k.replace(/_/g, ' ') + ' · ' + parameterText(k,v,locale)).join(' • ');
  }
  const text = String(value);
  if (/^(inflation|community_tax|.*_reward|.*_ratio|.*threshold|quorum|min_signed_per_window|min_commission_rate|slash_fraction_.*)$/.test(key))
    return percentText(text);
  if (/^\d+(?:\.\d+)?s$/.test(text)) return durationLabel(text, locale === 'zh-CN' ? 'cn' : locale);
  if (/^\d+$/.test(text) && /^(height|max_entries|max_validators|historical_entries|signed_blocks_window)$/.test(key))
    return BigInt(text).toLocaleString(locale);
  return text;
}
