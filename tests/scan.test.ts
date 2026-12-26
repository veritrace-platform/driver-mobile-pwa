import { describe, expect, it } from "vitest";
import { formatGln, normalizeScannedGln, validateGln } from "@/lib/gs1/gln";
import {
  formatSscc,
  normalizeScannedSscc,
  parseAndValidateSscc,
} from "@/lib/gs1/sscc";

const SSCC = "089300010000000018";
const GLN = "8930001000025";
const FNC1 = String.fromCharCode(29);

describe("scanned SSCC", () => {
  it.each([
    ["the bare key", SSCC],
    ["a GS1-128 scan", `]C100${SSCC}`],
    ["a GS1-128 scan with FNC1", `${FNC1}00${SSCC}`],
    ["the human-readable form", `(00)${SSCC}`],
    ["a Digital Link", `https://id.example.com/00/${SSCC}?linkType=all`],
    ["spaces typed by hand", "0 8930001 000000001 8"],
  ])("reads %s", (_, raw) => {
    expect(normalizeScannedSscc(raw)).toBe(SSCC);
  });

  it("refuses other barcodes and wrong check digits", () => {
    expect(normalizeScannedSscc("8930001000025")).toBeNull();
    expect(parseAndValidateSscc("089300010000000019")).toEqual({
      valid: false,
      code: "CHECK_DIGIT",
    });
  });

  it("groups the key for reading", () => {
    expect(formatSscc(SSCC)).toBe("0 8930001 000000001 8");
  });
});

describe("scanned GLN", () => {
  it.each([
    ["the bare key", GLN],
    ["AI 414", `]C1414${GLN}`],
    ["the human-readable form", `(414)${GLN}`],
    ["a Digital Link", `https://id.example.com/414/${GLN}`],
  ])("reads %s", (_, raw) => {
    expect(normalizeScannedGln(raw)).toBe(GLN);
  });

  it("validates and groups the key", () => {
    expect(validateGln(GLN).valid).toBe(true);
    expect(formatGln(GLN)).toBe("8930001 00002 5");
  });
});
