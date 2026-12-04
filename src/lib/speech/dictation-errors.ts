const permissionDenied =
  "Permiso de micrófono denegado. Actívalo en los ajustes del navegador o de la app y vuelve a intentarlo.";
const noSpeech = "No te escuchamos. Habla más cerca del micrófono e inténtalo de nuevo.";
const noMicrophone = "No encontramos un micrófono disponible. Puede estar en uso por otra app.";
const offline = "El dictado necesita conexión a internet.";
const transcriptionFailed = "No se pudo transcribir el audio. Inténtalo de nuevo.";

const messages = {
  "not-allowed": permissionDenied,
  "service-not-allowed": "El servicio de dictado del navegador no está disponible.",
  "no-speech": noSpeech,
  "audio-capture": noMicrophone,
  network: offline,
  "language-not-supported": "El navegador no admite el dictado en español (Perú).",
  aborted: null,
  NotAllowedError: permissionDenied,
  SecurityError: permissionDenied,
  NotFoundError: noMicrophone,
  NotReadableError: noMicrophone,
  OverconstrainedError: noMicrophone,
  AbortError: null,
  offline,
  insecure: "El micrófono requiere una conexión segura (HTTPS).",
  unsupported: "Este dispositivo no permite dictar por voz.",
  "transcription-not-configured": "La transcripción no está configurada en el servidor.",
  "transcription-failed": transcriptionFailed,
  "rate-limited": "Alcanzaste el límite de dictados por ahora. Inténtalo más tarde.",
  empty: noSpeech,
  "too-long": "El audio supera los 4 MB. Intenta con un dictado más corto.",
};

export function dictationErrorMessage(code: string): string | null {
  return Object.prototype.hasOwnProperty.call(messages, code)
    ? messages[code as keyof typeof messages]
    : transcriptionFailed;
}

export function shouldFallBackToRecording(code: string): boolean {
  return code === "network" || code === "service-not-allowed" || code === "language-not-supported";
}
