import { expect, test, vi } from 'vitest'
import { act, render } from '@lynx-js/react/testing-library'

const lyricState = vi.hoisted(() => ({ currentIndex: 0 }))

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../store/index.js', () => ({
  usePlayerStore: (select: (state: object) => unknown) => select({ seek: vi.fn() }),
  useLyricStore: (select: (state: object) => unknown) => select({
    lyrics: Array.from({ length: 20 }, (_, index) => ({ text: 'Line ' + index, timeMs: index * 1000 })),
    currentIndex: lyricState.currentIndex,
    synced: true,
    translationMap: new Map(),
    romanizationMap: new Map(),
  }),
}))
import { LyricsView } from '../widgets/LyricsView.js'

test('centering is immediate on entry and smooth when the active line advances', async () => {
  const query = lynx.createSelectorQuery() as unknown as { selectUniqueID: (id: number) => object }
  const invoke = vi.spyOn(Object.getPrototypeOf(query.selectUniqueID(0)), 'invoke').mockReturnValue({ exec: vi.fn() })
  try {
    const view = render(<LyricsView />)
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
      method: 'scrollIntoView',
      params: { scrollIntoViewOptions: { block: 'center', behavior: 'none' } },
    }))
    invoke.mockClear()
    lyricState.currentIndex = 1
    await act(async () => { view.rerender(<LyricsView />) })
    expect(invoke).toHaveBeenCalledWith(expect.objectContaining({
      method: 'scrollIntoView',
      params: { scrollIntoViewOptions: { block: 'center', behavior: 'smooth' } },
    }))
  } finally {
    invoke.mockRestore()
  }
})
