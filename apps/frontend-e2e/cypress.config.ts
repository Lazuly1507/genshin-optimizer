import { nxE2EPreset } from '@nx/cypress/plugins/cypress-preset'
import { defineConfig } from 'cypress'

const nxPreset = nxE2EPreset(__filename, {
  cypressDir: 'src',
  bundler: 'vite',
  webServerCommands: {
    default: 'yarn nx run frontend:dev',
    production: 'yarn nx run frontend:preview',
  },
  ciWebServerCommand: 'yarn nx run frontend:preview',
  ciBaseUrl: 'http://localhost:4300',
})

export default defineConfig({
  screenshotOnRunFailure: false,
  video: false,
  e2e: {
    defaultCommandTimeout: 15000,
    ...nxPreset,
    async setupNodeEvents(on, config) {
      on('task', {
        agentQaLog(record: unknown) {
          console.log(`[agent-qa] ${JSON.stringify(record)}`)
          return null
        },
      })
      return nxPreset.setupNodeEvents(on, config)
    },
    baseUrl: 'http://localhost:4200',
    // Please ensure you use `cy.origin()` when navigating between domains and remove this option.
    // See https://docs.cypress.io/app/references/migration-guide#Changes-to-cyorigin
    injectDocumentDomain: true,
  },
})
