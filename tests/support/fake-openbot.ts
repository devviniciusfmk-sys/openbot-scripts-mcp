import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Delivery, Pending, Routine } from "../../src/types.js";

/**
 * A tiny stand-in for OpenBot's Local scripts listener, written from
 * docs/automation.md. It keeps the same guard rails as the real one:
 * Origin/Host check before the token, bearer token, JSON-only bodies.
 */
export interface FakeAgent {
  id: string;
  name: string;
  routines: Routine[];
  pending: Pending;
  instructions: string;
}

export interface Recorded {
  method: string;
  path: string;
  body: unknown;
  headers: IncomingMessage["headers"];
}

export class FakeOpenBot {
  readonly token = "test-token-not-a-secret";
  readonly requests: Recorded[] = [];
  agents: FakeAgent[] = [];
  deliveries = new Map<string, Delivery & { agentId: string }>();
  /** Status sequence each new delivery goes through, one step per GET. */
  deliveryScript: Delivery["status"][] = ["queued", "running", "completed"];
  answer = "All tests pass.";
  forceStatus: number | null = null;
  /** When true, message receipts come back with no deliveries. */
  noDeliveries = false;
  private server?: Server;
  private port = 0;
  dir = "";
  private seq = 0;
  private sentKeys = new Map<string, unknown>();
  private steps = new Map<string, number>();

  async start(): Promise<this> {
    this.server = createServer((req, res) => void this.handle(req, res));
    await new Promise<void>((resolve) => this.server?.listen(0, "127.0.0.1", resolve));
    this.port = (this.server.address() as AddressInfo).port;
    this.dir = await mkdtemp(join(tmpdir(), "openbot-automation-"));
    await writeFile(join(this.dir, "url"), `http://127.0.0.1:${this.port}\n`);
    await writeFile(join(this.dir, "token"), `${this.token}\n`);
    return this;
  }

  async stop() {
    await new Promise<void>((resolve) => this.server?.close(() => resolve()));
    if (this.dir) await rm(this.dir, { recursive: true, force: true });
  }

  addAgent(partial: Partial<FakeAgent> & { id: string; name: string }): FakeAgent {
    const agent: FakeAgent = {
      routines: [],
      pending: { prompts: [], approvals: [], browserTakeovers: [] },
      instructions: "# Agent\nBe nice.",
      ...partial,
    };
    this.agents.push(agent);
    return agent;
  }

  private send(res: ServerResponse, status: number, body: unknown) {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  }

  private async readBody(req: IncomingMessage): Promise<unknown> {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const raw = Buffer.concat(chunks).toString("utf8");
    return raw ? JSON.parse(raw) : undefined;
  }

  private async handle(req: IncomingMessage, res: ServerResponse) {
    const path = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
    const body = await this.readBody(req).catch(() => "__invalid__");
    this.requests.push({ method: req.method ?? "", path, body, headers: req.headers });

    if (req.headers.origin || req.headers.host !== `127.0.0.1:${this.port}`) {
      return this.send(res, 403, { error: "forbidden" });
    }
    if (req.headers.authorization !== `Bearer ${this.token}`) {
      return this.send(res, 401, { error: "unauthorized" });
    }
    if (this.forceStatus)
      return this.send(res, this.forceStatus, { error: `forced ${this.forceStatus}` });
    if (
      req.method === "POST" &&
      body !== undefined &&
      !req.headers["content-type"]?.includes("application/json")
    ) {
      return this.send(res, 415, { error: "unsupported media type" });
    }

    if (path === "/v1/agents" && req.method === "GET") {
      return this.send(
        res,
        200,
        this.agents.map((a) => ({
          id: a.id,
          name: a.name,
          routines: a.routines.map((r) => ({ id: r.id, name: r.name, active: r.active })),
        })),
      );
    }

    const match = path.match(/^\/v1\/agents\/([^/]+)\/(.+)$/);
    const agent = match
      ? this.agents.find((a) => a.id === decodeURIComponent(match[1] ?? ""))
      : undefined;
    if (!match || !agent) return this.send(res, 404, { error: "not found" });
    const rest = match[2] ?? "";

    if (rest === "messages" && req.method === "POST") {
      const { text, clientMessageId } = body as { text: string; clientMessageId?: string };
      if (typeof text !== "string") return this.send(res, 400, { error: "text must be a string." });
      const key = `${agent.id}:${clientMessageId}`;
      if (clientMessageId && this.sentKeys.has(key))
        return this.send(res, 202, this.sentKeys.get(key));
      const id = `delivery-${++this.seq}`;
      this.deliveries.set(id, {
        id,
        agentId: agent.id,
        status: "queued",
        turnId: null,
        error: null,
        answer: null,
      });
      const receipt = {
        messageId: `message-${this.seq}`,
        deliveries: this.noDeliveries
          ? []
          : [{ id, recipientAgentId: agent.id, status: "queued", position: 0 }],
      };
      if (clientMessageId) this.sentKeys.set(key, receipt);
      return this.send(res, 202, receipt);
    }

    const delivery = rest.match(/^deliveries\/([^/]+)$/);
    if (delivery && req.method === "GET") {
      const found = this.deliveries.get(decodeURIComponent(delivery[1] ?? ""));
      if (!found || found.agentId !== agent.id) return this.send(res, 404, { error: "not found" });
      const step = Math.min((this.steps.get(found.id) ?? -1) + 1, this.deliveryScript.length - 1);
      this.steps.set(found.id, step);
      found.status = this.deliveryScript[step] ?? "completed";
      if (found.status === "completed") {
        found.turnId = "turn-1";
        found.answer = this.answer;
      }
      const { agentId: _ignored, ...publicDelivery } = found;
      return this.send(res, 200, publicDelivery);
    }

    if (rest === "pending" && req.method === "GET") return this.send(res, 200, agent.pending);
    if (rest === "instructions" && req.method === "GET") {
      return this.send(res, 200, { fileName: "AGENTS.md", exists: true, text: agent.instructions });
    }
    if (rest === "routines" && req.method === "GET") return this.send(res, 200, agent.routines);
    if (rest === "context/clear" && req.method === "POST") return this.send(res, 200, { ok: true });

    const run = rest.match(/^routines\/([^/]+)\/run$/);
    if (run && req.method === "POST") {
      const routine = agent.routines.find((r) => r.id === decodeURIComponent(run[1] ?? ""));
      if (!routine) return this.send(res, 404, { error: "routine gone" });
      const payload = (body as { payload?: unknown } | undefined)?.payload;
      if (payload !== undefined && typeof payload !== "string") {
        return this.send(res, 400, { error: "payload must be a string." });
      }
      return this.send(res, 202, { runId: `run-${++this.seq}`, deliveryId: null });
    }

    const update = rest.match(/^routines\/([^/]+)$/);
    if (update && req.method === "POST") {
      const routine = agent.routines.find((r) => r.id === decodeURIComponent(update[1] ?? ""));
      if (!routine) return this.send(res, 400, { error: "routine not found" });
      Object.assign(routine, body as object);
      return this.send(res, 200, routine);
    }

    const prompt = rest.match(/^prompts\/([^/]+)\/answer$/);
    if (prompt && req.method === "POST") {
      const id = decodeURIComponent(prompt[1] ?? "");
      if (!agent.pending.prompts.some((p) => p.requestId === id))
        return this.send(res, 409, { error: "expired" });
      agent.pending.prompts = agent.pending.prompts.filter((p) => p.requestId !== id);
      return this.send(res, 200, { ok: true });
    }

    const approval = rest.match(/^approvals\/([^/]+)\/respond$/);
    if (approval && req.method === "POST") {
      const id = decodeURIComponent(approval[1] ?? "");
      if (!agent.pending.approvals.some((p) => p.requestId === id))
        return this.send(res, 409, { error: "expired" });
      agent.pending.approvals = agent.pending.approvals.filter((p) => p.requestId !== id);
      return this.send(res, 200, { ok: true });
    }

    return this.send(res, 404, { error: "not found" });
  }
}
