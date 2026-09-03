// ABOUTME: Resolves the commit the frontend build stamps into index.html as its build-commit marker.
// ABOUTME: Explicit VITE_BUILD_COMMIT wins, then the Pages-provided commit, then the repository HEAD; a build without one fails closed.
const SHA1 = /^[a-f0-9]{40}$/

export function resolveBuildCommit({env, gitHead}) {
  for (const [name, value] of [['VITE_BUILD_COMMIT', env.VITE_BUILD_COMMIT], ['CF_PAGES_COMMIT_SHA', env.CF_PAGES_COMMIT_SHA]]) {
    if (value === undefined || value === '') continue
    if (!SHA1.test(value)) throw new Error(`${name} must be a full lowercase commit sha`)
    return value
  }
  let head
  try {
    head = String(gitHead()).trim()
  } catch (error) {
    throw new Error(`build commit unavailable: set VITE_BUILD_COMMIT (${error instanceof Error ? error.message : String(error)})`)
  }
  if (!SHA1.test(head)) throw new Error('build commit unavailable: repository HEAD is not a commit sha; set VITE_BUILD_COMMIT')
  return head
}
