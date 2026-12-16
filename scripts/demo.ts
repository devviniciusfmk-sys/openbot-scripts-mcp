// Runs the server against the fake OpenBot used in the tests, so anyone can
// see the tools working without OpenBot installed: npm run demo
import { FakeOpenBot } from "../tests/support/fake-openbot.js";
import { bold, call, connectToServer, dim } from "./run-client.js";

const openbot = await new FakeOpenBot().start();
openbot.addAgent({
  id: "agent-7f3a",
  name: "Ada",
  routines: [
    { id: "routine-1", name: "Nightly tests", instruction: "Run the test suite", active: true },
  ],
});
openbot.addAgent({ id: "agent-91c2", name: "Rex" });
openbot.answer = "Ran 128 tests: 128 passed, 0 failed.";

console.log(dim("Fake OpenBot listening; write lock ON, approvals lock OFF, allowlist = Ada\n"));
const client = await connectToServer({
  OPENBOT_AUTOMATION_DIR: openbot.dir,
  OPENBOT_MCP_ALLOW_WRITE: "1",
  OPENBOT_MCP_AGENTS: "Ada",
});
console.log(bold("Tools:"), (await client.listTools()).tools.map((t) => t.name).join(", "), "\n");

await call(client, "openbot_status");
await call(client, "list_agents");
await call(client, "send_message", {
  agent: "ada",
  text: "Run the tests",
  wait: true,
  clientMessageId: "demo-1",
});
await call(client, "list_pending", { agent: "Rex" });

await client.close();
await openbot.stop();
