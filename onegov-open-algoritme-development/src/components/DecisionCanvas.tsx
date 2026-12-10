"use client";
/**
 * Decision canvas: statement → evidence records (type, source, limitations).
 *
 * Native disclosure buttons (aria-expanded / aria-controls), keyboard and
 * screen-reader operable by construction, no colour- or hover-only meaning.
 * Wording never calls this an execution trace: the panel always states what a
 * card does and does not show.
 */
import { useState } from "react";
import type { EvidencePackage, Lang } from "@/lib/evidence/types";
import type { Dict } from "@/lib/dict/nl";
import { resolveTarget } from "@/lib/evidence/labels";
import { canvasClaims } from "@/lib/canvas";
import { DutchMark } from "./DutchMark";

export function DecisionCanvas({
  pkg,
  lang,
  t,
  onAsk,
}: {
  pkg: EvidencePackage;
  lang: Lang;
  t: Dict;
  onAsk: (question: string) => void;
}) {
  const c = t.resident.canvas;
  const claims = canvasClaims(pkg);
  const [openId, setOpenId] = useState<string | null>(claims[0]?.id ?? null);

  if (claims.length === 0) return <p className="small">{c.empty}</p>;

  return (
    <section className="canvas" aria-labelledby="canvas-title">
      <h2 id="canvas-title" className="display-sm text-[1.9rem]">
        {c.title}
      </h2>
      <p className="measure">{c.lede}</p>
      <p className="canvas-note" role="note">
        {c.notExecution}
      </p>
      <ul className="canvas-list">
        {claims.map((claim, i) => {
          const open = openId === claim.id;
          const panelId = `canvas-panel-${claim.id}`;
          const btnId = `canvas-btn-${claim.id}`;
          return (
            <li key={claim.id} className="canvas-item">
              <button
                type="button"
                className="canvas-btn"
                id={btnId}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpenId(open ? null : claim.id)}
              >
                <span className="canvas-num mono" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="sr-only">
                  {c.statementN.replace("{n}", String(i + 1)).replace("{total}", String(claims.length))}{" "}
                </span>
                <span><DutchMark text={claim.text[lang]} lang={lang} dutch={pkg.outcomes.map((o) => o.term.nl)} /></span>
              </button>
              {open && (
                <div className="canvas-panel sheet" id={panelId} role="region" aria-labelledby={btnId}>
                  <p className="canvas-statement"><DutchMark text={claim.text[lang]} lang={lang} dutch={pkg.outcomes.map((o) => o.term.nl)} /></p>
                  <dl className="canvas-meta">
                    <dt>{c.basisLabel}</dt>
                    <dd>
                      <span className="chip" data-tone={claim.basis === "not_established" ? "warn" : "ok"}>
                        {claim.basis.replace(/_/g, " ")}
                      </span>
                    </dd>
                    <dt>{c.evidenceLabel}</dt>
                    <dd>
                      {claim.links.length === 0 ? (
                        <span className="small">{t.companion.noEvidence}</span>
                      ) : (
                        <ul className="canvas-links">
                          {claim.links.map((l) => {
                            const target = resolveTarget(pkg, l.to, lang);
                            return (
                              <li key={`${l.type}-${l.to}`}>
                                <span className="chip" data-kind={target.kind}>
                                  {target.label}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </dd>
                    {claim.missing.length > 0 && (
                      <>
                        <dt>{c.cannotLabel}</dt>
                        <dd>
                          <ul className="canvas-links">
                            {claim.missing.map((m, i) => (
                              <li key={i}>
                                <span className="chip" data-tone="warn">
                                  {m[lang]}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </dd>
                      </>
                    )}
                    <dt>{t.companion.limitations}</dt>
                    <dd className="small">
                      {claim.limitations.length > 0
                        ? claim.limitations.map((l) => l[lang]).join(" · ")
                        : c.noLimitations}
                    </dd>
                  </dl>
                  <div className="canvas-actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => onAsk(claim.text[lang])}>
                      {c.askThis}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
