export interface ReleaseHttpClientInput {
  workerUrl: string;
  token: string;
  fetcher?: (url: string, init?: RequestInit) => Promise<Response>;
}

export function releaseHttpClient({workerUrl, token, fetcher = fetch}: ReleaseHttpClientInput) {
  const base = workerUrl.replace(/\/$/u, "");
  const request = async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("x-infinity-notes-release-token", token);
    if (init.body !== undefined) headers.set("content-type", "application/json");
    const response = await fetcher(`${base}${path}`, {...init, headers});
    const text = await response.text();
    if (!response.ok) throw new Error(`release endpoint failed ${response.status}: ${text.slice(0, 500)}`);
    return text ? JSON.parse(text) : null;
  };
  return {
    lockStatus: () => request("/api/releases/lock"),
    active: () => request("/api/releases/active"),
    status: (releaseId: string) => request(`/api/releases/status?release_id=${encodeURIComponent(releaseId)}`),
    upload: (bookId: string, plan: unknown, files: Array<{key: string; content_base64: string}>) =>
      request(`/api/releases/upload/${encodeURIComponent(bookId)}`, {method: "POST", body: JSON.stringify({plan, files})}),
    post: (path: string, body: unknown) => request(path, {method: "POST", body: JSON.stringify(body)}),
  };
}
