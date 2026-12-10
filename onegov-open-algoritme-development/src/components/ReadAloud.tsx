"use client";
/**
 * Optional read-aloud for reviewed on-screen text.
 *
 * Uses the browser's speechSynthesis only — no microphone, no network calls
 * by this app, no autoplay. Availability is an external store
 * (useSyncExternalStore over `voiceschanged`): if the API is missing or no
 * voice appears within a short window we show an unavailable state and keep
 * the text on screen. Browser voices/limits are disclosed.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Lang } from "@/lib/evidence/types";
import type { Dict } from "@/lib/dict/nl";
import { speechLang } from "@/lib/speech";

type Phase = "checking" | "ready" | "unavailable";
type Playing = "reading" | "paused" | null;

/** True once the voice-grace-period has lapsed with zero voices. */
let voicesTimedOut = false;

function synth(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

function availabilitySnapshot(): Phase {
  const s = synth();
  if (!s) return "unavailable";
  if (s.getVoices().length > 0) return "ready";
  return voicesTimedOut ? "unavailable" : "checking";
}

function subscribeAvailability(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onVoices = () => cb();
  window.addEventListener("voiceschanged", onVoices);
  const timer = window.setTimeout(() => {
    if (synth() && synth()!.getVoices().length === 0) {
      voicesTimedOut = true;
      cb();
    }
  }, 2500);
  return () => {
    window.removeEventListener("voiceschanged", onVoices);
    window.clearTimeout(timer);
  };
}

const serverSnapshot = (): Phase => "checking";

export function ReadAloud({
  text,
  title,
  lang,
  t,
}: {
  text: string;
  title: string;
  lang: Lang;
  t: Dict;
}) {
  const phase = useSyncExternalStore(subscribeAvailability, availabilitySnapshot, serverSnapshot);
  const [playing, setPlaying] = useState<Playing>(null);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    return () => {
      synth()?.cancel();
    };
  }, []);

  const play = useCallback(() => {
    const s = synth();
    if (!s) return;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = speechLang(lang);
    utter.onend = () => setPlaying(null);
    utter.onerror = () => setPlaying(null);
    utterRef.current = utter;
    s.cancel();
    s.speak(utter);
    setPlaying("reading");
  }, [text, lang]);

  const pause = useCallback(() => {
    synth()?.pause();
    setPlaying("paused");
  }, []);
  const resume = useCallback(() => {
    synth()?.resume();
    setPlaying("reading");
  }, []);
  const stop = useCallback(() => {
    synth()?.cancel();
    setPlaying(null);
  }, []);

  const status =
    playing === "reading"
      ? t.readAloud.reading
      : playing === "paused"
        ? t.readAloud.paused
        : phase === "checking"
          ? t.readAloud.checking
          : phase === "unavailable"
            ? t.readAloud.unavailable
            : "";

  return (
    <div className="read-aloud no-print" role="group" aria-label={t.readAloud.for.replace("{title}", title)}>
      {phase === "ready" && (
        <div className="read-aloud-controls">
          {playing !== "reading" && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={play}>
              {playing === "paused" ? t.readAloud.resume : t.readAloud.play}
            </button>
          )}
          {playing === "reading" && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={pause}>
              {t.readAloud.pause}
            </button>
          )}
          {playing !== null && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={stop}>
              {t.readAloud.stop}
            </button>
          )}
        </div>
      )}
      <p className="read-aloud-status small" role="status">
        {status}
      </p>
      <p className="small">{t.readAloud.note}</p>
    </div>
  );
}
