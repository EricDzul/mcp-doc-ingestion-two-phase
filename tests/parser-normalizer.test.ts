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
});
