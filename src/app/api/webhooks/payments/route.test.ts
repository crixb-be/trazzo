import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchPayment,
  paymentLedgerId,
  verifyMercadoPagoSignature,
} from "@/lib/payments/mercadopago";
import { verifyCulqiSignature } from "@/lib/payments/culqi";
import { POST } from "./route";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/payments/mercadopago", async (load) => ({
  ...(await load<typeof import("@/lib/payments/mercadopago")>()),
  fetchPayment: vi.fn(),
  verifyMercadoPagoSignature: vi.fn(),
}));
vi.mock("@/lib/payments/culqi", async (load) => ({
  ...(await load<typeof import("@/lib/payments/culqi")>()),
  verifyCulqiSignature: vi.fn(),
}));

const userId = "10000000-0000-4000-a000-000000000001";
const payload = { data: { id: "123" } };
const approvedPayment = {
  id: payload.data.id,
  status: "approved",
  external_reference: userId + ":student:annual",
};

function mercadoPagoWebhook() {
  return POST(
    new Request("https://example.test/api/webhooks/payments?provider=mercadopago", {
      method: "POST",
      headers: { "x-signature": "signature", "x-request-id": "request-id" },
      body: JSON.stringify(payload),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("MP_ACCESS_TOKEN", "test-token");
  vi.stubEnv("MP_WEBHOOK_SECRET", "test-secret");
  vi.stubEnv("CULQI_WEBHOOK_SECRET", "test-culqi-secret");
  vi.mocked(verifyMercadoPagoSignature).mockReturnValue(true);
  vi.mocked(verifyCulqiSignature).mockReturnValue(true);
  vi.mocked(fetchPayment).mockResolvedValue(approvedPayment);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("payment webhook", () => {
  it("passes the verified Mercado Pago payment to a single ledger call", async () => {
    rpc.mockResolvedValue({ data: "applied", error: null });

    const response = await mercadoPagoWebhook();

    expect(verifyMercadoPagoSignature).toHaveBeenCalledWith(
      "signature",
      "test-secret",
      payload.data.id,
      "request-id",
    );
    expect(fetchPayment).toHaveBeenCalledWith(payload.data.id, "test-token");
    expect(rpc).toHaveBeenCalledExactlyOnceWith("apply_payment_event", {
      p_ledger_id: paymentLedgerId(payload.data.id, "approved"),
      p_provider: "mercadopago",
      p_payload: payload,
      p_user_id: userId,
      p_plan: "student",
      p_cycle: "annual",
      p_approved: true,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, outcome: "applied" });
  });

  it("records a pending payment with a separate ledger ID", async () => {
    vi.mocked(fetchPayment).mockResolvedValue({ ...approvedPayment, status: "pending" });
    rpc.mockResolvedValue({ data: "ignored", error: null });

    const response = await mercadoPagoWebhook();

    expect(rpc).toHaveBeenCalledExactlyOnceWith(
      "apply_payment_event",
      expect.objectContaining({
        p_ledger_id: paymentLedgerId(payload.data.id, "pending"),
        p_approved: false,
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, outcome: "ignored" });
  });

  it("passes the verified Culqi charge to the same ledger", async () => {
    const charge = {
      id: "evt_1",
      event: "charge.creation.succeeded",
      data: { status: "succeeded", metadata: { user_id: userId, plan: "pro" } },
    };
    const body = JSON.stringify(charge);
    rpc.mockResolvedValue({ data: "applied", error: null });

    const response = await POST(
      new Request("https://example.test/api/webhooks/payments?provider=culqi", {
        method: "POST",
        headers: { "x-culqi-signature": "signature" },
        body,
      }),
    );

    expect(verifyCulqiSignature).toHaveBeenCalledWith("signature", "test-culqi-secret", body);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("apply_payment_event", {
      p_ledger_id: paymentLedgerId(charge.id, "succeeded"),
      p_provider: "culqi",
      p_payload: charge,
      p_user_id: userId,
      p_plan: "pro",
      p_cycle: "monthly",
      p_approved: true,
    });
    expect(response.status).toBe(200);
  });

  it("acknowledges duplicates as idempotent", async () => {
    rpc.mockResolvedValue({ data: "duplicate", error: null });

    const response = await mercadoPagoWebhook();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ received: true, idempotent: true });
  });

  it.each(["pending_eligibility", "no_profile"])(
    "acknowledges and warns for %s",
    async (outcome) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      rpc.mockResolvedValue({ data: outcome, error: null });

      const response = await mercadoPagoWebhook();

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ received: true, outcome });
      expect(warn).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ outcome }));
    },
  );

  it("returns 500 so the provider can retry a failed ledger call", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValue({ data: null, error: { message: "RPC failed" } });

    const response = await mercadoPagoWebhook();

    expect(response.status).toBe(500);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid signature before fetching or recording payment", async () => {
    vi.mocked(verifyMercadoPagoSignature).mockReturnValue(false);

    expect((await mercadoPagoWebhook()).status).toBe(401);
    expect(fetchPayment).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });
});
