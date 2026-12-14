type Member = { address: string; voting_power: string };
type Round = { round: number; prevotes_bit_array: string; precommits_bit_array: string };
type State = {
  height?: string; round?: number; step?: number; votes?: Round[];
  validators?: { validators: Member[]; proposer: Member };
  'height/round/step'?: string; height_vote_set?: Round[]; proposer?: {address: string};
};

// CometBFT's trailing ratio is rounded. Count received votes separately from
// their voting power. Neither figure tells us if the votes agree on a block.
function tally(value: string) {
  const match = /^BA\{(\d+):([x_]+)\}\s+(\d+)\/(\d+)\s*=/.exec(value);
  if (!match || Number(match[1]) !== match[2].length) throw Error('Invalid vote bitmap');
  const [, , bits, received, total] = match;
  if (!BigInt(total) || BigInt(received) > BigInt(total)) throw Error('Invalid voting power');
  return {
    bits, received, total, count: bits.split('x').length - 1,
    percent: 100 * Number(received) / Number(total),
  };
}

export function readConsensus(state: State) {
  const [height, round, step] = state['height/round/step']?.split('/') ??
    [state.height, state.round, state.step].map(String);
  if (!/^[1-9]\d*$/.test(height) || !/^\d+$/.test(round) || !/^[1-8]$/.test(step))
    throw Error('Invalid consensus state');
  const current = (state.votes ?? state.height_vote_set)?.find(v => v.round === Number(round));
  if (!current) throw Error('Round not available');
  const votes = [tally(current.prevotes_bit_array), tally(current.precommits_bit_array)];
  const size = votes[0].bits.length;
  if (votes[1].bits.length !== size || votes[1].total !== votes[0].total)
    throw Error('Inconsistent vote sets');
  const members = state.validators?.validators;
  if (members && (members.length !== size ||
      members.reduce((sum, v) => sum + BigInt(v.voting_power), 0n) !== BigInt(votes[0].total)))
    throw Error('Inconsistent validator set');
  return {
    height, round, step: Number(step), votes, size,
    proposer: (state.validators?.proposer ?? state.proposer)?.address?.toUpperCase(),
    rows: members?.map((v, index) => ({
      address: v.address.toUpperCase(),
      share: 100 * Number(v.voting_power) / Number(votes[0].total),
      received: votes.map(vote => vote.bits[index] === 'x'),
    })) ?? [],
  };
}
