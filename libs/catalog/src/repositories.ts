import type { DB } from "../../database/src/index.js";
import type {
  CanonicalAction,
  CanonicalDocument,
  CanonicalEntity,
  CanonicalExample,
  SourceConfig
} from "../../types/src/index.js";
import { toSlug } from "./slug.js";

export type IngestStatus = "new" | "updated" | "unchanged";

export class SourceRepository {
  constructor(private readonly db: DB) {}

  upsert(source: SourceConfig): number {
    this.db
      .prepare(
        `
        INSERT INTO sources(name, type, location, config_json)
        VALUES (@name, @type, @location, @configJson)
        ON CONFLICT(name)
        DO UPDATE SET
          type=excluded.type,
          location=excluded.location,
          config_json=excluded.config_json,
          updated_at=CURRENT_TIMESTAMP
      `
      )
      .run({
        name: source.name,
        type: source.type,
        location: source.location,
        configJson: JSON.stringify(source)
      });

    const row = this.db.prepare("SELECT id FROM sources WHERE name = ?").get(source.name) as { id: number };
    return row.id;
  }

  markIngested(sourceId: number): void {
    this.db
      .prepare("UPDATE sources SET last_ingested_at=CURRENT_TIMESTAMP, updated_at=CURRENT_TIMESTAMP WHERE id=?")
      .run(sourceId);
  }

  list(): Array<{ id: number; name: string }> {
    return this.db.prepare("SELECT id, name FROM sources ORDER BY name ASC").all() as Array<{ id: number; name: string }>;
  }
}

export class DocumentRepository {
  constructor(private readonly db: DB) {}

  upsert(sourceId: number, doc: CanonicalDocument, contentHash: string): { status: IngestStatus; documentId: number } {
    const externalId = doc.id ?? doc.slug ?? toSlug(doc.title);
    const slug = doc.slug ?? toSlug(doc.title);
    const existing = this.db
      .prepare("SELECT id, content_hash, version FROM documents WHERE source_id=? AND external_id=?")
      .get(sourceId, externalId) as { id: number; content_hash: string; version: number } | undefined;

    if (existing && existing.content_hash === contentHash) {
      return { status: "unchanged", documentId: existing.id };
    }

    if (!existing) {
      const result = this.db
        .prepare(
          `
          INSERT INTO documents(
            source_id, external_id, slug, title, content, metadata_json, content_hash, version
          ) VALUES(
            @sourceId, @externalId, @slug, @title, @content, @metadataJson, @contentHash, 1
          )
        `
        )
        .run({
          sourceId,
          externalId,
          slug,
          title: doc.title,
          content: doc.content,
          metadataJson: JSON.stringify(doc.metadata ?? {}),
          contentHash
        });

      return { status: "new", documentId: Number(result.lastInsertRowid) };
    }

    this.db
      .prepare(
        `
        UPDATE documents
        SET slug=@slug,
            title=@title,
            content=@content,
            metadata_json=@metadataJson,
            content_hash=@contentHash,
            version=@version,
            updated_at=CURRENT_TIMESTAMP
        WHERE id=@id
      `
      )
      .run({
        id: existing.id,
        slug,
        title: doc.title,
        content: doc.content,
        metadataJson: JSON.stringify(doc.metadata ?? {}),
        contentHash,
        version: existing.version + 1
      });

    return { status: "updated", documentId: existing.id };
  }

  getByIdOrSlug(params: { id?: number; slug?: string }): Record<string, unknown> | undefined {
    if (params.id) {
      return this.db.prepare("SELECT * FROM documents WHERE id = ?").get(params.id) as Record<string, unknown> | undefined;
    }

    return this.db.prepare("SELECT * FROM documents WHERE slug = ? ORDER BY updated_at DESC LIMIT 1").get(params.slug) as
      | Record<string, unknown>
      | undefined;
  }

  attachEntity(documentId: number, entityId: number): void {
    this.db
      .prepare("INSERT OR IGNORE INTO document_entities(document_id, entity_id) VALUES (?, ?)")
      .run(documentId, entityId);
  }

  attachTopic(documentId: number, topicId: number): void {
    this.db.prepare("INSERT OR IGNORE INTO document_topics(document_id, topic_id) VALUES (?, ?)").run(documentId, topicId);
  }
}

export class EntityRepository {
  constructor(private readonly db: DB) {}

  upsert(entity: CanonicalEntity): number {
    const slug = toSlug(`${entity.type}-${entity.name}`);
    this.db
      .prepare(
        `
        INSERT INTO entities(type, name, slug, description, payload_json)
        VALUES (@type, @name, @slug, @description, @payloadJson)
        ON CONFLICT(type, name)
        DO UPDATE SET
          slug=excluded.slug,
          description=excluded.description,
          payload_json=excluded.payload_json,
          updated_at=CURRENT_TIMESTAMP
      `
      )
      .run({
        type: entity.type,
        name: entity.name,
        slug,
        description: entity.description ?? null,
        payloadJson: JSON.stringify(entity.payload ?? {})
      });

    const row = this.db.prepare("SELECT id FROM entities WHERE type=? AND name=?").get(entity.type, entity.name) as { id: number };
    return row.id;
  }

  list(params: { type: string; limit: number; offset: number; nameContains?: string }): Record<string, unknown>[] {
    const binds: Array<string | number> = [params.type];
    let query = "SELECT * FROM entities WHERE type=?";

    if (params.nameContains) {
      query += " AND name LIKE ?";
      binds.push(`%${params.nameContains}%`);
    }

    query += " ORDER BY name ASC LIMIT ? OFFSET ?";
    binds.push(params.limit, params.offset);
    return this.db.prepare(query).all(...binds) as Record<string, unknown>[];
  }

  getByIdOrName(params: { type: string; id?: number; name?: string }): Record<string, unknown> | undefined {
    if (params.id) {
      return this.db.prepare("SELECT * FROM entities WHERE type=? AND id=?").get(params.type, params.id) as
        | Record<string, unknown>
        | undefined;
    }

    return this.db.prepare("SELECT * FROM entities WHERE type=? AND name=?").get(params.type, params.name) as
      | Record<string, unknown>
      | undefined;
  }
}

export class TopicRepository {
  constructor(private readonly db: DB) {}

  upsert(topicName: string): number {
    const slug = toSlug(topicName);
    this.db
      .prepare(
        `
      INSERT INTO topics(name, slug)
      VALUES (?, ?)
      ON CONFLICT(name)
      DO UPDATE SET slug=excluded.slug, updated_at=CURRENT_TIMESTAMP
    `
      )
      .run(topicName, slug);

    const row = this.db.prepare("SELECT id FROM topics WHERE name=?").get(topicName) as { id: number };
    return row.id;
  }

  linkRelated(topicId: number, relatedTopicId: number, weight = 1): void {
    if (topicId === relatedTopicId) {
      return;
    }

    this.db
      .prepare(
        `
      INSERT INTO topic_relations(topic_id, related_topic_id, weight)
      VALUES (?, ?, ?)
      ON CONFLICT(topic_id, related_topic_id)
      DO UPDATE SET weight = topic_relations.weight + excluded.weight
    `
      )
      .run(topicId, relatedTopicId, weight);
  }

  getRelated(topic: string): Record<string, unknown>[] {
    return this.db
      .prepare(
        `
      SELECT t2.id, t2.name, t2.slug, tr.weight
      FROM topics t1
      JOIN topic_relations tr ON tr.topic_id = t1.id
      JOIN topics t2 ON t2.id = tr.related_topic_id
      WHERE t1.name = ?
      ORDER BY tr.weight DESC, t2.name ASC
      LIMIT 20
    `
      )
      .all(topic) as Record<string, unknown>[];
  }

  listByDocument(documentId: number): string[] {
    const rows = this.db
      .prepare(
        `
      SELECT t.name
      FROM topics t
      JOIN document_topics dt ON dt.topic_id = t.id
      WHERE dt.document_id = ?
      ORDER BY t.name ASC
    `
      )
      .all(documentId) as Array<{ name: string }>;

    return rows.map((r) => r.name);
  }
}

export class ExampleRepository {
  constructor(private readonly db: DB) {}

  upsert(example: CanonicalExample): number {
    this.db
      .prepare(
        `
      INSERT INTO examples(title, summary, content, tags_json)
      VALUES (@title, @summary, @content, @tagsJson)
      ON CONFLICT(title, content)
      DO UPDATE SET
        summary=excluded.summary,
        tags_json=excluded.tags_json,
        updated_at=CURRENT_TIMESTAMP
    `
      )
      .run({
        title: example.title,
        summary: example.summary ?? null,
        content: example.content,
        tagsJson: JSON.stringify(example.tags ?? [])
      });

    const row = this.db.prepare("SELECT id FROM examples WHERE title=? AND content=?").get(example.title, example.content) as {
      id: number;
    };
    return row.id;
  }

  getOne(filter?: { tag?: string; titleContains?: string }): Record<string, unknown> | undefined {
    if (!filter?.tag && !filter?.titleContains) {
      return this.db.prepare("SELECT * FROM examples ORDER BY updated_at DESC LIMIT 1").get() as
        | Record<string, unknown>
        | undefined;
    }

    const binds: string[] = [];
    let query = "SELECT * FROM examples WHERE 1=1";

    if (filter.tag) {
      query += " AND tags_json LIKE ?";
      binds.push(`%\"${filter.tag}\"%`);
    }

    if (filter.titleContains) {
      query += " AND title LIKE ?";
      binds.push(`%${filter.titleContains}%`);
    }

    query += " ORDER BY updated_at DESC LIMIT 1";
    return this.db.prepare(query).get(...binds) as Record<string, unknown> | undefined;
  }
}

export class ActionRepository {
  constructor(private readonly db: DB) {}

  upsert(action: CanonicalAction): number {
    this.db
      .prepare(
        `
      INSERT INTO actions(goal_pattern, action_name, description, template_json)
      VALUES (@goalPattern, @actionName, @description, @templateJson)
      ON CONFLICT(goal_pattern, action_name)
      DO UPDATE SET
        description=excluded.description,
        template_json=excluded.template_json,
        updated_at=CURRENT_TIMESTAMP
    `
      )
      .run({
        goalPattern: action.goalPattern,
        actionName: action.actionName,
        description: action.description,
        templateJson: JSON.stringify(action.template)
      });

    const row = this.db
      .prepare("SELECT id FROM actions WHERE goal_pattern=? AND action_name=?")
      .get(action.goalPattern, action.actionName) as { id: number };
    return row.id;
  }

  suggest(goal: string): Record<string, unknown>[] {
    const rows = this.db
      .prepare("SELECT * FROM actions ORDER BY updated_at DESC LIMIT 100")
      .all() as Array<Record<string, unknown>>;

    const lower = goal.toLowerCase();
    return rows
      .map((r) => {
        const pattern = String(r.goal_pattern ?? "");
        const re = new RegExp(pattern, "i");
        return {
          row: r,
          score: re.test(lower) ? 2 : pattern.toLowerCase().split("|").some((p) => lower.includes(p.trim())) ? 1 : 0
        };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.row)
      .slice(0, 10);
  }
}
