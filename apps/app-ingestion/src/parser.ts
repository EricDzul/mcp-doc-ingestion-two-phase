import { canonicalPackageSchema, type CanonicalPackage } from "../../../libs/types/src/index.js";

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

export function parseToCanonical(raw: string): CanonicalPackage {
  const data = JSON.parse(raw) as unknown;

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
