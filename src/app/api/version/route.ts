import { APP_VERSION } from "@/lib/changelog";

export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { version: APP_VERSION, buildId: process.env.NEXT_PUBLIC_BUILD_ID ?? "dev" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
