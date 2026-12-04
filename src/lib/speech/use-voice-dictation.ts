"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { detectNativePlatform } from "@/lib/native/platform";
import { getSpeechRecognitionCtor } from "./dictation";
import { dictationErrorMessage, shouldFallBackToRecording } from "./dictation-errors";
import { canFallBackToRecording, chooseDictationStrategy } from "./strategy";
import { MAX_AUDIO_UPLOAD_BYTES } from "./transcribe-request";

const MAX_MS = 60_000;
const SAMPLE_MS = 70;
export const WAVEFORM_BARS = 40;
const MIME_TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];

type DictationMode = "speech" | "record";
type DictationState = {
  phase: "idle" | "requesting" | "listening" | "transcribing" | "error";
  mode: DictationMode;
  elapsedMs: number;
  levels: number[];
  hearing: boolean;
  interim: string;
  error: string | null;
  errorCode: string | null;
  hint: string | null;
};

const idle: DictationState = {
  phase: "idle",
  mode: "speech",
  elapsedMs: 0,
  levels: [],
  hearing: false,
  interim: "",
  error: null,
  errorCode: null,
  hint: null,
};

type Session = {
  cancel(): void;
  stop?: () => void;
  stopClock?: () => void;
  releaseCapture?: () => void;
  releaseUpload?: () => void;
};

let activeDictation: Session | null = null;

function releaseCapture(session: Session) {
  session.stopClock?.();
  session.stopClock = session.stop = undefined;
  const release = session.releaseCapture;
  session.releaseCapture = undefined;
  release?.();
}

function getCapabilities() {
  return {
    hasSpeechRecognition: !!getSpeechRecognitionCtor(window),
    hasMediaRecorder: typeof MediaRecorder === "function",
    hasGetUserMedia: typeof navigator.mediaDevices?.getUserMedia === "function",
    isNative: detectNativePlatform(),
    isSecureContext: window.isSecureContext,
  };
}

const MICROPHONE_ERRORS = new Set([
  "NotAllowedError",
  "SecurityError",
  "NotFoundError",
  "NotReadableError",
  "OverconstrainedError",
  "AbortError",
]);

/** Any other capture failure is still a microphone problem, never a transcription one. */
function microphoneError(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (MICROPHONE_ERRORS.has(name)) return name;
  return name === "NotSupportedError" ? "unsupported" : "audio-capture";
}

function createAudioContext() {
  const AudioContext =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof window.AudioContext }).webkitAudioContext;
  try {
    const context = AudioContext ? new AudioContext() : undefined;
    void context?.resume().catch(() => undefined);
    return context;
  } catch {
    // A waveform is optional on browsers that cannot open an AudioContext.
    return undefined;
  }
}

export function useVoiceDictation(onTranscript: (text: string) => void) {
  const [caps, setCaps] = useState<ReturnType<typeof getCapabilities> | null>(null);
  const [state, setState] = useState(idle);
  const session = useRef<Session | null>(null);
  const transcriptCallback = useRef(onTranscript);

  useEffect(() => {
    transcriptCallback.current = onTranscript;
  }, [onTranscript]);

  const release = useCallback(() => {
    const active = session.current;
    if (!active) return;
    session.current = null;
    if (activeDictation === active) activeDictation = null;
    releaseCapture(active);
    active.releaseUpload?.();
  }, []);

  useEffect(() => {
    setCaps(getCapabilities());
    function onPageHide() {
      session.current?.cancel();
    }
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      release();
    };
  }, [release]);

  const cancel = useCallback(() => {
    release();
    setState(idle);
  }, [release]);

  function begin(preferRecording = false) {
    const capabilities = getCapabilities();
    const canRecord = canFallBackToRecording(capabilities);
    const strategy = chooseDictationStrategy(capabilities);
    if (strategy === "unsupported") {
      setCaps(capabilities);
      return;
    }

    activeDictation?.cancel();
    const active: Session = { cancel };
    session.current = activeDictation = active;
    const current = () => session.current === active;
    const update = (patch: Partial<DictationState>) =>
      setState((prior) => ({ ...prior, ...patch }));

    function fail(code: string) {
      if (!current()) return;
      release();
      const error = dictationErrorMessage(code);
      if (!error) {
        setState(idle);
        return;
      }
      // The error panel still belongs to this field until it closes or another field starts.
      session.current = activeDictation = { cancel };
      update({ phase: "error", error, errorCode: code, hearing: false, hint: null });
    }

    function deliver(text: string) {
      if (!current()) return;
      const spoken = text.trim();
      if (!spoken) {
        fail("empty");
        return;
      }
      release();
      setState(idle);
      transcriptCallback.current(spoken);
    }

    function startClock(sample?: () => number[]) {
      const started = performance.now();
      const tick = window.setInterval(() => {
        const elapsedMs = Math.min(MAX_MS, performance.now() - started);
        update(sample ? { elapsedMs, levels: sample() } : { elapsedMs });
      }, SAMPLE_MS);
      const limit = window.setTimeout(() => {
        update({ elapsedMs: MAX_MS });
        active.stop?.();
      }, MAX_MS);
      active.stopClock = () => {
        window.clearInterval(tick);
        window.clearTimeout(limit);
      };
    }

    async function transcribe(file: File) {
      if (!navigator.onLine) return fail("offline");
      if (!file.size) return fail("empty");
      if (file.size > MAX_AUDIO_UPLOAD_BYTES) return fail("too-long");

      const controller = new AbortController();
      const timeout = window.setTimeout(() => fail("transcription-failed"), 30_000);
      active.releaseUpload = () => {
        window.clearTimeout(timeout);
        controller.abort();
      };
      const form = new FormData();
      form.set("audio", file);
      try {
        const response = await fetch("/api/transcribe", {
          method: "POST",
          body: form,
          signal: controller.signal,
        });
        if (!current()) return;
        if (response.status === 429) return fail("rate-limited");
        if (response.status === 503) return fail("transcription-not-configured");
        if (!response.ok) return fail("transcription-failed");
        const { text } = await response.json();
        if (typeof text !== "string") return fail("transcription-failed");
        deliver(text);
      } catch {
        fail(navigator.onLine ? "transcription-failed" : "offline");
      }
    }

    async function startRecording(hint: string | null = null) {
      setState({ ...idle, phase: "requesting", mode: "record", hint });
      // WebKit needs the AudioContext created and resumed in the initiating gesture.
      const context = createAudioContext();
      let input: MediaStream | undefined;
      let recorder: MediaRecorder | undefined;
      active.releaseCapture = () => {
        if (recorder) {
          recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
          if (recorder.state !== "inactive") {
            try {
              recorder.stop();
            } catch {
              // The recorder may have stopped while the input was being released.
            }
          }
        }
        input?.getTracks().forEach((track) => track.stop());
        if (context && context.state !== "closed") void context.close().catch(() => undefined);
      };
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!current()) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        input = stream;
        const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported?.(type));
        const capture = new MediaRecorder(input, mimeType ? { mimeType } : undefined);
        recorder = capture;

        const analyser = context?.createAnalyser();
        if (analyser && context) {
          analyser.fftSize = 512;
          context.createMediaStreamSource(input).connect(analyser);
        }
        const samples = new Uint8Array(analyser?.fftSize ?? 0);
        const history: number[] = [];
        const chunks: Blob[] = [];
        capture.ondataavailable = ({ data }) => {
          if (data.size) chunks.push(data);
        };
        capture.onerror = (event) => {
          fail(microphoneError((event as Event & { error?: DOMException }).error));
        };
        capture.onstop = () => {
          const type = capture.mimeType || chunks[0]?.type || mimeType || "audio/webm";
          const extension = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
          releaseCapture(active);
          update({ phase: "transcribing" });
          void transcribe(new File(chunks, "dictado." + extension, { type }));
        };
        capture.start();
        active.stop = () => {
          active.stop = undefined;
          active.stopClock?.();
          update({ phase: "transcribing" });
          try {
            if (capture.state !== "inactive") capture.stop();
          } catch (error) {
            fail(microphoneError(error));
          }
        };
        update({ phase: "listening" });
        startClock(() => {
          analyser?.getByteTimeDomainData(samples);
          let peak = 0;
          for (const value of samples) peak = Math.max(peak, Math.abs(value - 128) / 128);
          history.push(Math.min(1, peak * 1.8));
          if (history.length > WAVEFORM_BARS) history.shift();
          return [...history];
        });
      } catch (error) {
        fail(microphoneError(error));
      }
    }

    function startSpeech() {
      setState({ ...idle, phase: "requesting" });
      const Recognition = getSpeechRecognitionCtor(window);
      if (!Recognition) return fail("unsupported");
      try {
        const recognition = new Recognition();
        recognition.lang = "es-PE";
        recognition.continuous = true;
        recognition.interimResults = true;

        const final: string[] = [];
        let lastInterim = "";
        let finishTimer: number | undefined;
        const finish = () => deliver(final.join(" ").trim() || lastInterim);
        active.releaseCapture = () => {
          window.clearTimeout(finishTimer);
          recognition.onstart =
            recognition.onend =
            recognition.onerror =
            recognition.onresult =
            recognition.onsoundstart =
            recognition.onspeechstart =
            recognition.onsoundend =
              null;
          try {
            recognition.abort();
          } catch {
            // Some browsers throw if recognition already ended.
          }
        };
        recognition.onstart = () => {
          update({ phase: "listening" });
          active.stop = () => {
            active.stop = undefined;
            active.stopClock?.();
            update({ phase: "transcribing", hearing: false });
            finishTimer = window.setTimeout(finish, 2_000);
            try {
              recognition.stop();
            } catch {
              finish();
            }
          };
          startClock();
        };
        recognition.onsoundstart = recognition.onspeechstart = () => update({ hearing: true });
        recognition.onsoundend = () => update({ hearing: false });
        recognition.onresult = ({ results, resultIndex }) => {
          const partial: string[] = [];
          for (let index = 0; index < results.length; index++) {
            const result = results[index];
            const text = result[0].transcript.trim();
            if (!result.isFinal) partial.push(text);
            else if (index >= resultIndex) final[index] = text;
          }
          const interim = partial.join(" ").trim();
          if (interim) lastInterim = interim;
          update({ interim });
        };
        recognition.onend = finish;
        recognition.onerror = ({ error }) => {
          if (canRecord && shouldFallBackToRecording(error)) {
            releaseCapture(active);
            void startRecording("Cambiamos a grabación para transcribir tu voz.");
          } else {
            fail(error);
          }
        };
        recognition.start();
      } catch (error) {
        fail(microphoneError(error));
      }
    }

    if (strategy === "record" || (preferRecording && canRecord)) void startRecording();
    else startSpeech();
  }

  return {
    ...state,
    strategy: caps ? chooseDictationStrategy(caps) : "unsupported",
    unsupportedReason: caps?.isSecureContext === false ? "insecure" : "unsupported",
    maxMs: MAX_MS,
    start: () => begin(),
    stop: () => session.current?.stop?.(),
    cancel,
    retry: () => begin(state.mode === "record"),
  };
}
