import { describe, expect, test } from "vitest";
import { SourceRepository, DocumentRepository } from "../libs/catalog/src/index.js";
import { createTestDb } from "./test-utils.js";

describe("repositories", () => {
  test("upsert source and document increments version when changed", () => {
    const { db } = createTestDb("repos");
    const sourceRepo = new SourceRepository(db);
    const documentRepo = new DocumentRepository(db);

    const sourceId = sourceRepo.upsert({
      name: "s1",
      type: "file",
      location: "./sample.json"
    });

    const first = documentRepo.upsert(
      sourceId,
      {
        id: "doc-1",
        title: "Doc",
        slug: "doc",
        content: "hello",
        entities: [],
        topics: [],
        examples: []
      },
      "hash-1"
    );

    const second = documentRepo.upsert(
      sourceId,
      {
        id: "doc-1",
        title: "Doc",
        slug: "doc",
        content: "hello",
        entities: [],
        topics: [],
        examples: []
      },
      "hash-1"
    );

    const third = documentRepo.upsert(
      sourceId,
      {
        id: "doc-1",
        title: "Doc",
        slug: "doc",
        content: "updated",
        entities: [],
        topics: [],
        examples: []
      },
      "hash-2"
    );

    expect(first.status).toBe("new");
    expect(second.status).toBe("unchanged");
    expect(third.status).toBe("updated");

    const row = db.prepare("SELECT version FROM documents WHERE id = ?").get(first.documentId) as { version: number };
    expect(row.version).toBe(2);
    db.close();
  });
});
