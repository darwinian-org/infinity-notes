// Fail-closed domain errors. Every BookOps failure mode carries a stable
// code so callers (and tests) can distinguish boundary violations,
// contract violations, and race outcomes without string matching.

export type BookOpsErrorCode =
  | "BOOKOPS_PATH_UNSAFE"
  | "BOOKOPS_RUNTIME_BOUNDARY"
  | "BOOKOPS_CONTRACT_VIOLATION"
  | "BOOKOPS_NOT_FOUND"
  | "BOOKOPS_ALREADY_EXISTS"
  | "BOOKOPS_LEASE_HELD"
  | "BOOKOPS_PLAN_REQUIRED"
  | "BOOKOPS_COORDINATOR_HELD";

export class BookOpsError extends Error {
  readonly code: BookOpsErrorCode;

  constructor(code: BookOpsErrorCode, message: string) {
    super(message);
    this.name = "BookOpsError";
    this.code = code;
  }
}

export function pathUnsafe(detail: string): BookOpsError {
  return new BookOpsError("BOOKOPS_PATH_UNSAFE", detail);
}

export function runtimeBoundary(detail: string): BookOpsError {
  return new BookOpsError("BOOKOPS_RUNTIME_BOUNDARY", detail);
}

export function contractViolation(detail: string): BookOpsError {
  return new BookOpsError("BOOKOPS_CONTRACT_VIOLATION", detail);
}

export function planRequired(detail: string): BookOpsError {
  return new BookOpsError("BOOKOPS_PLAN_REQUIRED", detail);
}
