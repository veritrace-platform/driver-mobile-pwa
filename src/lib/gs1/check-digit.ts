export type Gs1ErrorCode =
  | "LENGTH"
  | "NON_NUMERIC"
  | "CHECK_DIGIT"
  | "PREFIX_MISMATCH";

export type Gs1KeyType = "GLN" | "GTIN-14" | "GTIN-13" | "SSCC";

export type Gs1ValidationResult =
  | { valid: true; normalized: string }
  | { valid: false; code: Gs1ErrorCode };

const EXPECTED_LENGTHS: Record<Gs1KeyType, number> = {
  GLN: 13,
  "GTIN-13": 13,
  "GTIN-14": 14,
  SSCC: 18,
};

const DIGITS_ONLY = /^[0-9]+$/;

export function computeGs1CheckDigit(payloadWithoutCheck: string): number {
  if (!payloadWithoutCheck || !DIGITS_ONLY.test(payloadWithoutCheck)) {
    throw new Error("GS1 payload must contain only ASCII digits");
  }

  let sum = 0;
  const len = payloadWithoutCheck.length;
  for (let i = 0; i < len; i++) {
    const digit = payloadWithoutCheck.charCodeAt(len - 1 - i) - 48;
    const weight = i % 2 === 0 ? 3 : 1;
    sum += digit * weight;
  }

  return (10 - (sum % 10)) % 10;
}

export function hasValidGs1CheckDigit(key: string): boolean {
  if (key.length < 2 || !DIGITS_ONLY.test(key)) {
    return false;
  }
  const payload = key.slice(0, -1);
  const actualCheck = key.charCodeAt(key.length - 1) - 48;
  return computeGs1CheckDigit(payload) === actualCheck;
}

export function validateGs1Key(
  key: string,
  type: Gs1KeyType,
  gcp?: string,
): Gs1ValidationResult {
  const expectedLength = EXPECTED_LENGTHS[type];

  if (key.length !== expectedLength) {
    return { valid: false, code: "LENGTH" };
  }

  if (!DIGITS_ONLY.test(key)) {
    return { valid: false, code: "NON_NUMERIC" };
  }

  if (!hasValidGs1CheckDigit(key)) {
    return { valid: false, code: "CHECK_DIGIT" };
  }

  if (gcp) {
    if (type === "GLN" && !key.startsWith(gcp)) {
      return { valid: false, code: "PREFIX_MISMATCH" };
    }
    if (type === "GTIN-14" && !key.slice(1).startsWith(gcp)) {
      return { valid: false, code: "PREFIX_MISMATCH" };
    }
  }

  return { valid: true, normalized: key };
}

