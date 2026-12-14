import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const supabase = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  return { from: vi.fn(() => ({ select })), select, eq, maybeSingle };
});

const userId = "10000000-0000-4000-a000-000000000001";
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: supabase.from,
    auth: { getUser: async () => ({ data: { user: { id: userId } } }) },
  }),
}));

const fetchPreference = vi.fn<typeof fetch>();
const initPoint = "https://example.test/checkout";

function checkout(plan: "student" | "pro") {
  return POST(
    new Request("https://example.test/api/payments/checkout", {
      method: "POST",
      body: JSON.stringify({ plan }),
    }),
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("MP_ACCESS_TOKEN", "test-token");
  vi.stubEnv("MP_WEBHOOK_SECRET", "test-secret");
  vi.stubGlobal("fetch", fetchPreference);
  fetchPreference.mockImplementation(async () => Response.json({ init_point: initPoint }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("payment checkout", () => {
  it.each([{ student_verified: false }, null])(
    "rejects a student with profile %j",
    async (data) => {
      supabase.maybeSingle.mockResolvedValue({ data, error: null });

      const response = await checkout("student");

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: "Verifica tu condición de estudiante antes de pagar el plan Estudiante.",
        code: "student_not_verified",
      });
      expect(supabase.from).toHaveBeenCalledWith("profiles");
      expect(supabase.select).toHaveBeenCalledWith("student_verified");
      expect(supabase.eq).toHaveBeenCalledWith("id", userId);
      expect(fetchPreference).not.toHaveBeenCalled();
    },
  );

  it("returns a generic error when reading eligibility fails", async () => {
    supabase.maybeSingle.mockResolvedValue({ data: null, error: { message: "Database error" } });

    const response = await checkout("student");

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "No se pudo iniciar el checkout." });
    expect(fetchPreference).not.toHaveBeenCalled();
  });

  it.each(["student", "pro"] as const)("creates a preference for %s", async (plan) => {
    supabase.maybeSingle.mockResolvedValue({ data: { student_verified: true }, error: null });

    const response = await checkout(plan);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ init_point: initPoint });
    expect(supabase.from).toHaveBeenCalledTimes(plan === "student" ? 1 : 0);
    expect(fetchPreference).toHaveBeenCalledExactlyOnceWith(
      "https://api.mercadopago.com/checkout/preferences",
      expect.objectContaining({
        method: "POST",
        body: expect.stringContaining(userId + ":" + plan + ":monthly"),
      }),
    );
  });
});
