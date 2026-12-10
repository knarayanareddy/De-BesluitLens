/**
 * Official links used by the help page. Single source of truth so the copy
 * and the hrefs cannot drift apart; labels are bilingual via L10n.
 *
 * Verified domains (root paths only, to avoid brittle deep links):
 * - informatiepuntdigitaleoverheid.nl — national IDO service page (the memo's
 *   recommended practical digital-help route).
 * - juridischloket.nl — government-funded legal information desk (official
 *   domain; a previously used variant with an extra "e" after "lok" was a
 *   typo and does not resolve — never reintroduce it).
 * - rechtspraak.nl — official Dutch judiciary site.
 * - toeslagen.nl — official Dienst Toeslagen portal (general help/guidance).
 *
 * Deep links (each fetched and confirmed HTTP 200 with matching content):
 * - rijksoverheid.nl — objection Q&A (no domain: shown everywhere) and BRP
 *   inzage/aanpassen Q&A (gezag only).
 * - belastingdienst.nl — Dienst Toeslagen pages on reporting a change and on
 *   whether to object (zorgtoeslag only; toeslagen.nl redirects here).
 * wetten.overheid.nl (art. 6:7 Awb) is not linked: it could not be verified
 * from here (JavaScript bot challenge on every path).
 */
import type { L10n } from "@/lib/evidence/types";

export interface OfficialLink {
  id: string;
  href: string;
  label: L10n;
  /** Only show for this case domain; omitted means shown for every case. */
  domain?: "gezag" | "zorgtoeslag";
}

export const OFFICIAL_LINKS: OfficialLink[] = [
  {
    id: "ido",
    href: "https://www.informatiepuntdigitaleoverheid.nl/",
    label: {
      nl: "Informatiepunt Digitale Overheid (IDO)",
      en: "Information Point for Digital Government (IDO)",
    },
  },
  {
    id: "juridisch-loket",
    href: "https://www.juridischloket.nl/",
    label: { nl: "Juridisch Loket", en: "Juridisch Loket (legal information desk)" },
  },
  {
    id: "rechtspraak",
    href: "https://www.rechtspraak.nl/",
    label: { nl: "Rechtspraak.nl", en: "Rechtspraak.nl (judiciary)" },
  },
  {
    id: "toeslagen",
    href: "https://www.toeslagen.nl/",
    label: { nl: "Toeslagen.nl (Dienst Toeslagen)", en: "Toeslagen.nl (Dienst Toeslagen)" },
    domain: "zorgtoeslag",
  },
  {
    id: "rijksoverheid-bezwaar",
    href: "https://www.rijksoverheid.nl/documenten/vraag-en-antwoord/bezwaar-en-beroep/bezwaar-tegen-beslissing-overheid",
    label: {
      nl: "Rijksoverheid: bezwaar maken tegen een beslissing",
      en: "Rijksoverheid: how to object to a government decision",
    },
  },
  {
    id: "brp-inzage-correctie",
    href: "https://www.rijksoverheid.nl/documenten/vraag-en-antwoord/privacy-en-persoonsgegevens/wie-mag-mijn-gegevens-in-de-basisregistratie-personen-brp-inzien",
    label: {
      nl: "Rijksoverheid: inzage en aanpassen van uw gegevens in de BRP",
      en: "Rijksoverheid: viewing and correcting your data in the BRP (Basic Registration of Persons)",
    },
    domain: "gezag",
  },
  {
    id: "toeslagen-wijziging",
    href: "https://www.belastingdienst.nl/wps/wcm/connect/bldcontentnl/belastingdienst/prive/toeslagen/wijzigingen_doorgeven/ik_wil_een_wijziging_doorgeven/ik-wil-een-wijziging-doorgeven",
    label: {
      nl: "Dienst Toeslagen: een wijziging doorgeven",
      en: "Dienst Toeslagen: reporting a change",
    },
    domain: "zorgtoeslag",
  },
  {
    id: "toeslagen-bezwaar",
    href: "https://www.belastingdienst.nl/wps/wcm/connect/nl/toeslagen/content/mijn-toeslag-klopt-niet",
    label: {
      nl: "Dienst Toeslagen: mijn toeslag klopt niet, moet ik bezwaar maken?",
      en: "Dienst Toeslagen: my allowance is wrong, do I need to object?",
    },
    domain: "zorgtoeslag",
  },
];
