import {readFileSync} from "node:fs";
import {extname} from "node:path";
import {EvidencePathError, resolveEvidenceFile, validateRelativeEvidencePath} from "./path-policy";

export interface EvidenceHandlerOptions {
  bookRoot: string;
  session: unknown;
  artifactPaths: string[];
  sourceUnitRoutes: Record<string, string>;
  staticRoot?: string;
}

const SECURITY_HEADERS = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
} as const;

function contentType(path: string): string {
  switch (extname(path).toLowerCase()) {
    case ".json": return "application/json; charset=utf-8";
    case ".md": return "text/markdown; charset=utf-8";
    case ".png": return "image/png";
    case ".jpg": case ".jpeg": return "image/jpeg";
    case ".webp": return "image/webp";
    case ".html": return "text/html; charset=utf-8";
    case ".css": return "text/css; charset=utf-8";
    case ".js": return "text/javascript; charset=utf-8";
    default: return "application/octet-stream";
  }
}

function response(body: BodyInit | null, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(body, {status, headers: {...SECURITY_HEADERS, ...headers}});
}

export function assertLoopbackHost(host: string): void {
  if (host !== "127.0.0.1") throw new Error("review evidence server must bind exactly to 127.0.0.1");
}

export function createEvidenceHandler(options: EvidenceHandlerOptions): (request: Request) => Promise<Response> {
  const allowed = new Set(options.artifactPaths.map(validateRelativeEvidencePath));
  return async (request: Request): Promise<Response> => {
    if (request.method !== "GET" && request.method !== "HEAD") return response("method not allowed\n", 405);
    const url = new URL(request.url);
    if (url.pathname === "/api/session") {
      return response(request.method === "HEAD" ? null : `${JSON.stringify(options.session)}\n`, 200,
        {"content-type": "application/json; charset=utf-8"});
    }
    let requested: string | null = null;
    if (url.pathname === "/api/artifact") requested = url.searchParams.get("path");
    if (url.pathname === "/api/source") {
      const unit = url.searchParams.get("unit");
      requested = unit ? options.sourceUnitRoutes[unit] ?? null : null;
    }
    if (requested === null && !url.pathname.startsWith("/api/") && options.staticRoot) {
      try {
        const decoded = decodeURIComponent(url.pathname).replace(/^\/+/, "");
        const candidate = decoded === "" ? "index.html" : decoded;
        let path: string;
        try { path = resolveEvidenceFile(options.staticRoot, candidate); }
        catch (error) {
          if (!(error instanceof EvidencePathError) || error.status !== 404) throw error;
          path = resolveEvidenceFile(options.staticRoot, "index.html");
        }
        return response(request.method === "HEAD" ? null : readFileSync(path), 200,
          {"content-type": contentType(path)});
      } catch (error) {
        if (error instanceof EvidencePathError) return response(`${error.message}\n`, error.status);
        if (error instanceof URIError) return response("unsafe static path\n", 400);
        throw error;
      }
    }
    if (requested === null) return response("not found\n", 404);
    try {
      const safe = validateRelativeEvidencePath(requested);
      if (!allowed.has(safe) && !Object.values(options.sourceUnitRoutes).includes(safe)) {
        return response("not found\n", 404);
      }
      const path = resolveEvidenceFile(options.bookRoot, safe);
      const bytes = request.method === "HEAD" ? null : readFileSync(path);
      return response(bytes, 200, {"content-type": contentType(safe)});
    } catch (error) {
      if (error instanceof EvidencePathError) return response(`${error.message}\n`, error.status);
      throw error;
    }
  };
}
