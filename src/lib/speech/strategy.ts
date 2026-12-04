export interface DictationCapabilities {
  hasSpeechRecognition: boolean;
  hasMediaRecorder: boolean;
  hasGetUserMedia: boolean;
  isNative: boolean;
  isSecureContext: boolean;
}

export type DictationStrategy = "speech" | "record" | "unsupported";

export function canFallBackToRecording(caps: DictationCapabilities): boolean {
  return caps.isSecureContext && caps.hasMediaRecorder && caps.hasGetUserMedia;
}

export function chooseDictationStrategy(caps: DictationCapabilities): DictationStrategy {
  if (!caps.isSecureContext) return "unsupported";
  const canRecord = canFallBackToRecording(caps);
  if (caps.isNative && canRecord) return "record";
  if (caps.hasSpeechRecognition) return "speech";
  return canRecord ? "record" : "unsupported";
}
