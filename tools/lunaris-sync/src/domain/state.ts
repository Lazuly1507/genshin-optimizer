import type { StateId } from './identity'
import type { StateDefinition } from './kit'

/** Mutable runtime instance of an immutable StateDefinition. */
export class RuntimeState {
  readonly definition: StateDefinition
  active = false
  stacks = 0
  activatedAtSec?: number
  expiresAtSec?: number
  lastTriggeredAtSec?: number
  readonly sources = new Set<string>()

  constructor(definition: StateDefinition) {
    this.definition = definition
  }

  get id(): StateId {
    return this.definition.id
  }

  canTrigger(nowSec: number): boolean {
    if (
      this.definition.icdSec !== undefined &&
      this.lastTriggeredAtSec !== undefined
    ) {
      return nowSec - this.lastTriggeredAtSec >= this.definition.icdSec
    }
    return true
  }

  activate(nowSec: number, sourceKey = 'default', stacks = 1): boolean {
    if (!this.canTrigger(nowSec)) {
      return false
    }

    this.sources.add(sourceKey)
    this.lastTriggeredAtSec = nowSec
    this.activatedAtSec = nowSec

    if (this.definition.durationSec !== undefined) {
      this.expiresAtSec = nowSec + this.definition.durationSec
    }

    if (!this.active) {
      this.active = true
      this.stacks = Math.min(stacks, this.definition.maxStacks)
      return true
    }

    switch (this.definition.stackPolicy) {
      case 'replace':
        this.stacks = Math.min(stacks, this.definition.maxStacks)
        break
      case 'refresh':
        this.stacks = Math.max(
          this.stacks,
          Math.min(stacks, this.definition.maxStacks)
        )
        break
      case 'cap':
        this.stacks = Math.min(this.stacks + stacks, this.definition.maxStacks)
        break
      case 'stack-independent':
        this.stacks += stacks
        break
    }
    return true
  }

  deactivate(sourceKey?: string): void {
    if (sourceKey) {
      this.sources.delete(sourceKey)
      if (this.sources.size > 0) {
        return
      }
    } else {
      this.sources.clear()
    }
    this.active = false
    this.stacks = 0
    this.activatedAtSec = undefined
    this.expiresAtSec = undefined
  }

  tick(nowSec: number): boolean {
    if (
      this.active &&
      this.expiresAtSec !== undefined &&
      nowSec >= this.expiresAtSec
    ) {
      this.deactivate()
      return true
    }
    return false
  }

  reset(): void {
    this.sources.clear()
    this.active = false
    this.stacks = 0
    this.activatedAtSec = undefined
    this.expiresAtSec = undefined
    this.lastTriggeredAtSec = undefined
  }
}
