import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
});

afterEach(async () => {
  await mcp?.close();
  await openbot.stop();
});

const writeConfig = () => testConfig(openbot.dir, { allowWrite: true });

describe("write lock", () => {
  it("adds write tools only with allowWrite, and approvals only with their own lock", async () => {
    mcp = await connect(writeConfig());
    const names = (await mcp.client.listTools()).tools.map((t) => t.name);
    expect(names).toContain("send_message");
    expect(names).toContain("run_routine");
    expect(names).not.toContain("respond_approval");
    await mcp.close();

    mcp = await connect(testConfig(openbot.dir, { allowWrite: true, allowApprovals: true }));
    const withApprovals = (await mcp.client.listTools()).tools.map((t) => t.name);
    expect(withApprovals).toContain("respond_approval");
  });

  it("a read-only server can't be talked into sending", async () => {
    mcp = await connect(testConfig(openbot.dir));
    await expect(
      mcp.client.callTool({ name: "send_message", arguments: { agent: "Ada", text: "hi" } }),
    ).rejects.toThrow(/not found/);
    expect(openbot.requests.some((r) => r.path.endsWith("/messages"))).toBe(false);
  });
});

describe("send_message", () => {
  it("queues a message and returns the receipt with a retry key", async () => {
    mcp = await connect(writeConfig());
    const result = jsonOf(
      await mcp.client.callTool({ name: "send_message", arguments: { agent: "Ada", text: "hi" } }),
    );
    expect(result.clientMessageId).toMatch(/^mcp-/);
    expect(result.deliveries).toHaveLength(1);
  });

  it("waits for the answer when asked", async () => {
    mcp = await connect(writeConfig());
    const result = jsonOf(
      await mcp.client.callTool({
        name: "send_message",
        arguments: { agent: "Ada", text: "run tests", wait: true },
      }),
    );
    expect(result.state).toBe("done");
    expect(result.delivery).toMatchObject({ status: "completed", answer: "All tests pass." });
  });

  it("stops waiting when the agent needs a person", async () => {
    openbot.deliveryScript = ["running", "running", "completed"];
    openbot.agents[0]?.pending.prompts.push({
      requestId: "req-1",
      requiresOpenBot: false,
      questions: [{ id: "build", question: "Which build?", options: [{ label: "Debug" }] }],
    });
    mcp = await connect(writeConfig());
    const result = jsonOf(
      await mcp.client.callTool({
        name: "send_message",
        arguments: { agent: "Ada", text: "build", wait: true },
      }),
    );
    expect(result.state).toBe("needs_person");
  });

  it("returns the receipt when there is no delivery and no wait", async () => {
    openbot.noDeliveries = true;
    mcp = await connect(writeConfig());
    const result = await mcp.client.callTool({
      name: "send_message",
      arguments: { agent: "Ada", text: "hi" },
    });
    expect(result.isError).toBeFalsy();
    expect(jsonOf(result).deliveries).toEqual([]);
  });

  it("is an error to wait when OpenBot returned no delivery", async () => {
    openbot.noDeliveries = true;
    mcp = await connect(writeConfig());
    const result = await mcp.client.callTool({
      name: "send_message",
      arguments: { agent: "Ada", text: "hi", wait: true },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/no delivery/);
  });

  it("gives up waiting at the timeout but keeps the delivery id", async () => {
    openbot.deliveryScript = ["queued"];
    mcp = await connect(writeConfig());
    const result = jsonOf(
      await mcp.client.callTool({
        name: "send_message",
        arguments: { agent: "Ada", text: "slow job", wait: true, timeoutSeconds: 3 },
      }),
    );
    expect(result.state).toBe("timeout");
    expect(result.deliveryId).toBeTruthy();
  });

  it("reuses the receipt when retried with the same key", async () => {
    mcp = await connect(writeConfig());
    const args = { agent: "Ada", text: "hi", clientMessageId: "retry-me" };
    const first = jsonOf(await mcp.client.callTool({ name: "send_message", arguments: args }));
    const second = jsonOf(await mcp.client.callTool({ name: "send_message", arguments: args }));
    expect(second.messageId).toBe(first.messageId);
  });

  it("writes an audit line without the message text", async () => {
    mcp = await connect(writeConfig());
    await mcp.client.callTool({
      name: "send_message",
      arguments: { agent: "Ada", text: "secret plan" },
    });
    expect(mcp.auditLines).toHaveLength(1);
    expect(mcp.auditLines[0]).toContain('"tool":"send_message"');
    expect(mcp.auditLines[0]).not.toContain("secret plan");
  });

  it("reports the hourly limit in plain words", async () => {
    mcp = await connect(writeConfig());
    await mcp.client.callTool({ name: "list_agents", arguments: {} });
    openbot.forceStatus = 429;
    const result = await mcp.client.callTool({
      name: "send_message",
      arguments: { agent: "agent-1", text: "hi" },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/429/);
  });
});

describe("routines and requests", () => {
  it("runs a routine by name with a payload", async () => {
    mcp = await connect(writeConfig());
    const result = jsonOf(
      await mcp.client.callTool({
        name: "run_routine",
        arguments: { agent: "Ada", routine: "standup", payload: "build ended with code 0" },
      }),
    );
    expect(result.runId).toBeTruthy();
    expect(openbot.requests.at(-1)).toMatchObject({
      path: "/v1/agents/agent-1/routines/routine-1/run",
      body: { payload: "build ended with code 0" },
    });
  });

  it("pauses a routine", async () => {
    mcp = await connect(writeConfig());
    const result = jsonOf(
      await mcp.client.callTool({
        name: "set_routine_active",
        arguments: { agent: "Ada", routine: "Standup", active: false },
      }),
    );
    expect(result.active).toBe(false);
  });

  it("answers a question and reports expired ones", async () => {
    openbot.agents[0]?.pending.prompts.push({
      requestId: "req-1",
      requiresOpenBot: false,
      questions: [],
    });
    mcp = await connect(writeConfig());
    const answer = { agent: "Ada", requestId: "req-1", answers: { build: ["Debug"] } };
    expect(
      (await mcp.client.callTool({ name: "answer_prompt", arguments: answer })).isError,
    ).toBeFalsy();
    const again = await mcp.client.callTool({ name: "answer_prompt", arguments: answer });
    expect(again.isError).toBe(true);
    expect(textOf(again)).toMatch(/409/);
  });

  it("declines an approval when the approvals lock is on", async () => {
    openbot.agents[0]?.pending.approvals.push({
      requestId: "ap-1",
      kind: "command",
      command: "rm -rf build",
    });
    mcp = await connect(testConfig(openbot.dir, { allowWrite: true, allowApprovals: true }));
    const result = await mcp.client.callTool({
      name: "respond_approval",
      arguments: { agent: "Ada", requestId: "ap-1", decision: "decline" },
    });
    expect(result.isError).toBeFalsy();
    expect(openbot.requests.at(-1)?.body).toEqual({ decision: "decline" });
  });

  it("clears the context", async () => {
    mcp = await connect(writeConfig());
    const result = jsonOf(
      await mcp.client.callTool({ name: "clear_context", arguments: { agent: "Ada" } }),
    );
    expect(result).toEqual({ ok: true });
  });
});
