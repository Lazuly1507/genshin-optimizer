import type { StateId } from './identity'
import type { SnapshotMode, StateDefinition } from './kit'

/** Mutable runtime instance of an immutable StateDefinition. */
export class RuntimeState {
  readonly definition: StateDefinition
  readonly snapshotMode: SnapshotMode
  readonly triggerQuota: number | null
  readonly quotaPerAlly: boolean
  active = false
  stacks = 0
  activatedAtSec?: number
  expiresAtSec?: number
  lastTriggeredAtSec?: number
  remainingQuota: number | null = null
  readonly remainingQuotaByAlly = new Map<string, number>()
  readonly sources = new Set<string>()

  constructor(definition: StateDefinition) {
    this.definition = definition
    this.snapshotMode = definition.snapshotMode ?? 'DYNAMIC'
    this.triggerQuota = definition.triggerQuota ?? null
    this.quotaPerAlly = definition.quotaPerAlly ?? false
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

    if (this.triggerQuota !== null) {
      this.remainingQuota = this.triggerQuota
      this.remainingQuotaByAlly.clear()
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

  consumeQuota(allyId = 'shared'): boolean {
    if (!this.active) return false
    if (this.triggerQuota === null) return true
    if (this.quotaPerAlly) {
      const current = this.remainingQuotaByAlly.get(allyId) ?? this.triggerQuota
      if (current <= 0) return false
      this.remainingQuotaByAlly.set(allyId, current - 1)
      return true
    }
    const current = this.remainingQuota ?? 0
    if (current <= 0) return false
    this.remainingQuota = current - 1
    if (this.remainingQuota === 0) {
      this.deactivate()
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
    this.remainingQuota = null
    this.remainingQuotaByAlly.clear()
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
    this.remainingQuota = null
    this.remainingQuotaByAlly.clear()
  }
}
