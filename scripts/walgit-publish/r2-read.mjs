// ABOUTME: Read-only S3 client for R2: SigV4-signed GET for object bytes and paginated ListObjectsV2, nothing else.
// ABOUTME: The module has no write verb by construction, so anything built on it cannot mutate storage.
import {createHash, createHmac} from "node:crypto";

const sha256Hex = (data) => createHash("sha256").update(data).digest("hex");
const hmac = (key, data) => createHmac("sha256", key).update(data, "utf8").digest();
const EMPTY_PAYLOAD_SHA256 = sha256Hex("");

const encodeRfc3986 = (value) =>
  encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);

/** Encodes an object key segment by segment, the form both the URL and the canonical request use. */
export const encodeKeyPath = (key) => key.split("/").map(encodeRfc3986).join("/");

/**
 * Signs a GET request with AWS Signature Version 4. Only GET exists here: the
 * canonical request hard-codes the method, so no caller can sign a write.
 */
export function signGetRequest({accessKeyId, secretAccessKey, region, service, date, host, path, query, signedHeaderNames, extraHeaders = {}}) {
  const dateStamp = date.slice(0, 8);
  const headers = {host, "x-amz-date": date, ...extraHeaders};
  const names = [...signedHeaderNames].map((name) => name.toLowerCase()).sort();
  const canonicalHeaders = names.map((name) => `${name}:${String(headers[name]).trim()}\n`).join("");
  const signedHeaders = names.join(";");
  const canonicalRequest = ["GET", path, query, canonicalHeaders, signedHeaders, EMPTY_PAYLOAD_SHA256].join("\n");
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", date, scope, sha256Hex(canonicalRequest)].join("\n");
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), region), service), "aws4_request");
  const signature = createHmac("sha256", signingKey).update(stringToSign, "utf8").digest("hex");
  return {
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    headers,
  };
}

const amzDate = (now) => now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

const decodeXml = (text) =>
  text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");

const parseListing = (xml) => {
  const objects = [];
  for (const match of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
    const key = match[1].match(/<Key>([\s\S]*?)<\/Key>/)?.[1];
    const size = match[1].match(/<Size>(\d+)<\/Size>/)?.[1];
    const lastModified = match[1].match(/<LastModified>([\s\S]*?)<\/LastModified>/)?.[1];
    if (key === undefined) continue;
    const object = {key: decodeURIComponent(decodeXml(key)), size: Number(size ?? 0)};
    if (lastModified !== undefined) object.lastModified = decodeXml(lastModified);
    objects.push(object);
  }
  const truncated = /<IsTruncated>true<\/IsTruncated>/.test(xml);
  const token = xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)?.[1];
  return {objects, continuationToken: truncated && token !== undefined ? decodeXml(token) : null};
};

/**
 * A client that can list and read one bucket and do nothing else. Credentials
 * are held in the closure and never appear on any returned value.
 */
export function createReadOnlyR2({accountId, accessKeyId, secretAccessKey, bucket, fetchImpl = fetch, now = () => new Date(), retryDelayMs = 500}) {
  for (const [name, value] of Object.entries({accountId, accessKeyId, secretAccessKey, bucket})) {
    if (typeof value !== "string" || !value) throw new Error(`r2-read: ${name} is required`);
  }
  const host = `${accountId}.r2.cloudflarestorage.com`;

  const request = async (path, query) => {
    const date = amzDate(now());
    const {authorization, headers} = signGetRequest({
      accessKeyId, secretAccessKey, region: "auto", service: "s3", date, host, path, query,
      signedHeaderNames: ["host", "x-amz-content-sha256", "x-amz-date"],
      extraHeaders: {"x-amz-content-sha256": EMPTY_PAYLOAD_SHA256},
    });
    const url = `https://${host}${path}${query ? `?${query}` : ""}`;
    const init = {method: "GET", headers: {authorization, "x-amz-date": headers["x-amz-date"], "x-amz-content-sha256": EMPTY_PAYLOAD_SHA256}};
    // A GET is safe to repeat: a thrown network error is retried, an HTTP
    // status is returned to the caller as the answer it is.
    let lastError;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await fetchImpl(url, init);
      } catch (error) {
        lastError = error;
        if (attempt < 2 && retryDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, retryDelayMs * (attempt + 1)));
      }
    }
    throw lastError;
  };

  const list = async (prefix) => {
    const objects = [];
    let continuationToken = null;
    do {
      const params = [["list-type", "2"], ["prefix", prefix], ["encoding-type", "url"]];
      if (continuationToken !== null) params.push(["continuation-token", continuationToken]);
      const query = params
        .map(([key, value]) => [encodeRfc3986(key), encodeRfc3986(value)])
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([key, value]) => `${key}=${value}`)
        .join("&");
      const response = await request(`/${encodeRfc3986(bucket)}`, query);
      if (response.status !== 200) throw new Error(`r2-read: list failed with HTTP ${response.status}`);
      const page = parseListing(await response.text());
      objects.push(...page.objects);
      continuationToken = page.continuationToken;
    } while (continuationToken !== null);
    return objects;
  };

  const get = async (key) => {
    const response = await request(`/${encodeRfc3986(bucket)}/${encodeKeyPath(key)}`, "");
    if (response.status === 404) return null;
    if (response.status !== 200) throw new Error(`r2-read: get failed with HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    return {bytes, sha256: sha256Hex(bytes)};
  };

  return Object.freeze({get, list});
}
