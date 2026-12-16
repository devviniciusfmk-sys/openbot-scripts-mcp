import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import { type Config, loadConfig } from "../../src/config.js";
import { buildServer } from "../../src/server.js";

export interface Harness {
  client: Client;
  auditLines: string[];
  close: () => Promise<void>;
}

export function testConfig(dir: string, overrides: Partial<Config> = {}): Config {
  return { ...loadConfig({}), automationDir: dir, defaultWaitSeconds: 5, ...overrides };
}

export async function connect(config: Config): Promise<Harness> {
  const auditLines: string[] = [];
  let fakeClock = 0;
  const server = buildServer(config, {
    audit: (line) => auditLines.push(line),
    waitOverrides: {
      sleep: async (ms) => {
        fakeClock += ms;
      },
      now: () => fakeClock,
    },
  });
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-client", version: "1.0.0" });
  await server.connect(serverSide);
  await client.connect(clientSide);
  return {
    client,
    auditLines,
    close: async () => {
      await client.close();
      await server.close();
    },
  };
}

export function textOf(result: unknown): string {
  const content = (result as { content: { type: string; text: string }[] }).content;
  return content.map((c) => c.text).join("\n");
}

export function jsonOf<T = Record<string, unknown>>(result: unknown): T {
  return JSON.parse(textOf(result)) as T;
}
