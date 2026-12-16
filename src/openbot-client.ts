import { type Connection, readConnection } from "./automation-files.js";
import type {
  AgentSummary,
  Delivery,
  Instructions,
  MessageReceipt,
  Pending,
  Routine,
  RunReceipt,
} from "./types.js";

export class OpenBotApiError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string,
  ) {
    super(`OpenBot answered ${status}: ${detail}`);
    this.name = "OpenBotApiError";
  }
}

/** Plain-language hint for each status the Local scripts API documents. */
export function explainStatus(status: number): string {
  switch (status) {
    case 401:
      return "The token was refused. OpenBot may have restarted; try again.";
    case 403:
      return "OpenBot refused the request. The agent may not allow Local scripts, or the action needs the owner in OpenBot.";
    case 404:
      return "The agent, routine or delivery was not found.";
    case 409:
      return "The agent can't take this right now (busy, expired request or invalid value).";
    case 413:
      return "The request is too large for OpenBot.";
    case 429:
      return "The agent hit its hourly limit of messages and runs from local scripts.";
    default:
      return "Unexpected answer from OpenBot.";
  }
}

const enc = encodeURIComponent;

export class OpenBotClient {
  constructor(
    private readonly automationDir: string,
    private readonly timeoutMs = 15_000,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  private async request<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const conn: Connection = await readConnection(this.automationDir);
    const headers: Record<string, string> = { authorization: `Bearer ${conn.token}` };
    if (body !== undefined) headers["content-type"] = "application/json";

    const response = await this.fetchImpl(`${conn.baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    const raw = await response.text();
    let data: unknown = null;
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {
        data = raw;
      }
    }

    if (!response.ok) {
      const detail =
        data && typeof data === "object" && "error" in data
          ? String(data.error)
          : explainStatus(response.status);
      throw new OpenBotApiError(response.status, detail);
    }
    return data as T;
  }

  // --- reads ---------------------------------------------------------------

  listAgents() {
    return this.request<AgentSummary[]>("GET", "/v1/agents");
  }

  getDelivery(agentId: string, deliveryId: string) {
    return this.request<Delivery>(
      "GET",
      `/v1/agents/${enc(agentId)}/deliveries/${enc(deliveryId)}`,
    );
  }

  getPending(agentId: string) {
    return this.request<Pending>("GET", `/v1/agents/${enc(agentId)}/pending`);
  }

  getInstructions(agentId: string) {
    return this.request<Instructions>("GET", `/v1/agents/${enc(agentId)}/instructions`);
  }

  listRoutines(agentId: string) {
    return this.request<Routine[]>("GET", `/v1/agents/${enc(agentId)}/routines`);
  }

  // --- writes --------------------------------------------------------------

  sendMessage(agentId: string, text: string, clientMessageId: string) {
    return this.request<MessageReceipt>("POST", `/v1/agents/${enc(agentId)}/messages`, {
      text,
      clientMessageId,
    });
  }

  runRoutine(agentId: string, routineId: string, payload?: string, waitId?: string) {
    const body: { payload?: string; waitId?: string } = {};
    if (payload !== undefined) body.payload = payload;
    if (waitId !== undefined) body.waitId = waitId;
    return this.request<RunReceipt>(
      "POST",
      `/v1/agents/${enc(agentId)}/routines/${enc(routineId)}/run`,
      body,
    );
  }

  setRoutineActive(agentId: string, routineId: string, active: boolean) {
    return this.request<Routine>("POST", `/v1/agents/${enc(agentId)}/routines/${enc(routineId)}`, {
      active,
    });
  }

  answerPrompt(agentId: string, requestId: string, answers: Record<string, string[]>) {
    return this.request<{ ok: true }>(
      "POST",
      `/v1/agents/${enc(agentId)}/prompts/${enc(requestId)}/answer`,
      { answers },
    );
  }

  respondApproval(agentId: string, requestId: string, decision: "accept" | "decline") {
    return this.request<{ ok: true }>(
      "POST",
      `/v1/agents/${enc(agentId)}/approvals/${enc(requestId)}/respond`,
      { decision },
    );
  }

  clearContext(agentId: string) {
    return this.request<{ ok: true }>("POST", `/v1/agents/${enc(agentId)}/context/clear`);
  }
}
