import type {OperatorCapability} from "../capabilities.ts";
import type {RuntimeContext} from "../runtime-context.ts";

export interface CommandContext extends RuntimeContext {
  now: () => Date;
}

export interface BookOpsCommand {
  family: string;
  usage: string;
  capability: OperatorCapability | null;
  run(argv: string[], context: CommandContext): Promise<number>;
}
