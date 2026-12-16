import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("is read-only by default", () => {
    const config = loadConfig({});
    expect(config.allowWrite).toBe(false);
    expect(config.allowApprovals).toBe(false);
    expect(config.agentAllowlist).toEqual([]);
    expect(config.defaultWaitSeconds).toBe(60);
  });

  it("needs the write lock before approvals can turn on", () => {
    expect(loadConfig({ OPENBOT_MCP_ALLOW_APPROVALS: "1" }).allowApprovals).toBe(false);
    const both = loadConfig({
      OPENBOT_MCP_ALLOW_WRITE: "true",
      OPENBOT_MCP_ALLOW_APPROVALS: "yes",
    });
    expect(both.allowWrite).toBe(true);
    expect(both.allowApprovals).toBe(true);
  });

  it("parses the agent allowlist and caps the wait", () => {
    const config = loadConfig({
      OPENBOT_MCP_AGENTS: " Ada, agent-2 ,,",
      OPENBOT_MCP_WAIT_SECONDS: "9999",
    });
    expect(config.agentAllowlist).toEqual(["Ada", "agent-2"]);
    expect(config.defaultWaitSeconds).toBe(600);
  });

  it("ignores junk in the wait setting", () => {
    expect(loadConfig({ OPENBOT_MCP_WAIT_SECONDS: "soon" }).defaultWaitSeconds).toBe(60);
  });
});
