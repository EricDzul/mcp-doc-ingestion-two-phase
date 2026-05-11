import { describe, expect, test } from "vitest";
import { SearchService } from "../libs/search/src/index.js";
import { createTestDb } from "./test-utils.js";

describe("search", () => {
  test("indexes and searches documents via FTS", () => {
    const { db } = createTestDb("search");
    db.prepare(
      "INSERT INTO sources(name, type, location, config_json) VALUES ('s1', 'file', './x', '{}')"
    ).run();
    db.prepare(
      "INSERT INTO documents(source_id, external_id, slug, title, content, metadata_json, content_hash, version) VALUES (1, 'd1', 'doc-1', 'Intro', 'full text indexing works', '{}', 'h1', 1)"
    ).run();

    const search = new SearchService(db);
    search.indexDocument({
      docId: 1,
      sourceName: "s1",
      slug: "doc-1",
      title: "Intro",
      content: "full text indexing works"
    });

    const rows = search.search("indexing", {});
    expect(rows.length).toBe(1);
    expect(rows[0].slug).toBe("doc-1");
    db.close();
  });
});
