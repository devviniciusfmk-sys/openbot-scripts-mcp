// Read-only check against a real OpenBot on this machine.
// Run as the same OS user that runs OpenBot: npm run smoke
import { bold, call, connectToServer, dim } from "./run-client.js";

const client = await connectToServer({ OPENBOT_MCP_ALLOW_WRITE: "0" });
const tools = (await client.listTools()).tools.map((t) => t.name);
console.log(bold("Tools:"), tools.join(", "), "\n");

const status = await call(client, "openbot_status");
if (!status.ok) {
  await client.close();
  process.exit(1);
}

const agents = await call(client, "list_agents");
const list = JSON.parse(agents.text) as { id: string; name: string }[];
const first = list[0];
if (first) {
  await call(client, "list_pending", { agent: first.id });
  await call(client, "list_routines", { agent: first.id });
} else {
  console.log(dim("No agent has Local scripts on, so the per-agent checks were skipped."));
}

await client.close();
console.log(`\n${bold("Smoke check finished.")} Nothing was changed in OpenBot.`);
