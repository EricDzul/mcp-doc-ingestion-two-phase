import fs from "node:fs/promises";
import path from "node:path";
import type { SourceConfig } from "../../../libs/types/src/index.js";

export async function fetchRawSource(source: SourceConfig): Promise<string> {
  if (source.type === "file") {
    const filePath = path.resolve(process.cwd(), source.location);
    return fs.readFile(filePath, "utf8");
  }

  const response = await fetch(source.location, {
    headers: source.headers
  });

  if (!response.ok) {
    throw new Error(`Source fetch failed (${response.status}) for ${source.name}`);
  }

  return response.text();
}
