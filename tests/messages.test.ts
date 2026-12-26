import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import vi from "@/messages/vi.json";

type Messages = { [key: string]: string | Messages };

function flatten(messages: Messages, prefix = ""): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [key, value] of Object.entries(messages)) {
    if (typeof value === "string") {
      entries.set(prefix + key, value);
      continue;
    }
    for (const [childKey, child] of flatten(value, `${prefix}${key}.`)) {
      entries.set(childKey, child);
    }
  }
  return entries;
}

/** Names of the arguments and tags of a message, plural branches included. */
const argumentsOf = (message: string) =>
  [
    ...new Set(
      [...message.matchAll(/\{(\w+)[},]|<(\w+)>/g)].map(
        (match) => match[1] ?? match[2],
      ),
    ),
  ].sort();

const VIETNAMESE = /[À-ỹĐđ]/;
const SOURCES = path.resolve(import.meta.dirname, "../src");

describe("messages", () => {
  const english = flatten(en);
  const vietnamese = flatten(vi);

  it("exist in both languages", () => {
    expect([...english.keys()].sort()).toEqual([...vietnamese.keys()].sort());
  });

  it("take the same arguments in both languages", () => {
    const differing = [...english.keys()].filter(
      (key) =>
        argumentsOf(english.get(key) ?? "").join() !==
        argumentsOf(vietnamese.get(key) ?? "").join(),
    );
    expect(differing).toEqual([]);
  });

  it("are English in the English catalog", () => {
    expect(
      [...english.values()].filter((text) => VIETNAMESE.test(text)),
    ).toEqual([]);
  });

  it("are not written into the components", () => {
    // The language switch names each language in that language.
    const allowed = /"Tiếng Việt"/g;
    const offenders = readdirSync(SOURCES, {
      recursive: true,
      encoding: "utf8",
    })
      .filter((file) => /\.tsx?$/.test(file))
      .flatMap((file) =>
        readFileSync(path.join(SOURCES, file), "utf8")
          .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "")
          .replace(allowed, "")
          .split("\n")
          .filter((line) => VIETNAMESE.test(line))
          .map((line) => `${file}: ${line.trim()}`),
      );
    expect(offenders).toEqual([]);
  });
});
