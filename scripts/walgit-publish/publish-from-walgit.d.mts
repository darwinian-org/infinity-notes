// ABOUTME: Type declarations for the intake module's token sources used by the release runner CLI.
// ABOUTME: Only the token-source helpers are declared; the intake job itself stays script-internal.
export function tokenSourceFromFile(path: string): () => Promise<string>;
export function tokenSourceFromEnvironment(name: string, environment?: Record<string, string | undefined>): () => Promise<string>;
