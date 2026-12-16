import type { OpenBotClient } from "./openbot-client.js";
import { type Delivery, FINAL_STATUSES, type Pending } from "./types.js";

export type WaitOutcome =
  | { state: "done"; delivery: Delivery }
  | { state: "needs_person"; delivery: Delivery; pending: Pending }
  | { state: "timeout"; delivery: Delivery };

export interface WaitOptions {
  timeoutMs: number;
  /** Injected in tests so they don't sleep for real. */
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function hasPending(pending: Pending): boolean {
  return (
    pending.prompts.length > 0 ||
    pending.approvals.length > 0 ||
    pending.browserTakeovers.length > 0
  );
}

/**
 * Polls a delivery until it ends, the agent stops to ask a person something,
 * or the timeout passes. The timeout only stops the wait; the agent keeps working.
 * Delivery and pending reads don't count toward OpenBot's hourly limit.
 */
export async function waitForDelivery(
  client: OpenBotClient,
  agentId: string,
  deliveryId: string,
  options: WaitOptions,
): Promise<WaitOutcome> {
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const deadline = now() + options.timeoutMs;
  let interval = 1_000;

  for (;;) {
    const delivery = await client.getDelivery(agentId, deliveryId);
    if (FINAL_STATUSES.has(delivery.status)) return { state: "done", delivery };

    if (delivery.status === "running") {
      const pending = await client.getPending(agentId);
      if (hasPending(pending)) return { state: "needs_person", delivery, pending };
    }

    if (now() >= deadline) return { state: "timeout", delivery };
    await sleep(Math.min(interval, Math.max(0, deadline - now())));
    interval = Math.min(interval * 1.5, 5_000);
  }
}
