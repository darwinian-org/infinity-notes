const identity = (value: string | undefined, fallback: string): string => {
  const normalized = value?.trim()
  if (!normalized || /["'<>\s]/u.test(normalized)) return fallback
  return normalized
}

export function injectBuildIdentity(html: string, env: NodeJS.ProcessEnv = process.env): string {
  const commitSha = identity(env.INFINITY_NOTES_FRONTEND_BUILD_SHA, 'development')
  const buildId = identity(env.INFINITY_NOTES_FRONTEND_BUILD_ID, 'local')
  return html
    .replace(/__INFINITY_NOTES_BUILD_SHA__/g, commitSha)
    .replace(/__INFINITY_NOTES_BUILD_ID__/g, buildId)
}
