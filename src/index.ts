/**
 * TimeTree MCP Server
 * Unofficial MCP server for accessing TimeTree calendar data.
 *
 * DISCLAIMER: This is an unofficial tool for PERSONAL USE ONLY.
 * Not affiliated with TimeTree, Inc. May break at any time.
 * Use at your own risk.
 */

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { TimeTreeAuthManager } from './client/auth.js';
import { TimeTreeAPIClient } from './client/api.js';
import { registerTools } from './tools/index.js';
import { createServer } from './server.js';
import { logger } from './utils/logger.js';
import { isToolAllowed } from './utils/tool-access.js';
import { SERVER_VERSION as VERSION } from './config/config.js';
import { fetchNewerVersion, formatUpdateNotice } from './utils/update-check.js';

/**
 * Validate required environment variables
 */
function validateEnvironment(): { email: string; password: string } {
  const email = process.env.TIMETREE_EMAIL;
  const password = process.env.TIMETREE_PASSWORD;

  if (!email || !password) {
    console.error('❌ ERROR: Missing required environment variables');
    console.error('');
    console.error('TIMETREE_EMAIL and TIMETREE_PASSWORD must be set in your MCP server configuration.');
    console.error('');
    console.error('For Claude Desktop, add to ~/Library/Application Support/Claude/claude_desktop_config.json:');
    console.error(JSON.stringify({
      mcpServers: {
        timetree: {
          command: 'node',
          args: ['/path/to/TimeTree-MCP/dist/index.js'],
          env: {
            TIMETREE_EMAIL: 'your-email@example.com',
            TIMETREE_PASSWORD: 'your-password',
          },
        },
      },
    }, null, 2));
    console.error('');
    process.exit(1);
  }

  return { email, password };
}

/**
 * Main function to start the MCP server
 */
async function main() {
  logger.info('Starting TimeTree MCP Server', { version: VERSION });

  // Validate environment
  const { email, password } = validateEnvironment();

  // Initialize auth manager
  const authManager = new TimeTreeAuthManager({ email, password });

  // Initialize API client
  const apiClient = new TimeTreeAPIClient(authManager);

  // Register tools; read-only mode is explicit for stdio compatibility.
  // Stdio remains write-capable for backwards compatibility; remote transports
  // apply their own restrictive policy (src/remote/).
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

  const server = createServer({
    tools,
    isAllowed: (name) => isToolAllowed(name, readOnly),
    refusedMessage: 'Tool unavailable in read-only mode.',
    takeNotice: () => {
      const notice = updateNotice;
      updateNotice = null;
      return notice;
    },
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

// Start the server
main().catch((error) => {
  logger.error('Fatal error', { error });
  console.error('Fatal error: TimeTree MCP server could not start. See sanitized server logs.');
  process.exit(1);
});
