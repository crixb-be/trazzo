"use client";

import { Mic } from "@/components/ui/icons";
import { useEffect, useId, useRef } from "react";
import { toast } from "@/components/ui/Feedback";
import { dictationErrorMessage } from "@/lib/speech/dictation-errors";
import { useVoiceDictation } from "@/lib/speech/use-voice-dictation";
import { VoiceRecorderPanel } from "./VoiceRecorderPanel";

export function DictationButton({
  label,
  onTranscript,
}: {
  label: string;
  onTranscript: (text: string) => void;
}) {
  const id = useId();
  const mic = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const dictation = useVoiceDictation((text) => {
    onTranscript(text);
    toast("Texto dictado agregado.", "ok");
  });
  const open = dictation.phase !== "idle";
  const recording = dictation.phase === "listening";
  const unsupported = dictation.strategy === "unsupported";
  const description = unsupported ? dictationErrorMessage(dictation.unsupportedReason) : null;

  useEffect(() => {
    if (!open && wasOpen.current && document.activeElement === document.body) {
      mic.current?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  return (
    <>
      <button
        ref={mic}
        type="button"
        className="icon-btn site-log-dictation-button"
        onClick={open ? dictation.cancel : dictation.start}
        aria-label={"Dictar por voz: " + label}
        aria-pressed={open}
        aria-haspopup="dialog"
        aria-controls={open ? id : undefined}
        aria-describedby={description ? id + "-unavailable" : undefined}
        title={description ?? undefined}
        disabled={unsupported}
      >
        <Mic size={17} aria-hidden="true" />
        {recording && <span className="site-log-dictation-dot" aria-hidden="true" />}
      </button>
      {description && (
        <span id={id + "-unavailable"} hidden>
          {description}
        </span>
      )}
      {open && <VoiceRecorderPanel id={id} label={label} dictation={dictation} />}
    </>
  );
}
