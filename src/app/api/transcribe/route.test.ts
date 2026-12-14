import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { experimental_transcribe } from "ai";
import { createAdminClient } from "@/lib/supabase/admin";
import { POST } from "./route";

const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn(() => ({ rpc })) }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "transcribe-user" } } }) },
  }),
}));
vi.mock("@ai-sdk/openai", () => ({
  createOpenAI: () => ({ transcription: () => ({}) }),
}));
vi.mock("ai", () => ({ experimental_transcribe: vi.fn(), generateText: vi.fn() }));

const minuteParams = {
  p_key: "user:transcribe-user",
  p_bucket: "transcribe",
  p_window: "minute",
  p_limit: 6,
};

const dayParams = { ...minuteParams, p_window: "day", p_limit: 60 };

function transcribe() {
  const body = new FormData();
  body.set("audio", new File(["test audio"], "recording.webm", { type: "audio/webm" }));
  return POST(new Request("https://example.test/api/transcribe", { method: "POST", body }));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  rpc.mockReset().mockResolvedValue({ data: 0, error: null });
  vi.mocked(experimental_transcribe).mockResolvedValue({
    text: " Audio transcrito ",
  } as Awaited<ReturnType<typeof experimental_transcribe>>);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("transcription quotas", () => {
  it("checks minute and daily limits before transcribing", async () => {
    const response = await transcribe();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ text: "Audio transcrito" });
    expect(rpc.mock.calls).toEqual([
      ["consume_ai_limit", minuteParams],
      ["consume_ai_limit", dayParams],
    ]);
  });

  it.each([
    { first: 24, second: 0, code: "RATE_LIMIT_EXCEEDED", retry: "24" },
    { first: 0, second: 3600, code: "DAILY_QUOTA_EXCEEDED", retry: "3600" },
  ])("blocks transcription with $code", async ({ first, second, code, retry }) => {
    rpc.mockResolvedValueOnce({ data: first, error: null });
    if (!first) rpc.mockResolvedValueOnce({ data: second, error: null });

    const response = await transcribe();

    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe(retry);
    expect(await response.json()).toMatchObject({ code });
    expect(rpc).toHaveBeenCalledTimes(first ? 1 : 2);
    expect(experimental_transcribe).not.toHaveBeenCalled();
  });

  it("returns 503 when the daily limit RPC fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    rpc.mockResolvedValueOnce({ data: 0, error: null });
    rpc.mockResolvedValueOnce({ data: null, error: { message: "RPC failed" } });

    const response = await transcribe();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "No se pudo verificar tu cupo de IA. Inténtalo en un momento.",
    });
    expect(experimental_transcribe).not.toHaveBeenCalled();
  });

  it("enforces both in-memory limits when the admin client is unavailable", async () => {
    const admin = vi.mocked(createAdminClient);
    const originalCreateAdminClient = admin.getMockImplementation()!;
    admin.mockReturnValue(null);
    vi.useFakeTimers({ toFake: ["Date"] });
    const start = Date.parse("2026-12-14T14:00:00Z");

    try {
      for (let minute = 0; minute < 10; minute++) {
        vi.setSystemTime(start + minute * 60_000);
        for (let request = 0; request < 6; request++) {
          expect((await transcribe()).status).toBe(200);
        }
        const burstBlocked = await transcribe();
        expect(burstBlocked.status).toBe(429);
        expect(await burstBlocked.json()).toMatchObject({ code: "RATE_LIMIT_EXCEEDED" });
      }

      vi.setSystemTime(start + 10 * 60_000);
      const dayBlocked = await transcribe();
      expect(dayBlocked.status).toBe(429);
      expect(await dayBlocked.json()).toMatchObject({ code: "DAILY_QUOTA_EXCEEDED" });
      expect(experimental_transcribe).toHaveBeenCalledTimes(60);
      expect(rpc).not.toHaveBeenCalled();
    } finally {
      admin.mockImplementation(originalCreateAdminClient);
    }
  });
});
