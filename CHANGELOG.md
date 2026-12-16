# Changelog

## 0.2.0 - 2026-12-16

- Write tools behind `OPENBOT_MCP_ALLOW_WRITE=1`: `send_message` (with optional wait),
  `run_routine`, `set_routine_active`, `answer_prompt`, `clear_context`.
- `respond_approval` behind a second lock, `OPENBOT_MCP_ALLOW_APPROVALS=1`.
- Audit line on stderr for every write, without message text or payloads.

## 0.1.0 - 2026-12-16

- Read-only tools: `openbot_status`, `list_agents`, `get_delivery`, `wait_for_delivery`,
  `list_pending`, `get_instructions`, `list_routines`.
- Agent allowlist with `OPENBOT_MCP_AGENTS`.
- `npm run demo` (fake OpenBot) and `npm run smoke` (real OpenBot, read-only).
