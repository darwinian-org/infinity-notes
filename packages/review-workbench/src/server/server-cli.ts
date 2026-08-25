import {readFileSync, writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {buildReviewViewData, buildSourceUnitRoutes, projectBrowserSession} from "./launcher";
import {startEvidenceServer} from "./index";

function option(argv: string[], name: string): string | undefined {
  const index = argv.indexOf(name);
  return index === -1 ? undefined : argv[index + 1];
}

async function main(argv = process.argv.slice(2)): Promise<void> {
  const bindingPath = option(argv, "--binding"), staticRoot = option(argv, "--static-root");
  const statusPath = option(argv, "--status-file"), portText = option(argv, "--port");
  if (!bindingPath || !staticRoot || !statusPath || !portText) {
    throw new Error("usage: server-cli --binding <json> --static-root <dist> --status-file <json> --port <port>");
  }
  const binding = JSON.parse(readFileSync(resolve(bindingPath), "utf8")) as {
    book_root: string; session: Record<string, unknown>; packet: {artifacts?: Array<{path?: unknown}>};
  };
  const meta = JSON.parse(readFileSync(resolve(binding.book_root, "meta.json"), "utf8")) as {title?: unknown};
  const artifactPaths = (binding.packet.artifacts ?? []).map((artifact) => artifact.path)
    .filter((path): path is string => typeof path === "string");
  const sourceUnitRoutes = buildSourceUnitRoutes(binding.book_root);
  const sessionProjection = projectBrowserSession(binding.session,
    typeof meta.title === "string" ? meta.title : String(binding.session.presentation_id ?? "Book review"),
    buildReviewViewData(binding.book_root, String(binding.session.gate_id ?? "mapped")),
    binding.packet as Record<string, unknown>);
  const server = await startEvidenceServer({bookRoot: binding.book_root, session: sessionProjection,
    artifactPaths, sourceUnitRoutes, staticRoot: resolve(staticRoot), host: "127.0.0.1", port: Number(portText)});
  writeFileSync(resolve(statusPath), `${JSON.stringify({schema_version: 1, status: "active", pid: process.pid,
    url: server.url, session_id: binding.session.session_id, packet_id: binding.session.packet_id,
    server_cli: resolve(process.argv[1]!), binding_path: resolve(bindingPath)}, null, 2)}\n`,
    {flag: "wx", mode: 0o600});
  const stop = async () => { await server.close(); process.exit(0); };
  process.once("SIGTERM", () => { void stop(); });
  process.once("SIGINT", () => { void stop(); });
}

main().catch((error) => { process.stderr.write(`review-workbench: ${(error as Error).message}\n`); process.exitCode = 1; });
