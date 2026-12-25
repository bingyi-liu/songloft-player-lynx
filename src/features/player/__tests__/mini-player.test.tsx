import '@testing-library/jest-dom'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { act, fireEvent, getQueriesForElement, render as renderWithLynx } from '@lynx-js/react/testing-library'

const { navigate, castState } = vi.hoisted(() => ({
  navigate: vi.fn(),
  castState: {
    casting: false,
    targetName: '',
    device: null as { account_id: string; device_id: string; name?: string } | null,
    busy: false,
    pickerOpen: false,
    openPicker: vi.fn(),
  },
}))

vi.mock('react-i18next', async () =>
  (await import('../../../__tests__/_render-mocks.js')).mockReactI18next(),
)
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../store/cast-store.js', () => {
  const useCastStore = (selector: (s: typeof castState) => unknown) => selector(castState)
  return { useCastStore: Object.assign(useCastStore, { getState: () => castState }) }
})
vi.mock('../store/player-store.js', async () => {
  const actual = await vi.importActual<typeof import('../store/player-store.js')>(
    '../store/player-store.js',
  )
  const { makePlayerStoreMock } = await import('../../../__tests__/_render-mocks.js')
  return makePlayerStoreMock(actual)
})

const { MiniPlayer } = await import('../widgets/MiniPlayer.js')
const { usePlayerStore } = await import('../store/player-store.js')

beforeEach(() => {
  navigate.mockReset()
  castState.casting = false
  castState.targetName = ''
  castState.device = null
  castState.openPicker.mockReset()
})
afterEach(() => vi.clearAllMocks())

async function view() {
  renderWithLynx(<MiniPlayer />)
  await act(async () => { await Promise.resolve() })
  return getQueriesForElement(elementTree.root!)
}

test('shows the current song, queue and play control without a left device chip', async () => {
  const { queryByText, queryByTestId } = await view()
  expect(queryByText('Mock Song')).toBeInTheDocument()
  expect(queryByText('Mock Artist · Mock Album')).toBeInTheDocument()
  expect(queryByTestId('mini-device-chip')).toBeNull()
  expect(queryByTestId('mini-queue-btn')).toBeInTheDocument()
  expect(queryByTestId('mini-play-btn')).toBeInTheDocument()
})

test('device switching lives only in the top-right chip, not the playback bar', async () => {
  castState.casting = true
  castState.targetName = '小爱音箱 Pro'
  const { queryByTestId } = await view()
  expect(queryByTestId('mini-device-chip')).toBeNull()
})

test('tapping the capsule opens the full player', async () => {
  const { queryByTestId } = await view()
  await act(async () => { fireEvent.tap(queryByTestId('mini-player')!) })
  expect(navigate).toHaveBeenCalledWith({ to: '/player' })
})

test('play and queue buttons are present', async () => {
  const { queryByTestId } = await view()
  expect(queryByTestId('mini-play-btn')).toBeInTheDocument()
  expect(queryByTestId('mini-queue-btn')).toBeInTheDocument()
})

test('mirrors play state into the play button label', async () => {
  usePlayerStore.setState({ isPlaying: false })
  const { queryByTestId } = await view()
  expect(queryByTestId('mini-play-btn')!.getAttribute('accessibility-label')).toBe('Play')
})
