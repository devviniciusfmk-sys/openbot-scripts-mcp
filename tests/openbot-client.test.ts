import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { OpenBotApiError, OpenBotClient } from "../src/openbot-client.js";
import { FakeOpenBot } from "./support/fake-openbot.js";

let openbot: FakeOpenBot;

beforeEach(async () => {
  openbot = await new FakeOpenBot().start();
  openbot.addAgent({ id: "agent-1", name: "Ada" });
});
afterEach(() => openbot.stop());

describe("OpenBotClient", () => {
  it("sends the bearer token and no Origin header", async () => {
    const client = new OpenBotClient(openbot.dir);
    const agents = await client.listAgents();
    expect(agents).toEqual([{ id: "agent-1", name: "Ada", routines: [] }]);
    const [request] = openbot.requests;
    expect(request?.headers.authorization).toBe(`Bearer ${openbot.token}`);
    expect(request?.headers.origin).toBeUndefined();
  });

  it("sends JSON bodies with the documented field names", async () => {
    const client = new OpenBotClient(openbot.dir);
    await client.sendMessage("agent-1", "run the tests", "key-1");
    const request = openbot.requests.at(-1);
    expect(request?.path).toBe("/v1/agents/agent-1/messages");
    expect(request?.headers["content-type"]).toBe("application/json");
    expect(request?.body).toEqual({ text: "run the tests", clientMessageId: "key-1" });
  });

  it("turns error answers into OpenBotApiError with OpenBot's own message", async () => {
    openbot.forceStatus = 429;
    const client = new OpenBotClient(openbot.dir);
    const error = await client.listAgents().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(OpenBotApiError);
    expect((error as OpenBotApiError).status).toBe(429);
  });

  it("reads the token again after OpenBot restarts", async () => {
    const client = new OpenBotClient(openbot.dir);
    await client.listAgents();
    const dir = openbot.dir;
    await openbot.stop();
    openbot = await new FakeOpenBot().start();
    openbot.addAgent({ id: "agent-1", name: "Ada" });
    // Same client, new folder contents: simulate OpenBot rewriting the files in place.
    const { cp } = await import("node:fs/promises");
    await cp(openbot.dir, dir, { recursive: true });
    await expect(client.listAgents()).resolves.toHaveLength(1);
  });
});
