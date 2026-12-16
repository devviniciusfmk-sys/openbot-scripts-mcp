// Read-only check against a real OpenBot on this machine.
// Run as the same OS user that runs OpenBot: npm run smoke
import { bold, call, connectToServer, dim } from "./run-client.js";

const client = await connectToServer({ OPENBOT_MCP_ALLOW_WRITE: "0" });
const tools = (await client.listTools()).tools.map((t) => t.name);
console.log(bold("Tools:"), tools.join(", "), "\n");

const failed: string[] = [];

const status = await call(client, "openbot_status");
if (!status.ok) failed.push("openbot_status");

const agents = status.ok ? await call(client, "list_agents") : null;
if (agents && !agents.ok) failed.push("list_agents");

const list = agents?.ok ? (JSON.parse(agents.text) as { id: string; name: string }[]) : [];
const first = list[0];
if (first) {
  for (const tool of ["list_pending", "list_routines"]) {
    const result = await call(client, tool, { agent: first.id });
    if (!result.ok) failed.push(`${tool} (${first.id})`);
  }
} else if (agents?.ok) {
  console.log(dim("No agent has Local scripts on, so the per-agent checks were skipped."));
}

await client.close();

if (failed.length) {
  console.log(`\n${bold("Smoke check failed:")} ${failed.join(", ")}`);
  process.exit(1);
}
console.log(`\n${bold("Smoke check passed.")} Nothing was changed in OpenBot.`);
