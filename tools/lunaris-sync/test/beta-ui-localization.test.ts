import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Guards the beta UI strings (conditional names, state names, field text)
// against hardcoded English creeping back into the sheets. Every beta
// label must go through ct.ch('beta.*' | 'betaUi.*') with vi/en/chs keys.
const repoRoot = join(__dirname, "..", "..", "..");
const sheetsDir = join(repoRoot, "libs/gi/sheets/src/Characters");
const localeDir = join(repoRoot, "libs/gi/localization/assets/locales");

const betaOld = [
  "Xiao",
  "Zhongli",
  "Chongyun",
  "Ganyu",
  "Keqing",
  "HuTao",
  "Yanfei",
  "Yelan",
  "Shenhe",
  "Xianyun",
];
const betaNew = ["Pingmo", "Qingping"];
const langs = ["vi", "en", "chs"];

function readSheet(rel: string) {
  return readFileSync(join(sheetsDir, rel), "utf8");
}

function loadLocale(lang: string, key: string) {
  const path = join(localeDir, lang, `char_${key}.json`);
  expect(existsSync(path), `${lang}/char_${key}.json exists`).toBe(true);
  return JSON.parse(readFileSync(path, "utf8"));
}

function getPath(obj: Record<string, unknown>, dotted: string) {
  return dotted
    .split(".")
    .reduce<unknown>(
      (acc, part) =>
        acc && typeof acc === "object"
          ? (acc as Record<string, unknown>)[part]
          : undefined,
      obj,
    );
}

function betaKeysIn(source: string): string[] {
  return [...source.matchAll(/ct\.ch\(['"]((?:beta|betaUi)\.[^'"]+)['"]\)/g)].map(
    (m) => m[1],
  );
}

// Display literals: name:/text: followed by a quoted string containing
// letters. Allowlist: purely numeric interpolations like `${uses}`.
function hardcodedDisplayStrings(source: string): string[] {
  const hits: string[] = [];
  for (const line of source.split("\n")) {
    const m = line.match(/\b(?:name|text):\s*(['`])((?:(?!\1).)*)\1/);
    if (m && /[A-Za-zÀ-ỹ]/.test(m[2].replace(/\$\{[^}]*\}/g, "")))
      hits.push(line.trim());
  }
  return hits;
}

describe("beta UI localization", () => {
  it("beta.ts and beta character sheets have no hardcoded display strings", () => {
    expect(hardcodedDisplayStrings(readSheet("beta.ts"))).toEqual([]);
    for (const key of [...betaOld, ...betaNew]) {
      expect(
        hardcodedDisplayStrings(readSheet(`${key}/index.tsx`)),
        `${key} sheet hardcoded strings`,
      ).toEqual([]);
    }
  });

  it("shared beta.* keys exist in vi/en/chs for every beta-modified character", () => {
    const sharedKeys = betaKeysIn(readSheet("beta.ts"));
    expect(sharedKeys.length).toBeGreaterThan(0);
    for (const key of betaOld) {
      for (const lang of langs) {
        const loc = loadLocale(lang, key);
        for (const shared of sharedKeys) {
          const value = getPath(loc, shared);
          expect(
            typeof value === "string" && value.length > 0,
            `${lang} ${key} ${shared}`,
          ).toBe(true);
        }
      }
    }
  });

  it.each(betaOld)("%s betaUi.* keys exist in vi/en/chs", (key) => {
    const keys = betaKeysIn(readSheet(`${key}/index.tsx`));
    expect(keys.length, `${key} uses beta localization keys`).toBeGreaterThan(
      0,
    );
    for (const lang of langs) {
      const loc = loadLocale(lang, key);
      for (const k of keys) {
        const value = getPath(loc, k);
        expect(
          typeof value === "string" && value.length > 0,
          `${lang} ${key} ${k}`,
        ).toBe(true);
      }
    }
  });

  it("Vietnamese beta labels use settled terminology, no English leftovers", () => {
    const banned = [
      "Accord",
      "Umbra",
      "Blood Blossom",
      "stack(s)",
      "seal(s)",
      "hit(s)",
      "Feathered",
      "Empyrean",
      "Spirit Blade",
      "Frostflake",
      "Thunderbrand",
      "Scarlet",
      "Breakthrough",
      "Icy Quill",
      "Starwicker",
      "Driftcloud",
      "Enlightened",
      "Paramita",
      "passive",
      "off-field",
      "not modeled",
      "Beta-modified",
    ];
    for (const key of betaOld) {
      const loc = loadLocale("vi", key);
      const text = [
        ...Object.values(loc.beta ?? {}),
        ...Object.values(loc.betaUi ?? {}),
      ].join(" ");
      for (const word of banned) {
        expect(text.includes(word), `vi ${key} contains "${word}"`).toBe(false);
      }
    }
    const huTao = loadLocale("vi", "HuTao");
    expect(huTao.betaUi.c1Cond).toBe(
      "Tiểu Hợp Nghi: số tầng Điệp Ảnh tiêu hao",
    );
    expect(huTao.beta.accordName).toContain("Tiểu Hợp Nghi");
    expect(huTao.beta.grandAccordName).toContain("Đại Hợp Nghi");
  });
});
