// ABOUTME: Tests for the build-commit resolver the frontend build stamps into index.html (I352 T9).
// ABOUTME: Explicit VITE_BUILD_COMMIT wins, then the Pages commit, then the repository HEAD; anything else fails closed.
import {describe, expect, it} from 'vitest'
import {resolveBuildCommit} from './build-commit.mjs'

const SHA = 'a'.repeat(40)

describe('resolveBuildCommit', () => {
  it('prefers an explicit VITE_BUILD_COMMIT, then the Pages-provided commit, then the repository HEAD', () => {
    expect(resolveBuildCommit({env: {VITE_BUILD_COMMIT: SHA, CF_PAGES_COMMIT_SHA: 'b'.repeat(40)}, gitHead: () => 'c'.repeat(40)})).toBe(SHA)
    expect(resolveBuildCommit({env: {CF_PAGES_COMMIT_SHA: 'b'.repeat(40)}, gitHead: () => 'c'.repeat(40)})).toBe('b'.repeat(40))
    expect(resolveBuildCommit({env: {}, gitHead: () => `${'c'.repeat(40)}\n`})).toBe('c'.repeat(40))
  })
  it('fails closed on a malformed value or when no commit can be resolved', () => {
    expect(() => resolveBuildCommit({env: {VITE_BUILD_COMMIT: 'abc'}, gitHead: () => SHA})).toThrow(/VITE_BUILD_COMMIT/)
    expect(() => resolveBuildCommit({env: {}, gitHead: () => { throw new Error('not a git repository') }})).toThrow(/VITE_BUILD_COMMIT/)
    expect(() => resolveBuildCommit({env: {}, gitHead: () => 'HEAD'})).toThrow(/commit sha/)
  })
})
