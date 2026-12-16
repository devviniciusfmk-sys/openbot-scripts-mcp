// Shapes from OpenBot's docs/automation.md (Local scripts API, OpenBot 0.89+).
// Only the fields this server reads are typed; the rest passes through as-is.

export interface RoutineSummary {
  id: string;
  name: string;
  active: boolean;
}

export interface AgentSummary {
  id: string;
  name: string;
  routines: RoutineSummary[];
}

export type DeliveryStatus =
  | "queued"
  | "starting"
  | "running"
  | "completed"
  | "failed"
  | "interrupted"
  | "cancelled";

export const FINAL_STATUSES: ReadonlySet<DeliveryStatus> = new Set([
  "completed",
  "failed",
  "interrupted",
  "cancelled",
]);

export interface Delivery {
  id: string;
  status: DeliveryStatus;
  turnId: string | null;
  error: string | null;
  answer: string | null;
}

export interface MessageReceipt {
  messageId: string;
  deliveries: { id: string; recipientAgentId: string; status: string; position: number | null }[];
}

export interface RunReceipt {
  runId: string;
  deliveryId: string | null;
}

export interface PromptQuestion {
  id: string;
  header?: string;
  question: string;
  options: { label: string; description?: string }[] | null;
}

export interface PendingPrompt {
  requestId: string;
  requiresOpenBot: boolean;
  questions: PromptQuestion[];
}

export interface PendingApproval {
  requestId: string;
  kind: string;
  command?: string | null;
  cwd?: string | null;
  reason?: string | null;
  grantRoot?: string | null;
  [key: string]: unknown;
}

export interface Pending {
  prompts: PendingPrompt[];
  approvals: PendingApproval[];
  browserTakeovers: { requestId: string; requiresOpenBot: true }[];
}

export interface Instructions {
  fileName: string;
  exists: boolean;
  text: string;
}

export interface Routine {
  id: string;
  name: string;
  instruction: string;
  active: boolean;
  timezone?: string;
  [key: string]: unknown;
}
