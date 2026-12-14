import { displayCoin } from './coinDisplay';

// Use the native display exponent only for the exact local bank denom.
// A verified IBC trace identifies a route and base unit, not its decimals.
export function supplyAmount(raw: string, native: boolean) {
  return displayCoin(raw, '', '', native ? 18 : 0, false, native ? '0,0.00' : undefined);
}

export function bondedShare(total?: string, bonded?: string) {
  if (!total || !bonded || !/^\d+$/.test(total) || !/^\d+$/.test(bonded)) return;
  const amount = BigInt(total);
  const stake = BigInt(bonded);
  if (!amount || stake > amount) return;
  return Number((stake * BigInt(10000) + amount / BigInt(2)) / amount) / 100;
}
