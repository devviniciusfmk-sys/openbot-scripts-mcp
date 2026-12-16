import type { OpenBotClient } from "./openbot-client.js";
import type { AgentSummary, RoutineSummary } from "./types.js";

export class AgentLookupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentLookupError";
  }
}

function isAllowed(agent: AgentSummary, allowlist: string[]): boolean {
  if (allowlist.length === 0) return true;
  return allowlist.some(
    (entry) => entry === agent.id || entry.toLowerCase() === agent.name.toLowerCase(),
  );
}

/** Agents with Local scripts on, minus the ones outside OPENBOT_MCP_AGENTS. */
export async function visibleAgents(
  client: OpenBotClient,
  allowlist: string[],
): Promise<AgentSummary[]> {
  const agents = await client.listAgents();
  return agents.filter((agent) => isAllowed(agent, allowlist));
}

/**
 * Accepts an agent id or a name (case ignored), like openbot-cli does.
 * Two agents with the same name is an error, so we never message the wrong one.
 */
export async function resolveAgent(
  client: OpenBotClient,
  allowlist: string[],
  idOrName: string,
): Promise<AgentSummary> {
  const agents = await visibleAgents(client, allowlist);
  const byId = agents.find((agent) => agent.id === idOrName);
  if (byId) return byId;

  const byName = agents.filter((agent) => agent.name.toLowerCase() === idOrName.toLowerCase());
  if (byName.length === 1 && byName[0]) return byName[0];
  if (byName.length > 1) {
    throw new AgentLookupError(
      `Two or more agents are called "${idOrName}". Use the agent id instead: ${byName
        .map((agent) => agent.id)
        .join(", ")}`,
    );
  }
  throw new AgentLookupError(
    `No agent "${idOrName}" is available. It needs Local scripts on` +
      (allowlist.length ? " and must be listed in OPENBOT_MCP_AGENTS." : ".") +
      " Call list_agents to see the options.",
  );
}

export function resolveRoutine(agent: AgentSummary, idOrName: string): RoutineSummary {
  const byId = agent.routines.find((routine) => routine.id === idOrName);
  if (byId) return byId;
  const byName = agent.routines.filter(
    (routine) => routine.name.toLowerCase() === idOrName.toLowerCase(),
  );
  if (byName.length === 1 && byName[0]) return byName[0];
  if (byName.length > 1) {
    throw new AgentLookupError(
      `Agent "${agent.name}" has more than one routine called "${idOrName}". Use the routine id.`,
    );
  }
  throw new AgentLookupError(`Agent "${agent.name}" has no routine "${idOrName}".`);
}
