import { createHmac, timingSafeEqual } from "node:crypto";
import { isBillingCycle, type BillingCycle } from "@/lib/plans/plans";

export interface CulqiEvent {
  id: string;
  event: string;
  status: string;
  userId: string | null;
  plan: "student" | "pro" | null;
  cycle: BillingCycle;
  payload: unknown;
}

function safeHexEqual(left: string, right: string): boolean {
  const hex = /^[0-9a-f]+$/i;
  if (!hex.test(left) || !hex.test(right) || left.length % 2 || right.length % 2) return false;
  const leftBytes = Buffer.from(left, "hex");
  const rightBytes = Buffer.from(right, "hex");
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

/** Verifies the HMAC-SHA256 Culqi webhook signature against the raw request body. */
export function verifyCulqiSignature(
  signature: string,
  secret: string,
  rawPayload: string,
): boolean {
  const digest = createHmac("sha256", secret).update(rawPayload).digest("hex");
  return safeHexEqual(digest, signature.trim());
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
}

/** Extracts the idempotency id and billing metadata from a Culqi event payload. */
export function parseCulqiEvent(payload: unknown): CulqiEvent {
  const root = asRecord(payload);
  const data = asRecord(root.data);
  const metadata = asRecord(data.metadata);
  const planValue = metadata.plan;
  const plan = planValue === "student" || planValue === "pro" ? planValue : null;
  const cycle =
    typeof metadata.cycle === "string" && isBillingCycle(metadata.cycle)
      ? metadata.cycle
      : "monthly";

  return {
    id: typeof root.id === "string" ? root.id : "",
    event: typeof root.event === "string" ? root.event : "",
    status: typeof data.status === "string" ? data.status : "",
    userId: typeof metadata.user_id === "string" ? metadata.user_id : null,
    plan,
    cycle,
    payload,
  };
}
