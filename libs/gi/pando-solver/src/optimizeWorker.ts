import '@genshin-optimizer/gi/formula/resCustomOp'
import { installWorkerHandler } from '@genshin-optimizer/game-opt/solver/workerHandle'

/**
 * GI optimizer worker entry. The generic solver worker knows nothing
 * about Genshin custom operations, and its realm's `customOps` registry
 * starts empty, so a detached DMG node carrying `custom('res', preRes)`
 * (which survives the main-thread global prune whenever enemy RES
 * varies with the candidates) crashed the worker's first range pass
 * reading `.range` of `undefined`. Registering the leaf `res` module
 * here -- not the formula index, which would pull all formula data
 * into the worker bundle -- gives the worker the same registry the
 * main thread has.
 */
installWorkerHandler()
