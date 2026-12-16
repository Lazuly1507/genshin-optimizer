# Character Kit Domain Engine Design

## Intent

Build a structured, object-oriented representation of complete character kits so an agent can follow an attack or buff from its source description through activation state and formula to the rendered UI result. The goal is auditable mechanics and repeatable numeric verification, not merely harvesting text or adding more per-character beta sheet code.

## Goals

- Ingest versioned kit data for released and unreleased characters, retaining immutable raw EN/ZH source payloads and source/version provenance.
- Represent abilities, hits, triggers, runtime states, effects, and formulas as typed domain objects with stable IDs.
- Use composition and polymorphic effect/formula classes rather than a subclass per character or a generic bag of untyped fields.
- Execute a deterministic event/state simulation for toggles, durations, stacks, ICDs, hit events, and recipient rules.
- Explain each calculated result as a trace of contributing abilities, active states, effects, formula nodes, and source evidence.
- Generate numeric regression cases with independent expected values and surface uncertain/unclassified descriptions instead of guessing.

## Non-goals

- Replacing the production GO damage engine in the first milestone.
- Auto-inferring every mechanic from prose without human review.
- Treating translated descriptions as independent numeric oracles.
- Creating a separate character subclass for each kit.

## Approaches

1. **OOP domain model plus composition (recommended):** immutable kit definitions compose `Ability`, `HitDefinition`, `Trigger`, `StateDefinition`, `Effect`, and `Formula` objects. Runtime instances live in a `BattleContext`; effect and formula behavior is polymorphic. This matches the requested OOP style while keeping character data declarative and shared mechanics reusable.
2. **Schema-only JSON / generic interpreter:** simple to ingest and diff, but behavior and validation devolve into large tagged unions and switches; result explanations and mechanic-specific invariants are less natural.
3. **Class hierarchy per character:** familiar and expressive for a few examples, but creates inheritance duplication, tightly couples upstream content to code, and is difficult to update for every patch.

The chosen direction is approach 1. Raw source remains data; normalized definitions instantiate domain objects. A first slice proves the model on several kits and mechanics before replacing any production integration. Existing Lunaris sync/classification code becomes an upstream adapter and evidence source, not the long-term runtime model.

## Domain model

- `CharacterKit`: aggregate root with identity, version, locale references, base stats, abilities, passives, constellations, triggers, states, and effects.
- `ArtifactSetDefinition` (and `WeaponDefinition` as needed): lightweight equipment/external-source aggregate sharing the same `TriggerDefinition`, `StateDefinition`, and `Effect` primitives so artifact set bonuses (e.g., Empyrean Sojourn 4pc) are not conflated with character kits.
- `Ability` and `HitDefinition`: stable namespaced IDs, talent level, damage type, hit role, and a `Formula` root.
- `TriggerDefinition`: event predicate, actor/target filters, and optional team/field conditions.
- `StateDefinition` / `RuntimeState`: activation, expiration, stack policy, ICD, and transitions. UI toggles issue commands to the same runtime state API; they are not a second mechanic implementation.
- `Effect` polymorphic family: stat modifier, damage-bonus bucket, flat/base damage, independent multiplier, infusion/transform, crit, resistance/defense modifier, healing, and utility effects.
- `Formula` polymorphic expression tree: constant, stat scaling, sum, product, cap, conditional branch, and damage pipeline stages.
- `SourceEvidence`: upstream entity/version/locale/path/raw text, extraction method, classification decision, confidence, and reviewer status.
- `EvaluationTrace`: input snapshot, active states, selected effects, formula nodes with intermediate values, recipients, result, and evidence links.

IDs are stable and locale-independent; display labels are resolved separately. Definitions should be serializable and diffable even though runtime behavior uses classes. Runtime effects must not mutate definitions.

## Data flow

`Versioned source snapshot -> raw evidence store -> normalize into kit definitions -> classify/review -> instantiate runtime graph -> apply events/state commands -> evaluate formula -> trace -> compare to independent oracle and UI DOM`

The first implementation milestone is a vertical slice: source acquisition for the existing Lunaris feed, the domain classes, explicit definitions for Hu Tao/Yelan/Pingmo, minimal Citlali (negative recipient control), and Empyrean Sojourn 4pc test mechanics, deterministic evaluator/state transitions, trace output, and headless UI comparisons. It is not completion of all characters. Full roster coverage follows only after the model proves expressive and the unresolved queue is reviewable.

## Oracle and verification rules

- Every test vector names source version, kit IDs, initial state, event sequence, recipient, selected hit/stat, expected result, tolerance, and independent evidence.
- Unit tests verify formula nodes and state transitions; integration tests compare aggregate results to independently hand-derived values; headless Cypress tests compare UI values and state controls.
- Metamorphic checks include: inactive state contributes zero; toggling off restores baseline; adding one non-stacking duplicate source does not double the effect; effects do not leak to filtered recipients; equivalent EN/ZH evidence resolves to the same mechanic or is flagged.
- A formula generated from the same production evaluator cannot serve as its own oracle.

## Constraints and risks

- Existing pipeline is TypeScript in `tools/lunaris-sync`; current normalizer flattens prose and talent multipliers into `Coefficient[]`, while the app's real sheet mechanics live elsewhere. The new domain engine must make this separation explicit.
- Keep upstream payloads immutable and preserve unknowns. Do not discard unsupported language fragments, suspicious IDs, or source disagreements.
- Separate game mechanic uncertainty from extraction failure and UI integration failure in reports.
- Do not migrate all existing character sheets or commit regenerated user import data during the proof milestone.

## Acceptance criteria for the first milestone

- Structured kit objects preserve source/version evidence and stable IDs for all abilities/hits in the selected sample kits.
- The same generic runtime engine handles the selected character mechanics without per-character evaluator subclasses.
- State toggle/event/expiration and formula tests pass with intermediate evaluation traces.
- Numeric UI checks can explain discrepancies through a trace and run without screenshot/video artifacts.
- Unsupported/conflicting data is reported as unresolved, not silently evaluated as a confident mechanic.
