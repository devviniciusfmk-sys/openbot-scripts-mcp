#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { loadConfig } from "./config.js";
import { buildServer } from "./server.js";
import { SERVER_VERSION } from "./version.js";

const config = loadConfig();
const server = buildServer(config);
await server.connect(new StdioServerTransport());

process.stderr.write(
  `openbot-scripts-mcp ${SERVER_VERSION} ready (${config.allowWrite ? "write" : "read-only"} mode, files in ${config.automationDir})\n`,
);
