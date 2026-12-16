// Starts the built server and checks it answers an MCP initialize request.
// Plain JS on purpose: it runs on Node 20 without dev dependencies.
import { spawn } from "node:child_process";

const child = spawn(process.execPath, ["dist/index.js"], { stdio: ["pipe", "pipe", "inherit"] });
const timer = setTimeout(() => {
  console.error("server did not answer in 10s");
  child.kill();
  process.exit(1);
}, 10_000);

child.stdout.setEncoding("utf8");
child.stdout.once("data", (chunk) => {
  clearTimeout(timer);
  const answer = JSON.parse(chunk.split("\n")[0]);
  child.kill();
  if (answer.result?.serverInfo?.name !== "openbot-scripts-mcp") {
    console.error("unexpected answer:", chunk);
    process.exit(1);
  }
  console.log(
    `ok on node ${process.version}: ${answer.result.serverInfo.name} ${answer.result.serverInfo.version}`,
  );
});

child.stdin.write(
  `${JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "ci", version: "1" },
    },
  })}\n`,
);
