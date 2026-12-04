"use client";

import { LoaderCircle, Square } from "@/components/ui/icons";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/Button";
import { WAVEFORM_BARS, type useVoiceDictation } from "@/lib/speech/use-voice-dictation";

const RING = 2 * Math.PI * 34;
const SPEECH_BARS = [0.45, 0.68, 0.85, 1, 0.78, 0.58, 0.36];
const STATUS = {
  idle: "",
  requesting: "Permite el acceso al micrófono…",
  listening: "Escuchando… habla con normalidad",
  transcribing: "Transcribiendo…",
  error: "",
};

function formatTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function drawWaveform(canvas: HTMLCanvasElement, levels: number[]) {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  const styles = getComputedStyle(canvas);
  const idle = styles.getPropertyValue("--border").trim();
  const live = styles.getPropertyValue("--danger").trim();
  const slot = width / WAVEFORM_BARS;
  const barWidth = slot * 0.55;

  context.clearRect(0, 0, width, height);
  context.lineCap = "round";
  context.lineWidth = barWidth;
  for (let index = 0; index < WAVEFORM_BARS; index++) {
    const level = levels[index - (WAVEFORM_BARS - levels.length)] ?? 0;
    const half = Math.max(1, (level * height - barWidth) / 2);
    const x = slot * (index + 0.5);
    context.strokeStyle = level > 0.02 ? live : idle;
    context.beginPath();
    context.moveTo(x, height / 2 - half);
    context.lineTo(x, height / 2 + half);
    context.stroke();
  }
}

function RecordingWaveform({ levels }: { levels: number[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latestLevels = useRef(levels);

  useEffect(() => {
    latestLevels.current = levels;
    if (canvas.current) drawWaveform(canvas.current, levels);
  }, [levels]);

  useEffect(() => {
    const observer = new MutationObserver(() => {
      if (canvas.current) drawWaveform(canvas.current, latestLevels.current);
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  return (
    <canvas
      ref={canvas}
      className="site-log-voice-wave"
      width={720}
      height={88}
      aria-hidden="true"
    />
  );
}

export function VoiceRecorderPanel({
  id,
  label,
  dictation,
}: {
  id: string;
  label: string;
  dictation: ReturnType<typeof useVoiceDictation>;
}) {
  const {
    phase,
    mode,
    elapsedMs,
    maxMs,
    levels,
    hearing,
    interim,
    error,
    hint,
    cancel,
    stop,
    retry,
  } = dictation;
  const stopButton = useRef<HTMLButtonElement>(null);
  const retryButton = useRef<HTMLButtonElement>(null);
  const failed = phase === "error";

  useEffect(() => {
    (failed ? retryButton : stopButton).current?.focus({ preventScroll: true });
  }, [failed]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        cancel();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [cancel]);

  return createPortal(
    <div
      className="site-log-voice-panel"
      id={id}
      role="dialog"
      aria-modal="false"
      aria-labelledby={id + "-title"}
    >
      <h2 id={id + "-title"}>Dictando · {label}</h2>
      {failed ? (
        <>
          <p className="site-log-voice-error" role="alert">
            {error}
          </p>
          <div className="site-log-voice-error-actions">
            <Button type="button" variant="ghost" onClick={cancel}>
              Cerrar
            </Button>
            <button
              ref={retryButton}
              type="button"
              className="btn btn-primary btn-md"
              onClick={retry}
            >
              Reintentar
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="site-log-voice-timer">
            {formatTime(elapsedMs)} <small>/ {formatTime(maxMs)}</small>
          </p>
          {mode === "record" ? (
            <RecordingWaveform levels={levels} />
          ) : (
            <div
              className="site-log-voice-wave site-log-voice-speech"
              data-hearing={phase === "listening" && hearing}
              aria-hidden="true"
            >
              {SPEECH_BARS.map((height, index) => (
                <span
                  key={height}
                  style={{ height: height * 100 + "%", animationDelay: index * -95 + "ms" }}
                />
              ))}
            </div>
          )}
          {mode === "speech" && interim && <p className="site-log-voice-interim">{interim}</p>}
          <div className="site-log-voice-status" aria-live="polite">
            <p>
              {phase === "transcribing" && (
                <LoaderCircle className="site-log-voice-spinner" size={16} aria-hidden="true" />
              )}
              {STATUS[phase]}
            </p>
            {hint && <p>{hint}</p>}
          </div>
          <div className="site-log-voice-controls">
            <Button type="button" variant="ghost" onClick={cancel}>
              Cancelar
            </Button>
            <button
              type="button"
              className="site-log-voice-stop"
              ref={stopButton}
              onClick={stop}
              aria-disabled={phase !== "listening"}
              aria-label="Detener y usar el texto"
            >
              <svg className="site-log-voice-ring" viewBox="0 0 76 76" aria-hidden="true">
                <circle cx="38" cy="38" r="34" />
                <circle
                  className="site-log-voice-progress"
                  cx="38"
                  cy="38"
                  r="34"
                  strokeDasharray={RING}
                  strokeDashoffset={RING * (1 - elapsedMs / maxMs)}
                  transform="rotate(-90 38 38)"
                />
              </svg>
              <span className="site-log-voice-stop-core">
                <Square size={17} weight="fill" aria-hidden="true" />
              </span>
            </button>
          </div>
        </>
      )}
    </div>,
    document.body,
  );
}
