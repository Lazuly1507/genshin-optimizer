#!/usr/bin/env python3
"""Generate compact data for the easy frontend.

Sources:
- Official numbers: libs/gi/stats/src/allStat_gen.json (upstream pipeline)
- Beta overlay: tools/lunaris-sync/data/beta-overlay.json (Lunaris sync)

Run after each Lunaris sync: python3 apps/easy-frontend/scripts/gen-data.py
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
stats = json.loads((ROOT / "libs/gi/stats/src/allStat_gen.json").read_text())
overlay = json.loads(
    (ROOT / "tools/lunaris-sync/data/beta-overlay.json").read_text()
)


def lvl90(curves, exp_curve, ascension):
    out = {}
    for lc in curves:
        value = lc["base"] * exp_curve[lc["curve"]][90]
        bonus = (ascension or {}).get(lc["key"]) or [0]
        out[lc["key"]] = round(value + bonus[min(6, len(bonus) - 1)], 2)
    return out


characters = []
for key, c in stats["char"]["data"].items():
    base = lvl90(c["lvlCurves"], stats["char"]["expCurve"], c.get("ascensionBonus"))
    asc = {
        k: v[min(6, len(v) - 1)]
        for k, v in (c.get("ascensionBonus") or {}).items()
        if k not in ("hp", "atk", "def")
    }
    characters.append(
        {
            "key": key,
            "name": key,
            "element": c.get("ele"),
            "weaponType": c.get("weaponType"),
            "rarity": c.get("rarity"),
            "status": "released",
            "base": base,
            "ascension": asc,
            "talents": [],
        }
    )

# Beta weapons already integrated into the full frontend (allStat + sheets).
# They keep Beta status and temporary display names until official names land;
# their Lunaris overlay entries are skipped below to avoid duplicates.
INTEGRATED_BETA_WEAPONS = {
    13518: ("BetaPoleCarpio", "Tiên Âm (BETA)"),
    13519: ("BetaPoleJiegui", "Nham Khế (BETA)"),
}
BETA_WEAPON_NAMES = {v[0]: v[1] for v in INTEGRATED_BETA_WEAPONS.values()}

weapons = []
for key, w in stats["weapon"]["data"].items():
    base = lvl90(w["lvlCurves"], stats["weapon"]["expCurve"], w.get("ascensionBonus"))
    weapons.append(
        {
            "key": key,
            "name": BETA_WEAPON_NAMES.get(key, key),
            "weaponType": w.get("weaponType"),
            "rarity": w.get("rarity"),
            "status": "beta" if key in BETA_WEAPON_NAMES else "released",
            "baseAtk": base.get("atk"),
            "subStat": {k: v for k, v in base.items() if k != "atk"},
        }
    )

artifacts = [
    {"key": key, "name": key, "status": "released"}
    for key in stats["art"]["data"].keys()
]

# Apply beta overlay: new entities appended, existing ones patched and
# relabelled. Official entries stay available via status filter in the UI
# only for beta-modified (official numbers kept under `officialBase`).
by_name = {c["name"].lower(): c for c in characters}
for e in overlay["entities"]:
    talents = [
        {
            "label": (c.get("textEn") or c.get("textZh") or "").split(":")[0],
            "value": c["value"],
            "type": c["type"],
        }
        for c in e["coefficients"]
        if c["type"] == "talent-scaling"
    ][:24]
    if e["kind"] == "character":
        existing = by_name.get(e["name"].replace(" ", "").lower()) or by_name.get(
            e["name"].lower()
        )
        if existing and e["status"] == "beta-modified":
            existing["officialBase"] = existing["base"]
            existing["base"] = {**existing["base"], **(e.get("baseStats") or {})}
            existing["status"] = "beta-modified"
            existing["nameZh"] = e.get("nameZh")
            existing["talents"] = talents
        elif not existing:
            characters.append(
                {
                    "key": e["name"],
                    "name": e["name"],
                    "nameZh": e.get("nameZh"),
                    "element": None,
                    "weaponType": None,
                    "rarity": 5,
                    "status": "beta",
                    "base": e.get("baseStats") or {},
                    "ascension": {},
                    "talents": talents,
                }
            )
    elif (
        e["kind"] == "weapon"
        and e["status"] == "beta"
        and e["id"] not in INTEGRATED_BETA_WEAPONS
    ):
        weapons.append(
            {
                "key": f"beta-{e['id']}",
                "name": e["name"],
                "nameZh": e.get("nameZh"),
                "weaponType": "polearm",
                "rarity": 5,
                "status": "beta",
                "baseAtk": (e.get("baseStats") or {}).get("atk"),
                "subStat": {
                    k: v
                    for k, v in (e.get("baseStats") or {}).items()
                    if k != "atk"
                },
            }
        )

out = {
    "report": overlay["report"],
    "characters": sorted(characters, key=lambda c: c["name"]),
    "weapons": sorted(weapons, key=lambda w: w["name"]),
    "artifacts": artifacts,
}
target = ROOT / "apps/easy-frontend/src/data.json"
target.write_text(json.dumps(out, ensure_ascii=False))
print(
    f"characters={len(characters)} weapons={len(weapons)} artifacts={len(artifacts)} -> {target}"
)
