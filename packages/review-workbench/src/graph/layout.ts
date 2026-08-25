import type {ThreadViewModel} from "../types";

export interface ArgumentGraphLayout {
  rootId: string;
  levels: ThreadViewModel[][];
}

export function layoutArgumentGraph(threads: ThreadViewModel[]): ArgumentGraphLayout {
  const roots = threads.filter((thread) => thread.parentThreadId === null);
  if (roots.length !== 1) throw new Error(`argument graph requires exactly one root; found ${roots.length}`);
  const ids = new Set(threads.map((thread) => thread.threadId));
  for (const thread of threads) {
    if (thread.parentThreadId !== null && !ids.has(thread.parentThreadId)) {
      throw new Error(`argument graph thread ${thread.threadId} has missing parent ${thread.parentThreadId}`);
    }
  }
  const maxDepth = Math.max(...threads.map((thread) => thread.depth));
  const levels = Array.from({length: maxDepth}, (_, index) => threads
    .filter((thread) => thread.depth === index + 1)
    .sort((left, right) => left.threadId < right.threadId ? -1 : left.threadId > right.threadId ? 1 : 0));
  return {rootId: roots[0]!.threadId, levels};
}
