import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";

const dim = (s: string) => `\x1b[2m${s}\x1b[0m`;
const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;
const green = (s: string) => `\x1b[32m${s}\x1b[0m`;
const red = (s: string) => `\x1b[31m${s}\x1b[0m`;

/** Starts the real server over stdio, like an MCP host would, and calls a few tools. */
export async function connectToServer(env: Record<string, string>) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["--import", "tsx", "src/index.ts"],
    env: { ...(process.env as Record<string, string>), ...env },
    stderr: "pipe",
  });
  const client = new Client({ name: "openbot-scripts-mcp-check", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

export async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  const text = (result.content as { type: string; text: string }[]).map((c) => c.text).join("\n");
  const mark = result.isError ? red("✗") : green("✓");
  console.log(`${mark} ${bold(name)} ${dim(JSON.stringify(args))}`);
  console.log(
    text
      .split("\n")
      .map((line) => `   ${line}`)
      .join("\n"),
  );
  return { ok: !result.isError, text };
}

export { bold, dim };
