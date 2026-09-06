// ABOUTME: Guards responsive layout contracts that are easy to regress in the global stylesheet.
// ABOUTME: Keeps long editorial shelf questions readable without hiding their metadata on phones.

import {readFileSync} from 'node:fs'
import {describe, expect, it} from 'vitest'

const styles = readFileSync('src/styles.css', 'utf8')

describe('mobile shelf header styles', () => {
  it('stacks the shelf question above blurb and count at the phone breakpoint', () => {
    const phoneBreakpoint = styles.match(/@media\s*\(max-width:\s*500px\)/)?.index
    expect(phoneBreakpoint).toBeTypeOf('number')
    const phoneStyles = styles.slice(phoneBreakpoint)

    expect(phoneStyles).toMatch(
      /\.feed-row-head\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto;/s,
    )
    expect(phoneStyles).toMatch(
      /\.feed-row-head h2\s*\{[^}]*grid-column:\s*1\s*\/\s*-1;/s,
    )
  })
})

describe('shelf row scrollport', () => {
  it('keeps the first cover inset by matching scroll-padding to the row padding', () => {
    // Without scroll-padding-inline, scroll-snap-align: start snaps the
    // first card to the snapport origin and scrolls the padding away.
    expect(styles).toMatch(
      /\.feed-row-scroll\s*\{[^}]*scroll-padding-inline:\s*40px;/s,
    )

    const tablet = styles.match(/@media\s*\(max-width:\s*860px\)/)?.index
    expect(tablet).toBeTypeOf('number')
    const tabletStyles = styles.slice(tablet)
    expect(tabletStyles).toMatch(/\.feed-row-scroll\s*\{[^}]*scroll-padding-inline:\s*20px;/s)
    expect(tabletStyles).toMatch(/\.feed-row-scroll\s*\{[^}]*gap:\s*3px;/s)

    const phone = styles.match(/@media\s*\(max-width:\s*500px\)/)?.index
    expect(phone).toBeTypeOf('number')
    expect(styles.slice(phone)).toMatch(/\.feed-row-scroll\s*\{[^}]*scroll-padding-inline:\s*18px;/s)
  })
})

describe('drawer grab zone and cover spines', () => {
  it('makes the handle row a real drag surface', () => {
    // touch-action: none keeps the page behind from stealing the gesture.
    expect(styles).toMatch(/\.feed-drawer-top\s*\{[^}]*touch-action:\s*none;/s)
    expect(styles).toMatch(/\.feed-drawer-top\s*\{[^}]*cursor:\s*grab;/s)
  })

  it('clamps cover titles and authors inside both cover faces', () => {
    for (const selector of ['.feed-cover-title', '.feed-cover-image-title']) {
      const rule = styles.match(new RegExp(
        `${selector.replace('.', '\\.')}\\s*\\{[^}]*\\}`,
        's',
      ))?.[0]
      expect(rule).toBeTypeOf('string')
      expect(rule).toMatch(/-webkit-line-clamp:\s*3;/)
      expect(rule).toMatch(/overflow-wrap:\s*anywhere;/)
    }
    for (const selector of ['.feed-cover-author', '.feed-cover-image-author']) {
      const rule = styles.match(new RegExp(
        `${selector.replace('.', '\\.')}\\s*\\{[^}]*\\}`,
        's',
      ))?.[0]
      expect(rule).toBeTypeOf('string')
      expect(rule).toMatch(/-webkit-line-clamp:\s*2;/)
    }
  })
})
