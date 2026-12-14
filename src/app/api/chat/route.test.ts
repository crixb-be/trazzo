import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { streamClaudeAnswer } from "@/lib/ai/anthropic";
import { selectProvider } from "@/lib/ai/provider";
import { quotaKey } from "@/lib/ai/rate-limit";
import { usageDay } from "@/lib/plans/plans";
import { retrieve } from "@/lib/rag/retrieve";
import { createAdminClient } from "@/lib/supabase/admin";
import { POST } from "./route";

const { from, getUser, rpc } = vi.hoisted(() => ({
  from: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ from, rpc })) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({ auth: { getUser }, from }) }));
vi.mock("@/lib/rag/retrieve", () => ({ retrieve: vi.fn() }));
vi.mock("@/lib/ai/provider", () => ({ selectProvider: vi.fn() }));
vi.mock("@/lib/ai/anthropic", () => ({ streamClaudeAnswer: vi.fn() }));

const readUsage = vi.fn();
const eq = vi.fn();
const select = vi.fn();
const now = new Date("2026-12-14T03:00:00Z");
const query = "¿Cuál es el ancho mínimo de una puerta?";
const user = { id: "chat-user", email: "user@example.test" };

function chatRequest(previewFree = false) {
  return new Request("https://example.test/api/chat", {
    method: "POST",
    body: JSON.stringify({ messages: [{ role: "user", content: query }], previewFree }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.stubEnv("AI_DAILY_LIMIT_FREE", "5");
  vi.stubEnv("AI_DAILY_LIMIT_PRO", "40");
  vi.stubEnv("TRAZZO_OWNER_EMAILS", "");
  vi.stubEnv("NEXT_PUBLIC_TRAZZO_OWNER_EMAILS", "");
  vi.stubEnv("VERCEL", undefined);
  vi.mocked(selectProvider).mockReturnValue("anthropic");
  getUser.mockResolvedValue({ data: { user: null } });
  rpc.mockReset().mockResolvedValue({ data: 0, error: null });
  from.mockReturnValue({ select });
  select.mockReturnValue({ eq });
  eq.mockReturnValue({ eq, single: readUsage, maybeSingle: readUsage });
  readUsage.mockResolvedValue({ data: null, error: null });
  vi.mocked(retrieve).mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("chat quotas", () => {
  it("blocks an exhausted anonymous daily quota before retrieval", async () => {
    const request = chatRequest();
    readUsage.mockResolvedValue({ data: { count: 5 }, error: null });

    const response = await POST(request);

    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ code: "DAILY_QUOTA_EXCEEDED" });
    expect(from).toHaveBeenCalledExactlyOnceWith("ai_anonymous_usage");
    expect(eq.mock.calls).toEqual([
      ["key", quotaKey(request).slice(3)],
      ["day", "2026-12-13"],
    ]);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(retrieve).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "checks an exhausted account in free preview (admin: %s)",
    async (admin) => {
      if (!admin) vi.mocked(createAdminClient).mockReturnValueOnce(null);
      getUser.mockResolvedValue({ data: { user } });
      readUsage.mockResolvedValue({
        data: { plan: "pro", ai_queries_used: 5, ai_queries_day: usageDay(now) },
        error: null,
      });

      const response = await POST(chatRequest(true));

      expect(response.status).toBe(429);
      expect(from).toHaveBeenCalledExactlyOnceWith("profiles");
      expect(eq).toHaveBeenCalledExactlyOnceWith("id", user.id);
      expect(retrieve).not.toHaveBeenCalled();
    },
  );

  it("lets an owner use the pro limit", async () => {
    vi.stubEnv("TRAZZO_OWNER_EMAILS", user.email);
    getUser.mockResolvedValue({ data: { user } });
    readUsage.mockResolvedValue({
      data: { plan: "free", ai_queries_used: 5, ai_queries_day: usageDay(now) },
      error: null,
    });

    const response = await POST(chatRequest());

    expect(retrieve).toHaveBeenCalledExactlyOnceWith(query, "synthesis");
    expect(response.status).toBe(200);
    await response.text();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(streamClaudeAnswer).not.toHaveBeenCalled();
  });

  it("blocks the minute limit before reading daily usage or retrieving", async () => {
    const request = chatRequest();
    rpc.mockResolvedValue({ data: 27, error: null });

    const response = await POST(request);

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("27");
    expect(await response.json()).toMatchObject({ code: "RATE_LIMIT_EXCEEDED" });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("consume_ai_limit", {
      p_key: quotaKey(request),
      p_bucket: "chat",
      p_window: "minute",
      p_limit: 6,
    });
    expect(from).not.toHaveBeenCalled();
    expect(retrieve).not.toHaveBeenCalled();
  });

  it.each(["minute", "daily read"] as const)("returns 503 on a failed %s check", async (check) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = { data: null, error: { message: "Quota check failed" } };
    (check === "minute" ? rpc : readUsage).mockResolvedValue(result);

    const response = await POST(chatRequest());

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "No se pudo verificar tu cupo de IA. Inténtalo en un momento.",
    });
    expect(retrieve).not.toHaveBeenCalled();
  });

  it("peeks before retrieval and reserves daily quota before generating an answer", async () => {
    const request = chatRequest();
    vi.mocked(retrieve).mockResolvedValue([
      {
        slug: "ancho-de-puertas",
        normCode: "A.010",
        article: "Cap. VI",
        text: "Medidas de puertas según ambiente.",
        citation: "[A.010 Cap. VI]",
      },
    ]);
    rpc.mockResolvedValueOnce({ data: 0, error: null });
    rpc.mockResolvedValueOnce({ data: true, error: null });
    vi.mocked(streamClaudeAnswer).mockImplementation(async (_system, _turns, write) => {
      write("Respuesta de prueba");
      return { stopReason: "end_turn" };
    });

    const response = await POST(request);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Respuesta de prueba");
    expect(rpc).toHaveBeenNthCalledWith(2, "consume_anonymous_ai_query", {
      p_key: quotaKey(request).slice(3),
      p_limit: 5,
    });
    const [retrievalOrder] = vi.mocked(retrieve).mock.invocationCallOrder;
    const [, reservationOrder] = rpc.mock.invocationCallOrder;
    expect(readUsage.mock.invocationCallOrder[0]).toBeLessThan(retrievalOrder);
    expect(retrievalOrder).toBeLessThan(reservationOrder);
    expect(reservationOrder).toBeLessThan(
      vi.mocked(streamClaudeAnswer).mock.invocationCallOrder[0],
    );
  });
});
