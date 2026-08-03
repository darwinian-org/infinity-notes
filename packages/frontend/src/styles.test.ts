// ABOUTME: Guards responsive layout contracts that are easy to regress in the global stylesheet.
// ABOUTME: Keeps long editorial shelf questions readable without hiding their metadata on phones.

import {describe, expect, it} from 'vitest'
// @ts-expect-error Vitest runs in Node; the browser-only frontend tsconfig omits Node types.
import {readFileSync} from 'node:fs'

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
