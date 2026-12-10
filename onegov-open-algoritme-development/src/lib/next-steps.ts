/**
 * Concrete, numbered next steps for a resident after reading a gezag example.
 * Each step names one action; a step carries an official link only where the
 * link was fetched and confirmed (see help-links.ts). Zorgtoeslag keeps the
 * generic next text from the dictionary, so it has no entry here.
 */
import type { Domain, Lang } from "@/lib/evidence/types";
import { OFFICIAL_LINKS } from "@/lib/help-links";

export interface NextStep {
  text: string;
  /** Official link for this step; omitted where no verified link applies. */
  href?: string;
}

export interface NextSteps {
  steps: NextStep[];
  /** Closing line shown after the numbered steps. */
  closing: string;
}

function linkHref(id: string): string {
  const link = OFFICIAL_LINKS.find((l) => l.id === id);
  if (!link) throw new Error(`next-steps: unknown official link "${id}"`);
  return link.href;
}

const GEZAG: Record<Lang, NextSteps> = {
  nl: {
    steps: [
      {
        text: "Controleer uw gegevens. Vergelijk de feiten in deze uitleg met de Basisregistratie Personen (BRP) van uw gemeente. U kunt vragen uw eigen gegevens in te zien en te laten corrigeren.",
        href: linkHref("brp-inzage-correctie"),
      },
      {
        text: "Vraag de gemeente die u de brief stuurde om een feit te corrigeren of de uitkomst uit te leggen. Noem het kenmerk op de brief en vraag om de correctie of de uitleg schriftelijk.",
      },
      {
        text: "U kunt de gemeente vragen dat een mens het besluit opnieuw bekijkt. De uitleg van de Rijksdienst voor Identiteitsgegevens (RvIG) is informatie, geen besluit.",
      },
      {
        text: "Als u het niet eens bent met een besluit van de gemeente, kunt u bezwaar maken binnen zes weken na bekendmaking van het besluit (artikel 6:7 van de Algemene wet bestuursrecht, Awb). Uw bezwaar richt zich op het besluit van de gemeente, niet op de uitleg van de RvIG.",
        href: linkHref("rijksoverheid-bezwaar"),
      },
      {
        text: "Als de feiten hierboven overeenkomen met uw situatie en u geen vragen heeft, hoeft u niets te doen.",
      },
    ],
    closing: "Er wordt niets automatisch verstuurd.",
  },
  en: {
    steps: [
      {
        text: "Check your data. Compare the facts in this explanation with the population register (Basisregistratie Personen, BRP) of your municipality. You can ask to see and correct your own data.",
        href: linkHref("brp-inzage-correctie"),
      },
      {
        text: "Ask the municipality that sent you the letter to correct a fact or explain the outcome. Quote the reference on the letter and ask for the correction or the explanation in writing.",
      },
      {
        text: "You can ask the municipality to have a person review the decision. The explanation from the Rijksdienst voor Identiteitsgegevens (RvIG, Dutch Identity Agency) is information, not a decision.",
      },
      {
        text: "If you disagree with a decision of the municipality, you can object (bezwaar) within six weeks after the decision was announced (article 6:7 of the General Administrative Law Act, Awb). Your objection is against the municipality's decision, not against the RvIG explanation.",
        href: linkHref("rijksoverheid-bezwaar"),
      },
      {
        text: "If the facts above match your situation and you have no question, you do not need to do anything.",
      },
    ],
    closing: "Nothing is sent automatically.",
  },
};

/** Numbered next steps for a case, or null when the domain keeps its generic text. */
export function nextStepsFor(domain: Domain, lang: Lang): NextSteps | null {
  return domain === "gezag" ? GEZAG[lang] : null;
}
