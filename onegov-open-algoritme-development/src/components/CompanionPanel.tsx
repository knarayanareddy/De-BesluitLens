"use client";
/**
 * Contextual question companion for a resident case view.
 *
 * Baseline: deterministic routing to curated, bilingual answers that are
 * grounded in the evidence package (ids resolved, never invented), with
 * explicit uncertainty and an unavailable fallback. Optional AI answers exist
 * only when an administrator configured a provider; they are labelled as
 * AI-generated and fall back to the curated answer on any failure. Optional
 * speech input is capability-gated: the transcript is editable and must be
 * confirmed before it becomes a question — nothing auto-submits.
 *
 * Optional cloud voice (all off by default, keys server-side only):
 * before the first use of each cloud feature (AI question routing, cloud
 * recording, cloud read-aloud) a disclosure names the provider and what is
 * sent; consent is remembered per feature for the session. Cloud read-aloud
 * speaks exactly the displayed answer text and falls back to the browser's
 * own speech synthesis. Cloud transcription feeds the same editable
 * transcript flow as browser dictation.
 *
 * The conversation lives in component state only: not stored, not sent
 * (except the optional AI mode, which is disclosed in the UI).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { EvidencePackage, Lang } from "@/lib/evidence/types";
import type { Dict } from "@/lib/dict/nl";
import { routes } from "@/lib/i18n";
import {
  fillAnswer,
  resolveEvidence,
  suggestFor,
  type AnswerCard,
  type ResolvedEvidence,
} from "@/lib/companion/answers";
import { handoffCard } from "@/lib/companion/handoff-router";
import { routeQuestion } from "@/lib/companion/route";
import { buildReviewerChecklist, isReviewerImprovementQuestion } from "@/lib/companion/reviewer-mode";
import { LinkedText } from "@/components/LinkedText";
import { getRecognitionCtor, speechLang, type RecognitionCtor } from "@/lib/speech";
import { resolveTarget } from "@/lib/evidence/labels";
import { buildPackage } from "@/lib/evidence/build";
import {
  appendTurn,
  clearTurns,
  getConsentSnapshot,
  getTurns,
  grantConsent as persistConsent,
  nextTurnId,
  subscribeConversation,
  type CompanionTurn,
  type ConsentKind,
} from "@/lib/companion/conversation";
import {
  createSessionTimer,
  pickRecordingMime,
  recordingFilename,
  type SessionTimer,
} from "@/lib/companion/recording";
import type { CloudFlags } from "./ResidentView";

type Turn = CompanionTurn;

const EMPTY_TURNS: Turn[] = [];

const GREENPT_PRIVACY_URL = "https://greenpt.ai/privacy";

function GreenptPrivacyLink({ label }: { label: string }) {
  return (
    <a href={GREENPT_PRIVACY_URL} target="_blank" rel="noreferrer">
      {label}
    </a>
  );
}

/* Browser speech-recognition capability as a tiny external store. */
let recognitionCtor: RecognitionCtor | null | undefined;
function recognitionSnapshot(): RecognitionCtor | null {
  if (recognitionCtor === undefined) {
    recognitionCtor = getRecognitionCtor(typeof window !== "undefined" ? window : undefined);
  }
  return recognitionCtor;
}
const subscribeRecognition = (): (() => void) => () => {};
const serverRecognition = (): RecognitionCtor | null => null;

/** One disclosure gate per cloud feature, remembered for this session. */
type PendingAction = { kind: ConsentKind; turn?: Turn };

/** Cloud recording limits (also enforced server-side: 1 MB). */
const MAX_RECORD_MS = 30_000;

export function CompanionPanel({
  pkg,
  pkgAlt,
  lang,
  t,
  cloud,
  contextKey,
  contextLabel,
  idPrefix,
  onReady,
  role = "resident",
}: {
  pkg: EvidencePackage;
  /** Optional comparison partner (explicit A/B/both choice only). */
  pkgAlt?: { label: string; pkg: EvidencePackage } | null;
  lang: Lang;
  t: Dict;
  /** Optional cloud configuration (never the keys); safe default: all off. */
  cloud: CloudFlags;
  /**
   * Conversation scope (`lang:mode:…`): turns persist across same-context
   * navigation in the session store and are never shown under another
   * context (stale-case protection).
   */
  contextKey: string;
  /** Chip naming the exact context these answers are grounded in. */
  contextLabel?: string;
  /** DOM id prefix so multiple mounted instances never collide. */
  idPrefix?: string;
  /** Lets the canvas "ask about this" button submit into this conversation. */
  onReady?: (submit: (question: string) => void) => void;
  /**
   * Which scope this surface answers from (W12). Every companion surface today is
   * a resident surface, so "resident" is the default; the value is a declared
   * demo scope, not an identity — see the comment on /api/companion/ai.
   */
  role?: "resident" | "reviewer";
}) {
  const turns = useSyncExternalStore(
    subscribeConversation,
    () => getTurns(contextKey),
    () => EMPTY_TURNS,
  );
  const consent = useSyncExternalStore(subscribeConversation, getConsentSnapshot, getConsentSnapshot);
  const [input, setInput] = useState("");
  const [aiOn, setAiOn] = useState(false);
  const [aiPending, setAiPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  const uid = idPrefix ?? "companion";
  const c = t.companion;
  const suggested = suggestFor(pkg);

  function toTurn(
    card: AnswerCard,
    answer: string,
    evidence: ResolvedEvidence,
    mode: "curated" | "ai",
    grounded: EvidencePackage,
    scopeLabel?: string,
    aiFailed = false,
  ): Turn {
    return {
      id: nextTurnId(),
      question: "",
      mode,
      status: card.status,
      chip: card.chip ?? "curated",
      answer,
      evidence,
      actions: card.actions ?? [],
      showScope: card.status === "partial" || card.status === "cannot_answer" || card.status === "help",
      aiFailed,
      pkgSlug: grounded.slug,
      scopeLabel,
    };
  }

  async function submit(text: string) {
    const question = text.trim();
    if (!question || aiPending) return;
    // Capture the conversation scope at request time: a late async reply is
    // appended to the context the question was asked in, never to a context
    // the user switched to while the request was in flight.
    const requestKey = contextKey;
    setInput("");
    setNotice("");

    // Route against exactly the selected fixture(s): primary package first,
    // then the explicitly chosen comparison partner. Best score wins; the
    // answer is grounded in (and labelled with) the package that matched.
    const scopes: { ground: EvidencePackage; label?: string }[] = [
      { ground: pkg },
      ...(pkgAlt ? [{ ground: pkgAlt.pkg, label: pkgAlt.label }] : []),
    ];
    let best = { result: routeQuestion(scopes[0].ground, question, lang), scope: scopes[0] };
    for (const scope of scopes.slice(1)) {
      const result = routeQuestion(scope.ground, question, lang);
      if (result.score > best.result.score) best = { result, scope };
    }
    const local = best.result;
    const grounded = best.scope.ground;
    const scopeLabel = best.scope.label;

    // Identifier-looking input and hand-offs (own case, legal advice, distress,
    // out of scope) are answered locally, always — nothing is sent to a provider.
    const localOnly = local.route !== "answer" && local.route !== "no_match";
    // Reviewer scope: "what more / how to improve / what is missing". Without
    // AI the answer is the checklist built from the package; with AI on it is
    // a grounded suggestion (same consent gate), and the checklist is the fallback.
    const reviewerAsk = role === "reviewer" && !localOnly && isReviewerImprovementQuestion(question);
    const checklistTurn = (aiFailed: boolean): Turn => {
      const items = buildReviewerChecklist(grounded, lang);
      return {
        id: nextTurnId(),
        question,
        mode: "curated",
        status: "answered",
        chip: "curated",
        answer: items.length > 0 ? c.reviewer.checklistLede : c.reviewer.empty,
        evidence: { claimIds: [], sourceIds: [] },
        actions: [{ kind: "open_evidence" }, { kind: "help" }],
        showScope: false,
        aiFailed,
        pkgSlug: grounded.slug,
        scopeLabel,
        checklist: items,
      };
    };
    if (reviewerAsk && (!cloud.chat || !aiOn)) {
      appendTurn(requestKey, checklistTurn(false));
      return;
    }
    if (localOnly || !cloud.chat || !aiOn) {
      appendTurn(requestKey, {
        ...toTurn(local.card, local.answer, resolveEvidence(local.card, grounded), "curated", grounded, scopeLabel),
        question,
      });
      return;
    }

    setAiPending(true);
    try {
      const res = await fetch("/api/companion/ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: grounded.slug, lang, question, role, view: role }),
      });
      if (res.status === 400) {
        // Server-side identifier refusal (belt and braces): local privacy card.
        const privacy = routeQuestion(grounded, question, lang);
        appendTurn(requestKey, {
          ...toTurn(privacy.card, privacy.answer, resolveEvidence(privacy.card, grounded), "curated", grounded, scopeLabel),
          question,
        });
        return;
      }
      if (res.status === 422) {
        // A hand-off, including one the second opinion (Metis) decided: the
        // question goes to a person, never to a curated answer.
        const data = (await res.json().catch(() => null)) as { kind?: unknown } | null;
        const kind = data?.kind;
        if (kind === "handoff_own_case" || kind === "handoff_legal_advice" || kind === "handoff_distress") {
          const card = handoffCard(kind, question);
          appendTurn(requestKey, {
            ...toTurn(card, fillAnswer(card, grounded, lang), resolveEvidence(card, grounded), "curated", grounded, scopeLabel),
            question,
          });
          return;
        }
      }
      if (res.status === 200) {
        const data = (await res.json()) as { answer?: string; claimIds?: string[] };
        const aiAnswer = typeof data.answer === "string" ? data.answer.trim() : "";
        if (aiAnswer) {
          const claimIds = (data.claimIds ?? []).filter((id) => grounded.claims.some((cl) => cl.id === id));
          appendTurn(requestKey, {
            id: nextTurnId(),
            question,
            mode: "ai",
            status: "answered",
            chip: "curated",
            answer: aiAnswer,
            evidence: { claimIds, sourceIds: [] },
            actions: [{ kind: "open_evidence" }, { kind: "help" }],
            showScope: false,
            pkgSlug: grounded.slug,
            scopeLabel,
            ...(reviewerAsk ? { reviewer: true } : {}),
          });
          return;
        }
      }
      // Any other status (unavailable / fallback / network / rate limit):
      // curated answer — never an unsourced pass. Reviewer questions fall
      // back to the checklist instead of the curated no-match card.
      appendTurn(requestKey, reviewerAsk ? checklistTurn(true) : {
        ...toTurn(local.card, local.answer, resolveEvidence(local.card, grounded), "curated", grounded, scopeLabel, true),
        question,
      });
    } catch {
      appendTurn(requestKey, reviewerAsk ? checklistTurn(true) : {
        ...toTurn(local.card, local.answer, resolveEvidence(local.card, grounded), "curated", grounded, scopeLabel, true),
        question,
      });
    } finally {
      setAiPending(false);
    }
  }

  // Expose the latest submit to the parent without setState (ref hand-off).
  useEffect(() => {
    onReady?.(submit);
  });

  /* ---------------- consent disclosure gate (cloud features) -------------- */

  /** Returns true when already consented; otherwise opens the gate sheet. */
  function ensureConsent(action: PendingAction): boolean {
    if (consent[action.kind]) return true;
    setPendingAction(action);
    return false;
  }

  function grantConsent() {
    const action = pendingAction;
    if (!action) return;
    persistConsent(action.kind);
    setPendingAction(null);
    if (action.kind === "stt") void startCloudRecording(true);
    else if (action.kind === "tts" && action.turn) void playTurn(action.turn, true);
    // "ai": the toggle itself completes below via handleToggleAi after grant.
    if (action.kind === "ai") setAiOn(true);
  }

  function denyConsent() {
    setPendingAction(null);
    setNotice(c.cloud.gate.denied);
  }

  useEffect(() => {
    if (!pendingAction) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") denyConsent();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAction]);

  function handleToggleAi() {
    if (aiOn) {
      setAiOn(false);
      return;
    }
    // Disclosure before the first AI question can leave this browser.
    if (!ensureConsent({ kind: "ai" })) return;
    setAiOn(true);
  }

  /* ---------------- speech input (optional, capability-gated) -------------- */
  // Capability is an external store so detection never needs setState-in-effect.
  const ctor = useSyncExternalStore(subscribeRecognition, recognitionSnapshot, serverRecognition);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [transcriptSource, setTranscriptSource] = useState<"browser" | "cloud">("browser");
  const recRef = useRef<InstanceType<RecognitionCtor> | null>(null);

  function startDictation() {
    if (!ctor) return;
    const rec = new ctor();
    rec.lang = speechLang(lang);
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const r = ev.results[ev.resultIndex];
      if (r.isFinal) {
        setTranscript(r[0].transcript);
        setTranscriptSource("browser");
        setListening(false);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setNotice(c.speech.unavailable);
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setTranscript(null);
    setNotice("");
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      setNotice(c.speech.unavailable);
    }
  }

  function stopDictation() {
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
    setListening(false);
  }

  /* ------------- cloud recording → editable transcript (opt-in) ----------- */

  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);
  const recorderRef = useRef<{ recorder: MediaRecorder; stream: MediaStream } | null>(null);
  const recordingRef = useRef(false);
  // One session-scoped auto-stop timer: starting a new recording re-arms it
  // and stopping/error/unmount cancels it, so a stale 30 s timeout can never
  // stop a later recording early (overlapping-timer finding).
  const recordTimerRef = useRef<SessionTimer | null>(null);
  function recordTimer(): SessionTimer {
    if (!recordTimerRef.current) {
      recordTimerRef.current = createSessionTimer(() => {
        if (recordingRef.current) stopCloudRecording();
      });
    }
    return recordTimerRef.current;
  }

  async function startCloudRecording(granted = false) {
    if (recordingRef.current || transcribing || !cloud.stt) return;
    // Disclosure before the first recording leaves this browser.
    if (!granted && !ensureConsent({ kind: "stt" })) return;
    setRecordError(null);
    setNotice("");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setRecordError(c.cloud.stt.micDenied);
      return;
    }
    // Negotiate a container the browser actually supports; the upload
    // filename follows the real recording (not a hardcoded .webm).
    const requestedMime = typeof MediaRecorder !== "undefined" ? pickRecordingMime((type) => MediaRecorder.isTypeSupported(type)) : null;
    let recorder: MediaRecorder;
    try {
      recorder = requestedMime ? new MediaRecorder(stream, { mimeType: requestedMime }) : new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((tr) => tr.stop());
      setRecordError(c.cloud.stt.failed);
      return;
    }
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };
    recorder.onerror = () => {
      recordTimer().cancel();
      stream.getTracks().forEach((tr) => tr.stop());
      recorderRef.current = null;
      recordingRef.current = false;
      setRecording(false);
      setRecordError(c.cloud.stt.failed);
    };
    recorder.onstop = () => {
      recordTimer().cancel();
      stream.getTracks().forEach((tr) => tr.stop());
      recorderRef.current = null;
      recordingRef.current = false;
      setRecording(false);
      const blob = new Blob(chunks, { type: recorder.mimeType || requestedMime || "audio/webm" });
      void transcribeRecording(blob);
    };
    recorderRef.current = { recorder, stream };
    recordingRef.current = true;
    setRecording(true);
    setTranscript(null);
    try {
      recorder.start();
    } catch {
      stream.getTracks().forEach((tr) => tr.stop());
      recorderRef.current = null;
      recordingRef.current = false;
      setRecording(false);
      setRecordError(c.cloud.stt.failed);
      return;
    }
    // Client-side convenience: stop recording at 30 s. The server does not
    // verify duration; its bounds are the 1 MB request cap and the daily
    // audio-byte budget (see the transcribe route).
    recordTimer().start(MAX_RECORD_MS);
  }

  function stopCloudRecording() {
    recordTimer().cancel();
    const rec = recorderRef.current;
    if (!rec) {
      recordingRef.current = false;
      setRecording(false);
      return;
    }
    try {
      rec.recorder.stop();
    } catch {
      /* already stopped */
    }
  }

  async function transcribeRecording(blob: Blob) {
    if (blob.size === 0) {
      setRecordError(c.cloud.stt.empty);
      return;
    }
    setTranscribing(true);
    setRecordError(null);
    try {
      const form = new FormData();
      // Filename extension mirrors the recorded container (webm/mp4/ogg/…)
      // so the provider gets a filename consistent with the bytes.
      form.append("file", blob, recordingFilename(blob.type || "audio/webm"));
      form.append("lang", lang);
      const res = await fetch("/api/companion/transcribe", { method: "POST", body: form });
      if (res.status === 503) {
        setRecordError(c.cloud.stt.unavailable);
        return;
      }
      if (res.status === 429) {
        setRecordError(c.cloud.stt.later);
        return;
      }
      if (!res.ok) {
        setRecordError(c.cloud.stt.failed);
        return;
      }
      const data = (await res.json()) as { text?: unknown };
      const text = typeof data.text === "string" ? data.text.trim() : "";
      if (!text) {
        setRecordError(c.cloud.stt.empty);
        return;
      }
      setTranscript(text);
      setTranscriptSource("cloud");
    } catch {
      setRecordError(c.cloud.stt.failed);
    } finally {
      setTranscribing(false);
    }
  }

  /* ------------- per-turn read-aloud: cloud TTS + browser fallback -------- */

  const [speakingId, setSpeakingId] = useState<number | null>(null);
  const cloudAudioRef = useRef<HTMLAudioElement | null>(null);
  const speakTokenRef = useRef(0);

  // Stop recorder + auto-stop timer + synthesis when the panel goes away.
  useEffect(() => {
    return () => {
      recordTimerRef.current?.cancel();
      const rec = recorderRef.current;
      if (rec) {
        try {
          rec.recorder.stop();
        } catch {
          /* already stopped */
        }
        rec.stream.getTracks().forEach((tr) => tr.stop());
      }
      cloudAudioRef.current?.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function stopSpeaking() {
    speakTokenRef.current += 1;
    cloudAudioRef.current?.pause();
    cloudAudioRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }

  function speakInBrowser(turn: Turn, token: number) {
    const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
    if (!synth) {
      setSpeakingId(null);
      setNotice(c.cloud.tts.unavailable);
      return;
    }
    const utter = new SpeechSynthesisUtterance(turn.answer);
    utter.lang = speechLang(lang);
    utter.onend = () => {
      if (token === speakTokenRef.current) setSpeakingId(null);
    };
    utter.onerror = () => {
      if (token === speakTokenRef.current) setSpeakingId(null);
    };
    synth.cancel();
    synth.speak(utter);
    setSpeakingId(turn.id);
  }

  async function playTurn(turn: Turn, granted = false) {
    if (speakingId === turn.id) {
      stopSpeaking();
      return;
    }
    stopSpeaking(); // one voice at a time
    // Disclosure before the first cloud synthesis of an answer.
    if (cloud.tts && !consent.tts && !granted) {
      setPendingAction({ kind: "tts", turn });
      return;
    }
    const token = ++speakTokenRef.current;
    setSpeakingId(turn.id);

    if (cloud.tts) {
      // Spoken text is byte-identical to the displayed answer (including
      // qualifications): the client sends `turn.answer` verbatim.
      try {
        const res = await fetch("/api/companion/speech", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: turn.answer, lang }),
        });
        if (!res.ok) throw new Error(`speech ${res.status}`);
        const blob = await res.blob();
        if (token !== speakTokenRef.current) return; // user pressed stop
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        cloudAudioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          if (token === speakTokenRef.current) {
            cloudAudioRef.current = null;
            setSpeakingId(null);
          }
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          if (token === speakTokenRef.current) {
            cloudAudioRef.current = null;
            setNotice(c.cloud.tts.failed);
            speakInBrowser(turn, token);
          }
        };
        await audio.play();
        return;
      } catch {
        if (token !== speakTokenRef.current) return;
        // Retained browser TTS fallback when the cloud path fails.
        setNotice(c.cloud.tts.failed);
        speakInBrowser(turn, token);
        return;
      }
    }
    speakInBrowser(turn, token);
  }

  return (
    <section className="companion" aria-labelledby={`${uid}-title ${uid}-mode`}>
      <p className="kicker">{c.kicker}</p>
      <h2 id={`${uid}-title`} className="display-sm text-[1.9rem]">
        {c.title}
      </h2>
      <p className="small" id={`${uid}-mode`}>
        <span className="chip" data-tone={role === "reviewer" ? "warn" : "ok"}>
          {c.modeBadge[role]}
        </span>
      </p>
      {contextLabel && (
        <p className="small ask-context-label">
          <span className="chip" data-tone="ok">
            {contextLabel}
          </span>
        </p>
      )}
      {role === "reviewer" && (
        <p className="small">
          <span className="chip" data-tone="warn">
            {c.reviewer.label}
          </span>{" "}
          {c.reviewer.note}
        </p>
      )}
      <p className="measure">{c.lede}</p>

      <div className="companion-suggested">
        <p className="kicker" id={`${uid}-suggested-label`}>
          {c.suggested}
        </p>
        <div className="start-ctas" role="group" aria-labelledby={`${uid}-suggested-label`}>
          {role === "reviewer"
            ? c.reviewerSuggested.map((question) => (
                <button key={question} type="button" className="chip choice" onClick={() => void submit(question)}>
                  {question}
                </button>
              ))
            : suggested.map((card) => (
                <button
                  key={card.id}
                  type="button"
                  className="chip choice"
                  onClick={() => void submit(card.question[lang])}
                >
                  {card.question[lang]}
                </button>
              ))}
        </div>
      </div>

      {turns.length === 0 ? (
        <p className="small companion-empty">{c.empty}</p>
      ) : (
        <ol className="turns" role="log" aria-live="polite" aria-label={c.title}>
          {turns.map((turn) => {
            // Every turn renders against the package it was grounded in —
            // a turn from a comparison partner or earlier scope can never
            // borrow the current package's evidence.
            const turnPkg = (turn.pkgSlug && buildPackage(turn.pkgSlug)) || pkg;
            return (
            <li key={turn.id} className="turn sheet">
              <p className="turn-q">
                <strong>{c.you}:</strong> {turn.question}
              </p>
              <p className="turn-a">
                <span
                  className="chip"
                  data-tone={turn.mode === "ai" ? "warn" : turn.chip === "privacy" ? "warn" : "ok"}
                >
                  {turn.mode === "ai"
                    ? turn.reviewer
                      ? c.reviewer.suggestionChip
                      : c.ai.label
                    : turn.checklist
                      ? c.reviewer.checklistChip
                      : turn.chip === "privacy" ? c.mode.privacy : turn.chip === "handoff" ? c.mode.handoff : turn.chip === "none" ? c.mode.fallback : c.mode.curated}
                </span>
                <span className="chip" data-tone={turn.status === "answered" ? "ok" : "warn"}>
                  {c.status[turn.status]}
                </span>
                {turn.scopeLabel && <span className="chip">{turn.scopeLabel}</span>}
              </p>
              {turn.aiFailed && <p className="small text-brick">{c.ai.failed}</p>}
              <p className="measure">
                <LinkedText text={turn.answer} />
              </p>

              {turn.checklist && (
                <ol className="small scope-list" aria-label={c.reviewer.checklistChip}>
                  {turn.checklist.map((item) => (
                    <li key={item.id}>
                      {item.text}{" "}
                      <span className="text-ink-3">
                        {c.reviewer.cites} {item.cites.join(", ")}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              {!turn.checklist && (
                <>
                  <p className="kicker">{c.basedOn}</p>
                  <EvidenceList evidence={turn.evidence} pkg={turnPkg} lang={lang} empty={c.noEvidence} />
                </>
              )}
              {turn.showScope && (
                <>
                  <p className="kicker">{c.unknowns}</p>
                  <ul className="small scope-list">
                    {turnPkg.unknowns.slice(0, 5).map((u, i) => (
                      <li key={i}>{u[lang]}</li>
                    ))}
                  </ul>
                  <p className="kicker">{c.limitations}</p>
                  <ul className="small scope-list">
                    {turnPkg.limitations.slice(0, 4).map((l, i) => (
                      <li key={i}>{l[lang]}</li>
                    ))}
                  </ul>
                </>
              )}
              <div className="start-ctas">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  aria-pressed={speakingId === turn.id}
                  onClick={() => void playTurn(turn)}
                >
                  {speakingId === turn.id ? c.cloud.tts.stop : c.cloud.tts.play}
                </button>
                {turn.actions.map((action, i) => {
                  const key = `${action.kind}-${action.target ?? i}`;
                  if (action.kind === "open_evidence") {
                    return (
                      <Link key={key} className="btn btn-ghost btn-sm" href={routes.resident(lang, turnPkg.slug, "evidence")}>
                        {c.actions.evidence}
                      </Link>
                    );
                  }
                  if (action.kind === "start_draft") {
                    return (
                      <Link key={key} className="btn btn-ghost btn-sm" href={routes.problem(lang, turnPkg.slug, action.target)}>
                        {c.actions.prepare}
                      </Link>
                    );
                  }
                  return (
                    <Link key={key} className="btn btn-ghost btn-sm" href={routes.help(lang, turnPkg.slug)}>
                      {c.actions.help}
                    </Link>
                  );
                })}
              </div>
            </li>
            );
          })}
        </ol>
      )}

      <form
        className="companion-form"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(input);
        }}
      >
        <label className="kicker" htmlFor={`${uid}-input`}>
          {c.inputLabel}
        </label>
        <p id={`${uid}-personal-hint`} className="small">
          {c.inputPersonalHint}
        </p>
        <div className="companion-row">
          <input
            id={`${uid}-input`}
            className="companion-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={c.inputPlaceholder}
            aria-describedby={`${uid}-personal-hint`}
            autoComplete="off"
          />
          <button className="btn" type="submit" disabled={!input.trim() || aiPending}>
            {aiPending ? c.ai.pending : c.ask}
          </button>
        </div>
        <p className="small">{c.noPersonal}</p>
        <p className="small">{c.notStored}</p>
        <p className="small">{c.boundary.line}</p>

        {/* What a chatbot answer is, and is not (W8). The curated route and the
            optional AI route share the limits, so the statement sits above both. */}
        <section aria-labelledby="answer-boundary" className="answer-boundary">
          <p className="kicker" id="answer-boundary">
            {c.boundary.title}
          </p>
          <p className="small">{c.boundary.is}</p>
          <ul className="small">
            {c.boundary.isNot.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="small text-ink-3">{c.boundary.note}</p>
          <p className="small text-ink-3">{c.boundary.scope}</p>
        </section>

        {/* Optional speech input: browser dictation (local) + cloud recording. */}
        <div className="speech-row">
          {ctor ? (
            listening ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={stopDictation}>
                {c.speech.stop}
              </button>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={startDictation}>
                {c.speech.btn}
              </button>
            )
          ) : (
            <p className="small" role="status">
              {c.speech.unavailable}
            </p>
          )}
          {cloud.stt &&
            (recording ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={stopCloudRecording}>
                {c.cloud.stt.stop}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={transcribing}
                onClick={() => void startCloudRecording()}
              >
                {transcribing ? c.cloud.stt.sending : c.cloud.stt.btn}
              </button>
            ))}
          {listening && (
            <span className="small" role="status">
              {c.speech.listening}
            </span>
          )}
          {recording && (
            <span className="small" role="status">
              {c.cloud.stt.recording}
            </span>
          )}
          {transcribing && (
            <span className="small" role="status">
              {c.cloud.stt.sending}
            </span>
          )}
          {recordError && (
            <span className="small text-brick" role="status">
              {recordError}
            </span>
          )}
        </div>
        {transcript !== null && (
          <div className="sheet transcript">
            <label className="kicker" htmlFor={`${uid}-transcript`}>
              {c.speech.transcript}
            </label>
            <textarea
              id={`${uid}-transcript`}
              className="companion-input"
              rows={2}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
            />
            <div className="start-ctas">
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setInput(transcript);
                  setTranscript(null);
                  setNotice(c.speech.confirmed);
                }}
              >
                {c.speech.confirm}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setTranscript(null);
                  setNotice(c.speech.discarded);
                }}
              >
                {c.speech.discard}
              </button>
            </div>
            <p className="small">
              {transcriptSource === "cloud"
                ? cloud.stt === "greenpt"
                  ? c.cloud.stt.noteGreenpt
                  : c.cloud.stt.note
                : c.speech.note}
            </p>
          </div>
        )}

        {/* Disclosure gate: shown before the first use of each cloud feature. */}
        {pendingAction && (
          <div className="sheet companion-consent" role="dialog" aria-modal="true" aria-label={c.cloud.gate.title}>
            <p className="kicker">{c.cloud.gate.title}</p>
            <p className="small">{c.cloud.gate.intro}</p>
            <ul className="small scope-list">
              {pendingAction.kind === "ai" && cloud.chat === "greenpt" && (
                <li>
                  {c.cloud.gate.chatGreenpt} <GreenptPrivacyLink label={c.cloud.gate.chatGreenptPrivacy} />
                </li>
              )}
              {pendingAction.kind === "ai" && cloud.chat === "greenpt" && cloud.metis && <li>{c.cloud.gate.chatMetis}</li>}
              {pendingAction.kind === "ai" && cloud.chat === "custom" && <li>{c.cloud.gate.chatCustom}</li>}
              {pendingAction.kind === "stt" && (
                <li>{cloud.stt === "greenpt" ? c.cloud.gate.sttGreenpt : c.cloud.gate.stt}</li>
              )}
              {pendingAction.kind === "tts" && <li>{c.cloud.gate.tts}</li>}
            </ul>
            <div className="start-ctas">
              <button type="button" className="btn btn-sm" onClick={grantConsent}>
                {c.cloud.gate.confirm}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={denyConsent}>
                {c.cloud.gate.cancel}
              </button>
            </div>
          </div>
        )}

        {/* Optional AI: disclosed, off by default, unavailable when unconfigured. */}
        <div className="ai-row">
          {cloud.chat ? (
            <>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-pressed={aiOn}
                onClick={handleToggleAi}
              >
                {c.ai.toggle}
              </button>
              <span className="small">{aiOn ? c.ai.sendNote : c.ai.off}</span>
            </>
          ) : (
            <span className="small">{c.ai.unavailable}</span>
          )}
        </div>
        {cloud.chat && aiOn && <p className="small">{c.ai.note}</p>}
        {cloud.chat && aiOn && (
          <p className="small">
            {cloud.chat === "greenpt" ? c.cloud.gate.chatGreenpt : c.cloud.gate.chatCustom}
            {cloud.chat === "greenpt" && (
              <>
                {" "}
                <GreenptPrivacyLink label={c.cloud.gate.chatGreenptPrivacy} />
              </>
            )}
          </p>
        )}
        {cloud.chat === "greenpt" && cloud.metis && aiOn && <p className="small">{c.cloud.gate.chatMetis}</p>}
      </form>

      <div className="companion-footer">
        <p className="small" role="status">
          {notice}
        </p>
        {turns.length > 0 && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              stopSpeaking();
              clearTurns(contextKey);
              setNotice(c.cleared);
            }}
          >
            {c.clear}
          </button>
        )}
      </div>
    </section>
  );
}

function EvidenceList({
  evidence,
  pkg,
  lang,
  empty,
}: {
  evidence: ResolvedEvidence;
  pkg: EvidencePackage;
  lang: Lang;
  empty: string;
}) {
  const items = [
    ...evidence.claimIds.map((id) => resolveTarget(pkg, id, lang)),
    ...evidence.sourceIds.map((id) => resolveTarget(pkg, id, lang)),
  ];
  if (items.length === 0) return <p className="small">{empty}</p>;
  return (
    <ul className="scope-list">
      {items.map((target) => (
        <li key={target.id}>
          <span className="chip" data-kind={target.kind}>
            {target.label}
          </span>
        </li>
      ))}
    </ul>
  );
}
