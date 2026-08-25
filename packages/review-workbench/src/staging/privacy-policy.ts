const ABSOLUTE_PRIVATE_PATH = /(?:\/Users\/|[A-Za-z]:\\Users\\)/u;
const SECRET_MARKER = /(?:INFINITY_NOTES_RELEASE_TOKEN|CLOUDFLARE_API_TOKEN|authorization:\s*bearer)/iu;
const PRIVATE_ROUTE = /(?:^|\/)(?:source-private|source-normalized|reviews?)(?:\/|$)/iu;

export interface PreviewFile {path: string; bytes: number; sha256: string; content_base64: string}

export function assertPublicSafePreview({files, privateIdentities, quotationPublicationApproved}: {
  files: readonly PreviewFile[];
  privateIdentities: string[];
  quotationPublicationApproved: boolean;
}): void {
  for (const file of files) {
    if (PRIVATE_ROUTE.test(file.path) || file.path.includes("book-build")) {
      throw new Error(`private review path is forbidden in preview: ${file.path}`);
    }
    const text = Buffer.from(file.content_base64, "base64").toString("utf8");
    if (ABSOLUTE_PRIVATE_PATH.test(text)) throw new Error(`absolute private path is forbidden in preview: ${file.path}`);
    if (SECRET_MARKER.test(text)) throw new Error(`secret marker is forbidden in preview: ${file.path}`);
    for (const identity of privateIdentities.filter((value) => value.trim().length > 0)) {
      if (text.includes(identity)) throw new Error(`private reviewer identity is forbidden in preview: ${file.path}`);
    }
    if (!quotationPublicationApproved && /\/notes\/.*\.md$/u.test(file.path) && /^\s*>\s+\S/mu.test(text)) {
      throw new Error(`source quotation is present while quotation publication is pending: ${file.path}`);
    }
  }
}
