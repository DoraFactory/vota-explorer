import type { Tally } from '@/types';

// Historical votes must not be divided by today's bonded supply. Display
// shares of the recorded tally, including abstentions, not a quorum estimate.
export function voteShares(tally?: Tally) {
  if (!tally) return null;
  const votes = [tally.yes, tally.no, tally.no_with_veto, tally.abstain].map(Number);
  if (votes.some(n => !Number.isFinite(n) || n < 0)) return null;
  const total = votes.reduce((sum, n) => sum + n, 0);
  return total > 0 ? votes.map(n => (n / total) * 100) : null;
}
