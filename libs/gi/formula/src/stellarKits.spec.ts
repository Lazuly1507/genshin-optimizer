import type { CharacterKey, WeaponKey } from "@genshin-optimizer/gi/consts";
import {
  conditionalEntries,
  enemy,
  enemyDebuff,
  own,
  ownBuff,
  percent,
} from "./data/util";
import { formulaCatalog } from "./formulaCatalog";
import { genshinCalculatorWithEntries } from "./index";
import {
  artifactsData,
  charData,
  pandoContextEntries,
  teamData,
  weaponData,
  withMember,
} from "./util";

/**
 * M3.7d — the twelve Stellar kits on the M3.7a pipeline, real kits and
 * real numbers, mirroring `lunarKits.spec.ts`. Expected hits are
 * assembled here from WR `special.ts` (`libs/gi/wr/src/reaction/`), not
 * copied from `formula.special`:
 *
 *   (MV x stat x (1 + <variant>_mult_)
 *      x (1 + 6EM/(EM+2000) + <variant>_dmg_) x (1 + <variant>_baseDmg_)
 *    + <variant>_dmgInc + <variant>_directDmgInc)
 *   x CRIT x (1 + <variant>_specialDmg_) x transDef x <resist>_resMulti
 *
 * Polestar / Stellar `_mult_` is NOT migrated, so the direct multiplier
 * is exactly 1 and is asserted as such; WR `transDef` (~0.99999) is the
 * recorded gap (KNOWN-DIVERGENCES.md), omitted below with DEF
 * independence asserted directly. Finals and bucket totals are read
 * from the graph; what is pinned is that each writer landed in its own
 * bucket exactly once, listing-local overlays (Sandrone C2 beam,
 * Wriothesley C1/C6) reach only their attached hits, Valeriy's
 * Electro-only CRIT DMG never reaches the Cryo half, Stellar-Conduct
 * indirect stays the structural 0, and the M3.6 Stellar Swirl indirect
 * flats (Vodyanitsa A4, Qiqi C6, Mizuki C1) still land once — now in
 * the direct hits too, through the same plain `trans.dmgInc` writer.
 * Vodyanitsa's A4 scales above an HP threshold no-artifact HP does not
 * cross, so her seat carries a flat premod HP entry; everything else
 * is the real kit.
 */
const weapon: Partial<Record<CharacterKey, WeaponKey>> = {
  Sandrone: "FavoniusGreatsword",
  Mitya: "FavoniusCodex",
  Odette: "FavoniusSword",
  TravelerCryo: "FavoniusSword",
  Vesna: "FavoniusSword",
  Vodyanitsa: "FavoniusCodex",
  Valeriy: "FavoniusSword",
  Wriothesley: "FavoniusCodex",
  Qiqi: "FavoniusSword",
  YumemizukiMizuki: "FavoniusCodex",
  Cyno: "FavoniusLance",
  YaeMiko: "FavoniusCodex",
  Nahida: "FavoniusCodex",
};
type Member = {
  key: CharacterKey;
  c?: number;
  conds?: Record<string, number>;
  hp?: number;
  arts?: Parameters<typeof artifactsData>[0];
};
type Opts = {
  crit?: "crit" | "nonCrit" | "avg";
  res?: number;
  enemyLvl?: number;
  defRed?: number;
  active?: string;
};
function build(members: Member[], opts: Opts = {}) {
  const keys = members.map((_, i) => String(i));
  return genshinCalculatorWithEntries([
    ...teamData(keys as never),
    ...members.flatMap((m, i) =>
      withMember(
        String(i) as never,
        ...charData({
          key: m.key,
          level: 90,
          talent: { auto: 10, skill: 10, burst: 10 },
          ascension: 6,
          constellation: m.c ?? 6,
        }),
        ...weaponData({
          key: weapon[m.key]!,
          level: 90,
          ascension: 6,
          refinement: 1,
          location: m.key,
          lock: false,
        }),
        ...artifactsData(m.arts ?? []),
        ...(m.hp ? [ownBuff.premod.hp.add(m.hp)] : []),
      ),
    ),
    ...members.flatMap((m, i) =>
      Object.entries(m.conds ?? {}).map(([name, value]) =>
        conditionalEntries(
          m.key as never,
          String(i) as never,
          null,
        )(name, value),
      ),
    ),
    ...pandoContextEntries({
      memberKeys: keys as never,
      activeMember: (opts.active ?? "0") as never,
    }),
    enemyDebuff.reaction.cata.add(""),
    enemyDebuff.reaction.amp.add(""),
    enemyDebuff.common.lvl.add(opts.enemyLvl ?? 90),
    enemyDebuff.common.preRes.add(opts.res ?? 0.1),
    ...(opts.defRed
      ? [enemyDebuff.common.defRed_.add(percent(opts.defRed))]
      : []),
    ownBuff.common.critMode.add(opts.crit ?? "nonCrit"),
  ]);
}
type Calc = ReturnType<typeof build>;
const at = (calc: Calc, src = "0") => calc.withTag({ src });
function listing(calc: Calc, name: string) {
  const read = calc
    .listFormulas(own.listing.formulas)
    .find((x) => (x.tag as { name?: string }).name === name);
  if (!read) throw new Error(`no listing ${name}`);
  return read;
}
const hit = (calc: Calc, name: string) =>
  calc.compute(listing(calc, name)).val as number;
function indirect(calc: Calc, trans: string) {
  const read = calc.listFormulas(own.listing.formulas).find((x) => {
    const t = x.tag as Record<string, string>;
    return t["q"] === "transCrit" && t["trans"] === trans;
  });
  if (!read) throw new Error(`no indirect ${trans}`);
  return calc.compute(read).val as number;
}
const curve6 = (em: number) => 1 + (6 * em) / (em + 2000);

/** WR assembly from graph reads, in the listing's own name context. */
function wrHit(
  calc: Calc,
  name: string,
  trans: string,
  ele: string,
  directMulti: number,
) {
  const c = calc.withTag({ trans, ele, name });
  const g = (node: never) => c.compute(node).val as number;
  const base = calc.withTag({ name }).compute(own.formula.base).val as number;
  return {
    base,
    transMulti: g(own.reaction.transMulti as never),
    baseDmg_: g(own.trans.baseDmg_ as never),
    specialDmg_: g(own.trans.specialDmg_ as never),
    dmgInc: g(own.trans.dmgInc as never),
    directDmgInc: g(own.trans.directDmgInc as never),
    value:
      (base *
        directMulti *
        g(own.reaction.transMulti as never) *
        (1 + g(own.trans.baseDmg_ as never)) +
        g(own.trans.dmgInc as never) +
        g(own.trans.directDmgInc as never)) *
      (1 + g(own.trans.specialDmg_ as never)) *
      g(enemy.common.postRes as never),
  };
}

const transRead = (calc: Calc, name: string, trans: string, ele: string) =>
  calc.withTag({ trans, ele, name });
/** Indirect delta of a plain dmgInc flat: flat x (1 + special) x RES. */
function flatDelta(calc: Calc, trans: string, ele: string, dmgInc: number) {
  const c = transRead(calc, trans, trans, ele);
  return (
    dmgInc *
    (1 + (c.compute(own.trans.specialDmg_).val as number)) *
    (c.compute(enemy.common.postRes).val as number)
  );
}

describe("M3.7d Stellar kits (real kits, WR assembly)", () => {
  test("Sandrone C2 beam CRIT DMG: five beam hits, no sweep/prism/indirect leak", () => {
    // The M3.7c warning: WR `beamAddl` is plain critDMG_ on the talent
    // beam and the four Stellar beam hits; the Stellar copy carries no
    // move tag, or the reaction CRIT read (move erased) would drop it.
    for (const [rad, trans, beam, c6, prism] of [
      [
        1,
        "stellarconduct",
        "charged_beamStellarDmg",
        "c6_dmg2",
        "skill_prismStellarDmg",
      ],
      [2, "stellarswirl", "charged_beamSsDmg", "c6_ssDmg", "skill_prismSsDmg"],
    ] as const) {
      const team: Member[] = [
        {
          key: "Sandrone",
          conds: {
            a0StellarRadianceSc: rad,
            c2Stacks: 3,
            c1Decoding: 1,
            a1Decoding: 1,
          },
        },
      ];
      const calc = at(build(team));
      const crit = at(build(team, { crit: "crit" }));
      expect(calc.compute(own.final.critDMG_).val).toBeCloseTo(0.5, 9);
      const w = wrHit(calc, beam, trans, "cryo", 1);
      const em = calc.compute(own.final.eleMas).val as number;
      // C1 Decoding is real Reaction Bonus (+0.3 inside the 6EM curve),
      // A0 in baseDmg_, C6 own 0.2 in specialDmg_; Polestar _mult_ = 1.
      expect(w.transMulti).toBeCloseTo(curve6(em) + 0.3, 9);
      expect(w.baseDmg_).toBeGreaterThan(0);
      expect(w.specialDmg_).toBeCloseTo(0.2, 9);
      expect(
        transRead(calc, beam, trans, "cryo").compute(own.trans.directMulti).val,
      ).toBe(1);
      expect(hit(calc, beam)).toBeCloseTo(w.value, 4);
      // C2 + 3 stacks: trans CRIT DMG 1.5 on the beam hits only.
      for (const name of [beam, c6])
        expect(
          transRead(calc, name, trans, "cryo").compute(own.trans.critDMG_).val,
        ).toBeCloseTo(1.5, 9);
      expect(
        transRead(calc, prism, trans, "cryo").compute(own.trans.critDMG_).val,
      ).toBeCloseTo(0.5, 9);
      // Crit = x2.5 on talent beam + Stellar beam + C6 beam, x1.5 on
      // the ordinary sweep (no overlay in WR).
      for (const name of ["charged_beamDmg", beam, c6])
        expect(hit(crit, name)).toBeCloseTo(hit(calc, name) * 2.5, 3);
      expect(hit(crit, "charged_sweepDmg")).toBeCloseTo(
        hit(calc, "charged_sweepDmg") * 1.5,
        3,
      );
      // Indirect: Stellar-Conduct is the structural 0; Stellar Swirl
      // crits at her plain 0.5, never the beam 1.5.
      expect(indirect(calc, "stellarconduct")).toBe(0);
      expect(indirect(crit, "stellarswirl")).toBeCloseTo(
        indirect(calc, "stellarswirl") * 1.5,
        3,
      );
    }
  });

  test("SC Electro: Mitya buckets, Valeriy flat + Electro-only CRIT, no DEF", () => {
    const val: Member = {
      key: "Valeriy",
      conds: {
        a0StellarRadianceSc: 1,
        chargedOffensive: 1,
        c6Hit: 1,
        a4Momentum: 100,
      },
    };
    const mitya: Member = { key: "Mitya", conds: { a0StellarRadianceSc: 1 } };
    const solo = at(build([mitya]));
    const w0 = wrHit(
      solo,
      "charged_detonationStellarDmg",
      "stellarconduct",
      "electro",
      1,
    );
    // No Reaction Bonus writer: the curve alone; A0 baseDmg_, C6 team
    // specialDmg_ 0.2 (self included in WR).
    expect(w0.transMulti).toBeCloseTo(curve6(100), 9);
    expect(w0.baseDmg_).toBeCloseTo(0.028, 9);
    expect(w0.specialDmg_).toBeCloseTo(0.2, 9);
    expect(hit(solo, "charged_detonationStellarDmg")).toBeCloseTo(w0.value, 4);

    const calc = at(build([mitya, val]));
    const w = wrHit(
      calc,
      "charged_detonationStellarDmg",
      "stellarconduct",
      "electro",
      1,
    );
    // Valeriy charged + A4 plain stellarconduct_dmgInc reaches the
    // active member's direct hit once, outside the curve/baseDmg_.
    expect(w.dmgInc).toBeGreaterThan(0);
    expect(w.directDmgInc).toBe(0);
    expect(hit(calc, "charged_detonationStellarDmg")).toBeCloseTo(w.value, 3);
    // WR stellarconduct_electro_critDMG_ +0.4 (and electro CRIT Rate
    // +0.1) on the Electro half.
    const t = transRead(
      calc,
      "charged_detonationStellarDmg",
      "stellarconduct",
      "electro",
    );
    expect(t.compute(own.trans.critDMG_).val).toBeCloseTo(1.284, 9);
    expect(t.compute(own.trans.critRate_).val).toBeCloseTo(0.15, 9);
    // DEF ignored exactly; the flat invents no indirect Stellar-Conduct.
    expect(
      hit(
        at(build([mitya, val], { enemyLvl: 100, defRed: 0.6 })),
        "charged_detonationStellarDmg",
      ),
    ).toBeCloseTo(w.value, 3);
    expect(indirect(calc, "stellarconduct")).toBe(0);

    // Same Valeriy, Cryo active: the flat lands, the Electro CRIT does
    // not — Sandrone's beam CRIT is her own C2 0.9 either way.
    const sand: Member = { key: "Sandrone", conds: { a0StellarRadianceSc: 1 } };
    const cryo = at(build([sand, val]));
    const cw = wrHit(
      cryo,
      "charged_beamStellarDmg",
      "stellarconduct",
      "cryo",
      1,
    );
    expect(cw.dmgInc).toBeCloseTo(w.dmgInc, 6);
    expect(hit(cryo, "charged_beamStellarDmg")).toBeCloseTo(cw.value, 3);
    const ct = transRead(
      cryo,
      "charged_beamStellarDmg",
      "stellarconduct",
      "cryo",
    );
    expect(ct.compute(own.trans.critDMG_).val).toBeCloseTo(0.9, 9);
    expect(ct.compute(own.trans.critRate_).val).toBeCloseTo(0.242, 9);
    expect(indirect(cryo, "stellarconduct")).toBe(0);
  });

  test("Odette SC/SS Cryo + TravelerCryo: dmg_ / base / special, C6 team half stacks on her", () => {
    for (const [rad, trans, name] of [
      [1, "stellarconduct", "skill_codaStellarconductDmg"],
      [2, "stellarswirl", "skill_codaStellarswirlDmg"],
    ] as const) {
      const calc = at(
        build([
          {
            key: "Odette",
            conds: { a0StellarRadiance: rad, burst: 1, a1TeamSplendor: 5 },
          },
        ]),
      );
      const w = wrHit(calc, name, trans, "cryo", 1);
      expect(calc.compute(own.final.eleMas).val).toBe(0);
      // Burst + A1 self Reaction Bonus inside the curve (EM 0), A0
      // baseDmg_, C6 special 0.45 (M3.7d fixup): WR c6Team is plain
      // teamBuff with no target guard (sheets Odette:308-320/524) and
      // the wording elevates Splendor-affected characters by 25% plus
      // an additional 20% for Odette, who receives Splendor herself.
      expect(w.transMulti).toBeCloseTo(2.52, 9);
      expect(w.baseDmg_).toBeGreaterThan(0);
      expect(w.specialDmg_).toBeCloseTo(0.45, 9);
      expect(hit(calc, name)).toBeCloseTo(w.value, 3);
      // Splendor off: the 25% team half is gated on it (WR
      // `unequal(condA1TeamSplendor, undefined)`), c6Self 20% is not
      // (WR sheets Odette:321-325, C6 only) — exactly 0.2 remains.
      const off = at(
        build([
          { key: "Odette", conds: { a0StellarRadiance: rad, burst: 1 } },
        ]),
      );
      expect(wrHit(off, name, trans, "cryo", 1).specialDmg_).toBeCloseTo(
        0.2,
        9,
      );
      expect(hit(off, name)).toBeCloseTo(
        wrHit(off, name, trans, "cryo", 1).value,
        3,
      );
      // C5 with Splendor on: neither half exists yet.
      const c5 = at(
        build([
          {
            key: "Odette",
            c: 5,
            conds: { a0StellarRadiance: rad, burst: 1, a1TeamSplendor: 5 },
          },
        ]),
      );
      expect(wrHit(c5, name, trans, "cryo", 1).specialDmg_).toBe(0);
    }
    // Teammate: Sandrone takes Odette's A0 base, A1/C4 dmg_ and C6 team
    // special (+0.25 over her own 0.2).
    const so = at(
      build([
        { key: "Sandrone", conds: { a0StellarRadianceSc: 1 } },
        {
          key: "Odette",
          conds: { a0StellarRadiance: 1, burst: 1, a1TeamSplendor: 5 },
        },
      ]),
    );
    const sw = wrHit(so, "charged_beamStellarDmg", "stellarconduct", "cryo", 1);
    expect(sw.specialDmg_).toBeCloseTo(0.45, 9);
    expect(sw.baseDmg_).toBeGreaterThan(0.1);
    expect(hit(so, "charged_beamStellarDmg")).toBeCloseTo(sw.value, 3);
    // A teammate with no special of her own (TravelerCryo) takes exactly
    // the 25% team half with Splendor on, and nothing with it off.
    for (const [splendor, special] of [
      [5, 0.25],
      [0, 0],
    ] as const) {
      const duo = at(
        build([
          { key: "TravelerCryo", conds: { a0StellarRadiance: 1 } },
          {
            key: "Odette",
            conds: {
              a0StellarRadiance: 1,
              ...(splendor ? { a1TeamSplendor: splendor } : {}),
            },
          },
        ]),
      );
      const tw = wrHit(
        duo,
        "burst_javelinStellarconductDmg",
        "stellarconduct",
        "cryo",
        1,
      );
      expect(tw.specialDmg_).toBeCloseTo(special, 9);
      expect(hit(duo, "burst_javelinStellarconductDmg")).toBeCloseTo(
        tw.value,
        3,
      );
    }

    // TravelerCryo: A0 baseDmg_ ungated, no special of her own, C6
    // frostglow dmg_ is teammates-only Reaction Bonus.
    const trav: Member = {
      key: "TravelerCryo",
      conds: { a0StellarRadiance: 1, lockedPassive: 1, burstFrostglow: 3 },
    };
    const calc = at(build([trav]));
    const w = wrHit(
      calc,
      "burst_javelinStellarconductDmg",
      "stellarconduct",
      "cryo",
      1,
    );
    const em = calc.compute(own.final.eleMas).val as number;
    expect(w.transMulti).toBeCloseTo(curve6(em), 9);
    expect(w.baseDmg_).toBeGreaterThan(0);
    expect(w.specialDmg_).toBe(0);
    expect(hit(calc, "burst_javelinStellarconductDmg")).toBeCloseTo(w.value, 4);
    expect(hit(calc, "lockedPassive_stellarconductDmg1")).toBeCloseTo(
      wrHit(
        calc,
        "lockedPassive_stellarconductDmg1",
        "stellarconduct",
        "cryo",
        1,
      ).value,
      4,
    );
    const sand: Member = { key: "Sandrone", conds: { a0StellarRadianceSc: 1 } };
    const solo = wrHit(
      at(build([sand])),
      "charged_beamStellarDmg",
      "stellarconduct",
      "cryo",
      1,
    );
    const duo = at(build([sand, trav]));
    const dw = wrHit(
      duo,
      "charged_beamStellarDmg",
      "stellarconduct",
      "cryo",
      1,
    );
    expect(dw.transMulti).toBeCloseTo(solo.transMulti + 0.15, 9);
    expect(dw.baseDmg_).toBeGreaterThan(solo.baseDmg_);
    expect(hit(duo, "charged_beamStellarDmg")).toBeCloseTo(dw.value, 3);
  });

  test("SS Anemo: Vesna buckets + Vodyanitsa C6 special / C2 CRIT / A4 flat", () => {
    const vesna: Member = {
      key: "Vesna",
      conds: { a0StellarRadiance: 1, skillArmed: 1, a1Stacks: 3 },
    };
    const solo = at(build([vesna]));
    const w0 = wrHit(
      solo,
      "skill_sword2SpiritStellarswirlDmg",
      "stellarswirl",
      "anemo",
      1,
    );
    // C1 armed Reaction Bonus +0.2 at EM 0, A0 baseDmg_, C6 own 0.2.
    expect(w0.transMulti).toBeCloseTo(1.2, 9);
    expect(w0.baseDmg_).toBeGreaterThan(0);
    expect(w0.specialDmg_).toBeCloseTo(0.2, 9);
    expect(hit(solo, "skill_sword2SpiritStellarswirlDmg")).toBeCloseTo(
      w0.value,
      3,
    );

    const vody = (a4: boolean): Member => ({
      key: "Vodyanitsa",
      hp: 30000,
      conds: { ...(a4 ? { a4LeadVocal: 1 } : {}), skillSong: 1, c2State: 2 },
    });
    const calc = at(build([vesna, vody(true)]));
    const off = at(build([vesna, vody(false)]));
    const w = wrHit(
      calc,
      "skill_sword2SpiritStellarswirlDmg",
      "stellarswirl",
      "anemo",
      1,
    );
    // C6 song team special +0.25, A4 lead flat in plain dmgInc, C2
    // vortex stellarswirl critDMG_ in the standard trans CRIT.
    expect(w.specialDmg_).toBeCloseTo(0.45, 9);
    expect(w.dmgInc).toBeGreaterThan(0);
    expect(hit(calc, "skill_sword2SpiritStellarswirlDmg")).toBeCloseTo(
      w.value,
      3,
    );
    expect(
      transRead(
        calc,
        "skill_sword2SpiritStellarswirlDmg",
        "stellarswirl",
        "anemo",
      ).compute(own.trans.critDMG_).val,
    ).toBeCloseTo(1.1, 9);
    // M3.6 indirect half unregressed: the same flat, exactly once,
    // x(1 + special) x RES — and the direct delta is the same amount.
    const delta = flatDelta(calc, "stellarswirl", "anemo", w.dmgInc);
    expect(
      indirect(calc, "stellarswirl") - indirect(off, "stellarswirl"),
    ).toBeCloseTo(delta, 3);
    expect(
      hit(calc, "skill_sword2SpiritStellarswirlDmg") -
        hit(off, "skill_sword2SpiritStellarswirlDmg"),
    ).toBeCloseTo(delta, 3);
  });

  test("Wriothesley: C1 overlays hit-scoped, hit3 bare, C6 CRIT off hit3", () => {
    const mk = (conds: Record<string, number> = {}) =>
      at(
        build([
          {
            key: "Wriothesley",
            conds: {
              lockRevelation: 1,
              lockStellarRadianceSc: 1,
              a4EdictStacks: 5,
              ...conds,
            },
          },
        ]),
      );
    const names = [
      "a1_hit3",
      "a1_hit5",
      "a1_lusterDmg",
      "c6_hit5",
      "c6_lusterDmg",
    ];
    const none = mk();
    // Locked-passive stellarconduct_dmg_ +0.3 at EM 0 on every hit;
    // C6 fist CRIT (+0.1 / +0.8) on the 5-Hit and Luster pairs only —
    // WR hit3 has no `additional` at all.
    for (const name of names) {
      const w = wrHit(none, name, "stellarconduct", "cryo", 1);
      expect(w.transMulti).toBeCloseTo(1.3, 9);
      expect(hit(none, name)).toBeCloseTo(w.value, 4);
      const t = transRead(none, name, "stellarconduct", "cryo");
      expect(t.compute(own.trans.critRate_).val).toBeCloseTo(
        name === "a1_hit3" ? 0.05 : 0.15,
        9,
      );
      expect(t.compute(own.trans.critDMG_).val).toBeCloseTo(
        name === "a1_hit3" ? 0.884 : 1.684,
        9,
      );
    }
    // Luster tick buffs only the 5-Hit pair (+0.5 Reaction Bonus
    // inside the curve), 5-Hit tick only the Luster pair; hit3 never.
    for (const [calc, buffed] of [
      [mk({ c1Luster: 1 }), ["a1_hit5", "c6_hit5"]],
      [mk({ c15Hit: 1 }), ["a1_lusterDmg", "c6_lusterDmg"]],
    ] as const)
      for (const name of names) {
        const w = wrHit(calc, name, "stellarconduct", "cryo", 1);
        expect(w.transMulti).toBeCloseTo(
          buffed.includes(name as never) ? 1.8 : 1.3,
          9,
        );
        expect(hit(calc, name)).toBeCloseTo(w.value, 4);
        if (!buffed.includes(name as never))
          expect(hit(calc, name)).toBeCloseTo(hit(none, name), 6);
      }
    expect(indirect(mk({ c1Luster: 1, c15Hit: 1 }), "stellarconduct")).toBe(0);
    // Catalog: five new special-only listings, SC Cryo.
    for (const name of names) {
      const entry = formulaCatalog.Wriothesley![name]!;
      expect(Object.keys(entry.dims)).toEqual(["special"]);
      expect(entry.dims.special).toMatchObject({
        trans: "stellarconduct",
        ele: "cryo",
      });
    }
  });

  test("Qiqi C6 + Mizuki C1 flats: direct and indirect once, SC indirect 0", () => {
    const qiqi = (c6: boolean): Member => ({
      key: "Qiqi",
      conds: {
        lockRevelation: 1,
        lockStellarRadianceSc: 1,
        ...(c6 ? { QiqiC6: 1 } : {}),
      },
    });
    const vesna: Member = {
      key: "Vesna",
      conds: { a0StellarRadiance: 1, skillArmed: 1 },
    };
    const calc = at(build([vesna, qiqi(true)]));
    const off = at(build([vesna, qiqi(false)]));
    const w = wrHit(
      calc,
      "skill_sword2SpiritStellarswirlDmg",
      "stellarswirl",
      "anemo",
      1,
    );
    expect(w.dmgInc).toBeGreaterThan(0);
    expect(hit(calc, "skill_sword2SpiritStellarswirlDmg")).toBeCloseTo(
      w.value,
      3,
    );
    const delta = flatDelta(calc, "stellarswirl", "anemo", w.dmgInc);
    expect(
      indirect(calc, "stellarswirl") - indirect(off, "stellarswirl"),
    ).toBeCloseTo(delta, 3);
    // SC half of the same node: direct only, indirect structural 0;
    // Qiqi's own burst_stellar never sees her teammates-only flat.
    const sand = at(
      build([
        { key: "Sandrone", conds: { a0StellarRadianceSc: 1 } },
        qiqi(true),
      ]),
    );
    expect(
      wrHit(sand, "charged_beamStellarDmg", "stellarconduct", "cryo", 1).dmgInc,
    ).toBeCloseTo(w.dmgInc, 6);
    expect(indirect(sand, "stellarconduct")).toBe(0);
    const own_ = at(build([qiqi(true)]));
    const qw = wrHit(own_, "burst_stellar", "stellarconduct", "cryo", 1);
    expect(qw.dmgInc).toBe(0);
    expect(hit(own_, "burst_stellar")).toBeCloseTo(qw.value, 4);

    const mz = (c1: boolean): Member => ({
      key: "YumemizukiMizuki",
      conds: {
        lockRevelation: 1,
        lockStellarRadiance: 1,
        skillDream: 1,
        ...(c1 ? { c1Awaiting: 1 } : {}),
      },
    });
    const m = at(build([mz(true)]));
    const m0 = at(build([mz(false)]));
    const mw = wrHit(m, "skill_contSsDmg", "stellarswirl", "anemo", 1);
    expect(mw.dmgInc).toBeGreaterThan(0);
    expect(hit(m, "skill_contSsDmg")).toBeCloseTo(mw.value, 4);
    expect(hit(m, "c1_ssDmg")).toBeCloseTo(
      wrHit(m, "c1_ssDmg", "stellarswirl", "anemo", 1).value,
      4,
    );
    const mDelta = flatDelta(m, "stellarswirl", "anemo", mw.dmgInc);
    expect(
      indirect(m, "stellarswirl") - indirect(m0, "stellarswirl"),
    ).toBeCloseTo(mDelta, 3);
    expect(hit(m, "skill_contSsDmg") - hit(m0, "skill_contSsDmg")).toBeCloseTo(
      mDelta,
      3,
    );
  });

  test("Cyno + Yae Miko SC Electro listings on formula.special", () => {
    const cyno = at(
      build([
        { key: "Cyno", conds: { lockRevelation: 1, lockStellarRadianceSc: 1 } },
      ]),
    );
    expect(
      (listing(cyno, "a1_bolt_stellar").tag as Record<string, string>)["q"],
    ).toBe("special");
    expect(hit(cyno, "a1_bolt_stellar")).toBeCloseTo(
      wrHit(cyno, "a1_bolt_stellar", "stellarconduct", "electro", 1).value,
      4,
    );
    expect(indirect(cyno, "stellarconduct")).toBe(0);
    const yae = at(
      build([
        {
          key: "YaeMiko",
          conds: { lockRevelation: 1, lockStellarRadianceSc: 1, c1: 1 },
        },
      ]),
    );
    for (const name of ["a1_stellar", "lock_stellar"])
      expect(hit(yae, name)).toBeCloseTo(
        wrHit(yae, name, "stellarconduct", "electro", 1).value,
        4,
      );
  });

  test("Cyno A4 flats read total EM (final tier + artifacts)", () => {
    // WR sheets Cyno: A4 flats are `total.eleMas` — burst-normal 150%,
    // bolt 250%, Stellar bolt 600% (passive2). Nahida A1 writes the
    // final tier, so agg EM misses it; artifact EM is in both.
    const cyno = (extra: Partial<Member> = {}): Member => ({
      key: "Cyno",
      conds: {
        afterBurst: 1,
        lockRevelation: 1,
        lockStellarRadianceSc: 1,
      },
      ...extra,
    });
    const scenarios: [string, Member[], number][] = [
      ["solo afterBurst", [cyno()], 100],
      [
        "Nahida A1 final-tier team EM",
        [
          cyno(),
          {
            key: "Nahida",
            conds: { a1ActiveInBurst: 1, partyInBurst: 1 },
          },
        ],
        128.8,
      ],
      [
        "artifact EM 187+23",
        [
          cyno({
            arts: [
              {
                set: "GildedDreams",
                stats: [
                  { key: "eleMas", value: 187 },
                  { key: "eleMas", value: 23 },
                ],
              },
            ],
          }),
        ],
        310,
      ],
      [
        "Gilded Dreams 2pc",
        [
          cyno({
            arts: [
              { set: "GildedDreams", stats: [] },
              { set: "GildedDreams", stats: [] },
            ],
          }),
        ],
        180,
      ],
    ];
    const baseOf = (calc: Calc, name: string) =>
      calc.withTag({ name }).compute(own.formula.base).val as number;
    let soloBolt = 0;
    let soloBurst = 0;
    for (const [label, team, em] of scenarios) {
      const calc = at(build(team));
      expect(calc.compute(own.final.eleMas).val, label).toBeCloseTo(em, 6);
      if (!soloBolt) {
        soloBolt = baseOf(calc, "a1_bolt");
        soloBurst = baseOf(calc, "burst_normal_0");
      }
      // ATK is unchanged across scenarios, so the base delta is the
      // flat delta exactly: coefficient x (total EM - 100).
      expect(baseOf(calc, "a1_bolt") - soloBolt, label).toBeCloseTo(
        2.5 * (em - 100),
        6,
      );
      expect(baseOf(calc, "burst_normal_0") - soloBurst, label).toBeCloseTo(
        1.5 * (em - 100),
        6,
      );
      // Stellar bolt flat stayed listing-local trans.dmgInc (not
      // formula.base, not directDmgInc): 600% total EM in its name
      // context, 0 in the plain bucket.
      const stellar = calc.withTag({
        trans: "stellarconduct",
        ele: "electro",
        name: "a1_bolt_stellar",
      });
      expect(stellar.compute(own.trans.dmgInc).val, label).toBeCloseTo(
        6 * em,
        6,
      );
      expect(stellar.compute(own.trans.directDmgInc).val, label).toBe(0);
      expect(
        calc
          .withTag({ trans: "stellarconduct", ele: "electro" })
          .compute(own.trans.dmgInc).val,
        label,
      ).toBe(0);
    }
    // The Nahida case is the one agg missed: final > agg there.
    const nahida = at(build(scenarios[1]![1]));
    expect(nahida.compute(own.premod.eleMas.sheet("agg")).val).toBeCloseTo(
      100,
      6,
    );
    expect(nahida.compute(own.final.eleMas).val).toBeGreaterThan(100);
  });

  test("Vesna / Vodyanitsa C3 Skill +3, C5 Burst +3 (M3.7d fixup)", () => {
    // Wording and WR agree (sheets Vesna:360-369, Vodyanitsa:367-373
    // skillC3/burstC5); Pando had both swapped. Base talents are 10/10
    // in `build`, and these are the levels `talentSubscript` reads.
    for (const key of ["Vesna", "Vodyanitsa"] as const)
      for (const [c, skill, burst] of [
        [2, 10, 10],
        [3, 13, 10],
        [4, 13, 10],
        [5, 13, 13],
        [6, 13, 13],
      ] as const) {
        const calc = at(build([{ key, c }]));
        expect(calc.compute(own.char.skill).val, `${key} C${c} skill`).toBe(
          skill,
        );
        expect(calc.compute(own.char.burst).val, `${key} C${c} burst`).toBe(
          burst,
        );
        expect(calc.compute(own.char.auto).val, `${key} C${c} auto`).toBe(10);
      }
  });
});
