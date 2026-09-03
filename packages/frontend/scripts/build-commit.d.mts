// ABOUTME: Type declaration for the build-commit resolver used by vite.config.ts.
// ABOUTME: Keeps the single .mjs implementation importable from TypeScript.
export function resolveBuildCommit(input: {env: Record<string, string | undefined>; gitHead: () => string}): string
