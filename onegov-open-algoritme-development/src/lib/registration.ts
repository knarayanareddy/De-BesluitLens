import snapshot from "@/data/generated/register-snapshot.json";
import zorgSnapshot from "@/data/generated/register-snapshot-zorgtoeslag.json";
import type { L10n } from "./evidence/types";

/**
 * Faithful TypeScript adaptation of the starter's registration check
 * (vendor/onegov3-open-algoritme/tooling/openalgoritme/check.py + register.py).
 *
 * - Dutch messages are identical to the Python tool's; parity is asserted in tests/registration.test.ts
 *   against the output of the real Python tool (src/data/generated/registration-check.python.json).
 * - English messages are an authored adaptation.
 * - All 11 checks are FIELD-PRESENCE checks. They never judge whether a text is correct or sufficient.
 *   Substantive assessment is separate (HUMAN_ASSESSMENT) and always needs a person.
 */

export type RegStatus = "ok" | "ontbreekt" | "aandacht" | "handmatig";
export type RegRecord = Record<string, unknown>;

export const SNAPSHOT = snapshot as unknown as {
  source: string;
  page: string;
  retrieved: string;
  sha256: string;
  record: RegRecord & { name: string; organization: string; lars: string; contact_email: string | null };
};

/**
 * Second snapshot: the Zorgtoeslag registration (LARS 39548375), fetched from the
 * same public API endpoint on 10 December 2026 and stored unmodified, exactly like
 * the Gezag snapshot. Same checks, same labels, same honesty rules: these are
 * field-presence checks on one public record, nothing more.
 */
export const ZORG_SNAPSHOT = zorgSnapshot as unknown as {
  source: string;
  page: string;
  retrieved: string;
  sha256: string;
  record: RegRecord & { name: string; organization: string; lars: string; contact_email: string | null };
};

export type Snapshot = typeof SNAPSHOT;

export const AS_OF = "2026-12-07";
const MAX_AGE_DAYS = 365;
const MONTHS_NL = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const FIELD_LABELS: Record<string, L10n> = {
  contact_email: { nl: "Contactgegevens", en: "Contact details" },
  goal: { nl: "Doel en impact", en: "Goal and impact" },
  human_intervention: { nl: "Menselijke tussenkomst", en: "Human intervention" },
  lawful_basis: { nl: "Wettelijke basis", en: "Legal basis" },
  lawful_basis_grouping: { nl: "Links naar wettelijke basis", en: "Links to legal basis" },
  impacttoetsen_grouping: { nl: "Impacttoetsen", en: "Impact assessments" },
  source_data: { nl: "Gegevens", en: "Data" },
  source_data_grouping: { nl: "Links naar gegevensbronnen", en: "Links to data sources" },
  methods_and_models: { nl: "Technische werking", en: "Technical operation" },
  publiccode: { nl: "Link naar broncode", en: "Link to source code" },
  description_short: { nl: "description_short", en: "description_short" },
  decision_making_process: { nl: "decision_making_process", en: "decision_making_process" },
  impact: { nl: "impact", en: "impact" },
  objection_procedure: { nl: "objection_procedure", en: "objection_procedure" },
  create_dt: { nl: "create_dt", en: "create_dt" },
};
const labelNl = (f: string) => (FIELD_LABELS[f]?.nl && FIELD_LABELS[f].nl !== f ? `${FIELD_LABELS[f].nl} (${f})` : f);
const labelEn = (f: string) => (FIELD_LABELS[f]?.en && FIELD_LABELS[f].en !== f ? `${FIELD_LABELS[f].en} (${f})` : f);

/** Public page of a registration, built the way register.py does (org_id/lars/slug). */
export function pageUrl(record: RegRecord): string {
  const slug = String(record.name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `https://algoritmes.overheid.nl/nl/algoritme/${String(record.org_id ?? "")}/${String(record.lars ?? "")}/${slug}`;
}

export function isEmpty(v: unknown): boolean {
  return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
}
export function isUrl(v: unknown): boolean {
  return typeof v === "string" && /^https?:\/\/\S+$/.test(v.trim());
}
type Link = { title?: string | null; link?: string | null };
function links(record: RegRecord, field: string): Link[] {
  const v = record[field];
  return Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Link[]) : [];
}

function decodeEntities(s: string): string {
  return s
    .replace(/&nbsp;/g, "\u00a0")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}
export function htmlToText(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  let t = value.replace(/\u00a0/g, " ");
  t = t.replace(/<br\s*\/?>/gi, "\n").replace(/<li[^>]*>/gi, "\n- ").replace(/<\/li>/gi, "").replace(/<\/(p|div|ul|ol)>/gi, "\n");
  t = decodeEntities(t.replace(/<[^>]+>/g, ""));
  const out: string[] = [];
  for (const raw of t.split(/\r?\n/)) {
    const line = raw.replace(/[ \t]+/g, " ").trim();
    if (line || (out.length && out[out.length - 1])) out.push(line);
  }
  return out.join("\n").trim();
}
export function fieldText(record: RegRecord, field: string): string {
  const v = record[field];
  if (isEmpty(v)) return "";
  if (Array.isArray(v)) {
    return v
      .map((item) => {
        if (item && typeof item === "object") {
          const { title = "", link = "" } = item as Link;
          return title && link ? `${title}: ${link}` : title || link || "";
        }
        return String(item);
      })
      .join("\n");
  }
  if (typeof v === "string") return htmlToText(v);
  return String(v);
}

function dutchDate(d: Date): string {
  return `${d.getUTCDate()} ${MONTHS_NL[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
function englishDate(d: Date): string {
  return `${d.getUTCDate()} ${MONTHS_EN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
const dayStart = (iso: string) => {
  const d = new Date(iso);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
const names = (m: (f: string) => string, fs: string[]) => fs.map(m).join(", ");
const titleOrLink = (g: Link) => g.title || g.link || "";

interface CheckDef {
  id: string;
  question: L10n;
  fields: string[];
  run: (r: RegRecord, today: Date) => { status: RegStatus; nl: string; en: string };
}
const res = (status: RegStatus, nl: string, en: string) => ({ status, nl, en });
const emptyOf = (r: RegRecord, ...fs: string[]) => fs.filter((f) => isEmpty(r[f]));

export const CHECKS: CheckDef[] = [
  {
    id: "R01",
    question: { nl: "Wat doet het algoritme?", en: "What does the algorithm do?" },
    fields: ["description_short", "goal"],
    run: (r) => {
      const m = emptyOf(r, "description_short", "goal");
      return m.length
        ? res("ontbreekt", `Niet ingevuld: ${names(labelNl, m)}.`, `Not filled in: ${names(labelEn, m)}.`)
        : res("ok", "Korte omschrijving en doel zijn beschreven.", "A short description and the goal are described.");
    },
  },
  {
    id: "R02",
    question: { nl: "Welke gegevens gebruikt het?", en: "Which data does it use?" },
    fields: ["source_data"],
    run: (r) => {
      // Deliberately differs from the starter's Python tool (which counts lines) for list markup: an intro sentence is not a data item.
      const items = typeof r.source_data === "string" ? (r.source_data.match(/<li[\s>]/gi) ?? []).length : 0;
      const n = items || fieldText(r, "source_data").split("\n").filter((l) => l.trim()).length;
      return n
        ? res("ok", `${n} gegevens genoemd.`, `${n} data items named.`)
        : res("ontbreekt", "Er staat niet in welke gegevens het algoritme gebruikt.", "The register does not say which data the algorithm uses.");
    },
  },
  {
    id: "R03",
    question: { nl: "Waar komen die gegevens vandaan?", en: "Where does that data come from?" },
    fields: ["source_data_grouping"],
    run: (r) => {
      const g = links(r, "source_data_grouping");
      if (!g.length) return res("ontbreekt", "Geen bron van de gegevens genoemd.", "No source of the data named.");
      const noUrl = g.filter((x) => !isUrl(x.link)).map((x) => x.title || "?");
      if (noUrl.length) return res("aandacht", `Bron zonder link: ${noUrl.join(", ")}.`, `Source without a link: ${noUrl.join(", ")}.`);
      const t = g.map(titleOrLink).join(", ");
      return res("ok", `${t}.`, `${t}.`);
    },
  },
  {
    id: "R04",
    question: { nl: "Op welke wettelijke grondslag?", en: "On which legal basis?" },
    fields: ["lawful_basis", "lawful_basis_grouping"],
    run: (r) => {
      if (isEmpty(r.lawful_basis)) return res("ontbreekt", "Geen wettelijke grondslag beschreven.", "No legal basis described.");
      const urls = links(r, "lawful_basis_grouping").filter((x) => isUrl(x.link));
      if (!urls.length)
        return res("aandacht", "Grondslag beschreven, maar zonder link naar de regeling.", "Legal basis described, but without a link to the regulation.");
      const t = urls.map(titleOrLink).join(", ");
      return res("ok", `Grondslag met link: ${t}.`, `Legal basis with link: ${t}.`);
    },
  },
  {
    id: "R05",
    question: { nl: "Zijn de regels en de code openbaar?", en: "Are the rules and the code public?" },
    fields: ["methods_and_models", "publiccode"],
    run: (r) => {
      const code = isUrl(r.publiccode);
      const text = !isEmpty(r.methods_and_models);
      if (code && text)
        return res("ok", `Werking beschreven, broncode openbaar: ${String(r.publiccode)}`, `Operation described, source code public: ${String(r.publiccode)}`);
      if (code || text)
        return res("aandacht", `Alleen ${code ? "de broncode" : "een beschrijving van de werking"}.`, `Only ${code ? "the source code" : "a description of the operation"}.`);
      return res("ontbreekt", "Geen beschrijving van de werking en geen link naar de broncode.", "No description of the operation and no link to the source code.");
    },
  },
  {
    id: "R06",
    question: { nl: "Voor welke besluiten wordt de uitkomst gebruikt?", en: "Which decisions is the outcome used for?" },
    fields: ["decision_making_process", "impact", "goal"],
    run: (r) => {
      const filled = ["decision_making_process", "impact"].filter((f) => !isEmpty(r[f]));
      if (filled.length) return res("ok", `Beschreven in ${names(labelNl, filled)}.`, `Described in ${names(labelEn, filled)}.`);
      return res(
        "handmatig",
        "Geen apart veld ingevuld (decision_making_process, impact). Lees Doel en impact (goal) na: staat erin voor welke besluiten de uitkomst wordt gebruikt?",
        "No separate field filled in (decision_making_process, impact). A person has to read Goal and impact (goal): does it say which decisions the outcome is used for?",
      );
    },
  },
  {
    id: "R07",
    question: { nl: "Kijkt er een mens mee, en wie beslist?", en: "Does a person look along, and who decides?" },
    fields: ["human_intervention"],
    run: (r) =>
      isEmpty(r.human_intervention)
        ? res("ontbreekt", "Niet beschreven of er een mens meekijkt en wie het besluit neemt.", "Not described whether a person looks along and who takes the decision.")
        : res("ok", "Menselijke tussenkomst is beschreven.", "Human intervention is described."),
  },
  {
    id: "R08",
    question: { nl: "Wat kan een inwoner doen als de uitkomst niet klopt?", en: "What can a resident do if the outcome is wrong?" },
    fields: ["objection_procedure"],
    run: (r) =>
      isEmpty(r.objection_procedure)
        ? res(
            "ontbreekt",
            "Geen route voor inwoners beschreven om een uitkomst aan te vechten of een gegeven te laten verbeteren (objection_procedure is leeg).",
            "No route described for residents to contest an outcome or have a data item corrected (objection_procedure is empty).",
          )
        : res("ok", "Bezwaarprocedure is beschreven.", "An objection procedure is described."),
  },
  {
    id: "R09",
    question: { nl: "Zijn de impacttoetsen in te zien?", en: "Can the impact assessments be inspected?" },
    fields: ["impacttoetsen_grouping"],
    run: (r) => {
      const g = links(r, "impacttoetsen_grouping");
      if (!g.length) return res("ontbreekt", "Geen impacttoetsen genoemd (bijvoorbeeld DPIA of IAMA).", "No impact assessments named (for example DPIA or IAMA).");
      const closed = g.filter((x) => !isUrl(x.link));
      if (closed.length) {
        const t = closed.map((x) => `${x.title} (${x.link})`).join("; ");
        return res("aandacht", `Niet openbaar: ${t}.`, `Not public: ${t}.`);
      }
      const t = g.map(titleOrLink).join(", ");
      return res("ok", `Openbaar: ${t}.`, `Public: ${t}.`);
    },
  },
  {
    id: "R10",
    question: { nl: "Is de registratie actueel?", en: "Is the registration up to date?" },
    fields: ["create_dt"],
    run: (r, today) => {
      const stamp = r.create_dt;
      if (typeof stamp !== "string" || !stamp) return res("handmatig", "Datum van de laatste wijziging onbekend.", "Date of the last change unknown.");
      const changed = dayStart(stamp);
      const age = Math.round((today.getTime() - changed.getTime()) / 86_400_000);
      const nl = `Laatst gewijzigd op ${dutchDate(changed)}`;
      const en = `Last changed on ${englishDate(changed)}`;
      if (age > MAX_AGE_DAYS)
        return res("aandacht", `${nl}, ${age} dagen voor ${dutchDate(today)}: meer dan een jaar niet bijgewerkt.`, `${en}, ${age} days before ${englishDate(today)}: not updated for more than a year.`);
      return res("ok", `${nl}.`, `${en}.`);
    },
  },
  {
    id: "R11",
    question: { nl: "Bij wie kan iemand terecht met vragen?", en: "Who can someone contact with questions?" },
    fields: ["contact_email"],
    run: (r) =>
      isEmpty(r.contact_email)
        ? res("ontbreekt", "Geen contactgegevens.", "No contact details.")
        : res("ok", `Contact: ${String(r.contact_email)}`, `Contact: ${String(r.contact_email)}`),
  },
];

export interface Finding {
  id: string;
  question: L10n;
  fields: string[];
  status: RegStatus;
  message: L10n;
  /** the text of the registration fields this check looked at (for source evidence) */
  evidence: { field: string; label: L10n; text: string }[];
}

export function runChecks(record: RegRecord = SNAPSHOT.record, asOf: string = AS_OF, confirmed: string[] = []): Finding[] {
  const today = new Date(`${asOf}T00:00:00Z`);
  return CHECKS.map((c) => {
    let { status, nl, en } = c.run(record, today);
    if (status === "handmatig" && confirmed.includes(c.id)) {
      status = "ontbreekt";
      nl = "Niet gevonden in de registratie (handmatig beoordeeld).";
      en = "Not found in the register (assessed manually).";
    }
    return {
      id: c.id,
      question: c.question,
      fields: c.fields,
      status,
      message: { nl, en },
      evidence: c.fields.map((f) => ({
        field: f,
        label: FIELD_LABELS[f] ?? { nl: f, en: f },
        text: fieldText(record, f),
      })),
    };
  });
}

export function summarize(findings: Finding[]): Record<RegStatus, string[]> {
  const s: Record<RegStatus, string[]> = { ok: [], ontbreekt: [], aandacht: [], handmatig: [] };
  for (const f of findings) s[f.status].push(f.id);
  return s;
}

/** Draft message to the owner. NEVER sent. NL text mirrors the starter's `melding`. */
/**
 * Text for people: the API reports an empty nested field as `(null)` (see R09).
 * The check keeps that wording so it can be compared with the Python tool, but
 * anything a person reads — a draft, a status line — names it in words.
 */
export function humanize(message: string): string {
  return message
    .replace(/\(null\)/g, "(niet opgegeven)")
    .replace(/\bundefined\b/g, "(niet opgegeven)")
    .replace(/\bnull\b/g, "(niet opgegeven)");
}

export function draftMessage(findings: Finding[], lang: "nl" | "en", record = SNAPSHOT.record): string {
  const missing = findings.filter((f) => f.status === "ontbreekt");
  const weak = findings.filter((f) => f.status === "aandacht");
  const unread = findings.filter((f) => f.status === "handmatig");
  const q = (f: Finding) => `- ${f.question[lang]} ${humanize(f.message[lang])}`;
  const page = pageUrl(record) || SNAPSHOT.source;
  if (lang === "nl") {
    const lines = [
      `Aan: ${record.contact_email || "(geen contactgegevens in de registratie)"}`,
      `Onderwerp: Aanvulling registratie '${record.name}' (LARS ${record.lars})`,
      "",
      "Beste beheerder van deze algoritmeregistratie,",
      "",
      "Bij een besluit willen we uitleggen welke rol dit algoritme speelde. Daarvoor gebruiken we de registratie in het Algoritmeregister. " +
        (missing.length ? "Deze informatie ontbreekt nog:" : "We hebben geen ontbrekende informatie gevonden."),
      "",
      ...missing.map(q),
    ];
    if (weak.length) lines.push("", "Deze punten vragen aandacht:", "", ...weak.map(q));
    lines.push("", `Registratie: ${page}`, "", "CONCEPT. Opgesteld door de registratiecheck van de startrepository govtechnl/onegov3-open-algoritme. Er is niets verstuurd.");
    if (unread.length)
      lines.push("", "---", "Nog door een mens te beoordelen, niet in dit bericht opgenomen (nog door een mens te bevestigen):", ...unread.map((f) => `- ${f.id} ${f.question.nl} ${humanize(f.message.nl)}`));
    return lines.join("\n");
  }
  const lines = [
    `To: ${record.contact_email || "(no contact details in the register)"}`,
    `Subject: Addition to the registration '${record.name}' (LARS ${record.lars})`,
    "",
    "Dear maintainer of this algorithm registration,",
    "",
    "When a decision is made we want to explain what role this algorithm played. For that we use the registration in the Algoritmeregister. " +
      (missing.length ? "This information is still missing:" : "We found no missing information."),
    "",
    ...missing.map(q),
  ];
  if (weak.length) lines.push("", "These points need attention:", "", ...weak.map(q));
  lines.push("", `Registration: ${page}`, "", "DRAFT. Prepared by the registration check adapted from the starter repository govtechnl/onegov3-open-algoritme. Nothing has been sent.");
  if (unread.length)
    lines.push("", "---", "Still to be assessed by a person, not included in this message (confirm if it is really missing):", ...unread.map((f) => `- ${f.id} ${f.question.en} ${humanize(f.message.en)}`));
  return lines.join("\n");
}

/** Substantive human assessment. Not automated; the app only records a local, demo-labelled judgement. */
export interface HumanItem {
  id: string;
  title: L10n;
  text: L10n;
  fields: string[];
  relatesTo?: string; // check id this can confirm
}
export const HUMAN_ASSESSMENT: HumanItem[] = [
  {
    id: "H-R06",
    relatesTo: "R06",
    fields: ["goal", "impact", "decision_making_process"],
    title: { nl: "R06 — welke besluiten gebruiken de uitkomst?", en: "R06 — which decisions use the outcome?" },
    text: {
      nl: "Doel en impact beschrijft de doelen van de BRP-API-algoritmes in het algemeen (dataminimalisatie, minder fouten, transparantie, lagere kosten). Het noemt de besluiten die de gezag-uitkomst gebruiken niet, zoals een reisdocument voor een minderjarige. De starter markeert dit als lacune (momentopname 24 november 2026).",
      en: "Goal and impact describes the goals of the BRP API algorithms in general (data minimisation, fewer errors, transparency, lower costs). It does not name the decisions that use the gezag outcome, such as a travel document for a minor. The starter marks this as a gap (snapshot 24 November 2026).",
    },
  },
  {
    id: "H-ROUTES",
    fields: ["human_intervention", "risks"],
    title: { nl: "Routes in de tekst zijn voor organisaties, niet voor inwoners", en: "Routes in the text are for organisations, not residents" },
    text: {
      nl: "Menselijke tussenkomst en Risicobeheer beschrijven de mogelijkheden van de afnemende organisatie: afwijken van het antwoord en twijfel melden bij RvIG (terugmelding). Geen van beide vertelt een inwoner waar hij terechtkan.",
      en: "Human intervention and Risk management describe the user organisation's options: depart from the answer and report doubts to RvIG (terugmelding). Neither tells a resident where to go.",
    },
  },
  {
    id: "H-OTHER",
    fields: ["proportionality"],
    title: { nl: "Een zin over een ander algoritme", en: "A sentence about another algorithm" },
    text: {
      nl: "Afwegingen bevat een zin over ‘De informatievraag Leeftijd’. Het register noemt die als vergelijkbare registratie; de zin lijkt daaruit hergebruikt. Een check zou kunnen zoeken naar namen van andere algoritmes in een tekst.",
      en: "Proportionality contains a sentence about ‘De informatievraag Leeftijd’. The register lists that as a similar registration; the sentence looks reused from it. A check could look for names of other algorithms in a text.",
    },
  },
];

/** Things no field asks for yet (from the starter's docs): template candidates. */
export const NO_FIELD_YET: L10n[] = [
  { nl: "De mogelijke uitkomsten en wat ze betekenen. ‘Gezag niet te bepalen’ en ‘tijdelijk geen gezag’ vragen om uitleg en een vervolgstap.", en: "The possible outcomes and what they mean. ‘Gezag cannot be determined’ and ‘temporarily no gezag’ in particular need an explanation and a next step." },
  { nl: "De besluiten die de uitkomst gebruiken, en welke organisatie ze neemt.", en: "The decisions that use the outcome, and which organisation takes them." },
  { nl: "De versie van de regels op een bepaald moment (de registratie linkt naar de code, niet naar de versie die gold).", en: "The version of the rules at a given moment (the register links to the code, not to the version in use at the time)." },
  { nl: "Een route voor inwoners, los van de route voor afnemende organisaties.", en: "A route for residents, separate from the route for user organisations." },
];
