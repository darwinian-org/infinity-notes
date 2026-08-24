export interface ReleaseHttpClientInput {
  workerUrl: string;
  token: string;
  fetcher?: (url: string, init?: RequestInit) => Promise<Response>;
}

export function releaseHttpClient({workerUrl, token, fetcher = fetch}: ReleaseHttpClientInput) {
  const base = workerUrl.replace(/\/$/u, "");
  const response = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("x-infinity-notes-release-token", token);
    if (init.body !== undefined) headers.set("content-type", "application/json");
    const response = await fetcher(`${base}${path}`, {...init, headers});
    const text = await response.text();
    if (!response.ok) throw new Error(`release endpoint failed ${response.status}: ${text.slice(0, 500)}`);
    return {value: text ? JSON.parse(text) : null, headers: response.headers};
  };
  const request = async (path: string, init: RequestInit = {}) => (await response(path, init)).value;
  return {
    lockStatus: () => request("/api/releases/lock"),
    active: () => request("/api/releases/active"),
    activeObservation: async () => {
      const observed = await response("/api/releases/active");
      return {pointer: observed.value, etag: observed.headers.get("x-infinity-notes-release-pointer-etag")};
    },
    catalog: () => request("/api/books"),
    inventory: (prefix: string) => request(`/api/releases/inventory?prefix=${encodeURIComponent(prefix)}`),
    status: (releaseId: string) => request(`/api/releases/status?release_id=${encodeURIComponent(releaseId)}`),
    upload: (bookId: string, lock: unknown, files: Array<{key: string; content_base64: string}>) =>
      request(`/api/releases/upload/${encodeURIComponent(bookId)}`, {method: "POST", body: JSON.stringify({lock, files})}),
    post: (path: string, body: unknown) => request(path, {method: "POST", body: JSON.stringify(body)}),
  };
}
