import { describe, expect, test } from "vitest";
import { parseToCanonical } from "../apps/app-ingestion/src/parser.js";
import { normalizePackage } from "../apps/app-ingestion/src/normalizer.js";

describe("parser/normalizer", () => {
  test("parses object payload and normalizes inferred fields", () => {
    const raw = JSON.stringify({
      documents: [
        {
          title: "Hello World",
          content: "Body",
          topics: ["search", "search"],
          entities: [{ type: "concept", name: "MCP" }]
        }
      ]
    });

    const parsed = parseToCanonical(raw);
    const normalized = normalizePackage(parsed);

    expect(normalized.documents[0].slug).toBe("hello-world");
    expect(normalized.documents[0].topics).toEqual(["search"]);
    expect(normalized.topics).toContain("search");
    expect(normalized.entities.length).toBe(1);
  });

  test("converts a documentation HTML page into a canonical document", () => {
    const raw = `<!doctype html>
      <html><head><title>inControl - Docs</title></head>
      <body><main><article><h1>inControl</h1><p>Control mob spawning &amp; loot.</p><h2>Rules</h2><p>Use JSON files.</p></article></main></body></html>`;

    const parsed = parseToCanonical(raw);

    expect(parsed.documents).toHaveLength(1);
    expect(parsed.documents[0]).toMatchObject({
      id: "incontrol",
      slug: "incontrol",
      title: "inControl",
      content: "inControl Control mob spawning & loot. Rules Use JSON files.",
      metadata: { format: "html" }
    });
  });
});
