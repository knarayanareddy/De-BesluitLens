import type { Dict } from "@/lib/dict/nl";
import type { EvidenceBasis, ImplStatus, ReviewStatus, SourceKind } from "@/lib/evidence/types";

/** Source-kind chip: the kind is conveyed by text + marker shape + border style, never colour alone. */
export function KindChip({ kind, t, title }: { kind: SourceKind; t: Dict; title?: boolean }) {
  const k = t.kinds[kind];
  return (
    <span className="chip" data-kind={kind} title={title === false ? undefined : k.what}>
      {k.label}
    </span>
  );
}

export function BasisChip({ basis, t }: { basis: EvidenceBasis; t: Dict }) {
  const tone = basis === "not_established" ? "alert" : "quiet";
  return (
    <span className="chip" data-tone={tone}>
      {t.basis[basis]}
    </span>
  );
}

export function ReviewChip({ status, t }: { status: ReviewStatus; t: Dict }) {
  const tone = status === "needs_domain_review" ? "alert" : status.startsWith("demo") ? "demo" : "quiet";
  return (
    <span className="chip" data-tone={tone}>
      {t.reviewStatus[status]}
    </span>
  );
}

const IMPL_KIND: Record<ImplStatus, SourceKind | null> = {
  implemented: null,
  fixture_backed: "starter_fixture",
  actual_local_execution: "local_execution",
  synthetic: "synthetic_event",
  simulated: "fictional_decision",
  unavailable: "unavailable",
  future: "future",
};

export function ImplChip({ status, t }: { status: ImplStatus; t: Dict }) {
  const kind = IMPL_KIND[status];
  if (!kind) {
    return (
      <span className="chip" data-tone="ok">
        {t.impl[status]}
      </span>
    );
  }
  return (
    <span className="chip" data-kind={kind}>
      {t.impl[status]}
    </span>
  );
}

export function DemoChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="chip" data-tone="demo">
      {children}
    </span>
  );
}
