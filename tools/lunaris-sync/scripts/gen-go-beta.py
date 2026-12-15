#!/usr/bin/env python3
"""Integrate Lunaris beta characters into the full Genshin Optimizer app.

Generates/patches, from Lunaris detail JSON in /tmp (char-{id}-{en,chs}.json):
- libs/gi/consts/src/character.ts        (character keys)
- libs/gi/stats/src/allStat_gen.json     (base stats + skillParam)
- libs/gi/sheets/src/Characters/{Key}/   (damage formulas from multipliers)
- libs/gi/sheets/src/Characters/index.ts (registration)
- libs/gi/assets/src/gen/chars/{Key}/    (icons downloaded from Lunaris)
- libs/gi/char-cards/                    (card image = gacha icon)
- dm-localization en/chs char names + char_{Key}_gen.json

Passive/constellation mechanics are NOT auto-modeled (descriptions are
included for reference); talent damage formulas use the exact Lunaris
multiplier tables cross-checked EN vs CHS in the sync step.
"""
import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CHARS = [
    # id, key, element, weaponType, rarity
    ("10000142", "Pingmo", "hydro", "polearm", 5),
    ("10000144", "Qingping", "cryo", "catalyst", 4),
]
WEAPON_MAP = {"WEAPON_POLE": "polearm", "WEAPON_CATALYST": "catalyst"}


def load(cid, lang):
    return json.loads(Path(f"/tmp/char-{cid}-{lang}.json").read_text())


def parse_mult(values):
    """Multiplier table row -> skillParam array.

    '42.64%' -> 0.4264; '127.84%/159.68%' -> first part (low plunge; the
    high part is appended as an extra array, see skill_param_arrays);
    '17.09%x3' -> 0.1709; '72.96% ATK' -> 0.7296; '20s' -> 20; '2500' -> 2500.
    """
    out = []
    for v in values:
        s = str(v)
        m = re.search(r"([\d.]+)%", s)
        if m:
            out.append(round(float(m.group(1)) / 100, 6))
        else:
            m = re.search(r"[\d.]+", s)
            out.append(float(m.group(0)) if m else 0)
    return out


def skill_param_arrays(multipliers):
    """skillParam arrays for one talent slot, in multiplier-table order.

    A 'Low/High Plunge DMG' row ('127.84%/159.68%') contributes its low
    value in place and its high value as one extra array appended at the
    end, matching the official split low/high plunge params.
    """
    arrays = [parse_mult(v) for v in multipliers.values()]
    for label, values in multipliers.items():
        if re.match(r"^[\d.]+%/[\d.]+%$", str(values[0])):
            arrays.append(
                [round(float(str(v).split("/")[1].rstrip("%")) / 100, 6) for v in values]
            )
    return arrays


COLOR_TAGS = {
    "FFD780FF": "strong",
    "80FFD7FF": "anemo",
    "FFE699FF": "geo",
    "99FFFFFF": "cryo",
    "80C0FFFF": "hydro",
    "FF9999FF": "pyro",
    "FFACFFFF": "electro",
    "99FF88FF": "dendro",
    "00FFFFFF": "strong",
    "FFE14BFF": "strong",
}


def convert_markup(text):
    """Lunaris description markup -> repo localization markup.

    <color=#FFD780FF>x</color> -> <strong>x</strong>, element colors ->
    <pyro> etc. (same mapping as dm-localization tagColor), {LINK#...}
    wrappers are dropped keeping the inner text, <i> is preserved.
    """
    if not text:
        return ""
    text = re.sub(r"\{/?LINK[^}]*\}", "", text)
    stack = []

    def repl(m):
        if m.group(1):  # closing tag
            return f"</{stack.pop()}>" if stack else ""
        tag = COLOR_TAGS.get(m.group(2), "strong")
        stack.append(tag)
        return f"<{tag}>"

    text = re.sub(r"<(/?)color(?:=#([0-9A-F]{8}))?>", repl, text)
    while stack:
        text += f"</{stack.pop()}>"
    return text


def segmented(text):
    """Description string -> numbered-paragraph object like official files.

    Literal \\n separates paragraphs; blank lines become '<br/>';
    consecutive bullet lines starting with '·' group into an array.
    """
    lines = [convert_markup(s).strip() for s in str(text or "").split("\\n")]
    out = []
    bullets = None
    for line in lines:
        if line.startswith("·"):
            if bullets is None:
                bullets = []
                out.append(bullets)
            bullets.append(line[1:].strip())
        else:
            bullets = None
            out.append(line if line else "<br/>")
    while out and out[-1] == "<br/>":
        out.pop()
    return {str(i): v for i, v in enumerate(out)}


def auto_fields(text):
    """Normal-attack description -> {normal, charged, plunging} fields."""
    parts = [s for s in str(text or "").split("\\n\\n") if s.strip()]
    keys = ["normal", "charged", "plunging"]
    fields = {}
    for i, part in enumerate(parts[:3]):
        fields[keys[i]] = segmented(part)
    return fields


def skill_params(multipliers):
    """(labels, encoding) dicts for a talent slot's multiplier table."""
    labels, encoding = {}, {}
    extra_index = len(multipliers)
    for i, (label, values) in enumerate(multipliers.items()):
        labels[str(i)] = label
        v = str(values[0])
        if re.match(r"^[\d.]+%/[\d.]+%$", v):
            encoding[str(i)] = (
                f"{{{{{i}, percent(fixed: 2)}}}}%"
                f"/{{{{{extra_index}, percent(fixed: 2)}}}}%"
            )
        elif m := re.match(r"^[\d.]+%x(\d+)$", v):
            encoding[str(i)] = f"{{{{{i}, percent(fixed: 2)}}}}%x{m.group(1)}"
        elif m := re.match(r"^[\d.]+%\s*(.*)$", v):
            suffix = f" {m.group(1)}" if m.group(1) else ""
            encoding[str(i)] = f"{{{{{i}, percent(fixed: 2)}}}}%{suffix}"
        elif re.match(r"^[\d.]+s$", v):
            encoding[str(i)] = f"{{{{{i}, fixed(fixed: 1)}}}}s"
        elif re.match(r"^\d+$", v):
            encoding[str(i)] = f"{{{{{i}}}}}"
        else:
            encoding[str(i)] = f"{{{{{i}, fixed(fixed: 1)}}}}"
    # Official files pad skillParams/encoding to 20 entries.
    for i in range(len(multipliers), 20):
        labels[str(i)] = ""
        encoding[str(i)] = ""
    return labels, encoding


def build_localization(detail, lang):
    """Full char_{Key}_gen.json content from a Lunaris detail payload.

    Descriptions come from the payload itself (never copied from another
    character's template), converted to the segmented official format.
    """
    # Lunaris EN typo: "Pingo and all Enlightened..." in Pingmo p4.
    detail = json.loads(json.dumps(detail).replace("Pingo and", "Pingmo and"))
    info = detail["info"]
    out = {
        "name": info["name"] + (" (BETA)" if lang == "en" else ""),
        "title": info.get("title", ""),
        "description": info.get("description", ""),
        "constellationName": info.get("constellation", ""),
    }
    for slot, tslot in [
        ("normalattack", "auto"),
        ("elementalskill", "skill"),
        ("elementalburst", "burst"),
    ]:
        skill = detail["skills"][slot]
        labels, encoding = skill_params(skill["multipliers"])
        entry = {"name": skill["name"]}
        if tslot == "auto":
            entry["fields"] = auto_fields(skill["description"])
        else:
            entry["description"] = segmented(skill["description"])
        entry["skillParams"] = labels
        entry["skillParamsEncoding"] = encoding
        out[tslot] = entry
    for p, tslot in [
        ("p1", "passive1"),
        ("p2", "passive2"),
        ("p3", "passive3"),
        ("p4", "lockedPassive"),
    ]:
        passive = detail["passives"].get(p)
        if isinstance(passive, dict) and passive.get("name"):
            out[tslot] = {
                "name": passive["name"],
                "description": segmented(passive["description"]),
            }
    for c in range(1, 7):
        const = detail["constellations"][f"const{c}"]
        out[f"constellation{c}"] = {
            "name": const["name"],
            "description": segmented(const["description"]),
        }
    return out


def patch(path, old, new):
    text = path.read_text()
    if new in text:
        return
    assert old in text, f"{old!r} not in {path}"
    path.write_text(text.replace(old, new, 1))


# --- consts ---
consts = ROOT / "libs/gi/consts/src/character.ts"
for _, key, *_ in CHARS:
    if f"'{key}'" not in consts.read_text():
        patch(consts, "  'Zibai',", f"  'Zibai',\n  '{key}',")

# --- stats ---
stats_path = ROOT / "libs/gi/stats/src/allStat_gen.json"
stats = json.loads(stats_path.read_text())
exp = stats["char"]["expCurve"]
for cid, key, element, weapon, rarity in CHARS:
    detail = load(cid, "en")
    attrs = detail["info"]["attributes"]
    curve_suffix = "S5" if rarity == 5 else "S4"
    lvl_curves, asc_bonus = [], {}
    for stat, curve_name in [
        ("hp", f"GROW_CURVE_HP_{curve_suffix}"),
        ("atk", f"GROW_CURVE_ATTACK_{curve_suffix}"),
        ("def", f"GROW_CURVE_HP_{curve_suffix}"),
    ]:
        base = attrs[0][stat]
        lvl_curves.append({"key": stat, "base": base, "curve": curve_name})
        bonus = []
        for asc in range(7):
            rows = [a for a in attrs if a["ascension"] == asc]
            row = rows[-1]
            bonus.append(round(row[stat] - base * exp[curve_name][row["level"]], 5))
        asc_bonus[stat] = bonus
    # ascension stat (e.g. CRIT DMG%)
    asc_stat = [k for k in attrs[0] if k not in ("level", "ascension", "hp", "atk", "def")]
    stat_key_map = {"CRIT DMG%": "critDMG_", "CRIT Rate%": "critRate_", "ATK%": "atk_"}
    for k in asc_stat:
        if k in stat_key_map:
            asc_bonus[stat_key_map[k]] = [
                round(float([a for a in attrs if a["ascension"] == asc][-1][k]) / 100, 5)
                for asc in range(7)
            ]
    stats["char"]["data"][key] = {
        "key": key,
        "ele": element,
        "region": "liyue",
        "weaponType": weapon,
        "birthday": {"month": 1, "day": 1},
        "rarity": rarity,
        "lvlCurves": lvl_curves,
        "ascensionBonus": asc_bonus,
        "baseStats": {},
    }
    skills = detail["skills"]
    stats["char"]["skillParam"][key] = {
        "auto": skill_param_arrays(skills["normalattack"]["multipliers"]),
        "skill": skill_param_arrays(skills["elementalskill"]["multipliers"]),
        "burst": skill_param_arrays(skills["elementalburst"]["multipliers"]),
        "passive1": [[0]],
        "passive2": [[0]],
        "passive3": [],
        "constellation1": [],
        "constellation2": [],
        "constellation3": [],
        "constellation4": [],
        "constellation5": [],
        "constellation6": [],
        # charTemplates.tsx calls .includes() on this; it must always exist.
        # Beta characters have no upgraded-description condition modeled yet.
        "upgradeableSkills": [],
    }
stats_path.write_text(json.dumps(stats))

# --- sheets ---
for cid, key, element, weapon, rarity in CHARS:
    detail = load(cid, "en")
    skills = detail["skills"]
    sections = []
    formulas_by_move = {}
    for slot, move in [
        ("normalattack", "normal"),
        ("elementalskill", "skill"),
        ("elementalburst", "burst"),
    ]:
        mults = skills[slot]["multipliers"]
        fields = []
        for i, (label, values) in enumerate(mults.items()):
            if "DMG" not in label:
                continue
            fname = f"{move}{i}"
            arr = parse_mult(values)
            formulas_by_move.setdefault(move, []).append(
                f"    {fname}: dmgNode('atk', {json.dumps(arr)}, '{move}'),"
            )
            tslot_name = {
                "normalattack": "auto",
                "elementalskill": "skill",
                "elementalburst": "burst",
            }[slot]
            fields.append(
                f"        {{ node: infoMut(dmgFormulas.{move}.{fname}, "
                f"{{ name: ct.chg('{tslot_name}.skillParams.{i}') }}) }},"
            )
        sheet_slot = {"normalattack": "auto", "elementalskill": "skill", "elementalburst": "burst"}[slot]
        sections.append(
            f"""  {sheet_slot}: ct.talentTem('{sheet_slot}', [
    {{
      fields: [
{chr(10).join(fields)}
      ],
    }},
  ]),"""
        )
    sheet = f"""// Beta character generated from Lunaris data (see tools/lunaris-sync).
// Talent damage formulas use exact Lunaris multiplier tables; passive and
// constellation mechanics are not auto-modeled yet.
import type {{ CharacterKey }} from '@genshin-optimizer/gi/consts'
import {{ infoMut }} from '@genshin-optimizer/gi/wr'
import {{ CharacterSheet }} from '../CharacterSheet'
import {{ charTemplates }} from '../charTemplates'
import {{ dataObjForCharacterSheet, dmgNode }} from '../dataUtil'
import type {{ TalentSheet }} from '../ICharacterSheet.d'

const key: CharacterKey = '{key}'
const ct = charTemplates(key)

const dmgFormulas = {{
{chr(10).join(f"  {move}: {{\n" + chr(10).join(lines) + "\n  }}," for move, lines in formulas_by_move.items())}
}}

export const data = dataObjForCharacterSheet(key, dmgFormulas, {{}})

const sheet: TalentSheet = {{
{chr(10).join(sections)}
  passive1: ct.talentTem('passive1', []),
  passive2: ct.talentTem('passive2', []),
  passive3: ct.talentTem('passive3', []),
  lockedPassive: ct.talentTem('lockedPassive', []),
  constellation1: ct.talentTem('constellation1', []),
  constellation2: ct.talentTem('constellation2', []),
  constellation3: ct.talentTem('constellation3', []),
  constellation4: ct.talentTem('constellation4', []),
  constellation5: ct.talentTem('constellation5', []),
  constellation6: ct.talentTem('constellation6', []),
}}

export default new CharacterSheet(sheet, data)
"""
    folder = ROOT / f"libs/gi/sheets/src/Characters/{key}"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "index.tsx").write_text(sheet)

index = ROOT / "libs/gi/sheets/src/Characters/index.ts"
for _, key, *_ in CHARS:
    patch(index, "import Zibai from './Zibai'", f"import Zibai from './Zibai'\nimport {key} from './{key}'")
    if f"  {key}," not in index.read_text():
        patch(index, "} as const", f"  {key},\n}} as const")

# --- assets (icons from Lunaris) ---
for cid, key, *_ in CHARS:
    detail = load(cid, "en")
    folder = ROOT / f"libs/gi/assets/src/gen/chars/{key}"
    folder.mkdir(parents=True, exist_ok=True)
    icons = {
        "icon": f"UI_AvatarIcon_{key}",
        # Lunaris has no avatarside asset for beta chars (404); reuse avatar icon.
        "iconSide": f"UI_AvatarIcon_{key}",
        "banner": f"UI_Gacha_AvatarImg_{key}",
        "bar": f"UI_NameCardPic_{key}_Alpha",
        "skill": detail["skills"]["elementalskill"]["icon"],
        "burst": detail["skills"]["elementalburst"]["icon"],
        "passive1": detail["passives"]["p1"]["icon"],
        "passive2": detail["passives"]["p2"]["icon"],
        "passive3": detail["passives"].get("p3", {}).get("icon", detail["passives"]["p1"]["icon"]),
        "lockedPassive": detail["passives"].get("p4", {}).get("icon", detail["passives"]["p1"]["icon"]),
        "constellation1": detail["constellations"]["const1"]["icon"],
        "constellation2": detail["constellations"]["const2"]["icon"],
        "constellation3": detail["constellations"]["const3"]["icon"],
        "constellation4": detail["constellations"]["const4"]["icon"],
        "constellation5": detail["constellations"]["const5"]["icon"],
        "constellation6": detail["constellations"]["const6"]["icon"],
    }
    imports = []
    for name, file in icons.items():
        dest = folder / f"{file}.webp"
        if not dest.exists():
            url = f"https://api.lunaris.moe/data/assets/skills/{file}.webp"
            if file.startswith("UI_AvatarIcon_Side"):
                url = f"https://api.lunaris.moe/data/assets/avatarside/{file}.webp"
            elif file.startswith("UI_AvatarIcon"):
                url = f"https://api.lunaris.moe/data/assets/avataricon/{file}.webp"
            elif file.startswith("UI_Gacha"):
                url = f"https://api.lunaris.moe/data/assets/gachaimg/{file}.webp"
            elif file.startswith("UI_NameCardPic"):
                url = f"https://api.lunaris.moe/data/assets/namecardalpha/{file}.webp"
            elif file.startswith("UI_Talent"):
                url = f"https://api.lunaris.moe/data/assets/skills/{file}.webp"
            subprocess.run(
                ["curl", "-sfL", "-A", "genshin-optimizer-easy (personal)", url, "-o", str(dest)],
                check=False,
            )
            if not dest.exists() or dest.stat().st_size < 100:
                # fallback: reuse avatar icon so the build never breaks
                fallback = folder / f"UI_AvatarIcon_{key}.webp"
                if fallback.exists():
                    dest.write_bytes(fallback.read_bytes())
        imports.append(f"import {name} from './{file}.webp'")
    data_obj = ",\n  ".join(icons.keys())
    (folder / "index.ts").write_text(
        "\n".join(imports) + f"\n\nconst data = {{\n  {data_obj},\n}} as const\nexport default data\n"
    )
    # char card
    card = ROOT / f"libs/gi/char-cards/src/Character_{key}_Card.webp"
    if not card.exists():
        subprocess.run(
            ["curl", "-sfL", "-A", "genshin-optimizer-easy (personal)",
             f"https://api.lunaris.moe/data/assets/gachaicon/UI_Gacha_AvatarIcon_{key}.webp",
             "-o", str(card)],
            check=False,
        )

assets_index = ROOT / "libs/gi/assets/src/gen/chars/index.ts"
cards_index = ROOT / "libs/gi/char-cards/src/index.ts"
for _, key, *_ in CHARS:
    if f"import {key} from './{key}'" not in assets_index.read_text():
        text = assets_index.read_text()
        text = text.replace(
            "import Zibai from './Zibai'", f"import Zibai from './Zibai'\nimport {key} from './{key}'", 1
        )
        # add to exported object: last occurrence of '  Zibai,' 
        idx = text.rfind("  Zibai,")
        if idx != -1:
            text = text[:idx] + f"  Zibai,\n  {key}," + text[idx + len("  Zibai,"):]
        assets_index.write_text(text)
    if f"import {key} from './Character_{key}_Card.webp'" not in cards_index.read_text():
        text = cards_index.read_text()
        text = text.replace(
            "import Alyosha from './Character_Alyosha_Card.webp'",
            f"import Alyosha from './Character_Alyosha_Card.webp'\nimport {key} from './Character_{key}_Card.webp'",
            1,
        )
        idx = text.find("const charCards = {")
        brace = text.find("\n}", idx)
        text = text[:brace] + f"\n  {key}," + text[brace:]
        cards_index.write_text(text)

# --- localization ---
# en/chs descriptions are generated from the Lunaris payload itself.
# The vi files are hand-translated and intentionally not touched here.
for lang in ["en", "chs"]:
    names_path = ROOT / f"libs/gi/dm-localization/assets/locales/{lang}/charNames_gen.json"
    names = json.loads(names_path.read_text())
    for cid, key, *_ in CHARS:
        names[key] = load(cid, lang)["info"]["name"] + (" (BETA)" if lang == "en" else "")
    names_path.write_text(json.dumps(names, ensure_ascii=False))
    for cid, key, *_ in CHARS:
        out = ROOT / f"libs/gi/dm-localization/assets/locales/{lang}/char_{key}_gen.json"
        out.write_text(
            json.dumps(build_localization(load(cid, lang), lang), ensure_ascii=False)
        )

print("beta characters integrated:", [k for _, k, *_ in CHARS])
