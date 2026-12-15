import { useMemo, useState } from 'react'
import data from './data.json'
import { calculate } from './calc'

type Character = (typeof data.characters)[number]
type Weapon = (typeof data.weapons)[number]

const fmt = (n: number) =>
  n.toLocaleString('vi-VN', { maximumFractionDigits: 0 })

function Num({
  label,
  value,
  onChange,
  suffix,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  suffix?: string
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <span className="input-wrap">
        <input
          type="number"
          value={Number.isFinite(value) ? value : 0}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        {suffix && <em>{suffix}</em>}
      </span>
    </label>
  )
}

export default function App() {
  const [unreleased, setUnreleased] = useState(true)
  const [charKey, setCharKey] = useState('Pingmo')
  const [weaponKey, setWeaponKey] = useState('')
  const [talentIdx, setTalentIdx] = useState(0)
  const [scaling, setScaling] = useState<'atk' | 'hp' | 'def'>('atk')
  const [talentPercent, setTalentPercent] = useState(200)
  const [atkPercent, setAtkPercent] = useState(100)
  const [flatAtk, setFlatAtk] = useState(1000)
  const [flatDmgInc, setFlatDmgInc] = useState(0)
  const [dmgBonus, setDmgBonus] = useState(46.6)
  const [independent, setIndependent] = useState(0)
  const [critRate, setCritRate] = useState(70)
  const [critDmg, setCritDmg] = useState(140)
  const [enemyLevel, setEnemyLevel] = useState(90)
  const [enemyRes, setEnemyRes] = useState(10)
  const [resShred, setResShred] = useState(0)
  const [defShred, setDefShred] = useState(0)
  const [reaction, setReaction] = useState(1)
  const [snapshot, setSnapshot] = useState<{ label: string; average: number } | null>(null)
  const [ioMsg, setIoMsg] = useState('')

  const characters = data.characters.filter(
    (c) => unreleased || c.status === 'released'
  ) as Character[]
  const character =
    characters.find((c) => c.key === charKey) ?? characters[0]
  const weapons = (data.weapons as Weapon[]).filter(
    (w) =>
      (unreleased || w.status === 'released') &&
      (!character.weaponType || w.weaponType === character.weaponType)
  )
  const weapon = weapons.find((w) => w.key === weaponKey) ?? weapons[0]

  const baseAtk =
    (unreleased
      ? character.base.atk
      : ((character as any).officialBase?.atk ?? character.base.atk)) ?? 0
  const totalAtk =
    (baseAtk + (weapon?.baseAtk ?? 0)) * (1 + atkPercent / 100) + flatAtk
  const scalingValue =
    scaling === 'atk'
      ? totalAtk
      : scaling === 'hp'
        ? (character.base.hp ?? 0) * 2
        : (character.base.def ?? 0) * 2

  const result = useMemo(
    () =>
      calculate({
        scalingStatValue: scalingValue,
        talentPercent,
        flatDmgInc,
        dmgBonusPercent: dmgBonus,
        independentPercents: independent ? [independent] : [],
        critRatePercent: critRate,
        critDmgPercent: critDmg,
        charLevel: 90,
        enemyLevel,
        enemyResPercent: enemyRes,
        resShredPercent: resShred,
        defShredPercent: defShred,
        defIgnorePercent: 0,
        reactionMulti: reaction,
      }),
    [
      scalingValue,
      talentPercent,
      flatDmgInc,
      dmgBonus,
      independent,
      critRate,
      critDmg,
      enemyLevel,
      enemyRes,
      resShred,
      defShred,
      reaction,
    ]
  )

  const report = data.report as any

  const buildState = {
    format: 'genshin-optimizer-easy/build@1',
    unreleased, charKey, weaponKey, scaling, talentPercent, atkPercent,
    flatAtk, flatDmgInc, dmgBonus, independent, critRate, critDmg,
    enemyLevel, enemyRes, resShred, defShred, reaction,
  }
  const exportBuild = () => {
    const blob = new Blob([JSON.stringify(buildState, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `build-${character.name}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importBuild = async (file: File) => {
    try {
      const b = JSON.parse(await file.text())
      if (b.format !== 'genshin-optimizer-easy/build@1') throw new Error('format')
      setUnreleased(!!b.unreleased); setCharKey(b.charKey); setWeaponKey(b.weaponKey ?? '')
      setScaling(b.scaling); setTalentPercent(b.talentPercent); setAtkPercent(b.atkPercent)
      setFlatAtk(b.flatAtk); setFlatDmgInc(b.flatDmgInc); setDmgBonus(b.dmgBonus)
      setIndependent(b.independent); setCritRate(b.critRate); setCritDmg(b.critDmg)
      setEnemyLevel(b.enemyLevel); setEnemyRes(b.enemyRes); setResShred(b.resShred)
      setDefShred(b.defShred); setReaction(b.reaction)
      setIoMsg('Đã import build.')
    } catch { setIoMsg('File không đúng định dạng build JSON.') }
  }

  return (
    <main>
      <header>
        <h1>Genshin Optimizer — bản dễ dùng</h1>
        <p>
          Dữ liệu beta {report.dataVersion} (upcoming {report.upcoming ?? ''})
          so với live {report.liveVersion} · thêm {report.counts.added} ·
          sửa nhân vật cũ {report.counts.modified}
        </p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={unreleased}
            onChange={(e) => setUnreleased(e.target.checked)}
          />
          Show Unreleased (bật dữ liệu beta, gồm nhân vật cũ đã sửa)
        </label>
      </header>

      <section className="grid">
        <div className="card">
          <h2>1. Nhân vật & vũ khí</h2>
          <label className="field">
            <span>Nhân vật</span>
            <select
              value={character.key}
              onChange={(e) => {
                setCharKey(e.target.value)
                setTalentIdx(0)
              }}
            >
              {characters.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                  {(c as any).nameZh ? ` (${(c as any).nameZh})` : ''}
                  {c.status === 'beta'
                    ? ' — BETA'
                    : c.status === 'beta-modified'
                      ? ' — BETA-MODIFIED'
                      : ''}
                </option>
              ))}
            </select>
          </label>
          <p className="hint">
            Base Lv.90: HP {fmt(character.base.hp ?? 0)} · ATK{' '}
            {fmt(baseAtk)} · DEF {fmt(character.base.def ?? 0)}
            {character.status === 'beta-modified' &&
              ' (số beta; tắt Unreleased để về số chính thức)'}
          </p>
          <label className="field">
            <span>Vũ khí</span>
            <select
              value={weapon?.key ?? ''}
              onChange={(e) => setWeaponKey(e.target.value)}
            >
              {weapons.map((w) => (
                <option key={w.key} value={w.key}>
                  {w.name}
                  {w.status === 'beta' ? ' — BETA' : ''} (Base ATK{' '}
                  {fmt(w.baseAtk ?? 0)})
                </option>
              ))}
            </select>
          </label>
          {character.talents.length > 0 && (
            <label className="field">
              <span>Hệ số talent Lv.10 (beta, đối chiếu Trung–Anh)</span>
              <select
                value={talentIdx}
                onChange={(e) => {
                  const i = Number(e.target.value)
                  setTalentIdx(i)
                  setTalentPercent(character.talents[i]?.value ?? 200)
                }}
              >
                {character.talents.map((t, i) => (
                  <option key={i} value={i}>
                    {t.label}: {t.value}%
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="card">
          <h2>2. Chỉ số & buff</h2>
          <label className="field">
            <span>Scale theo</span>
            <select
              value={scaling}
              onChange={(e) => setScaling(e.target.value as any)}
            >
              <option value="atk">ATK (tổng {fmt(totalAtk)})</option>
              <option value="hp">HP</option>
              <option value="def">DEF</option>
            </select>
          </label>
          <Num label="Hệ số talent" value={talentPercent} onChange={setTalentPercent} suffix="%" />
          <Num label="ATK %" value={atkPercent} onChange={setAtkPercent} suffix="%" />
          <Num label="Flat ATK (thánh di vật…)" value={flatAtk} onChange={setFlatAtk} />
          <Num label="Cộng DMG gốc/phẳng (flat)" value={flatDmgInc} onChange={setFlatDmgInc} />
          <Num label="DMG Bonus (bucket cộng dồn)" value={dmgBonus} onChange={setDmgBonus} suffix="%" />
          <Num label="Hệ số nhân độc lập (nhân riêng)" value={independent} onChange={setIndependent} suffix="%" />
          <Num label="CRIT Rate" value={critRate} onChange={setCritRate} suffix="%" />
          <Num label="CRIT DMG" value={critDmg} onChange={setCritDmg} suffix="%" />
        </div>

        <div className="card">
          <h2>3. Kẻ địch & phản ứng</h2>
          <Num label="Level kẻ địch" value={enemyLevel} onChange={setEnemyLevel} />
          <Num label="Kháng nguyên tố" value={enemyRes} onChange={setEnemyRes} suffix="%" />
          <Num label="Giảm kháng" value={resShred} onChange={setResShred} suffix="%" />
          <Num label="Giảm DEF" value={defShred} onChange={setDefShred} suffix="%" />
          <label className="field">
            <span>Phản ứng khuếch đại</span>
            <select
              value={reaction}
              onChange={(e) => setReaction(Number(e.target.value))}
            >
              <option value={1}>Không phản ứng (×1)</option>
              <option value={1.5}>Bốc hơi/Tan chảy yếu (×1.5)</option>
              <option value={2}>Bốc hơi/Tan chảy mạnh (×2)</option>
            </select>
          </label>
          <details>
            <summary>Cấu hình nâng cao / vì sao sát thương thay đổi?</summary>
            <p className="hint">
              Công thức tách ba ngăn hệ số: cộng DMG gốc vào base, DMG Bonus%
              cộng dồn một bucket, hệ số nhân độc lập nhân riêng từng hệ số.
              Ví dụ DMG Bonus 300% + độc lập 150% = (1+3)×(1+1.5) = ×10,
              không phải ×5.5.
            </p>
          </details>
        </div>

        <div className="card result">
          <h2>Kết quả</h2>
          <div className="big">
            <span>Trung bình</span>
            <strong>{fmt(result.average)}</strong>
          </div>
          <div className="row">
            <span>Không crit</span>
            <strong>{fmt(result.nonCrit)}</strong>
          </div>
          <div className="row">
            <span>Crit</span>
            <strong>{fmt(result.crit)}</strong>
          </div>
          <hr />
          <div className="row"><span>Base DMG</span><span>{fmt(result.base)}</span></div>
          <div className="row"><span>× DMG Bonus</span><span>{result.dmgBonusFactor.toFixed(3)}</span></div>
          <div className="row"><span>× Độc lập</span><span>{result.independentFactor.toFixed(3)}</span></div>
          <div className="row"><span>× DEF</span><span>{result.defFactor.toFixed(3)}</span></div>
          <div className="row"><span>× Kháng</span><span>{result.resFactor.toFixed(3)}</span></div>
          <hr />
          <div className="actions">
            <button onClick={() => setSnapshot({ label: `${character.name} / ${weapon?.name ?? ''}`, average: result.average })}>
              Lưu mốc so sánh
            </button>
            <button onClick={exportBuild}>Export build JSON</button>
            <label className="file-btn">
              Import build JSON
              <input type="file" accept="application/json" hidden
                onChange={(e) => e.target.files?.[0] && importBuild(e.target.files[0])} />
            </label>
          </div>
          {snapshot && (
            <p className="hint">
              So với mốc “{snapshot.label}” ({fmt(snapshot.average)}):{' '}
              <strong>{result.average >= snapshot.average ? '+' : ''}
              {(((result.average - snapshot.average) / snapshot.average) * 100).toFixed(1)}%</strong>
            </p>
          )}
          {ioMsg && <p className="hint">{ioMsg}</p>}
        </div>
      </section>
      <footer>
        Fork của frzyc/genshin-optimizer · dữ liệu beta từ lunaris.moe (Show
        Unreleased) · hệ số đối chiếu mô tả tiếng Trung–Anh, mục chưa phân
        loại được liệt kê trong báo cáo sync thay vì đoán.
      </footer>
    </main>
  )
}
