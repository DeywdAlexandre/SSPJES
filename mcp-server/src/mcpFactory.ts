import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { createMasterEnvActor } from './auth.js';
import { FirestoreDataStore, McpDataStore } from './domain/firestoreData.js';
import { McpActorContext } from './types.js';
import {
    registerModalityReadTool,
    registerModalityWriteTools,
} from './tools/modalityTools.js';
import { registerReadTools } from './tools/readTools.js';
import { registerTropaReadTool } from './tools/tropaTools.js';
import { registerWriteTools } from './tools/writeTools.js';
import { registerBulkWriteTool } from './tools/bulkTools.js';

export function createMcp9CipmServer(
    store: McpDataStore = new FirestoreDataStore(),
    actor: McpActorContext = createMasterEnvActor()
): McpServer {
    const server = new McpServer({
        name: 'mcp-9cipm',
        version: '1.1.0',
    });

    if (actor.scopes.has('tropa_read') || actor.scopes.has('read')) {
        registerTropaReadTool(server, store);
    }

    if (actor.scopes.has('read')) {
        registerReadTools(server, store);
        registerModalityReadTool(server, store);
    }

    if (actor.scopes.has('pjes_write')) {
        registerWriteTools(server, store, actor);
        registerBulkWriteTool(server, store, actor);
    }

    if (actor.scopes.has('pjes_modalities')) {
        registerModalityWriteTools(server, store, actor);
    }

    return server;
}
