import { z } from "zod";

export const sourceTypeSchema = z.enum(["url", "file", "api"]);

export const sourceConfigSchema = z.object({
  name: z.string().min(1),
  type: sourceTypeSchema,
  location: z.string().min(1),
  headers: z.record(z.string()).optional()
});

export const canonicalEntitySchema = z.object({
  type: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  payload: z.record(z.unknown()).optional()
});

export const canonicalExampleSchema = z.object({
  title: z.string().min(1),
  summary: z.string().optional(),
  content: z.string().min(1),
  tags: z.array(z.string()).default([])
});

export const canonicalDocumentSchema = z.object({
  id: z.string().optional(),
  slug: z.string().optional(),
  title: z.string().min(1),
  content: z.string().min(1),
  metadata: z.record(z.unknown()).optional(),
  entities: z.array(canonicalEntitySchema).default([]),
  topics: z.array(z.string()).default([]),
  examples: z.array(canonicalExampleSchema).default([])
});

export const actionTemplateSchema = z.object({
  steps: z.array(z.string()).default([]),
  required: z.array(z.string()).default([])
});

export const canonicalActionSchema = z.object({
  goalPattern: z.string().min(1),
  actionName: z.string().min(1),
  description: z.string().min(1),
  template: actionTemplateSchema
});

export const canonicalPackageSchema = z.object({
  documents: z.array(canonicalDocumentSchema).default([]),
  entities: z.array(canonicalEntitySchema).default([]),
  topics: z.array(z.string()).default([]),
  examples: z.array(canonicalExampleSchema).default([]),
  actions: z.array(canonicalActionSchema).default([])
});

export const normalizedResponseSchema = z.object({
  status: z.enum(["ok", "error"]),
  data: z.unknown().optional(),
  errors: z.array(z.string()).default([]),
  hints: z.array(z.string()).default([])
});

const paginationSchema = z.object({
  limit: z.number().int().positive().max(100).default(20),
  offset: z.number().int().nonnegative().default(0)
});

export const searchDocsInputSchema = z.object({
  query: z.string().min(1),
  filters: z
    .object({
      sourceName: z.string().optional(),
      limit: z.number().int().positive().max(100).optional(),
      offset: z.number().int().nonnegative().optional()
    })
    .optional()
});

export const getPageInputSchema = z.object({
  id: z.number().int().positive().optional(),
  slug: z.string().min(1).optional()
}).refine((v) => Boolean(v.id || v.slug), {
  message: "id or slug is required"
});

export const listEntitiesInputSchema = z.object({
  type: z.string().min(1),
  filters: paginationSchema
    .extend({
      nameContains: z.string().optional()
    })
    .optional()
});

export const getEntityInputSchema = z.object({
  type: z.string().min(1),
  id: z.number().int().positive().optional(),
  name: z.string().min(1).optional()
}).refine((v) => Boolean(v.id || v.name), {
  message: "id or name is required"
});

export const getRelatedTopicsInputSchema = z.object({
  topic: z.string().min(1)
});

export const getExampleInputSchema = z.object({
  filter: z
    .object({
      tag: z.string().optional(),
      titleContains: z.string().optional()
    })
    .optional()
});

export const suggestActionsInputSchema = z.object({
  goal: z.string().min(3)
});

export const generatedConfigSchema = z.object({
  goal: z.string().min(1),
  steps: z.array(z.string()).default([]),
  entities: z.array(z.string()).default([]),
  topics: z.array(z.string()).default([]),
  constraints: z.array(z.string()).default([])
});

export const generateConfigInputSchema = z.object({
  goal: z.string().min(1).optional(),
  params: z.record(z.unknown()).optional()
}).refine((v) => Boolean(v.goal || v.params), {
  message: "goal or params is required"
});

export const validateConfigInputSchema = z.object({
  config: z.unknown()
});

export const explainConfigInputSchema = z.object({
  config: generatedConfigSchema
});

export const inControlRuleFileSchema = z.enum([
  "spawn.json",
  "spawner.json",
  "loot.json",
  "experience.json",
  "phases.json",
  "events.json"
]);

export const generateInControlRuleInputSchema = z.object({
  ruleFile: inControlRuleFileSchema,
  goal: z.string().min(3),
  params: z.record(z.unknown()).optional()
});

export const validateInControlRuleInputSchema = z.object({
  ruleFile: inControlRuleFileSchema,
  rule: z.record(z.unknown())
});

export type SourceConfig = z.infer<typeof sourceConfigSchema>;
export type CanonicalPackage = z.infer<typeof canonicalPackageSchema>;
export type CanonicalDocument = z.infer<typeof canonicalDocumentSchema>;
export type CanonicalEntity = z.infer<typeof canonicalEntitySchema>;
export type CanonicalExample = z.infer<typeof canonicalExampleSchema>;
export type CanonicalAction = z.infer<typeof canonicalActionSchema>;
export type NormalizedResponse = z.infer<typeof normalizedResponseSchema>;
export type GeneratedConfig = z.infer<typeof generatedConfigSchema>;
export type InControlRuleFile = z.infer<typeof inControlRuleFileSchema>;
