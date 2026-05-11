import { loadSources } from "./source-loader.js";
import { ingestSources } from "./ingest-service.js";

async function main(): Promise<void> {
  const sources = loadSources();
  const metrics = await ingestSources(sources);

  for (const metric of metrics) {
    process.stdout.write(
      `[ingest] source=${metric.source} new=${metric.newItems} updated=${metric.updatedItems} unchanged=${metric.unchangedItems} failed=${metric.failedItems}\n`
    );
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown ingestion error";
  process.stderr.write(`[ingest:error] ${message}\n`);
  process.exitCode = 1;
});
