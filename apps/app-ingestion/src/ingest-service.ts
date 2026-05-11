import { bootstrapDatabase } from "../../../libs/database/src/index.js";
import {
  ActionRepository,
  DocumentRepository,
  EntityRepository,
  SourceRepository,
  TopicRepository,
  ExampleRepository
} from "../../../libs/catalog/src/index.js";
import { SearchService } from "../../../libs/search/src/index.js";
import { computeItemHash } from "../../../libs/versioning/src/index.js";
import type { SourceConfig } from "../../../libs/types/src/index.js";
import { fetchRawSource } from "./fetchers.js";
import { parseToCanonical } from "./parser.js";
import { normalizePackage } from "./normalizer.js";

export type IngestMetrics = {
  source: string;
  newItems: number;
  updatedItems: number;
  unchangedItems: number;
  failedItems: number;
};

export async function ingestSources(sources: SourceConfig[]): Promise<IngestMetrics[]> {
  const db = bootstrapDatabase();
  const sourceRepo = new SourceRepository(db);
  const documentRepo = new DocumentRepository(db);
  const entityRepo = new EntityRepository(db);
  const topicRepo = new TopicRepository(db);
  const exampleRepo = new ExampleRepository(db);
  const actionRepo = new ActionRepository(db);
  const searchService = new SearchService(db);

  const metrics: IngestMetrics[] = [];

  for (const source of sources) {
    const current: IngestMetrics = {
      source: source.name,
      newItems: 0,
      updatedItems: 0,
      unchangedItems: 0,
      failedItems: 0
    };

    try {
      const sourceId = sourceRepo.upsert(source);
      const raw = await fetchRawSource(source);
      const parsed = parseToCanonical(raw);
      const normalized = normalizePackage(parsed);

      for (const action of normalized.actions) {
        actionRepo.upsert(action);
      }

      for (const e of normalized.entities) {
        entityRepo.upsert(e);
      }

      for (const ex of normalized.examples) {
        exampleRepo.upsert(ex);
      }

      for (const doc of normalized.documents) {
        try {
          const hash = computeItemHash(source.name, {
            title: doc.title,
            content: doc.content,
            metadata: doc.metadata,
            entities: doc.entities,
            topics: doc.topics
          });

          const upsert = documentRepo.upsert(sourceId, doc, hash);
          if (upsert.status === "new") current.newItems += 1;
          if (upsert.status === "updated") current.updatedItems += 1;
          if (upsert.status === "unchanged") current.unchangedItems += 1;

          searchService.indexDocument({
            docId: upsert.documentId,
            sourceName: source.name,
            slug: doc.slug!,
            title: doc.title,
            content: doc.content
          });

          const topicIds = (doc.topics ?? []).map((t) => topicRepo.upsert(t));
          for (const topicId of topicIds) {
            documentRepo.attachTopic(upsert.documentId, topicId);
          }

          // Relate topics by co-occurrence within document.
          for (let i = 0; i < topicIds.length; i += 1) {
            for (let j = i + 1; j < topicIds.length; j += 1) {
              topicRepo.linkRelated(topicIds[i], topicIds[j]);
              topicRepo.linkRelated(topicIds[j], topicIds[i]);
            }
          }

          for (const entity of doc.entities ?? []) {
            const entityId = entityRepo.upsert(entity);
            documentRepo.attachEntity(upsert.documentId, entityId);
          }

          for (const example of doc.examples ?? []) {
            exampleRepo.upsert(example);
          }
        } catch {
          current.failedItems += 1;
        }
      }

      sourceRepo.markIngested(sourceId);
    } catch {
      current.failedItems += 1;
    }

    metrics.push(current);
  }

  db.close();
  return metrics;
}
