import type { Commit } from '@/types';

export type SigningSlot = { height: number; signed?: Set<string> };

// A block at H carries the commit for H-1. Missing responses leave holes at
// their actual height, so a late response never shifts a validator's timeline.
export function commitSigners(commit: Commit, height: number) {
  if (Number(commit?.height) !== height || !commit.signatures?.length) return;
  const signed = new Set<string>();
  for (const vote of commit.signatures) {
    const flag = String(vote?.block_id_flag);
    if (['BLOCK_ID_FLAG_ABSENT', '1', 'BLOCK_ID_FLAG_NIL', '3'].includes(flag)) continue;
    if (!['BLOCK_ID_FLAG_COMMIT', '2'].includes(flag) || !vote.validator_address) return;
    signed.add(vote.validator_address);
  }
  return signed;
}

export function signingWindow(last: number, commits: Map<number, Set<string>>): SigningSlot[] {
  return Array.from({ length: Math.min(50, last) }, (_, i) => {
    const height = Math.max(1, last - 49) + i;
    return { height, signed: commits.get(height) };
  });
}
