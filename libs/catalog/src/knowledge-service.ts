import type { DB } from "../../database/src/index.js";
import {
  generatedConfigSchema,
  type GeneratedConfig,
  type InControlRuleFile,
  getEntityInputSchema,
  getExampleInputSchema,
  getPageInputSchema,
  getRelatedTopicsInputSchema,
  listEntitiesInputSchema,
  searchDocsInputSchema,
  suggestActionsInputSchema
} from "../../types/src/index.js";
import { ActionRepository, DocumentRepository, EntityRepository, ExampleRepository, TopicRepository } from "./repositories.js";
import { SearchService } from "../../search/src/index.js";

export class KnowledgeService {
  private readonly searchService: SearchService;
  private readonly documentRepo: DocumentRepository;
  private readonly entityRepo: EntityRepository;
  private readonly topicRepo: TopicRepository;
  private readonly exampleRepo: ExampleRepository;
  private readonly actionRepo: ActionRepository;

  constructor(db: DB) {
    this.searchService = new SearchService(db);
    this.documentRepo = new DocumentRepository(db);
    this.entityRepo = new EntityRepository(db);
    this.topicRepo = new TopicRepository(db);
    this.exampleRepo = new ExampleRepository(db);
    this.actionRepo = new ActionRepository(db);
  }

  searchDocs(input: unknown): Record<string, unknown>[] {
    const args = searchDocsInputSchema.parse(input);
    return this.searchService.search(args.query, {
      sourceName: args.filters?.sourceName,
      limit: args.filters?.limit,
      offset: args.filters?.offset
    });
  }

  getPage(input: unknown): Record<string, unknown> | undefined {
    const args = getPageInputSchema.parse(input);
    const row = this.documentRepo.getByIdOrSlug(args);
    if (!row) {
      return undefined;
    }

    return {
      ...row,
      metadata: JSON.parse(String(row.metadata_json ?? "{}"))
    };
  }

  listEntities(input: unknown): Record<string, unknown>[] {
    const args = listEntitiesInputSchema.parse(input);
    return this.entityRepo.list({
      type: args.type,
      limit: args.filters?.limit ?? 20,
      offset: args.filters?.offset ?? 0,
      nameContains: args.filters?.nameContains
    });
  }

  getEntity(input: unknown): Record<string, unknown> | undefined {
    const args = getEntityInputSchema.parse(input);
    const row = this.entityRepo.getByIdOrName(args);
    if (!row) {
      return undefined;
    }

    return {
      ...row,
      payload: JSON.parse(String(row.payload_json ?? "{}"))
    };
  }

  getRelatedTopics(input: unknown): Record<string, unknown>[] {
    const args = getRelatedTopicsInputSchema.parse(input);
    return this.topicRepo.getRelated(args.topic);
  }

  getExample(input: unknown): Record<string, unknown> | undefined {
    const args = getExampleInputSchema.parse(input);
    const row = this.exampleRepo.getOne(args.filter);
    if (!row) {
      return undefined;
    }

    return {
      ...row,
      tags: JSON.parse(String(row.tags_json ?? "[]"))
    };
  }

  suggestActionsForGoal(input: unknown): Record<string, unknown>[] {
    const args = suggestActionsInputSchema.parse(input);
    return this.actionRepo.suggest(args.goal).map((a) => ({
      ...a,
      template: JSON.parse(String(a.template_json ?? "{}"))
    }));
  }

  generateConfig(input: { goal?: string; params?: Record<string, unknown> }): GeneratedConfig {
    const goal = input.goal ?? String(input.params?.goal ?? "generic-goal");
    const entities = Array.isArray(input.params?.entities)
      ? input.params?.entities.map((e) => String(e))
      : [];
    const topics = Array.isArray(input.params?.topics) ? input.params?.topics.map((t) => String(t)) : [];

    const output = {
      goal,
      steps: ["ingest", "search", "retrieve", "validate"],
      entities,
      topics,
      constraints: ["incremental-versioning", "consistent-schema"]
    };

    return generatedConfigSchema.parse(output);
  }

  validateConfig(input: unknown): { valid: boolean; errors: string[]; corrections: string[] } {
    const result = generatedConfigSchema.safeParse(input);
    if (result.success) {
      return { valid: true, errors: [], corrections: [] };
    }

    return {
      valid: false,
      errors: result.error.issues.map((i) => `${i.path.join(".") || "config"}: ${i.message}`),
      corrections: [
        "Ensure goal is non-empty string",
        "Ensure steps/entities/topics/constraints are arrays of strings"
      ]
    };
  }

  explainConfig(input: unknown): string {
    const cfg = generatedConfigSchema.parse(input);
    return `Goal: ${cfg.goal}. Steps: ${cfg.steps.join(", ")}. Entities: ${cfg.entities.join(", ") || "none"}. Topics: ${cfg.topics.join(", ") || "none"}. Constraints: ${cfg.constraints.join(", ") || "none"}.`;
  }

  generateInControlRule(input: { ruleFile: InControlRuleFile; goal: string; params?: Record<string, unknown> }): Record<string, unknown> {
    const mob = String(input.params?.mob ?? "minecraft:zombie");
    const dimension = String(input.params?.dimension ?? "minecraft:overworld");

    if (input.ruleFile === "spawner.json") {
      return {
        filePath: "config/incontrol/spawner.json",
        rule: {
          mob,
          attempts: 20,
          conditions: { dimension }
        },
        notes: ["spawner.json adds new spawn attempts", "Set every important condition explicitly"]
      };
    }

    if (input.ruleFile === "spawn.json") {
      return {
        filePath: "config/incontrol/spawn.json",
        rule: { mob, when: "position", result: "deny" },
        notes: ["spawn.json changes or cancels existing spawn attempts", "Rules run in order within each when category"]
      };
    }

    return {
      filePath: `config/incontrol/${input.ruleFile}`,
      rule: {},
      notes: [`Use this file to implement: ${input.goal}`, "Consult search_docs for compatible conditions and actions"]
    };
  }

  validateInControlRule(input: { ruleFile: InControlRuleFile; rule: Record<string, unknown> }): {
    valid: boolean;
    errors: string[];
    hints: string[];
  } {
    const errors: string[] = [];
    const hints: string[] = [];

    if (input.ruleFile === "spawn.json") {
      const when = input.rule.when;
      const result = input.rule.result;
      if (when !== undefined && !["position", "onjoin", "finalize", "despawn"].includes(String(when))) {
        errors.push("spawn.json.when must be position, onjoin, finalize, or despawn");
      }
      if (result !== undefined && !["allow", "default", "deny", "deny_with_actions"].includes(String(result))) {
        errors.push("spawn.json.result must be allow, default, deny, or deny_with_actions");
      }
      if (input.rule.result === "deny" && Object.keys(input.rule).some((key) => ["healthset", "helditem", "potion", "customname"].includes(key))) {
        hints.push("result=deny cancels the spawn without running spawn actions; use deny_with_actions when actions are intended");
      }
    }

    if (input.ruleFile === "spawner.json") {
      if (input.rule.mob === undefined && input.rule.mobsfrombiome === undefined) {
        errors.push("spawner.json requires mob or mobsfrombiome");
      }
      const conditions = input.rule.conditions;
      if (!conditions || typeof conditions !== "object" || Array.isArray(conditions) || !("dimension" in conditions)) {
        errors.push("spawner.json.conditions.dimension is required");
      }
      if (input.rule.norestrictions === true) {
        hints.push("norestrictions bypasses mob restrictions and position spawn checks; use onjoin rules when that check must still run");
      }
    }

    return { valid: errors.length === 0, errors, hints };
  }
}
