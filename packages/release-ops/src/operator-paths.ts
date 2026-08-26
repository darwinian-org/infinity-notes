// pnpm --filter runs package scripts from the package directory while INIT_CWD
// retains the directory from which the operator invoked the root script.
// Every documented relative path must therefore resolve from INIT_CWD.
import {isAbsolute, resolve} from "node:path";

export function operatorWorkingDirectory(
  env: Pick<NodeJS.ProcessEnv, "INIT_CWD"> = process.env,
  currentWorkingDirectory: string = process.cwd(),
): string {
  const invocationRoot = env.INIT_CWD;
  if (invocationRoot && invocationRoot.trim()) {
    if (!isAbsolute(invocationRoot)) throw new Error("INIT_CWD must be an absolute operator invocation root");
    return resolve(invocationRoot);
  }
  return resolve(currentWorkingDirectory);
}

export function resolveOperatorPath(
  path: string,
  env: Pick<NodeJS.ProcessEnv, "INIT_CWD"> = process.env,
  currentWorkingDirectory: string = process.cwd(),
): string {
  return resolve(operatorWorkingDirectory(env, currentWorkingDirectory), path);
}
