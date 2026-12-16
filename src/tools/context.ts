import type { AuditSink } from "../audit.js";
import type { Config } from "../config.js";
import type { OpenBotClient } from "../openbot-client.js";
import type { WaitOptions } from "../wait.js";

export interface ToolContext {
  client: OpenBotClient;
  config: Config;
  audit: AuditSink;
  /** Lets tests replace real sleeping in waits. */
  waitOverrides?: Pick<WaitOptions, "sleep" | "now">;
}
