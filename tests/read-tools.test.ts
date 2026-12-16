import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OpenBotClient } from "../src/openbot-client.js";
import { FakeOpenBot } from "./support/fake-openbot.js";
import { connect, type Harness, jsonOf, testConfig, textOf } from "./support/mcp.js";

let openbot: FakeOpenBot;
let mcp: Harness;

beforeEach(async () => {
  openbot = await new FakeOpenBot().start();
  openbot.addAgent({
    id: "agent-1",
    name: "Ada",
    routines: [{ id: "routine-1", name: "Standup", instruction: "Post the plan", active: true }],
  });
  openbot.addAgent({ id: "agent-2", name: "Rex" });
});

afterEach(async () => {
  await mcp?.close();
  await openbot.stop();
});

describe("read-only mode (default)", () => {
  it("only lists read tools, all marked read-only", async () => {
    mcp = await connect(testConfig(openbot.dir));
    const { tools } = await mcp.client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "get_delivery",
      "get_instructions",
      "list_agents",
      "list_pending",
      "list_routines",
      "openbot_status",
      "wait_for_delivery",
    ]);
    for (const tool of tools) expect(tool.annotations?.readOnlyHint).toBe(true);
  });

  it("reports status and mode", async () => {
    mcp = await connect(testConfig(openbot.dir));
    const status = jsonOf(await mcp.client.callTool({ name: "openbot_status", arguments: {} }));
    expect(status).toMatchObject({ reachable: true, agentsAvailable: 2, mode: "read-only" });
  });

  it("finds agents by name, ignoring case", async () => {
    mcp = await connect(testConfig(openbot.dir));
    const result = await mcp.client.callTool({
      name: "list_routines",
      arguments: { agent: "ada" },
    });
    expect(jsonOf<unknown[]>(result)).toHaveLength(1);
    expect(openbot.requests.at(-1)?.path).toBe("/v1/agents/agent-1/routines");
  });

  it("hides agents outside the allowlist", async () => {
    mcp = await connect(testConfig(openbot.dir, { agentAllowlist: ["Ada"] }));
    const agents = jsonOf<{ name: string }[]>(
      await mcp.client.callTool({ name: "list_agents", arguments: {} }),
    );
    expect(agents.map((a) => a.name)).toEqual(["Ada"]);

    const blocked = await mcp.client.callTool({
      name: "get_instructions",
      arguments: { agent: "Rex" },
    });
    expect(blocked.isError).toBe(true);
    expect(textOf(blocked)).toMatch(/OPENBOT_MCP_AGENTS/);
  });

  it("refuses to guess when two agents share a name", async () => {
    openbot.addAgent({ id: "agent-3", name: "ada" });
    mcp = await connect(testConfig(openbot.dir));
    const result = await mcp.client.callTool({ name: "list_pending", arguments: { agent: "Ada" } });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/agent-1, agent-3/);
  });

  it("returns a clear error when OpenBot is not running", async () => {
    mcp = await connect(testConfig("/nowhere"));
    const result = await mcp.client.callTool({ name: "openbot_status", arguments: {} });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/Check that OpenBot is running/);
  });

  it("passes OpenBot's error message through", async () => {
    mcp = await connect(testConfig(openbot.dir));
    const result = await mcp.client.callTool({
      name: "get_delivery",
      arguments: { agent: "Ada", deliveryId: "missing" },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/404/);
  });

  it("reads the instruction file", async () => {
    mcp = await connect(testConfig(openbot.dir));
    const result = jsonOf(
      await mcp.client.callTool({ name: "get_instructions", arguments: { agent: "Ada" } }),
    );
    expect(result).toEqual({ fileName: "AGENTS.md", exists: true, text: "# Agent\nBe nice." });
  });

  it("lists pending questions for a person", async () => {
    openbot.agents[0]?.pending.prompts.push({
      requestId: "req-1",
      requiresOpenBot: false,
      questions: [{ id: "build", question: "Which build?", options: [{ label: "Debug" }] }],
    });
    mcp = await connect(testConfig(openbot.dir));
    const result = jsonOf<{ prompts: unknown[] }>(
      await mcp.client.callTool({ name: "list_pending", arguments: { agent: "Ada" } }),
    );
    expect(result.prompts).toHaveLength(1);
  });

  it("reads a delivery and waits for it to finish", async () => {
    // Deliveries are created through the API, as a script would.
    const receipt = await new OpenBotClient(openbot.dir).sendMessage("agent-1", "hi", "k-1");
    const deliveryId = receipt.deliveries[0]?.id ?? "";
    mcp = await connect(testConfig(openbot.dir));

    const once = jsonOf(
      await mcp.client.callTool({ name: "get_delivery", arguments: { agent: "Ada", deliveryId } }),
    );
    expect(once.status).toBe("queued");

    const waited = jsonOf(
      await mcp.client.callTool({
        name: "wait_for_delivery",
        arguments: { agent: "Ada", deliveryId },
      }),
    );
    expect(waited).toMatchObject({
      state: "done",
      delivery: { status: "completed", answer: "All tests pass." },
    });
  });
});
