import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { experimental_transcribe, generateText } from "ai";
import { GEMINI_MODEL, providerKey } from "@/lib/ai/provider";
import {
  AI_BURST_PER_MINUTE,
  aiQuotaUnavailable,
  checkAiLimit,
  createRateLimiter,
  quotaKey,
  TRANSCRIBE_DAILY_LIMIT,
} from "@/lib/ai/rate-limit";
import {
  AUDIO_TOO_LARGE,
  MAX_AUDIO_UPLOAD_BYTES,
  selectTranscriptionProvider,
  validateAudioUpload,
} from "@/lib/speech/transcribe-request";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rateLimiter = createRateLimiter();
const prompt =
  "Transcribe literalmente este audio en español (Perú). Devuelve solo el texto dictado, sin comillas ni comentarios. Si no hay voz, devuelve una cadena vacía.";

function uploadErrorResponse({
  status,
  ...body
}: NonNullable<ReturnType<typeof validateAudioUpload>>) {
  return Response.json(body, { status });
}

export async function POST(request: Request): Promise<Response> {
  // Leave room for multipart headers when rejecting an oversized request before parsing.
  if (Number(request.headers.get("content-length")) > MAX_AUDIO_UPLOAD_BYTES + 64 * 1024) {
    return uploadErrorResponse(AUDIO_TOO_LARGE);
  }
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("audio");
  } catch {
    return Response.json(
      { code: "INVALID_UPLOAD", error: "Envía el audio como un archivo adjunto." },
      { status: 400 },
    );
  }
  if (!(file instanceof File)) return uploadErrorResponse(validateAudioUpload(null));
  const validation = validateAudioUpload(file);
  if (validation) return uploadErrorResponse(validation);

  const provider = selectTranscriptionProvider();
  if (!provider) {
    return Response.json(
      {
        code: "TRANSCRIPTION_NOT_CONFIGURED",
        error: "La transcripción no está configurada en el servidor.",
      },
      { status: 503 },
    );
  }

  try {
    const supabase = await createClient();
    const user = supabase ? (await supabase.auth.getUser()).data.user : null;
    const key = quotaKey(request, user?.id);
    try {
      const admin = createAdminClient();
      const burstBlocked = await checkAiLimit(
        admin,
        { key, bucket: "transcribe", window: "minute", limit: AI_BURST_PER_MINUTE },
        rateLimiter,
      );
      if (burstBlocked) return burstBlocked;

      const dayBlocked = await checkAiLimit(
        admin,
        { key, bucket: "transcribe", window: "day", limit: TRANSCRIBE_DAILY_LIMIT },
        rateLimiter,
      );
      if (dayBlocked) return dayBlocked;
    } catch (error) {
      console.error("AI quota check failed in /api/transcribe", error);
      return aiQuotaUnavailable();
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const apiKey = providerKey(provider);
    const { text } =
      provider === "openai"
        ? await experimental_transcribe({
            model: createOpenAI({ apiKey }).transcription("gpt-4o-mini-transcribe"),
            audio: bytes,
            providerOptions: { openai: { language: "es" } },
            abortSignal: request.signal,
          })
        : await generateText({
            model: createGoogleGenerativeAI({ apiKey })(GEMINI_MODEL),
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: prompt },
                  { type: "file", data: bytes, mediaType: file.type || "audio/webm" },
                ],
              },
            ],
            abortSignal: request.signal,
          });
    return Response.json({ text: text.trim() });
  } catch (error) {
    // AI SDK 5 throws when the transcription provider returns an empty string.
    const name = error instanceof Error ? error.name : "unknown";
    if (name === "AI_NoTranscriptGeneratedError") return Response.json({ text: "" });
    console.error("Error en /api/transcribe", { provider, name });
    return Response.json(
      {
        code: "TRANSCRIPTION_FAILED",
        error: "No se pudo transcribir el audio. Inténtalo de nuevo.",
      },
      { status: 502 },
    );
  }
}
