/**
 * TimeTree MCP Server
 * Unofficial MCP server for accessing TimeTree calendar data.
 *
 * DISCLAIMER: This is an unofficial tool for PERSONAL USE ONLY.
 * Not affiliated with TimeTree, Inc. May break at any time.
 * Use at your own risk.
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { TimeTreeAuthManager, type AuthConfig } from './client/auth.js';
import { loadSession, sessionPath } from './credentials/session-store.js';
import { loginLocally } from './onboarding/login-cli.js';
import { TimeTreeAPIClient } from './client/api.js';
import { registerTools, toolResult } from './tools/index.js';
import { BRIDGE_APP_HTML, BRIDGE_APP_URI, BRIDGE_APP_MIME } from './ui/calendar-bridge.js';
import { logger, summarizeToolArguments } from './utils/logger.js';
import { toolErrorResult } from './utils/mcp-errors.js';
import { isToolAllowed } from './utils/tool-access.js';
import { SERVER_VERSION as VERSION } from './config/config.js';
import { fetchNewerVersion, formatUpdateNotice } from './utils/update-check.js';

/** Read by clients before the tool list: the workflow the tool descriptions assume. */
const SERVER_INSTRUCTIONS = [
  'TimeTree calendar tools (unofficial). Start with list_calendars; every other tool needs its calendar_id.',
  'Times are Unix milliseconds in inputs and ISO 8601 (UTC) in outputs; pass a time zone such as "Asia/Seoul" when creating events.',
  'Memos are notes without a schedule: use the memo tools for them and the event tools for events.',
  'Recurring events: get_events with start_before expands occurrences that share the series uuid. update_event and delete_event change the whole series; update_event_occurrence and delete_event_occurrence change one occurrence or it and the ones after it.',
  'Writes are visible to everyone in the calendar. Confirm before deleting.',
  'Never request or display TimeTree passwords, session cookies or CSRF tokens in chat. Configure credentials only in the MCP server environment.',
].join('\n');

/**
 * Resolve how to sign in, easiest first:
 * 1. A session saved by the one-time `login` command (no password anywhere).
 * 2. TIMETREE_EMAIL / TIMETREE_PASSWORD from the MCP client configuration.
 */
async function resolveAuthConfig(): Promise<AuthConfig> {
  const email = process.env.TIMETREE_EMAIL;
  const password = process.env.TIMETREE_PASSWORD;
  if (email && password) {
    return { email, password };
  }

  const saved = await loadSession();
  if (saved) {
    logger.info('Using saved TimeTree session', { path: sessionPath() });
    return { sessionCookie: saved.sessionCookie };
  }

  console.error('❌ ERROR: No TimeTree sign-in configured');
  console.error('');
  console.error('Easiest: run the one-time login in a terminal, then restart the server:');
  console.error('');
  console.error('  node /path/to/TimeTree-MCP/dist/index.js login');
  console.error('');
  console.error(`It saves only the session cookie to ${sessionPath()} (mode 600);`);
  console.error('the password is never stored.');
  console.error('');
  console.error('Or set TIMETREE_EMAIL and TIMETREE_PASSWORD in your MCP server configuration.');
  console.error('');
  process.exit(1);
}

/**
 * Main function to start the MCP server
 */
async function main() {
  logger.info('Starting TimeTree MCP Server', { version: VERSION });

  // Resolve sign-in: saved session from `login`, or env credentials.
  const authManager = new TimeTreeAuthManager(await resolveAuthConfig());

  // Initialize API client
  const apiClient = new TimeTreeAPIClient(authManager);

  // Create MCP server
  const server = new Server(
    {
      name: 'timetree-mcp',
      version: VERSION,
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
      instructions: SERVER_INSTRUCTIONS,
    }
  );

  // Register tools; read-only mode is explicit for stdio compatibility.
  const tools = registerTools(apiClient);
  const readOnly = process.env.TIMETREE_READ_ONLY === 'true';

  // Check for a newer version in the background; shown once in the next tool response.
  let updateNotice: string | null = null;
  if (process.env.TIMETREE_UPDATE_CHECK !== 'false') {
    void fetchNewerVersion(VERSION).then((latest) => {
      if (latest) {
        logger.info('Update available', { current: VERSION, latest });
        updateNotice = formatUpdateNotice(VERSION, latest);
      }
    });
  }

  // MCP Apps is optional. Only attach UI metadata to clients that explicitly
  // advertise the MCP UI extension. Every tool works without the UI.
  const supportsBridgeApp = (): boolean => {
    const caps = server.getClientCapabilities() as
      | { extensions?: Record<string, { mimeTypes?: string[] }> }
      | undefined;
    return caps?.extensions?.['io.modelcontextprotocol/ui']?.mimeTypes?.includes(BRIDGE_APP_MIME) === true;
  };

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: [{
      uri: BRIDGE_APP_URI,
      name: 'TimeTree Calendar Bridge preview',
      mimeType: BRIDGE_APP_MIME,
      description: 'Read-only interactive preview of TimeTree export plans',
    }],
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    if (request.params.uri !== BRIDGE_APP_URI) {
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

  // Handle list_tools request.
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const withApp = supportsBridgeApp();
    return {
      tools: tools.filter((tool) => isToolAllowed(tool.name, readOnly)).map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
        outputSchema: tool.outputSchema,
        annotations: tool.annotations,
        ...(withApp && (tool.name === 'preview_calendar_bridge' || tool.name === 'preview_google_calendar_bridge' || tool.name === 'export_calendar_bridge_ics')
          ? { _meta: { ui: { resourceUri: BRIDGE_APP_URI } } }
          : {}),
      })),
    };
  });

  // Stdio remains write-capable for backwards compatibility; remote transports must
  // explicitly opt into a separate restrictive policy before exposing tools.
  // Handle call_tool request
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    logger.info('Tool called', { name, ...summarizeToolArguments(args) });

    const tool = tools.find((t) => t.name === name);

    if (!tool) {
      logger.error('Unknown tool', { name });
      throw new Error(`Unknown tool: ${name}`);
    }

    if (!isToolAllowed(name, readOnly)) {
      return { isError: true, content: [{ type: 'text' as const, text: 'Tool unavailable in read-only mode.' }] };
    }

    try {
      const result = toolResult(tool, await tool.handler(args));
      if (!updateNotice) {
        return result;
      }
      const notice = updateNotice;
      updateNotice = null;
      return { ...result, content: [...result.content, { type: 'text', text: notice }] };
    } catch (error) {
      logger.error('Tool execution failed', { name, error });
      return toolErrorResult(error);
    }
  });

  // Start server with stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);

  logger.info('TimeTree MCP Server is running');
  logger.info('Available tools registered', { total: tools.length, tool_names: tools.map((tool) => tool.name) });

  // Handle graceful shutdown
  process.on('SIGINT', async () => {
    logger.info('Shutting down TimeTree MCP Server');
    await server.close();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    logger.info('Shutting down TimeTree MCP Server');
    await server.close();
    process.exit(0);
  });
}

// `node dist/index.js login` runs the one-time interactive sign-in instead
// of the MCP server; anything else starts the server.
if (process.argv[2] === 'login') {
  loginLocally(process.argv.slice(3)).catch((error) => {
    console.error(`Login failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    process.exit(1);
  });
} else {
  main().catch((error) => {
    logger.error('Fatal error', { error });
    console.error('Fatal error: TimeTree MCP server could not start. See sanitized server logs.');
    process.exit(1);
  });
}
