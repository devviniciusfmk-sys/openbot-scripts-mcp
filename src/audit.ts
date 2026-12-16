/**
 * One line per write on stderr (stdout belongs to the MCP protocol).
 * Logs what happened and to whom, never message text, payloads or the token.
 */
export type AuditSink = (line: string) => void;

export const stderrSink: AuditSink = (line) => process.stderr.write(`${line}\n`);

export function audit(
  sink: AuditSink,
  tool: string,
  agentId: string,
  outcome: "ok" | "error",
  extra: Record<string, string | number | boolean | null> = {},
) {
  sink(
    JSON.stringify({
      at: new Date().toISOString(),
      event: "openbot.write",
      tool,
      agentId,
      outcome,
      ...extra,
    }),
  );
}
