#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import {
  simulateGooglebot,
  validateInput,
  getValidationError,
} from './tools/simulateGooglebot.js';

const server = new Server(
  {
    name: 'googlebot-simulator-mcp',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

/**
 * List available tools
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'simulate_googlebot',
        description: `Simulate Googlebot crawling a page and capture analytics events.

This tool:
- Uses authentic Googlebot user-agent strings
- Simulates Googlebot's idle detection behavior (requestIdleCallback)
- Intercepts and captures network requests matching your pattern
- Returns detailed timing, events captured, and optional screenshots

Use this to verify:
- Analytics pageview events fire correctly for bots
- Bot detection is working (e.g., page_viewed vs page_viewed_bot)
- Content is rendered correctly at the "idle" state
- Timing of event firing relative to page load`,
        inputSchema: {
          type: 'object',
          properties: {
            urls: {
              oneOf: [
                { type: 'string', description: 'Single URL to test' },
                {
                  type: 'array',
                  items: { type: 'string' },
                  description: 'Array of URLs to test',
                },
              ],
              description: 'URL(s) to simulate Googlebot crawling',
            },
            eventPattern: {
              type: 'object',
              properties: {
                urlPattern: {
                  type: 'string',
                  description:
                    'Glob pattern to match request URLs (e.g., "**/analytics/**", "**/serp-event-producer/send")',
                },
                bodyContains: {
                  type: 'string',
                  description:
                    'String that must be present in request body (e.g., "page_viewed", "pageview")',
                },
              },
              description:
                'Pattern to identify analytics/tracking events. At least one of urlPattern or bodyContains required.',
            },
            options: {
              type: 'object',
              properties: {
                userAgent: {
                  type: 'string',
                  enum: ['desktop', 'mobile'],
                  default: 'desktop',
                  description: 'Googlebot user-agent variant to use',
                },
                idleTimeout: {
                  type: 'number',
                  default: 5000,
                  description: 'Milliseconds to wait after page idle before capturing',
                },
                maxWaitTime: {
                  type: 'number',
                  default: 10000,
                  description: 'Maximum total wait time in milliseconds',
                },
                captureScreenshot: {
                  type: 'boolean',
                  default: true,
                  description: 'Whether to capture screenshot at idle state',
                },
                screenshotDir: {
                  type: 'string',
                  description: 'Directory to save screenshots (defaults to current directory)',
                },
              },
              description: 'Optional configuration for the simulation',
            },
          },
          required: ['urls', 'eventPattern'],
        },
      },
    ],
  };
});

/**
 * Handle tool calls
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  if (name === 'simulate_googlebot') {
    // Validate input
    if (!validateInput(args)) {
      throw new McpError(ErrorCode.InvalidParams, getValidationError(args));
    }

    try {
      const result = await simulateGooglebot(args);

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new McpError(ErrorCode.InternalError, `Simulation failed: ${message}`);
    }
  }

  throw new McpError(ErrorCode.MethodNotFound, `Unknown tool: ${name}`);
});

/**
 * Main entry point
 */
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Googlebot Simulator MCP server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
