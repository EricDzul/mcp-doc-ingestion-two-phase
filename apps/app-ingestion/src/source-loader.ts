import fs from "node:fs";
import path from "node:path";
import { sourceConfigSchema, type SourceConfig } from "../../../libs/types/src/index.js";

export function loadSources(configPath?: string): SourceConfig[] {
  const target = path.resolve(process.cwd(), configPath || process.env.KNOWLEDGE_SOURCES_FILE || "./config/sources.json");
  const raw = fs.readFileSync(target, "utf8");
  const parsed = JSON.parse(raw);

  if (!Array.isArray(parsed)) {
    throw new Error("Source configuration file must be a JSON array.");
  }

  return parsed.map((item, idx) => {
    const result = sourceConfigSchema.safeParse(item);
    if (!result.success) {
      throw new Error(`Invalid source at index ${idx}: ${result.error.issues.map((i) => i.message).join("; ")}`);
    }
    return result.data;
  });
}
