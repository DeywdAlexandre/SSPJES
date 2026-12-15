import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createMcp9CipmServer } from './mcpFactory.js';

async function main() {
    const server = createMcp9CipmServer();
    const transport = new StdioServerTransport();
    await server.connect(transport);
}

main().catch((err) => {
    console.error('Erro fatal no servidor MCP stdio:', err);
    process.exit(1);
});
