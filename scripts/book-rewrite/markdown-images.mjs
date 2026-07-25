import { marked } from "marked";

function maskRange(value) {
  return value.replace(/[^\r\n]/g, " ");
}

function maskContainerCodeBlocks(content) {
  let fence = null;
  return content.replace(/[^\r\n]*(?:\r?\n|$)/g, (line) => {
    if (!line) return line;
    const body = line.replace(/\r?\n$/, "");
    const dequoted = body.replace(/^(?: {0,3}> ?)+/, "");
    const candidate = dequoted.replace(
      /^ {0,3}(?:[-+*]|\d+[.)])[ \t]+/,
      "",
    );
    const possibleFence = candidate.match(/^ {0,3}(`{3,}|~{3,})/);
    if (fence) {
      const close = candidate.trimStart();
      if (
        close[0] === fence.character &&
        close.match(new RegExp(`^\\${fence.character}{${fence.length},}(?:\\s|$)`))
      ) {
        fence = null;
      }
      return maskRange(line);
    }
    if (possibleFence) {
      fence = {
        character: possibleFence[1][0],
        length: possibleFence[1].length,
      };
      return maskRange(line);
    }
    if (/^ {4,}\S/.test(dequoted)) return maskRange(line);
    return line;
  });
}

export function maskMarkdownCode(content) {
  let blocks = maskContainerCodeBlocks(content);
  let cursor = 0;
  for (const token of marked.lexer(content)) {
    const raw = String(token.raw ?? "");
    const index = content.indexOf(raw, cursor);
    if (index === -1) continue;
    if (token.type === "code") {
      blocks = `${blocks.slice(0, index)}${maskRange(raw)}${
        blocks.slice(index + raw.length)
      }`;
    }
    cursor = index + raw.length;
  }
  return blocks.replace(
    /(`+)(?!`)([^\r\n]*?)\1(?!`)/g,
    (value) => maskRange(value),
  );
}

function imageTokens(content) {
  const images = [];
  const visited = new WeakSet();
  function visit(value) {
    if (!value || typeof value !== "object" || visited.has(value)) return;
    visited.add(value);
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (value.type === "image") {
      images.push({
        alt: String(value.text ?? "").trim(),
        source: String(value.href ?? "").trim(),
        title: value.title === null || value.title === undefined
          ? null
          : String(value.title),
        raw: String(value.raw ?? ""),
      });
    }
    for (const nested of Object.values(value)) {
      if (nested && typeof nested === "object") visit(nested);
    }
  }
  visit(marked.lexer(content));
  return images;
}

export function parseMarkdownImages(content) {
  let cursor = 0;
  const searchable = maskMarkdownCode(content);
  return imageTokens(content).map((image) => {
    const index = searchable.indexOf(image.raw, cursor);
    if (index === -1) {
      throw new Error(`cannot locate parsed image token: ${image.raw}`);
    }
    cursor = index + image.raw.length;
    return { ...image, index, end: cursor };
  });
}

function decodeMetadata(encoded) {
  return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
}

export function parseGeneratedFigures(content) {
  const images = parseMarkdownImages(content);
  const comments = [...content.matchAll(
    /<!--\s+infinity-image-meta:([A-Za-z0-9_-]+)\s+-->/g,
  )].map((match) => ({
    encoded: match[1],
    index: match.index,
    end: match.index + match[0].length,
  }));
  const errors = [];
  const usedImages = new Set();
  const figures = [];

  for (let order = 0; order < comments.length; order += 1) {
    const comment = comments[order];
    const imageIndex = images.findIndex(
      (image, index) => !usedImages.has(index) && image.index >= comment.end,
    );
    if (imageIndex === -1) {
      errors.push({
        code: "unpaired-image-metadata",
        message: `image metadata ${order + 1} has no following rendered image`,
        order,
      });
      continue;
    }
    const image = images[imageIndex];
    usedImages.add(imageIndex);
    if (content.slice(comment.end, image.index).trim()) {
      errors.push({
        code: "image-metadata-adjacency",
        message: `image metadata ${order + 1} is not adjacent to its rendered image`,
        order,
      });
    }
    let metadata;
    try {
      metadata = decodeMetadata(comment.encoded);
    } catch (error) {
      errors.push({
        code: "invalid-image-metadata",
        message: `image metadata ${order + 1} cannot be decoded: ${error.message}`,
        order,
      });
      continue;
    }
    let renderedAsset = null;
    if (image.source.startsWith("assets/")) {
      try {
        renderedAsset = decodeURIComponent(image.source.slice("assets/".length));
      } catch {
        renderedAsset = null;
      }
    }
    if (
      renderedAsset !== metadata.asset ||
      image.alt !== metadata.alt ||
      image.title !== metadata.caption
    ) {
      errors.push({
        code: "rendered-image-metadata-mismatch",
        message: `image metadata ${order + 1} differs from its rendered Markdown image`,
        order,
        metadata: {
          asset: metadata.asset ?? null,
          alt: metadata.alt ?? null,
          caption: metadata.caption ?? null,
        },
        rendered: {
          asset: renderedAsset,
          source: image.source,
          alt: image.alt,
          caption: image.title,
        },
      });
    }
    figures.push({ ...metadata, order, rendered: image });
  }

  for (let index = 0; index < images.length; index += 1) {
    if (!usedImages.has(index)) {
      errors.push({
        code: "unpaired-rendered-image",
        message: `rendered image ${index + 1} has no adjacent generated metadata`,
        order: index,
        source: images[index].source,
      });
    }
  }
  return { figures, errors, images };
}
