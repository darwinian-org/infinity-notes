// Root pnpm scripts execute the package binary with packages/bookops as cwd.
// Operator paths are repository-relative by contract, never package-relative.
import {resolve} from "node:path";
import type {RuntimeContext} from "./runtime-context.ts";

export function resolveRepositoryPath(context: Pick<RuntimeContext, "repositoryRoot">, path: string): string {
  return resolve(context.repositoryRoot, path);
}
