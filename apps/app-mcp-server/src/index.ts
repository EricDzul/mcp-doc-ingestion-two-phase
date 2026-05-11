import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { bootstrapDatabase } from "../../../libs/database/src/index.js";
import { KnowledgeService } from "../../../libs/catalog/src/knowledge-service.js";
import { executeTool, listTools } from "./tools.js";

async function main(): Promise<void> {
  const db = bootstrapDatabase();
  const service = new KnowledgeService(db);

  const server = new Server(
    {
      name: "knowledgebase-mcp-server",
      version: "0.1.0"
    },
    {
      capabilities: {
        tools: {}
      }
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools: listTools() };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    return executeTool(service, request.params.name, request.params.arguments ?? {});
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown MCP server error";
  process.stderr.write(`[mcp:error] ${message}\n`);
  process.exitCode = 1;
});
