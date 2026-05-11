import type { CanonicalDocument, CanonicalPackage } from "../../../libs/types/src/index.js";
import { toSlug } from "../../../libs/catalog/src/index.js";

function normalizeDocument(doc: CanonicalDocument): CanonicalDocument {
  return {
    ...doc,
    slug: doc.slug ?? toSlug(doc.title),
    entities: doc.entities ?? [],
    topics: [...new Set((doc.topics ?? []).map((t) => t.trim()).filter(Boolean))],
    examples: doc.examples ?? [],
    metadata: doc.metadata ?? {}
  };
}

export function normalizePackage(pkg: CanonicalPackage): CanonicalPackage {
  const documents = pkg.documents.map(normalizeDocument);

  const inferredTopics = documents.flatMap((d) => d.topics ?? []);
  const inferredEntities = documents.flatMap((d) => d.entities ?? []);
  const inferredExamples = documents.flatMap((d) => d.examples ?? []);

  return {
    documents,
    topics: [...new Set([...(pkg.topics ?? []), ...inferredTopics])],
    entities: [...(pkg.entities ?? []), ...inferredEntities],
    examples: [...(pkg.examples ?? []), ...inferredExamples],
    actions: pkg.actions ?? []
  };
}
