import { z } from "zod";
import {
  explainConfigInputSchema,
  generateConfigInputSchema,
  generateInControlRuleInputSchema,
  validateConfigInputSchema,
  validateInControlRuleInputSchema
} from "../../../libs/types/src/index.js";
import { KnowledgeService } from "../../../libs/catalog/src/knowledge-service.js";
import { fail, ok } from "./response.js";

export type ToolResult = {
  content: Array<{ type: "text"; text: string }>;
};

export function listTools(): Array<Record<string, unknown>> {
  return [
    {
      name: "search_docs",
      description: "Busqueda full-text sobre documentos indexados",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string" },
          filters: {
            type: "object",
            properties: {
              sourceName: { type: "string" },
              limit: { type: "number" },
              offset: { type: "number" }
            }
          }
        },
        required: ["query"]
      }
    },
    {
      name: "get_page",
      description: "Obtiene contenido completo por id o slug",
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "number" },
          slug: { type: "string" }
        }
      }
    },
    {
      name: "list_entities",
      description: "Lista paginada de entidades por tipo",
      inputSchema: {
        type: "object",
        properties: {
          type: { type: "string" },
          filters: {
            type: "object",
            properties: {
              limit: { type: "number" },
              offset: { type: "number" },
              nameContains: { type: "string" }
            }
          }
        },
        required: ["type"]
      }
    },
    {
      name: "get_entity",
      description: "Detalle de entidad por tipo e id o name",
      inputSchema: {
        type: "object",
        properties: {
          type: { type: "string" },
          id: { type: "number" },
          name: { type: "string" }
        },
        required: ["type"]
      }
    },
    {
      name: "get_related_topics",
      description: "Temas relacionados por co-ocurrencia",
      inputSchema: {
        type: "object",
        properties: {
          topic: { type: "string" }
        },
        required: ["topic"]
      }
    },
    {
      name: "get_example",
      description: "Recupera ejemplo de uso por filtro opcional",
      inputSchema: {
        type: "object",
        properties: {
          filter: {
            type: "object",
            properties: {
              tag: { type: "string" },
              titleContains: { type: "string" }
            }
          }
        }
      }
    },
    {
      name: "suggest_actions_for_goal",
      description: "Sugiere acciones desde lenguaje natural",
      inputSchema: {
        type: "object",
        properties: {
          goal: { type: "string" }
        },
        required: ["goal"]
      }
    },
    {
      name: "generate_config",
      description: "Genera configuracion estructurada",
      inputSchema: {
        type: "object",
        properties: {
          goal: { type: "string" },
          params: { type: "object" }
        }
      }
    },
    {
      name: "validate_config",
      description: "Valida configuracion y propone correcciones",
      inputSchema: {
        type: "object",
        properties: {
          config: { type: "object" }
        },
        required: ["config"]
      }
    },
    {
      name: "explain_config",
      description: "Explica una configuracion en lenguaje natural",
      inputSchema: {
        type: "object",
        properties: {
          config: { type: "object" }
        },
        required: ["config"]
      }
    },
    {
      name: "generate_incontrol_rule",
      description: "Genera una regla inicial para inControl 1.20.1 en config/incontrol",
      inputSchema: {
        type: "object",
        properties: {
          ruleFile: { type: "string", enum: ["spawn.json", "spawner.json", "loot.json", "experience.json", "phases.json", "events.json"] },
          goal: { type: "string" },
          params: { type: "object", properties: { mob: { type: "string" }, dimension: { type: "string" } } }
        },
        required: ["ruleFile", "goal"]
      }
    },
    {
      name: "validate_incontrol_rule",
      description: "Valida una regla de inControl 1.20.1 y señala errores frecuentes",
      inputSchema: {
        type: "object",
        properties: {
          ruleFile: { type: "string", enum: ["spawn.json", "spawner.json", "loot.json", "experience.json", "phases.json", "events.json"] },
          rule: { type: "object" }
        },
        required: ["ruleFile", "rule"]
      }
    }
  ];
}

function toToolResult(payload: unknown): ToolResult {
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload)
      }
    ]
  };
}

export function executeTool(service: KnowledgeService, name: string, args: unknown): ToolResult {
  try {
    switch (name) {
      case "search_docs":
        return toToolResult(ok(service.searchDocs(args)));
      case "get_page": {
        const page = service.getPage(args);
        if (!page) {
          return toToolResult(fail("Page not found", ["Verify id or slug"]));
        }
        return toToolResult(ok(page));
      }
      case "list_entities":
        return toToolResult(ok(service.listEntities(args)));
      case "get_entity": {
        const entity = service.getEntity(args);
        if (!entity) {
          return toToolResult(fail("Entity not found", ["Check type and identifier"]));
        }
        return toToolResult(ok(entity));
      }
      case "get_related_topics":
        return toToolResult(ok(service.getRelatedTopics(args)));
      case "get_example": {
        const example = service.getExample(args);
        if (!example) {
          return toToolResult(fail("Example not found", ["Use another tag or title filter"]));
        }
        return toToolResult(ok(example));
      }
      case "suggest_actions_for_goal":
        return toToolResult(ok(service.suggestActionsForGoal(args)));
      case "generate_config": {
        const input = generateConfigInputSchema.parse(args);
        return toToolResult(ok(service.generateConfig(input)));
      }
      case "validate_config": {
        const input = validateConfigInputSchema.parse(args);
        return toToolResult(ok(service.validateConfig(input.config)));
      }
      case "explain_config": {
        const input = explainConfigInputSchema.parse(args);
        return toToolResult(ok({ explanation: service.explainConfig(input.config) }));
      }
      case "generate_incontrol_rule": {
        const input = generateInControlRuleInputSchema.parse(args);
        return toToolResult(ok(service.generateInControlRule(input)));
      }
      case "validate_incontrol_rule": {
        const input = validateInControlRuleInputSchema.parse(args);
        return toToolResult(ok(service.validateInControlRule(input)));
      }
      default:
        return toToolResult(fail(`Unknown tool: ${name}`, ["Call list_tools to inspect available tools"]));
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return toToolResult(
        fail("Validation error", error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`))
      );
    }

    const message = error instanceof Error ? error.message : "Unknown tool error";
    return toToolResult(fail(message));
  }
}
