import { createHash } from "node:crypto";

export function stableStringify(input: unknown): string {
  if (Array.isArray(input)) {
    return `[${input.map(stableStringify).join(",")}]`;
  }

  if (input && typeof input === "object") {
    const entries = Object.entries(input as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`);
    return `{${entries.join(",")}}`;
  }

  return JSON.stringify(input);
}

export function computeItemHash(sourceName: string, item: unknown): string {
  const hash = createHash("sha256");
  hash.update(sourceName);
  hash.update("|");
  hash.update(stableStringify(item));
  return hash.digest("hex");
}
