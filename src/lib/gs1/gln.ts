import { type Gs1ValidationResult, validateGs1Key } from "./check-digit";

const SYMBOLOGY_PREFIX = /^\](?:C1|d2|e0|Q3)/;
const DIGITAL_LINK_GLN = /\/414\/([0-9]{13})(?:[/?#]|$)/;
const FNC1_CHAR = String.fromCharCode(29);

export function normalizeScannedGln(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const dlMatch = DIGITAL_LINK_GLN.exec(trimmed);
  if (dlMatch?.[1]) {
    return dlMatch[1];
  }

  let cleaned = trimmed.replace(SYMBOLOGY_PREFIX, "");
  while (cleaned.startsWith(FNC1_CHAR)) {
    cleaned = cleaned.slice(1);
  }
  cleaned = cleaned.replace(/\s+/g, "");

  if (/^[0-9]{13}$/.test(cleaned)) {
    return cleaned;
  }

  const bracketed = /^\(414\)([0-9]{13})$/.exec(cleaned);
  if (bracketed?.[1]) {
    return bracketed[1];
  }

  if (cleaned.startsWith("414") && /^[0-9]{16}$/.test(cleaned)) {
    return cleaned.slice(3, 16);
  }

  return null;
}

export function validateGln(gln: string, gcp?: string): Gs1ValidationResult {
  return validateGs1Key(gln, "GLN", gcp);
}

export function formatGln(gln: string): string {
  if (gln.length !== 13) {
    return gln;
  }
  return `${gln.slice(0, 7)} ${gln.slice(7, 12)} ${gln.slice(12)}`;
}

