# Security

This server can control OpenBot agents, so please report problems privately.
Open a [private security advisory](https://github.com/devviniciusfmk-sys/openbot-scripts-mcp/security/advisories/new)
instead of a public issue.

## What the server does to stay safe

- Read-only unless `OPENBOT_MCP_ALLOW_WRITE=1`. Approvals need `OPENBOT_MCP_ALLOW_APPROVALS=1` too.
- Talks only to `127.0.0.1`. It refuses a `url` file that points anywhere else.
- Sends the token only in the `Authorization` header. Never logs it or returns it.
- Logs writes to stderr without message text or payloads.
- Can't change agent permissions or turn Local scripts on. OpenBot doesn't allow that from scripts.

## What it can't protect you from

Any process running as the same OS user can read OpenBot's token file. That is how
Local scripts is designed. Turn Local scripts on only for agents you are fine with
local programs controlling, and keep this server read-only when you don't need more.
