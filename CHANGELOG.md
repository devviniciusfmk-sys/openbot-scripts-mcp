# Changelog

## 0.2.0 - 2026-12-16

First public version. It ships both phases.

**Phase 1, read-only (always on)**

- `openbot_status`, `list_agents`, `get_delivery`, `wait_for_delivery`, `list_pending`,
  `get_instructions`, `list_routines`.
- Agent allowlist with `OPENBOT_MCP_AGENTS`.
- `npm run demo` (fake OpenBot) and `npm run smoke` (real OpenBot, read-only).

**Phase 2, writes behind locks**

- `OPENBOT_MCP_ALLOW_WRITE=1`: `send_message` (with optional wait), `run_routine`,
  `set_routine_active`, `answer_prompt`, `clear_context`.
- `OPENBOT_MCP_ALLOW_APPROVALS=1` on top: `respond_approval`.
- Audit line on stderr for every write, without message text or payloads.
