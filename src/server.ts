/**
 * MCP server shared by the stdio entry point (src/index.ts) and the remote Worker
 * (src/remote/worker.ts): instructions, resources, tool listing and tool calls.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { toolResult } from './tools/index.js';
import { BRIDGE_APP_HTML, BRIDGE_APP_URI, BRIDGE_APP_MIME } from './ui/calendar-bridge.js';
import { logger, summarizeToolArguments } from './utils/logger.js';
import { toolErrorResult } from './utils/mcp-errors.js';
import { SERVER_VERSION } from './config/config.js';

/** Read by clients before the tool list: the workflow the tool descriptions assume. */
export const SERVER_INSTRUCTIONS = [
  'TimeTree calendar tools (unofficial). Start with list_calendars; every other tool needs its calendar_id.',
  'Times are Unix milliseconds in inputs and ISO 8601 (UTC) in outputs; pass a time zone such as "Asia/Seoul" when creating events.',
  'Memos are notes without a schedule: use the memo tools for them and the event tools for events.',
  'Recurring events: get_events with start_before expands occurrences that share the series uuid. update_event and delete_event change the whole series; update_event_occurrence and delete_event_occurrence change one occurrence or it and the ones after it.',
  'Writes are visible to everyone in the calendar. Confirm before deleting.',
  'Never request or display TimeTree passwords, session cookies or CSRF tokens in chat. Configure credentials only in the MCP server environment.',
].join('\n');

const BRIDGE_APP_TOOLS = new Set(['preview_calendar_bridge', 'preview_google_calendar_bridge', 'export_calendar_bridge_ics']);

/** The fields of a tool that the server uses; every tool from registerTools has them. */
export interface ServerTool {
  name: string;
  description: string;
  inputSchema: unknown;
  outputSchema?: unknown;
  annotations?: unknown;
  handler: (args: any) => Promise<any>;
}

export interface CreateServerOptions {
  tools: readonly ServerTool[];
  /** Whether a tool may be listed and called. Tools it refuses are neither listed nor run. */
  isAllowed: (name: string) => boolean;
  /** Message for a call to a tool that exists but isAllowed refuses. */
  refusedMessage?: string;
  /** Text appended once to a tool result, such as an update notice. Return null for none. */
  takeNotice?: () => string | null;
}

export function createServer(options: CreateServerOptions): Server {
  const { tools, isAllowed } = options;
  const server = new Server(
    { name: 'timetree-mcp', version: SERVER_VERSION },
    { capabilities: { tools: {}, resources: {} }, instructions: SERVER_INSTRUCTIONS }
  );

  // MCP Apps is optional. Only attach UI metadata to clients that explicitly
  // advertise the MCP UI extension. Every tool works without the UI.
  const supportsBridgeApp = (): boolean => {
    const caps = server.getClientCapabilities() as
      | { extensions?: Record<string, { mimeTypes?: string[] }> }
      | undefined;
    return caps?.extensions?.['io.modelcontextprotocol/ui']?.mimeTypes?.includes(BRIDGE_APP_MIME) === true;
  };
  const bridgeAppListed = tools.some((tool) => BRIDGE_APP_TOOLS.has(tool.name) && isAllowed(tool.name));

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: bridgeAppListed ? [{
      uri: BRIDGE_APP_URI,
      name: 'TimeTree Calendar Bridge preview',
      mimeType: BRIDGE_APP_MIME,
      description: 'Read-only interactive preview of TimeTree export plans',
    }] : [],
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    if (!bridgeAppListed || request.params.uri !== BRIDGE_APP_URI) {
      throw new Error('Unknown resource URI');
    }
    return {
      contents: [{
        uri: BRIDGE_APP_URI,
        mimeType: BRIDGE_APP_MIME,
        text: BRIDGE_APP_HTML,
      }],
    };
  });

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const withApp = supportsBridgeApp();
    return {
      tools: tools.filter((tool) => isAllowed(tool.name)).map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        outputSchema: tool.outputSchema,
        annotations: tool.annotations,
        ...(withApp && BRIDGE_APP_TOOLS.has(tool.name)
          ? { _meta: { ui: { resourceUri: BRIDGE_APP_URI } } }
          : {}),
      })),
    } as any;
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    logger.info('Tool called', { name, ...summarizeToolArguments(args) });

    const tool = tools.find((t) => t.name === name);

    if (!tool) {
      logger.error('Unknown tool', { name });
      throw new Error(`Unknown tool: ${name}`);
    }

    if (!isAllowed(name)) {
      return { isError: true, content: [{ type: 'text' as const, text: options.refusedMessage ?? 'Tool unavailable.' }] };
    }

    try {
      const result = toolResult(tool, await tool.handler(args));
      const notice = options.takeNotice?.() ?? null;
      if (!notice) {
        return result;
      }
      return { ...result, content: [...result.content, { type: 'text', text: notice }] };
    } catch (error) {
      logger.error('Tool execution failed', { name, error });
      return toolErrorResult(error);
    }
  });

  return server;
}
