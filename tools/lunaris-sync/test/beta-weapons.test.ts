import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Guards the two beta polearms (Lunaris 13518/13519) integrated into the
// full frontend: registration, stats, localization, no hardcoded UI text.
const repoRoot = join(__dirname, "..", "..", "..");
const read = (rel: string) => readFileSync(join(repoRoot, rel), "utf8");
const json = (rel: string) => JSON.parse(read(rel));

const weapons = [
  {
    key: "BetaPoleCarpio",
    icon: "UI_EquipIcon_Pole_Carpio",
    base: 47.537,
    curve: "GROW_CURVE_ATTACK_302",
    subType: "critRate_",
    subBase: 0.048,
    numbers: ["20", "25", "30", "35", "40", "27", "34", "41", "48"],
  },
  {
    key: "BetaPoleJiegui",
    icon: "UI_EquipIcon_Pole_Jiegui",
    base: 42.7352,
    curve: "GROW_CURVE_ATTACK_305",
    subType: "critDMG_",
    subBase: 0.24,
    numbers: ["16", "20", "24", "28", "32", "0.7", "0.875", "1.05", "1.225", "1.4", "42", "49", "56"],
  },
];
const langs = ["vi", "en", "chs"];

describe("beta polearms 13518/13519", () => {
  it("registered in consts, polearm sheets and assets (CDN icon)", () => {
    const consts = read("libs/gi/consts/src/weapon.ts");
    const polearmIndex = read("libs/gi/sheets/src/Weapons/Polearm/index.ts");
    const assetsIndex = read("libs/gi/assets/src/gen/weapons/index.ts");
    for (const w of weapons) {
      expect(consts).toContain(`'${w.key}'`);
      expect(polearmIndex).toContain(w.key);
      expect(assetsIndex).toContain(w.key);
      const asset = read(`libs/gi/assets/src/gen/weapons/${w.key}/index.ts`);
      expect(asset).toContain(
        `https://api.lunaris.moe/data/assets/weaponicon/${w.icon}.webp`,
      );
      expect(
        existsSync(
          join(
            repoRoot,
            `libs/gi/sheets/src/Weapons/Polearm/${w.key}/index.tsx`,
          ),
        ),
      ).toBe(true);
    }
  });

  it("allStat stats match Lunaris Lv90 (674/22.1% CR, 476/110.3% CD)", () => {
    const allStat = json("libs/gi/stats/src/allStat_gen.json");
    const curves = allStat.weapon.expCurve;
    for (const w of weapons) {
      const data = allStat.weapon.data[w.key];
      expect(data.weaponType).toBe("polearm");
      expect(data.rarity).toBe(5);
      expect(data.mainStat).toEqual({
        type: "atk",
        base: w.base,
        curve: w.curve,
      });
      expect(data.subStat.type).toBe(w.subType);
      expect(data.subStat.base).toBe(w.subBase);
      const atk90 =
        w.base * curves[w.curve][90] + data.ascensionBonus.atk[6];
      const sub90 = w.subBase * curves[data.subStat.curve][90] * 100;
      if (w.key === "BetaPoleCarpio") {
        expect(Math.round(atk90)).toBe(674);
        expect(sub90).toBeCloseTo(22.1, 0);
      } else {
        expect(Math.round(atk90)).toBe(476);
        expect(sub90).toBeCloseTo(110.3, 0);
      }
    }
  });

  it("names + passive descriptions R1-R5 exist in vi/en/chs with numbers", () => {
    for (const w of weapons) {
      for (const lang of langs) {
        const names = json(
          `libs/gi/dm-localization/assets/locales/${lang}/weaponNames_gen.json`,
        );
        expect(names[w.key], `${lang} name ${w.key}`).toContain("BETA");
        const gen = json(
          `libs/gi/dm-localization/assets/locales/${lang}/weapon_${w.key}_gen.json`,
        );
        expect(gen.name).toContain("BETA");
        expect(gen.passiveName.length).toBeGreaterThan(0);
        const allText = [0, 1, 2, 3, 4]
          .map((i) => gen.passiveDescription[String(i)]["0"])
          .join(" ");
        for (const n of w.numbers) expect(allText).toContain(n);
      }
    }
  });

  it("conditional labels localized vi/en/chs, no hardcoded display strings", () => {
    for (const w of weapons) {
      const sheet = read(
        `libs/gi/sheets/src/Weapons/Polearm/${w.key}/index.tsx`,
      );
      const hardcoded = sheet
        .split("\n")
        .filter((line) =>
          /\b(?:name|text):\s*(['`])((?:(?!\1).)*)\1/.test(line),
        )
        .filter((line) => /[A-Za-zÀ-ỹ]/.test(line));
      expect(hardcoded, `${w.key} hardcoded`).toEqual([]);
      const keys = [...sheet.matchAll(/trm\('(betaUi\.[^']+)'\)/g)].map(
        (m) => m[1],
      );
      expect(keys.length).toBeGreaterThan(0);
      for (const lang of langs) {
        const loc = json(
          `libs/gi/localization/assets/locales/${lang}/weapon_${w.key}.json`,
        );
        for (const k of keys) {
          const value = k
            .split(".")
            .reduce((acc: any, part) => acc?.[part], loc);
          expect(
            typeof value === "string" && value.length > 0,
            `${lang} ${w.key} ${k}`,
          ).toBe(true);
        }
      }
    }
  });

  it("easy-frontend data has each beta polearm exactly once, Beta status", () => {
    const data = json("apps/easy-frontend/src/data.json");
    for (const w of weapons) {
      const hits = data.weapons.filter((x: any) => x.key === w.key);
      expect(hits).toHaveLength(1);
      expect(hits[0].status).toBe("beta");
      expect(hits[0].name).toContain("BETA");
    }
    expect(
      data.weapons.some((x: any) => x.key === "beta-13518" || x.key === "beta-13519"),
    ).toBe(false);
  });
});
