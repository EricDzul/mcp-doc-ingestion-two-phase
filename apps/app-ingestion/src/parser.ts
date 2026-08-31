import { canonicalPackageSchema, type CanonicalPackage } from "../../../libs/types/src/index.js";
import { toSlug } from "../../../libs/catalog/src/index.js";

function ensureObject(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Source payload must be a JSON object or array.");
  }
  return input as Record<string, unknown>;
}

function fromArrayDocs(input: unknown[]): CanonicalPackage {
  const pkg = {
    documents: input,
    entities: [],
    topics: [],
    examples: [],
    actions: []
  };

  const parsed = canonicalPackageSchema.safeParse(pkg);
  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  }
  return parsed.data;
}

function decodeHtml(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function htmlToText(value: string): string {
  return decodeHtml(
    value
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function matchHtmlContent(raw: string, expression: RegExp): string | undefined {
  const match = raw.match(expression);
  return match?.[1] ? htmlToText(match[1]) : undefined;
}

function parseHtmlDocument(raw: string): CanonicalPackage {
  const title =
    matchHtmlContent(raw, /<h1\b[^>]*>([\s\S]*?)<\/h1>/i) ??
    matchHtmlContent(raw, /<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const content = matchHtmlContent(raw, /<main\b[^>]*>([\s\S]*?)<\/main>/i) ?? htmlToText(raw);

  if (!title || !content) {
    throw new Error("HTML source must include a title and readable content.");
  }

  return {
    documents: [
      {
        id: toSlug(title),
        slug: toSlug(title),
        title,
        content,
        metadata: { format: "html" },
        entities: [],
        topics: [],
        examples: []
      }
    ],
    entities: [],
    topics: [],
    examples: [],
    actions: []
  };
}

export function parseToCanonical(raw: string): CanonicalPackage {
  let data: unknown;
  try {
    data = JSON.parse(raw) as unknown;
  } catch (error) {
    if (raw.trimStart().startsWith("<")) {
      return parseHtmlDocument(raw);
    }
    throw error;
  }

  if (Array.isArray(data)) {
    return fromArrayDocs(data);
  }

  const obj = ensureObject(data);
  const parsed = canonicalPackageSchema.safeParse(obj);

  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  }

  return parsed.data;
}
