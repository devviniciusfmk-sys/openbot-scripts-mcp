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

| File                       | Job                                                                                   |
| -------------------------- | ------------------------------------------------------------------------------------- |
| `src/index.ts`             | Entry point. Loads config, builds the server, connects stdio.                         |
| `src/config.ts`            | Reads env vars. Everything that changes behaviour lives here.                         |
| `src/automation-files.ts`  | Finds OpenBot's `automation/` folder per OS and reads `url` + `token`.                |
| `src/openbot-client.ts`    | Thin typed wrapper over each documented route. Maps HTTP errors to `OpenBotApiError`. |
| `src/agents.ts`            | Agent and routine lookup by id or name, plus the allowlist.                           |
| `src/wait.ts`              | Polling with backoff (1s up to 5s) for a delivery.                                    |
| `src/tools/read-tools.ts`  | Phase 1 tools. Always registered.                                                     |
| `src/tools/write-tools.ts` | Phase 2 tools. Only registered behind the locks.                                      |
| `src/results.ts`           | Turns results and errors into MCP tool results.                                       |
| `src/audit.ts`             | One JSON line per write on stderr.                                                    |

## Decisions

The choices and their reasons are in [DECISIONS.md](DECISIONS.md).

## Testing

The tests start a fake Local scripts listener (`tests/support/fake-openbot.ts`)
written from OpenBot's `docs/automation.md`. It keeps the same guards as the real
one: `Origin`/`Host` check before the token, bearer token, JSON bodies, retry keys
and `409` for expired requests. The MCP side runs through a real MCP client over
an in-memory transport, so tests go through the same code as a host would.

`npm run smoke` is the check against a real OpenBot. It only uses read tools.
