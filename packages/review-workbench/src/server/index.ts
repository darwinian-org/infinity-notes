import {createServer} from "node:http";
import type {AddressInfo} from "node:net";
import {assertLoopbackHost, createEvidenceHandler, type EvidenceHandlerOptions} from "./api";

export interface LocalEvidenceServer {
  url: string;
  close: () => Promise<void>;
}

export async function startEvidenceServer(options: EvidenceHandlerOptions & {host: string; port: number}): Promise<LocalEvidenceServer> {
  assertLoopbackHost(options.host);
  const handler = createEvidenceHandler(options);
  const server = createServer(async (request, response) => {
    try {
      const url = `http://${options.host}:${(server.address() as AddressInfo | null)?.port ?? options.port}${request.url ?? "/"}`;
      const result = await handler(new Request(url, {method: request.method ?? "GET", headers: request.headers as HeadersInit}));
      response.statusCode = result.status;
      result.headers.forEach((value, name) => response.setHeader(name, value));
      if (request.method === "HEAD" || result.body === null) response.end();
      else response.end(Buffer.from(await result.arrayBuffer()));
    } catch (error) {
      response.statusCode = 500;
      response.setHeader("cache-control", "no-store");
      response.end(`review evidence server error: ${(error as Error).message}\n`);
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(options.port, options.host, () => {
      server.off("error", reject);
      resolve();
    });
  });
  const address = server.address() as AddressInfo;
  return {
    url: `http://${options.host}:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
  };
}
