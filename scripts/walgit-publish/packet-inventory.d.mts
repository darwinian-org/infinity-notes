// ABOUTME: Type declarations for the shared packet digest.
// ABOUTME: Lets TypeScript consumers import the single .mjs implementation without a copy.
export interface PacketFile { path: string; bytes: number; sha256: string }
export function packetInventory(root: string): {files: PacketFile[]; packetSha256: string};
