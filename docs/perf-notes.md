# Performance notes (measured 2026-12-16, Muse VM 1.5 CPU / 4 vCPU visible)

## Measurements (median of repeated runs)
- Production build `nx build frontend --skip-nx-cache`: 43s / 27s / 25s (median 27s).
- Main chunk `index-*.js`: ~1.61 MB raw (~0.39 MB gzip for the largest src chunk class);
  total `dist/apps/frontend` 324 MB on disk, dominated by `assets/locales` (61 MB,
  loaded per-language on demand) and images/OCR data, not initial JS.
- Local page load (headless Chrome, production build): DOMContentLoaded ~0.69s,
  load ~1.55s on the team/character page.
- Optimizer set-permutation generation (`artSetPerm`, 30 sets): no-required
  1 filter, 0.37ms median; required-4pc 6 filters, 0.01ms median.
- Build search space with required 4pc (1/5 of each slot is the required set):
  10/slot: 100,000 -> 672 builds (0.67%); 20/slot: 3.2M -> 21,504 (0.67%);
  40/slot: 102.4M -> 688,128 (0.67%). Required-4pc cuts the space by ~99.3%
  in this sample before pruning.

## Architecture facts
- Solver already runs in parallel Web Workers (`GOSolver`/`BackgroundWorker`,
  thread count selectable in UI, default 4) with branch-and-bound style
  pruning (`pruneAll`: order/range/node-range micropasses).
- Pages are already lazy-loaded (`React.lazy` per route in App.tsx).
- Calculation is a formula graph (`gi/wr`) shared by UI display and solver;
  porting the hot path to Rust/C++/Go WASM would mean duplicating that graph
  semantics and keeping it in sync with every beta mechanic change.

## Decision
- Keep web + current JS solver/workers. No stack change: Tauri/Electron would
  run the same JS in a webview (no solver speed gain), and a WASM rewrite is
  only justified if profiling on James's machine shows solver-bound waits
  after pruning; the required-4pc constraint already removes ~99% of the
  space in the sampled distribution.
- Low-risk render optimization applied: removed `backdrop-filter` blur from
  every Paper/Card (hundreds of cards on artifact/character pages); blur is
  kept on header/dialog/menu/popover only. Visual glass look is preserved via
  translucent background, border, radius and shadow.
- Revisit WASM/native only with a profile from a large real inventory
  (e.g. >500 artifacts, no required set, multi-target) showing minutes-long
  solves; then port only the inner evaluation loop behind the same worker
  protocol and verify identical best builds on the same sample data.
