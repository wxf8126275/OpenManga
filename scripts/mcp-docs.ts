// Regenerates docs/MCP_TOOLS.md from the MCP tool registry and scope catalogue.
import { mcpCatalogueMarkdown, mcpCatalogueMarkdownZh } from "../apps/api/src/mcp/catalogue.ts";

await Bun.write(new URL("../docs/MCP_TOOLS.md", import.meta.url), mcpCatalogueMarkdown());
await Bun.write(new URL("../docs/zh-CN/MCP_TOOLS.md", import.meta.url), mcpCatalogueMarkdownZh());
console.log("wrote docs/MCP_TOOLS.md and docs/zh-CN/MCP_TOOLS.md");
