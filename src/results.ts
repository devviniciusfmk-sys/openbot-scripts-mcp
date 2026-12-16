import { AgentLookupError } from "./agents.js";
import { OpenBotNotRunningError } from "./automation-files.js";
import { OpenBotApiError } from "./openbot-client.js";

export interface ToolResult {
  [key: string]: unknown;
  content: { type: "text"; text: string }[];
  isError?: boolean;
}

export function ok(data: unknown): ToolResult {
  const text = typeof data === "string" ? data : JSON.stringify(data, null, 2);
  return { content: [{ type: "text", text }] };
}

export function fail(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Turns known errors into a short message the model can act on. Unknown errors keep their message. */
export function toToolError(error: unknown): ToolResult {
  if (
    error instanceof OpenBotApiError ||
    error instanceof AgentLookupError ||
    error instanceof OpenBotNotRunningError
  ) {
    return fail(error.message);
  }
  if (error instanceof Error && error.name === "TimeoutError") {
    return fail("OpenBot did not answer in time. Check that it is running.");
  }
  return fail(error instanceof Error ? error.message : String(error));
}

/** Wraps a handler so every thrown error becomes an isError result instead of a protocol error. */
export function safely<A>(handler: (args: A) => Promise<ToolResult>) {
  return async (args: A): Promise<ToolResult> => {
    try {
      return await handler(args);
    } catch (error) {
      return toToolError(error);
    }
  };
}
