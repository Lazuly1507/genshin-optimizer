import { act, render } from '@testing-library/react'
import { useState } from 'react'
import type { ProgressStore } from './OptimizeProgress'
import { createProgressStore, OptimizeProgress } from './OptimizeProgress'

/**
 * The shape of `Optimize` in `./index`: a filter grid rendered from the
 * component's own inputs, next to the progress indicator. The real grid
 * needs the database, the calculator and the page context, so it is stood
 * in for by a counter -- what is under test is who subscribes to progress,
 * which is exactly this structure.
 */
function Page({
  store,
  filter,
  onFilterRender,
}: {
  store: ProgressStore
  filter: string
  onFilterRender: () => void
}) {
  return (
    <div>
      <FilterGrid filter={filter} onRender={onFilterRender} />
      <OptimizeProgress store={store} />
    </div>
  )
}

function FilterGrid({
  filter,
  onRender,
}: {
  filter: string
  onRender: () => void
}) {
  onRender()
  return <div>{filter}</div>
}

const tick = (computed: number) => ({
  computed,
  failed: 0,
  skipped: 100,
  remaining: 1000 - computed,
  total: 1100,
})

test('progress reports re-render only the indicator, not the filter grid', () => {
  const store = createProgressStore()
  let filterRenders = 0
  const { container, rerender } = render(
    <Page
      store={store}
      filter="rainbow"
      onFilterRender={() => filterRenders++}
    />
  )
  expect(filterRenders).toBe(1)
  expect(container.textContent).not.toContain('computed')

  // ten solver reports, as sent every ~50ms while optimizing
  for (let i = 1; i <= 10; i++) act(() => store.set(tick(i * 100)))
  expect(filterRenders).toBe(1) // no grid re-render at all
  expect(container.textContent).toContain((1000).toLocaleString())

  // clearing hides the indicator, still without touching the grid
  act(() => store.set(undefined))
  expect(filterRenders).toBe(1)
  expect(container.textContent).not.toContain('computed')

  // and the grid is not frozen: its own inputs still re-render it
  rerender(
    <Page store={store} filter="set4" onFilterRender={() => filterRenders++} />
  )
  expect(filterRenders).toBe(2)
  expect(container.textContent).toContain('set4')
})

test('a store per component instance, stable setter', () => {
  const seen: ProgressStore[] = []
  function Host() {
    const [store] = useState(createProgressStore)
    seen.push(store)
    return <OptimizeProgress store={store} />
  }
  const { rerender } = render(<Host />)
  rerender(<Host />)
  expect(seen[0]).toBe(seen[seen.length - 1])
  expect(createProgressStore()).not.toBe(seen[0])
})
