import { defaultAutomationDir } from "./automation-files.js";

export interface Config {
  automationDir: string;
  /** Phase 2 tools (send messages, run routines...) are only registered when this is true. */
  allowWrite: boolean;
  /** Accepting/declining approvals has its own lock, on top of allowWrite. */
  allowApprovals: boolean;
  /** Agent ids or names this server may touch. Empty means every agent with Local scripts on. */
  agentAllowlist: string[];
  defaultWaitSeconds: number;
  requestTimeoutMs: number;
}

const TRUE_VALUES = new Set(["1", "true", "yes", "on"]);

function flag(value: string | undefined): boolean {
  return value !== undefined && TRUE_VALUES.has(value.trim().toLowerCase());
}

function seconds(value: string | undefined, fallback: number, max: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(Math.round(parsed), max);
}

export const MAX_WAIT_SECONDS = 600;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const allowWrite = flag(env.OPENBOT_MCP_ALLOW_WRITE);
  return {
    automationDir: defaultAutomationDir(process.platform, env),
    allowWrite,
    allowApprovals: allowWrite && flag(env.OPENBOT_MCP_ALLOW_APPROVALS),
    agentAllowlist: (env.OPENBOT_MCP_AGENTS ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    defaultWaitSeconds: seconds(env.OPENBOT_MCP_WAIT_SECONDS, 60, MAX_WAIT_SECONDS),
    requestTimeoutMs: 15_000,
  };
}
