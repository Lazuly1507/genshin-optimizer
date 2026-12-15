import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Regression guards for beta display bugs reported by James:
// - Tiên Âm Cadence showed 7 identical "Dendro DMG Bonus" rows (shared node
//   mutated by infoMut per element).
// - Zhongli RES shred showed 8 blank-label rows, Empyrean RES showed raw
//   fractions (-0.052) instead of percents.
// - Pingmo/Qingping iconSide pointed at a 404 Lunaris avatarside asset.
// - Stat field labels were English-only (KeyMap) in the Vietnamese UI.
const repoRoot = join(__dirname, "..", "..", "..");
const read = (rel: string) => readFileSync(join(repoRoot, rel), "utf8");
const json = (rel: string) => JSON.parse(read(rel));
const langs = ["vi", "en", "chs"];

describe("beta display fixes", () => {
  it("Tiên Âm Cadence: fresh node per element, single localized display row", () => {
    const sheet = read(
      "libs/gi/sheets/src/Weapons/Polearm/BetaPoleCarpio/index.tsx",
    );
    expect(sheet).not.toContain("{ ...cadenceDmg_ }");
    expect(sheet).not.toContain("{ ...teamCadenceDmg_ }");
    expect(sheet).not.toMatch(/allElementKeys\.map\(\(ele\) => \(\{\s*node: infoMut/);
    expect(sheet).toContain("makeCadenceDmg_()");
    expect(sheet).toContain("makeTeamCadenceDmg_()");
    expect(sheet).toContain("{ node: cadenceDmgDisp }");
    expect(sheet).toContain("{ node: teamCadenceDmgDisp }");
    // R1/R5 Cadence values stay 20% / 48%
    expect(sheet).toContain("const cadenceArr = [-1, 0.2, 0.27, 0.34, 0.41, 0.48]");
    for (const lang of langs) {
      const loc = json(
        `libs/gi/localization/assets/locales/${lang}/weapon_BetaPoleCarpio.json`,
      );
      expect(loc.betaUi.cadenceEleDmg.length).toBeGreaterThan(0);
    }
    const vi = json(
      "libs/gi/localization/assets/locales/vi/weapon_BetaPoleCarpio.json",
    );
    expect(vi.betaUi.cadenceEleDmg).toBe("Buff sát thương Nguyên Tố");
  });

  it("Ganyu beta elemental DMG: fresh node per element, no shared spread", () => {
    const sheet = read("libs/gi/sheets/src/Characters/Ganyu/index.tsx");
    expect(sheet).not.toContain("{ ...betaEleDmg_ }");
    expect(sheet).toContain("makeBetaEleDmg_()");
  });

  it("Zhongli RES shred: one localized percent row, no blank 8-row fields", () => {
    const sheet = read("libs/gi/sheets/src/Characters/Zhongli/index.tsx");
    expect(sheet).not.toContain("Object.values(nodesSkill)");
    expect(sheet).not.toContain("Object.values(nodesEmpyreanRes)");
    expect(sheet).not.toContain("{ ...empyreanResValue }");
    expect(sheet).toContain("{ node: skillResDisp }");
    expect(sheet).toContain("{ node: empyreanResDisp }");
    expect(sheet).toMatch(/skillResDisp = infoMut\(makeSkillRes_\(\), \{[^}]*unit: '%'/s);
    expect(sheet).toMatch(/empyreanResDisp = infoMut\(makeEmpyreanRes_\(\), \{[^}]*unit: '%'/s);
    for (const lang of langs) {
      const loc = json(
        `libs/gi/localization/assets/locales/${lang}/char_Zhongli.json`,
      );
      expect(loc.betaUi.skillResShred.length).toBeGreaterThan(0);
      expect(loc.betaUi.empyreanResShred.length).toBeGreaterThan(0);
    }
    const vi = json("libs/gi/localization/assets/locales/vi/char_Zhongli.json");
    expect(vi.betaUi.skillResShred).toContain("Giảm kháng");
  });

  it("Xianyun Grand Accord RES: localized label with percent unit", () => {
    const sheet = read("libs/gi/sheets/src/Characters/Xianyun/index.tsx");
    expect(sheet).toMatch(/infoMut\(grandResNode\(ele\), \{[^}]*unit: '%'/s);
    for (const lang of langs) {
      const loc = json(
        `libs/gi/localization/assets/locales/${lang}/char_Xianyun.json`,
      );
      expect(loc.betaUi.grandResField.length).toBeGreaterThan(0);
    }
  });

  it("Pingmo/Qingping iconSide reuses avatar icon, no 404 avatarside URL", () => {
    for (const key of ["Pingmo", "Qingping"]) {
      const asset = read(`libs/gi/assets/src/gen/chars/${key}/index.ts`);
      expect(asset).not.toContain("avatarside/UI_AvatarIcon_Side");
      expect(asset).toContain("const iconSide = icon");
      expect(asset).toContain(
        `https://api.lunaris.moe/data/assets/avataricon/UI_AvatarIcon_${key}.webp`,
      );
    }
    const gen = read("tools/lunaris-sync/scripts/gen-go-beta.py");
    expect(gen).toContain('"iconSide": f"UI_AvatarIcon_{key}"');
  });

  it("stat labels localized via statKey_gen in resolveInfo", () => {
    const resolve = read("libs/gi/ui/src/util/resolveInfo.tsx");
    expect(resolve).toContain("localizedStatPaths");
    expect(resolve).toContain('<Translate ns="statKey_gen" key18={path} />');
    const keySets = langs.map(
      (lang) =>
        new Set(
          Object.keys(
            json(`libs/gi/dm-localization/assets/locales/${lang}/statKey_gen.json`),
          ),
        ),
    );
    for (const key of [
      "dendro_dmg_",
      "pyro_enemyRes_",
      "physical_enemyRes_",
      "all_dmg_",
      "enemyDefRed_",
      "atk_",
    ]) {
      for (const set of keySets) expect(set.has(key)).toBe(true);
      expect(resolve).toContain(`'${key}'`);
    }
    const vi = json("libs/gi/dm-localization/assets/locales/vi/statKey_gen.json");
    expect(vi.dendro_dmg_).toBe("Tăng ST Nguyên Tố Thảo");
    expect(vi.pyro_enemyRes_).toContain("Kháng");
    expect(vi.atk_).toBe("Tấn Công");
  });

  it("no beta sheet mutates one shared node per element in display fields", () => {
    const betaSheets = [
      "Characters/Xiao/index.tsx",
      "Characters/Zhongli/index.tsx",
      "Characters/Chongyun/index.tsx",
      "Characters/Ganyu/index.tsx",
      "Characters/Keqing/index.tsx",
      "Characters/HuTao/index.tsx",
      "Characters/Yanfei/index.tsx",
      "Characters/Yelan/index.tsx",
      "Characters/Shenhe/index.tsx",
      "Characters/Xianyun/index.tsx",
      "Weapons/Polearm/BetaPoleCarpio/index.tsx",
      "Weapons/Polearm/BetaPoleJiegui/index.tsx",
    ];
    for (const rel of betaSheets) {
      const sheet = read(`libs/gi/sheets/src/${rel}`);
      expect(sheet, rel).not.toMatch(
        /allElement\w*\.map\([^)]*=>\s*\(\{\s*node:\s*infoMut\(/,
      );
    }
  });
});
