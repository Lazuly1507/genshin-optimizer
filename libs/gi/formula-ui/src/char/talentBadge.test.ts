import { condTalentBadge } from './talentBadge'

describe('condTalentBadge', () => {
  it('badges Furina C6 whose condition text names no constellation', () => {
    expect(condTalentBadge('c6', 'constellation6')).toBe('C6')
    expect(condTalentBadge('c6Pneuma', 'constellation6')).toBe('C6')
    expect(condTalentBadge('c2Overstack', 'constellation2')).toBe('C2')
  })
  it('name marker wins over the section the tick sits in', () => {
    expect(condTalentBadge('c4MarkedHit', 'lockedPassive')).toBe('C4')
    expect(condTalentBadge('c6_quill_triggered', 'lockedPassive')).toBe('C6')
    expect(condTalentBadge('c6AfterSkill', 'skill')).toBe('C6')
    expect(condTalentBadge('asc4Hold', 'skill')).toBe('A4')
  })
  it('reads embedded and spelled-out markers', () => {
    expect(condTalentBadge('DilucC6', 'constellation6')).toBe('C6')
    expect(condTalentBadge('lockC6Oz', 'constellation6')).toBe('C6')
    expect(condTalentBadge('RosariaA4', 'passive2')).toBe('A4')
    expect(condTalentBadge('Constellation6', 'constellation6')).toBe('C6')
    expect(condTalentBadge('Ascension4', 'passive2')).toBe('A4')
    expect(condTalentBadge('c2p', 'constellation2')).toBe('C2')
  })
  it('falls back to the section, and guesses nothing otherwise', () => {
    expect(condTalentBadge('ButterflysEmbrace', 'constellation6')).toBe('C6')
    expect(condTalentBadge('tidecaller', 'passive1')).toBe('A1')
    expect(condTalentBadge('burstFanfare', 'burst')).toBeUndefined()
    expect(
      condTalentBadge('grandAccordActive', 'lockedPassive')
    ).toBeUndefined()
    expect(condTalentBadge('a0StellarRadiance', 'passive3')).toBeUndefined()
    expect(condTalentBadge('activeInArea', 'burst')).toBeUndefined()
  })
})
