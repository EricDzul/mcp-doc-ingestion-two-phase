import { describe, expect, test } from "vitest";
import { KnowledgeService } from "../libs/catalog/src/knowledge-service.js";
import { executeTool, listTools } from "../apps/app-mcp-server/src/tools.js";
import { createTestDb } from "./test-utils.js";

describe("mcp tools", () => {
  test("advertises inControl rule tools", () => {
    const names = listTools().map((tool) => tool.name);

    expect(names).toContain("generate_incontrol_rule");
    expect(names).toContain("validate_incontrol_rule");
  });

  test("search_docs returns normalized response", () => {
    const { db } = createTestDb("tools-search");
    db.prepare("INSERT INTO sources(name, type, location, config_json) VALUES ('s1', 'file', './x', '{}')").run();
    db.prepare(
      "INSERT INTO documents(source_id, external_id, slug, title, content, metadata_json, content_hash, version) VALUES (1, 'd1', 'doc-1', 'Doc', 'query me', '{}', 'h1', 1)"
    ).run();
    db.prepare(
      "INSERT INTO documents_fts(doc_id, source_name, slug, title, content) VALUES (1, 's1', 'doc-1', 'Doc', 'query me')"
    ).run();

    const service = new KnowledgeService(db);
    const res = executeTool(service, "search_docs", { query: "query" });
    const body = JSON.parse(res.content[0].text);

    expect(body.status).toBe("ok");
    expect(body.data.length).toBe(1);
    db.close();
  });

  test("validate_config rejects malformed config", () => {
    const { db } = createTestDb("tools-validate");
    const service = new KnowledgeService(db);

    const res = executeTool(service, "validate_config", { config: { goal: "x", steps: "not-array" } });
    const body = JSON.parse(res.content[0].text);

    expect(body.status).toBe("ok");
    expect(body.data.valid).toBe(false);
    expect(body.data.errors.length).toBeGreaterThan(0);
    db.close();
  });

  test("get_page returns error payload when not found", () => {
    const { db } = createTestDb("tools-page");
    const service = new KnowledgeService(db);

    const res = executeTool(service, "get_page", { slug: "missing" });
    const body = JSON.parse(res.content[0].text);

    expect(body.status).toBe("error");
    expect(body.errors[0]).toContain("Page not found");
    db.close();
  });

  test("generates a spawner rule with an explicit dimension", () => {
    const { db } = createTestDb("tools-incontrol-rule");
    const service = new KnowledgeService(db);

    const res = executeTool(service, "generate_incontrol_rule", {
      ruleFile: "spawner.json",
      goal: "Spawn zombies in the overworld",
      params: { mob: "minecraft:zombie", dimension: "minecraft:overworld" }
    });
    const body = JSON.parse(res.content[0].text);

    expect(body.status).toBe("ok");
    expect(body.data.rule.conditions.dimension).toBe("minecraft:overworld");
    db.close();
  });

  test("rejects an incomplete spawner rule", () => {
    const { db } = createTestDb("tools-incontrol-validation");
    const service = new KnowledgeService(db);

    const res = executeTool(service, "validate_incontrol_rule", {
      ruleFile: "spawner.json",
      rule: { mob: "minecraft:zombie", conditions: {} }
    });
    const body = JSON.parse(res.content[0].text);

    expect(body.data.valid).toBe(false);
    expect(body.data.errors).toContain("spawner.json.conditions.dimension is required");
    db.close();
  });
});
