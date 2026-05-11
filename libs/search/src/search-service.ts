import type { DB } from "../../database/src/index.js";

export class SearchService {
  constructor(private readonly db: DB) {}

  indexDocument(params: {
    docId: number;
    sourceName: string;
    slug: string;
    title: string;
    content: string;
  }): void {
    this.db.prepare("DELETE FROM documents_fts WHERE doc_id = ?").run(params.docId);

    this.db
      .prepare(
        "INSERT INTO documents_fts(doc_id, source_name, slug, title, content) VALUES (@docId, @sourceName, @slug, @title, @content)"
      )
      .run(params);
  }

  search(
    query: string,
    opts: {
      sourceName?: string;
      limit?: number;
      offset?: number;
    }
  ): Record<string, unknown>[] {
    const limit = opts.limit ?? 20;
    const offset = opts.offset ?? 0;

    if (opts.sourceName) {
      return this.db
        .prepare(
          `
          SELECT d.id, d.slug, d.title, d.version, snippet(documents_fts, 4, '[', ']', '...', 12) AS snippet,
                 bm25(documents_fts) AS rank
          FROM documents_fts
          JOIN documents d ON d.id = documents_fts.doc_id
          WHERE documents_fts MATCH ?
            AND documents_fts.source_name = ?
          ORDER BY rank
          LIMIT ? OFFSET ?
        `
        )
        .all(query, opts.sourceName, limit, offset) as Record<string, unknown>[];
    }

    return this.db
      .prepare(
        `
          SELECT d.id, d.slug, d.title, d.version, snippet(documents_fts, 4, '[', ']', '...', 12) AS snippet,
                 bm25(documents_fts) AS rank
          FROM documents_fts
          JOIN documents d ON d.id = documents_fts.doc_id
          WHERE documents_fts MATCH ?
          ORDER BY rank
          LIMIT ? OFFSET ?
        `
      )
      .all(query, limit, offset) as Record<string, unknown>[];
  }
}
