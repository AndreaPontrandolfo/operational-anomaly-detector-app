import type { RuleId } from "./schemas";

const FNV_OFFSET_BASIS = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
const HEX_WIDTH = 8;

const fnv1a32 = (value: string, offsetBasis: number): number => {
  let hash = offsetBasis;

  for (const character of value) {
    hash = hash ^ (character.codePointAt(0) ?? 0);
    hash = Math.imul(hash, FNV_PRIME);
  }

  return hash >>> 0;
};

const toHex8 = (value: number): string =>
  value.toString(16).padStart(HEX_WIDTH, "0");

interface FingerprintInput {
  accountId: string;
  primaryKey: string;
  rule: RuleId;
}

export const computeAnomalyFingerprint = (input: FingerprintInput): string => {
  const payload = `${input.rule}|${input.accountId}|${input.primaryKey}`;
  const high = fnv1a32(payload, FNV_OFFSET_BASIS);
  const low = fnv1a32(payload, FNV_OFFSET_BASIS ^ FNV_PRIME);

  return `${toHex8(high)}${toHex8(low)}`;
};
