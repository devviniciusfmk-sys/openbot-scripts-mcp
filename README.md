# openbot-scripts-mcp

[![ci](https://github.com/devviniciusfmk-sys/openbot-scripts-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/devviniciusfmk-sys/openbot-scripts-mcp/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-MIT-blue)
![node](https://img.shields.io/badge/node-%3E%3D20-339933)
[![openbot-scripts-mcp MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/devviniciusfmk-sys/openbot-scripts-mcp/badges/score.svg)](https://glama.ai/mcp/servers/devviniciusfmk-sys/openbot-scripts-mcp)

An MCP server that lets Claude Code, Claude Desktop or any MCP client talk to
[OpenBot](https://github.com/nightly-labs/openbot) agents through OpenBot's
**Local scripts** API. It starts **read-only**. Writing needs an explicit lock.

![demo](docs/screenshots/demo.png)

## The problem

I run a team of OpenBot agents on a server. I wanted my coding assistant to check
on them: who is waiting for an answer, what a routine does, what an agent replied.
OpenBot already has a small HTTP API for local scripts, but calling it by hand
with `curl` gets old fast, and giving an AI full control of my agents felt risky.

So I made the server I wanted to use: it starts in read-only mode. When I turn writing on,
I can limit it to the agents I list in `OPENBOT_MCP_AGENTS`, and approvals have a separate switch.
If that list is empty, writes work on every agent that has Local scripts on.

**Other options, to be fair:** OpenBot has a built-in MCP server you set up in
_Server Settings > MCP access_, with per-key scopes. There is also a community
openbot-mcp listed on [LobeHub](https://lobehub.com/mcp/mevlabs-xyz-openbot-mcp).
This one is small, runs locally and starts in read-only mode.

## Stack

TypeScript 7, Node 20+ to run (22.12+ to develop and test), the official MCP SDK v2 (`@modelcontextprotocol/server`), Zod 4,
Vitest 5 and Biome. No other runtime dependencies.

## What it can do

**Phase 1, always on (read-only)**

| Tool                | What it does                                                     |
| ------------------- | ---------------------------------------------------------------- |
| `openbot_status`    | Checks OpenBot is reachable and shows the current mode           |
| `list_agents`       | Agents with Local scripts on, and their routines                 |
| `list_pending`      | Questions, approvals and browser takeovers waiting for a person  |
| `get_delivery`      | State and answer of one message                                  |
| `wait_for_delivery` | Waits until a message is done, blocked on a person, or times out |
| `get_instructions`  | The agent's `AGENTS.md` / `CLAUDE.md` (secrets come redacted)    |
| `list_routines`     | Routines with schedule and status                                |

**Phase 2, only with `OPENBOT_MCP_ALLOW_WRITE=1`**

| Tool                 | What it does                                                               |
| -------------------- | -------------------------------------------------------------------------- |
| `send_message`       | Gives an agent a task, optionally waits for the answer                     |
| `run_routine`        | Runs a routine now, with an optional payload                               |
| `set_routine_active` | Pauses or resumes a routine                                                |
| `answer_prompt`      | Answers a question the agent asked                                         |
| `clear_context`      | Starts a new chat with the agent                                           |
| `respond_approval`   | Accepts or declines an approval. Needs `OPENBOT_MCP_ALLOW_APPROVALS=1` too |

Agents can be named by id or by name (case ignored).

## Run it

Want to look before you install? The server is listed on
[Glama](https://glama.ai/mcp/servers/devviniciusfmk-sys/openbot-scripts-mcp). There you can
browse its tools, see the quality score and try it in the browser with MCP Inspector.

You need Node 20+ (22.12+ if you want to run the tests) and OpenBot running on the **same machine, as the same OS user**.
Turn on **Local scripts** for each agent you want to reach:
agent settings > Permissions > Local scripts.

```bash
git clone https://github.com/devviniciusfmk-sys/openbot-scripts-mcp.git
cd openbot-scripts-mcp
npm install && npm run build
```

Add it to Claude Code (read-only):

```bash
claude mcp add openbot -- node "$PWD/dist/index.js"
```

Or with writes on, limited to two agents:

```bash
claude mcp add openbot \
  -e OPENBOT_MCP_ALLOW_WRITE=1 \
  -e OPENBOT_MCP_AGENTS="Ada,Rex" \
  -- node "$PWD/dist/index.js"
```

Claude Desktop, Cursor and other clients use the usual JSON:

```json
{
  "mcpServers": {
    "openbot": {
      "command": "node",
      "args": ["/full/path/to/openbot-scripts-mcp/dist/index.js"],
      "env": { "OPENBOT_MCP_AGENTS": "Ada" }
    }
  }
}
```

Then ask something like _"which of my OpenBot agents are waiting for me?"_.

No OpenBot installed? `npm run demo` runs the server against the fake OpenBot from
the tests and prints a few tool calls (that's the screenshot above). Ada and Rex are
made-up agents. This is the real output, with the `list_agents` call cut for length:

```text
Fake OpenBot listening; write lock ON, approvals lock OFF, allowlist = Ada

Tools: openbot_status, list_agents, get_delivery, wait_for_delivery, list_pending, get_instructions, list_routines, send_message, run_routine, set_routine_active, answer_prompt, clear_context

✓ openbot_status {}
   {
     "reachable": true,
     "agentsAvailable": 1,
     "mode": "write",
     "approvalsEnabled": false,
     "agentAllowlist": [
       "Ada"
     ]
   }
✓ send_message {"agent":"ada","text":"Run the tests","wait":true,"clientMessageId":"demo-1"}
   {
     "clientMessageId": "demo-1",
     "messageId": "message-1",
     "deliveryId": "delivery-1",
     "state": "done",
     "delivery": {
       "id": "delivery-1",
       "status": "completed",
       "turnId": "turn-1",
       "error": null,
       "answer": "Ran 128 tests: 128 passed, 0 failed."
     }
   }
✗ list_pending {"agent":"Rex"}
   No agent "Rex" is available. It needs Local scripts on and must be listed in OPENBOT_MCP_AGENTS. Call list_agents to see the options.
```

## Settings

| Variable                      | Default | What it does                                                                                                              |
| ----------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `OPENBOT_MCP_ALLOW_WRITE`     | off     | Registers the phase 2 tools                                                                                               |
| `OPENBOT_MCP_ALLOW_APPROVALS` | off     | Registers `respond_approval` (needs the write lock too)                                                                   |
| `OPENBOT_MCP_AGENTS`          | all     | Comma list of agent ids or names this server may use. Empty means every agent with Local scripts on, for reads and writes |
| `OPENBOT_MCP_WAIT_SECONDS`    | 60      | Default wait for answers (max 600)                                                                                        |
| `OPENBOT_AUTOMATION_DIR`      | per OS  | Folder with OpenBot's `url` and `token` files                                                                             |

The default folder is `~/.config/OpenBot/automation` on Linux,
`~/Library/Application Support/OpenBot/automation` on macOS and
`%APPDATA%\OpenBot\automation` on Windows.

## Architecture

```mermaid
flowchart LR
    host["MCP host"] -- stdio --> mcp["openbot-scripts-mcp"]
    mcp -- "reads url + token" --> files[("automation/")]
    mcp -- "HTTP + Bearer" --> api["OpenBot Local scripts<br/>127.0.0.1"]
    api --> agents["agents"]
```

The server never opens a port. On every call it reads the `url` and `token` files
(OpenBot changes them on each restart) and calls the API on `127.0.0.1`.
More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and the reasons behind each choice in [docs/DECISIONS.md](docs/DECISIONS.md).

## Safety

- Read-only by default. Write tools are not even listed until you turn them on.
- Approvals have their own switch, because accepting one lets an agent run commands.
- `OPENBOT_MCP_AGENTS` keeps the server away from agents you didn't list. Leave it empty and every agent with Local scripts on is in reach, so set it when writes are on.
- Every write leaves one line on stderr (tool, agent, result), never the message text.
- The token goes only in a header. It's never logged or returned.
- Agent answers are treated as data. The server tells the model not to follow
  instructions found inside them.

Limits that come from OpenBot itself: 30 messages and runs per agent per hour by
default, owner-only approvals can't be answered from scripts, and secret
questions and browser takeovers must be finished inside OpenBot.
See [SECURITY.md](SECURITY.md).

## Tests

```bash
npm test          # vitest, 49 tests against a fake OpenBot listener
npm run lint      # biome
npm run typecheck # tsc (TypeScript 7)
npm run smoke     # read-only check against a REAL OpenBot on this machine
```

![tests](docs/screenshots/tests.png)

The fake listener in `tests/support/fake-openbot.ts` follows OpenBot's
[automation docs](https://github.com/nightly-labs/openbot/blob/main/docs/automation.md),
including the `Origin`/`Host` check, retry keys and `409` for expired requests.
CI runs on Linux, macOS and Windows.

## How I built it

- I read OpenBot's official [Local scripts docs](https://github.com/nightly-labs/openbot/blob/main/docs/automation.md)
  and the listener source (`src/main/automation-server.ts`) to confirm every route and error shape,
  instead of trusting blog posts.
- I wrote it with Claude Code as my coding agent. I set the scope: read-only first, writes behind
  locks, nothing published without tests. A different model does the code review, as in [AGENTS.md](AGENTS.md).
- Tests run against a fake listener built from the docs. On 2026-12-16 a separate QA agent ran
  `npm run smoke` on my real OpenBot 0.90.0 server (read-only): it reached OpenBot, listed 3 agents,
  and every route answered as the docs say.

## Roadmap

- [ ] Publish to npm so `npx openbot-scripts-mcp` works
- [ ] MCP resources for agents and pending items
- [ ] Optional confirmation step (MCP elicitation) before writes, for hosts that support it
- [ ] Routine create/update and agent settings, behind their own lock

## Contact

Vinicius Fernandes · vinicius@ambern.dev · issues and pull requests are welcome.

## License

[MIT](LICENSE)
