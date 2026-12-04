import { providerKey } from "@/lib/ai/provider";

type AudioUpload = { size: number; type: string };
type UploadError = { status: number; code: string; error: string };

export const MAX_AUDIO_UPLOAD_BYTES = 4 * 1024 * 1024;
export const AUDIO_TOO_LARGE: UploadError = {
  status: 413,
  code: "AUDIO_TOO_LARGE",
  error: "El audio supera los 4 MB.",
};

export function validateAudioUpload(file: null): UploadError;
export function validateAudioUpload(file: AudioUpload | null): UploadError | null;
export function validateAudioUpload(file: AudioUpload | null): UploadError | null {
  if (!file?.size) {
    return { status: 400, code: "EMPTY_AUDIO", error: "Adjunta una grabación con audio." };
  }
  if (file.size > MAX_AUDIO_UPLOAD_BYTES) return AUDIO_TOO_LARGE;

  const type = file.type.split(";")[0].trim().toLowerCase();
  if (!type.startsWith("audio/") && type !== "video/webm" && type !== "video/mp4") {
    return { status: 415, code: "UNSUPPORTED_AUDIO", error: "El formato del audio no es válido." };
  }
  return null;
}

export function selectTranscriptionProvider(
  env: Record<string, string | undefined> = process.env,
): "openai" | "google" | null {
  if (providerKey("openai", env)) return "openai";
  if (providerKey("google", env)) return "google";
  return null;
}
