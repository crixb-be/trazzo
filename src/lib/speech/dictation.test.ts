import { describe, expect, it } from "vitest";
import { appendTranscript, getSpeechRecognitionCtor } from "./dictation";
import { dictationErrorMessage, shouldFallBackToRecording } from "./dictation-errors";
import { canFallBackToRecording, chooseDictationStrategy } from "./strategy";
import { selectTranscriptionProvider, validateAudioUpload } from "./transcribe-request";

describe("dictado", () => {
  it("detecta ambas variantes de la API y tolera la ausencia de soporte", () => {
    class Standard {}
    class Prefixed {}
    expect(
      getSpeechRecognitionCtor({ SpeechRecognition: Standard, webkitSpeechRecognition: Prefixed }),
    ).toBe(Standard);
    expect(getSpeechRecognitionCtor({ webkitSpeechRecognition: Prefixed })).toBe(Prefixed);
    expect(getSpeechRecognitionCtor({})).toBeNull();
  });

  it("conserva el salto de línea y capitaliza el comienzo de una oración", () => {
    expect(appendTranscript("", "  ¿área libre? ")).toBe("¿Área libre?");
    expect(appendTranscript("Se verificó   ", " el nivel ")).toBe("Se verificó el nivel");
    expect(appendTranscript("Se verificó.  ", "falta revisar")).toBe("Se verificó. Falta revisar");
    expect(appendTranscript("Avance\n  ", "cimentación lista")).toBe("Avance\nCimentación lista");
    expect(appendTranscript("Texto  ", "  ")).toBe("Texto  ");
  });
});

describe("estrategia de dictado", () => {
  const caps = {
    hasSpeechRecognition: true,
    hasMediaRecorder: true,
    hasGetUserMedia: true,
    isNative: false,
    isSecureContext: true,
  };

  it("prioriza el reconocimiento en web y la grabación en Capacitor", () => {
    expect(chooseDictationStrategy(caps)).toBe("speech");
    expect(chooseDictationStrategy({ ...caps, isNative: true })).toBe("record");
    expect(chooseDictationStrategy({ ...caps, hasSpeechRecognition: false })).toBe("record");
    expect(chooseDictationStrategy({ ...caps, isNative: true, hasGetUserMedia: false })).toBe(
      "speech",
    );
  });

  it("requiere contexto seguro y las dos API de grabación", () => {
    expect(canFallBackToRecording(caps)).toBe(true);
    for (const flag of ["isSecureContext", "hasGetUserMedia", "hasMediaRecorder"] as const) {
      const unavailable = { ...caps, [flag]: false };
      expect(canFallBackToRecording(unavailable)).toBe(false);
      expect(chooseDictationStrategy({ ...unavailable, hasSpeechRecognition: false })).toBe(
        "unsupported",
      );
    }
    expect(chooseDictationStrategy({ ...caps, isSecureContext: false })).toBe("unsupported");
  });

  it.each(["network", "service-not-allowed", "language-not-supported"])(
    "permite grabar si el reconocimiento devuelve %s",
    (code) => expect(shouldFallBackToRecording(code)).toBe(true),
  );

  it("describe el error y mantiene silenciosas las cancelaciones", () => {
    expect(dictationErrorMessage("NotAllowedError")).toBe(dictationErrorMessage("not-allowed"));
    expect(dictationErrorMessage("SecurityError")).toMatch(/^Permiso de micrófono denegado/);
    expect(dictationErrorMessage("NotFoundError")).toBe(dictationErrorMessage("audio-capture"));
    expect(dictationErrorMessage("NotReadableError")).toMatch(/micrófono disponible/);
    expect(dictationErrorMessage("OverconstrainedError")).toMatch(/micrófono disponible/);
    expect(dictationErrorMessage("no-speech")).toBe(dictationErrorMessage("empty"));
    expect(dictationErrorMessage("network")).toBe(dictationErrorMessage("offline"));
    expect(dictationErrorMessage("unsupported")).toMatch(/no permite dictar/);
    expect(dictationErrorMessage("insecure")).toMatch(/HTTPS/);
    expect(dictationErrorMessage("transcription-not-configured")).toMatch(/configurada/);
    expect(dictationErrorMessage("transcription-failed")).toMatch(/No se pudo transcribir/);
    expect(dictationErrorMessage("rate-limited")).toMatch(/límite de dictados/);
    expect(dictationErrorMessage("too-long")).toMatch(/4 MB/);
    expect(dictationErrorMessage("aborted")).toBeNull();
    expect(dictationErrorMessage("AbortError")).toBeNull();
    expect(dictationErrorMessage("unknown")).toBe(dictationErrorMessage("transcription-failed"));
    expect(shouldFallBackToRecording("not-allowed")).toBe(false);
    expect(shouldFallBackToRecording("no-speech")).toBe(false);
    expect(shouldFallBackToRecording("aborted")).toBe(false);
  });
});

describe("solicitud de transcripción", () => {
  it.each([
    "audio/webm;codecs=opus",
    "audio/mp4",
    "video/webm",
    "video/mp4",
    "video/webm;codecs=opus",
  ])("acepta %s hasta 4 MB", (type) =>
    expect(validateAudioUpload({ size: 4 * 1024 * 1024, type })).toBeNull(),
  );

  it("rechaza cargas vacías, muy grandes o de tipos no admitidos", () => {
    expect(validateAudioUpload(null)?.status).toBe(400);
    expect(validateAudioUpload({ size: 0, type: "audio/webm" })?.status).toBe(400);
    expect(validateAudioUpload({ size: 4 * 1024 * 1024 + 1, type: "audio/webm" })?.status).toBe(
      413,
    );
    expect(validateAudioUpload({ size: 1, type: "image/png" })?.status).toBe(415);
    expect(validateAudioUpload({ size: 1, type: "" })?.status).toBe(415);
  });

  it("prioriza OpenAI y acepta las dos claves de Gemini", () => {
    expect(
      selectTranscriptionProvider({ OPENAI_API_KEY: "openai", GEMINI_API_KEY: "google" }),
    ).toBe("openai");
    expect(selectTranscriptionProvider({ OPENAI_API_KEY: " ", GEMINI_API_KEY: "google" })).toBe(
      "google",
    );
    expect(selectTranscriptionProvider({ GOOGLE_GENERATIVE_AI_API_KEY: "google" })).toBe("google");
    expect(selectTranscriptionProvider({ ANTHROPIC_API_KEY: "anthropic" })).toBeNull();
    expect(selectTranscriptionProvider({})).toBeNull();
  });
});
