import { createMcpHttpHandler } from '../src/httpHandler.js';

const handler = createMcpHttpHandler();

export async function OPTIONS(request: Request): Promise<Response> {
    return handler(request);
}

export async function GET(request: Request): Promise<Response> {
    return handler(request);
}

export async function POST(request: Request): Promise<Response> {
    return handler(request);
}

export async function DELETE(request: Request): Promise<Response> {
    return handler(request);
}
