import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { FirestoreDataStore, McpDataStore } from './domain/firestoreData.js';
import { registerReadTools } from './tools/readTools.js';
import { registerWriteTools } from './tools/writeTools.js';

export function createMcp9CipmServer(store: McpDataStore = new FirestoreDataStore()): McpServer {
    const server = new McpServer({
        name: 'mcp-9cipm',
        version: '1.0.0',
    });

    registerReadTools(server, store);
    registerWriteTools(server, store);

    return server;
}
