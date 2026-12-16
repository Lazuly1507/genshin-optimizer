type GoodImport = {
  format: string
  teams: Array<{
    name: string
    loadoutData: Array<{ teamCharId: string }>
  }>
  teamchars: Array<{
    id: string
    key: string
    conditional?: Record<string, Record<string, string>>
  }>
}

const sampleKeys = ['HuTao', 'Yelan', 'Pingmo', 'Citlali']
const checkPath = 'm-9 14-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8z'

function readNumber(text: string): number {
  const value = Number(text.replace(/[^\d.-]/g, ''))
  expect(value, `expected a numeric UI value in "${text}"`).to.be.finite
  return value
}

function buttonIsChecked(label: RegExp): Cypress.Chainable<boolean> {
  return cy
    .contains('button', label)
    .should('have.length', 1)
    .find('svg path')
    .invoke('attr', 'd')
    .then((path) => Boolean(path?.includes(checkPath)))
}

function setButton(label: RegExp, checked: boolean) {
  return buttonIsChecked(label).then((current) => {
    if (current === checked) return
    return cy
      .contains('button', label)
      .click()
      .get('body')
      .then(() =>
        cy.contains('button', label).should(($button) => {
          const actual = Boolean(
            $button.find('svg path').attr('d')?.includes(checkPath)
          )
          expect(actual).to.equal(checked)
        })
      )
  })
}

function readBasicStat(character: string, stat: string) {
  const tab =
    character === 'HuTao'
      ? /Hu\s*Tao/
      : new RegExp(character, 'i')
  cy.contains('[role="tab"]', tab).click()
  return cy
    .contains('h6', 'Basic Stats')
    .parent()
    .parent()
    .find('li')
    .filter((_, element) => element.textContent?.includes(stat) ?? false)
    .should('have.length', 1)
    .find('p')
    .last()
    .invoke('text')
    .then(readNumber)
}

function openTeamSettings() {
  return cy.contains('[role="tab"]', 'Team Settings').click()
}

function readDamage(label: string) {
  return cy
      .contains('li', new RegExp(`^${label}`))
    .should('have.length', 1)
    .find('p')
    .last()
    .invoke('text')
    .then(readNumber)
}

function recordDelta(
  name: string,
  recipient: string,
  metric: string,
  before: number,
  after: number,
  expected: number,
  tolerance = 0.11
) {
  const record = {
    test: name,
    recipient,
    metric,
    before,
    after,
    delta: after - before,
    expectedDelta: expected,
    tolerance,
    passed: Math.abs(after - before - expected) <= tolerance,
  }
  cy.task('agentQaLog', record)
  expect(record.delta, `${recipient} ${metric} delta`).to.be.closeTo(
    expected,
    tolerance
  )
}

describe('agent-driven beta QA (DOM only; no screenshots)', { testIsolation: false }, () => {
  before(() => {
    const importPath = Cypress.env('GO_QA_IMPORT') as string | undefined
    expect(importPath, 'set CYPRESS_GO_QA_IMPORT to a GOOD JSON file').to.be.a(
      'string'
    )

    cy.readFile(importPath!, { timeout: 30000 }).then((data: GoodImport) => {
      expect(data.format).to.equal('GOOD')
      const teamchars = new Map(data.teamchars.map((character) => [character.id, character]))
      const matches = data.teams.filter((team) => {
        const keys = team.loadoutData.map(
          ({ teamCharId }) => teamchars.get(teamCharId)?.key
        )
        return (
          keys.length === sampleKeys.length &&
          sampleKeys.every((key) => keys.includes(key))
        )
      })
      expect(matches, 'unique Hu Tao / Yelan / Pingmo / Citlali team').to.have
        .length(1)
      const teamName = matches[0].name

      const hutao = data.teamchars.find(
        (character) => character.key === 'HuTao' && matches[0].loadoutData.some((loadout) => loadout.teamCharId === character.id)
      )
      expect(
        hutao?.conditional?.HuTao?.GuideToAfterlifeVoyage,
        'import must start with Paramita enabled'
      ).to.equal('on')
      expect(hutao?.conditional?.HuTao?.FlutterBy).to.equal('on')
      expect(
        data.teamchars.find((character) => character.key === 'Pingmo')?.conditional
          ?.Pingmo?.panorama,
        'import must start with Panorama enabled'
      ).to.equal('on')
      cy.visit('/#/setting')
      cy.contains('h6', 'Settings', { timeout: 30000 }).should('exist')
      cy.contains('[role="button"]', 'Upload').first().click()
      cy.get('#icon-button-file').selectFile(importPath!, { force: true })
      cy.contains('button', 'Update Database', { timeout: 30000 })
        .should('be.enabled')
        .click()
      cy.get('a[href="#/teams"]').click()
      cy.contains('button', teamName).click()
      cy.contains('[role="tab"]', 'Team Settings', { timeout: 30000 }).should('exist')
      ;['Hu Tao', 'Yelan', 'Pingmo', 'Citlali'].forEach((name) =>
        cy.contains('[role="tab"]', new RegExp(name, 'i'), { timeout: 30000 }).should('exist')
      )
    })
  })

  it('Paramita grants one +12% CRIT Rate to Enlightened teammates, not +24%', () => {
    const paramita = /In the Paramita Papilio state/
    const flutterBy = /After the Paramita Papilio state ends/
    const accord = /Accord — whole team/

    openTeamSettings()
    setButton(accord, true)
    setButton(paramita, false)
    setButton(flutterBy, false)
    readBasicStat('HuTao', 'CRIT Rate')
      .then((hutaoBothOff) =>
        readBasicStat('Yelan', 'CRIT Rate').then((yelanBothOff) => ({
          hutaoBothOff,
          yelanBothOff,
        }))
      )
      .then(({ hutaoBothOff, yelanBothOff }) => {
        openTeamSettings()
        setButton(paramita, true)
        setButton(flutterBy, true)
        readBasicStat('HuTao', 'CRIT Rate').then((hutaoBothOn) => {
          const expectedSelfDelta = Math.min(100, hutaoBothOff + 12) - hutaoBothOff
          recordDelta(
            'Hu Tao receives Paramita CRIT Rate while active',
            'Hu Tao',
            'CRIT Rate',
            hutaoBothOff,
            hutaoBothOn,
            expectedSelfDelta
          )
        })
        readBasicStat('Yelan', 'CRIT Rate').then((yelanBothOn) => {
        recordDelta(
          'Hu Tao Paramita + Flutter By anti-stacking',
          'Yelan',
          'CRIT Rate',
          yelanBothOff,
          yelanBothOn,
          12
        )
      })
      })
  })

  it('Pingmo Empyrean Sojourn beta 4pc buffs eligible characters and leaves Citlali unchanged', () => {
    const empyrean = /Beta 7\.3\.50: equipping character's Elemental Skill\/Burst hits/
    const accord = /Accord — whole team/
    const affected = [
      { key: 'HuTao', stat: 'Pyro DMG Bonus' },
      { key: 'Yelan', stat: 'Hydro DMG Bonus' },
      { key: 'Pingmo', stat: 'Hydro DMG Bonus' },
    ]

    openTeamSettings()
    setButton(accord, true)
    setButton(empyrean, false)

    const baseline: Record<string, number> = {}
    cy.wrap(affected).each(({ key, stat }) => {
      readBasicStat(key, stat).then((value) => (baseline[key] = value))
    })
    readBasicStat('Citlali', 'Cryo DMG Bonus').then((citlaliBase) => {
      openTeamSettings()
      setButton(empyrean, true)
      cy.wrap(affected).each(({ key, stat }) =>
        readBasicStat(key, stat).then((value) => {
          recordDelta('Empyrean Sojourn beta 4pc', key, stat, baseline[key], value, 30)
        })
      )
      readBasicStat('Citlali', 'Cryo DMG Bonus').then((value) => {
        recordDelta(
          'Empyrean recipient filter',
          'Citlali',
          'Cryo DMG Bonus',
          citlaliBase,
          value,
          0
        )
      })

      readBasicStat('HuTao', 'Pyro DMG Bonus').then((pyroBonus) => {
        readDamage('Charged Attack').then((damageWithBuff) => {
          openTeamSettings()
          setButton(empyrean, false)
          readBasicStat('HuTao', 'Pyro DMG Bonus').then((pyroWithoutBuff) => {
            readDamage('Charged Attack').then((damageWithoutBuff) => {
              const expectedRatio = (1 + pyroBonus / 100) / (1 + pyroWithoutBuff / 100)
              const actualRatio = damageWithBuff / damageWithoutBuff
              cy.task('agentQaLog', {
                test: 'Empyrean damage formula',
                recipient: 'HuTao',
                metric: 'Charged Attack avg-DMG ratio',
                withBuff: damageWithBuff,
                withoutBuff: damageWithoutBuff,
                actualRatio,
                expectedRatio,
                pyroBonusWithBuff: pyroBonus,
                pyroBonusWithoutBuff: pyroWithoutBuff,
              })
              expect(
                actualRatio,
                'Charged Attack follows the additive DMG Bonus bucket'
              ).to.be.closeTo(expectedRatio, 0.002)
            })
          })
        })
      })
    })
  })
})
