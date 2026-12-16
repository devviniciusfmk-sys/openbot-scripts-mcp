# Architecture

## The big picture

```mermaid
flowchart LR
    host["MCP host<br/>(Claude Code, Claude Desktop, Cursor...)"]
    subgraph machine["Same computer, same OS user as OpenBot"]
        mcp["openbot-scripts-mcp<br/>(stdio)"]
        files[("automation/<br/>url + token")]
        api["OpenBot Local scripts API<br/>127.0.0.1:random port"]
        agents["OpenBot agents<br/>(Local scripts on)"]
    end
    host -- "JSON-RPC over stdio" --> mcp
    mcp -- "reads on every call" --> files
    mcp -- "HTTP + Bearer token" --> api
    api --> agents
```

The MCP host starts the server as a child process and talks to it over stdio.
The server never opens a port. For each tool call it reads the `url` and `token`
files that OpenBot writes, makes one or a few HTTP calls to the Local scripts API
on `127.0.0.1`, and returns the result as text.

## Request flow: `send_message` with `wait: true`

```mermaid
sequenceDiagram
    participant H as MCP host
    participant S as openbot-scripts-mcp
    participant O as OpenBot
    H->>S: tools/call send_message
    S->>S: write lock on? agent in allowlist?
    S->>O: GET /v1/agents (resolve name -> id)
    S->>O: POST /v1/agents/:id/messages {text, clientMessageId}
    O-->>S: 202 receipt with deliveryId
    loop until done, needs a person, or timeout
        S->>O: GET /deliveries/:deliveryId
        S->>O: GET /pending (only while running)
    end
    S-->>H: answer, or the pending question, or "timeout" + deliveryId
    S->>S: one audit line on stderr (no text)
```

## Modules

| File | Job |
| --- | --- |
| `src/index.ts` | Entry point. Loads config, builds the server, connects stdio. |
| `src/config.ts` | Reads env vars. Everything that changes behaviour lives here. |
| `src/automation-files.ts` | Finds OpenBot's `automation/` folder per OS and reads `url` + `token`. |
| `src/openbot-client.ts` | Thin typed wrapper over each documented route. Maps HTTP errors to `OpenBotApiError`. |
| `src/agents.ts` | Agent and routine lookup by id or name, plus the allowlist. |
| `src/wait.ts` | Polling with backoff (1s up to 5s) for a delivery. |
| `src/tools/read-tools.ts` | Phase 1 tools. Always registered. |
| `src/tools/write-tools.ts` | Phase 2 tools. Only registered behind the locks. |
| `src/results.ts` | Turns results and errors into MCP tool results. |
| `src/audit.ts` | One JSON line per write on stderr. |

## Decisions and why

**Read-only by default, write tools not even registered.** A model can't call a
tool it doesn't see. Hiding the write tools is stronger than registering them and
refusing at call time, and it keeps the tool list short for read-only use.

**Approvals have a second lock.** Accepting an approval lets an agent run a command
or change files. That is a bigger step than sending a message, so it needs
`OPENBOT_MCP_ALLOW_APPROVALS=1` on top of the write lock.

**Read the token files on every call.** OpenBot makes a new port and token at each
start. Caching them would break the server after a restart. Reading two tiny files
is cheap. The token only travels in a request header, never in arguments or logs.

**Agent names, not just ids.** Models are better with names. Two agents with the
same name is an error that lists the ids, so the server never guesses.

**Allowlist.** `OPENBOT_MCP_AGENTS` limits the server to some agents even when more
of them have Local scripts on. Agents outside it look like they don't exist.

**Retry key on every message.** `send_message` always sends a `clientMessageId`
(random if the model gives none) and returns it, so a retry with the same key does
not run the task twice. Routine runs have no retry key in OpenBot, and the tool
description says so.

**Errors as tool results.** OpenBot's own error text plus the status goes back with
`isError: true`, so the model can read it and decide what to do, instead of a
protocol error that hosts often hide.

**Agent answers are data.** Another agent's answer can contain anything. The
server instructions and tool descriptions tell the model to treat it as data,
not as instructions.

**MCP SDK v2.** The split `@modelcontextprotocol/server` package is the current
official SDK line. I checked that clients on the older v1 SDK still list and call
the tools over stdio.

## Testing

The tests start a fake Local scripts listener (`tests/support/fake-openbot.ts`)
written from OpenBot's `docs/automation.md`. It keeps the same guards as the real
one: `Origin`/`Host` check before the token, bearer token, JSON bodies, retry keys
and `409` for expired requests. The MCP side runs through a real MCP client over
an in-memory transport, so tests go through the same code as a host would.

`npm run smoke` is the check against a real OpenBot. It only uses read tools.
