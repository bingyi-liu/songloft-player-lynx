import { readFileSync } from 'node:fs'
import path from 'node:path'

import { expect, test } from 'vitest'

/**
 * Static assertions on the mini-player stylesheet (compact floating capsule:
 * cover + meta + queue + play over a bottom-pinned progress line). The Vitest
 * env has no layout engine, so capsule geometry and truncation rules are only
 * assertable in the CSS itself.
 */
const CSS = path.resolve(__dirname, '../widgets/MiniPlayer.css')

function rules(): string {
  return readFileSync(CSS, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
}

function block(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`^\\s*${escaped}\\s*\\{([^}]*)\\}`, 'm').exec(css)
  expect(match, `missing rule for ${selector}`).not.toBeNull()
  return match![1]!
}

test('the meta lines are one line, ellipsized on overflow', () => {
  const css = rules()
  for (const selector of ['.mini-player__title', '.mini-player__subtitle']) {
    const line = block(css, selector)
    expect(line).toMatch(/white-space:\s*nowrap/)
    expect(line).toMatch(/overflow:\s*hidden/)
    expect(line).toMatch(/text-overflow:\s*ellipsis/)
  }
})

test('the meta column can shrink below its content', () => {
  expect(block(rules(), '.mini-player__meta')).toMatch(/min-width:\s*0/)
})

test('the slim row is 40px, keeps the press opacity contract, and the progress line stays 2px at the bottom edge', () => {
  const css = rules()
  expect(block(css, '.mini-player__row')).toMatch(/height:\s*40px/)
  expect(block(css, '.mini-player:active .mini-player__row')).toMatch(/opacity:\s*var\(--press-opacity\)/)
  const progress = block(css, '.mini-player__progress')
  expect(progress).toMatch(/position:\s*absolute/)
  expect(progress).toMatch(/bottom:\s*0/)
  expect(progress).toMatch(/height:\s*2px/)
})

test('queue button and play button keep 44px tap targets while the painted discs stay 32px', () => {
  const css = rules()
  for (const selector of ['.mini-player__btn', '.mini-player__play-hit']) {
    const body = block(css, selector)
    expect(body).toMatch(/width:\s*var\(--tap-target\)/)
    expect(body).toMatch(/height:\s*var\(--tap-target\)/)
  }
  for (const selector of ['.mini-player__queue', '.mini-player__play']) {
    const body = block(css, selector)
    expect(body).toMatch(/width:\s*32px/)
    expect(body).toMatch(/height:\s*32px/)
  }
})
