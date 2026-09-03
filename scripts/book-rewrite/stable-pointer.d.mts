// ABOUTME: Type declarations for the shared stable-pointer digest helper.
// ABOUTME: Lets TypeScript consumers import the single .mjs implementation without a copy.
export function stablePointer(pointer: unknown): Record<string, unknown> | null;
export function stablePointerSha256(pointer: unknown): string;
