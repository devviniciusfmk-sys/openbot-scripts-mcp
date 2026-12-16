# Decisions

Each entry: what I decided, why, and what it costs.

## D1. Read-only by default, write tools not even registered

- **Why:** a model can't call a tool it doesn't see. Hiding write tools is stronger than refusing at call time, and keeps the tool list short.
- **Cost:** to write, you restart the server with `OPENBOT_MCP_ALLOW_WRITE=1`.

## D2. Approvals have a second lock

- **Why:** accepting an approval lets an agent run a command or change files. That is a bigger step than sending a message.
- **Cost:** one more variable (`OPENBOT_MCP_ALLOW_APPROVALS=1`) to turn it on.

## D3. Read the token files on every call

- **Why:** OpenBot makes a new port and token at each start. Caching them breaks the server after a restart.
- **Cost:** two tiny file reads per call. The token only travels in a header.

## D4. Accept agent names, refuse to guess

- **Why:** models work better with names. Two agents with the same name is an error that lists the ids.
- **Cost:** one extra `GET /v1/agents` per call (this route has no rate limit).

## D5. Agent allowlist

- **Why:** `OPENBOT_MCP_AGENTS` keeps the server away from agents you didn't list, even if they have Local scripts on.
- **Cost:** agents outside the list look like they don't exist, which can confuse at first. The error message says why.

## D6. Retry key on every message

- **Why:** `send_message` always sends a `clientMessageId` (random if none) and returns it, so a retry with the same key doesn't run the task twice.
- **Cost:** none. Routine runs have no retry key in OpenBot; the tool description warns about it.

## D7. Errors as tool results

- **Why:** OpenBot's own error text and status go back with `isError: true`, so the model can read it and react. Hosts often hide protocol errors.
- **Cost:** callers must check `isError` instead of catching exceptions.

## D8. Agent answers are data

- **Why:** another agent's answer can contain anything, including text that looks like instructions.
- **Cost:** only wording in the server instructions and tool descriptions. It reduces the risk; it can't remove it.

## D9. MCP SDK v2 and TypeScript 7

- **Why:** `@modelcontextprotocol/server` (v2) is the current official SDK line. I checked that a client on the older v1 SDK still lists and calls the tools over stdio. TypeScript 7 is the new native compiler.
- **Cost:** newer packages, fewer examples online.

## D10. Test against a fake listener, smoke test against the real one

- **Why:** CI can't run OpenBot. The fake follows `docs/automation.md`, including the `Origin`/`Host` guard.
- **Cost:** the fake can drift from OpenBot. `npm run smoke` on a real install catches that.

## D11. Node 20 to run, Node 22.12+ to develop

- **Why:** the MCP SDK runs on Node 20, but Vitest 5 needs Node 22.12+. A separate CI job builds on 22 and starts the built server on Node 20 (`scripts/check-startup.mjs`).
- **Cost:** contributors need Node 22.12+ for tests.
