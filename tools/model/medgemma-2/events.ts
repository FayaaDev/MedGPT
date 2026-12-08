export type Segment = { id: string; text: string };

const types = ["symptom", "encounter", "lab", "medication", "investigation", "imaging-report", "referral", "status"] as const;
const units = new Map(Object.entries({
  mg: ["mg", "ملغ", "مغ"], g: ["g", "غ"], "μg": ["μg", "mcg", "ميكروغرام"], "μg/puff": ["μg/puff", "mcg/puff", "ميكروغرام لكل بخة"],
  mL: ["mL", "مل"], L: ["L", "لتر"], IU: ["IU"], U: ["U"], "%": ["%", "٪"], mm: ["mm", "مم"], cm: ["cm", "سم"],
  kg: ["kg", "كغ"], "mg/dL": ["mg/dL"], "g/dL": ["g/dL"], "ng/mL": ["ng/mL"], "pg/mL": ["pg/mL"], "mmol/L": ["mmol/L"],
  "μmol/L": ["μmol/L"], "U/L": ["U/L"], "IU/L": ["IU/L"], "mIU/L": ["mIU/L"], "10^9/L": ["10^9/L", "× 109/L", "x 109/L"],
  "10^12/L": ["10^12/L", "× 1012/L", "x 1012/L"], mmHg: ["mmHg"], bpm: ["bpm", "beats/min", "نبضة/دقيقة"], "°C": ["°C"],
  "1": [""],
}));

export type Event = {
  id: string;
  type: typeof types[number];
  encounterDate: string | null;
  reportDate: string | null;
  visitLabel: string | null;
  label: string;
  wording: string;
  citationIds: string[];
  value?: number;
  unit?: string;
  studyAccession?: string;
  referralReason?: string;
  regimen?: string;
  ambiguousVisit?: boolean;
};

export function dateIsValid(value: unknown): value is string {
  if (typeof value !== "string" || !/^(?!0000)\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/.test(value)) return false;
  if (value.length !== 10) return true;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+date) && date.toISOString().startsWith(value);
}

export const normalize = (text: string) => text.normalize("NFKC").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
  .replace(/[٠-٩]/g, n => String(n.charCodeAt(0) - 0x660))
  .replace(/[۰-۹]/g, n => String(n.charCodeAt(0) - 0x6f0))
  .replace(/٫/g, ".")
  .replace(/\s+/g, " ").trim();

export function canonicalDates(evidence: string) {
  return normalize(evidence).replace(/\b(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4})\b/g,
    (_, d: string, m: string, y: string) => `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`)
    .replace(/\b(\d{4})\s*[-/.]\s*(\d{1,2})(?:\s*[-/.]\s*(\d{1,2}))?\b/g,
    (_, y: string, m: string, d?: string) => `${y}-${m.padStart(2, "0")}${d ? `-${d.padStart(2, "0")}` : ""}`);
}

export function dateInEvidence(date: string, text: string) {
  return new RegExp(`(?<!\\d)${date}(?!\\d)`).test(canonicalDates(text));
}

const regexLiteral = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function measurementInEvidence(value: number, unit: string, evidence: string) {
  const aliases = units.get(unit);
  if (!aliases) return false;
  const measures = aliases.map(regexLiteral).join("|");
  const number = String(value);
  const trailingZeros = number.includes(".") ? "0*" : "(?:\\.0+)?";
  return new RegExp(`(?<![\\d.−-])${regexLiteral(number)}${trailingZeros}(?!\\d|\\.\\d)\\s*(?:${measures})(?![\\p{L}/])`, "iu")
    .test(normalize(evidence));
}

export function validateEvents(output: unknown, original: { segments: Segment[] }): { events: Event[]; rejected: number } {
  if (!output || typeof output !== "object" || !("events" in output) || !Array.isArray(output.events) || output.events.length > 250) {
    throw new Error("Extractor did not return an event list");
  }
  const segments = new Map(original.segments.map(segment => [segment.id, segment]));
  const events: Event[] = [];
  for (const candidate of output.events) {
    const event = validateEvent(candidate, segments);
    if (event) events.push(event);
  }
  return { events, rejected: output.events.length - events.length };
}

function validateEvent(candidate: unknown, segments: Map<string, Segment>): Event | undefined {
  if (!candidate || typeof candidate !== "object") return;
  const row = candidate as Record<string, unknown>;
  const { type, encounterDate, reportDate, visitLabel, label, wording, citationIds, value, unit,
    studyAccession, referralReason, regimen, ambiguousVisit } = row;
  if (!types.includes(type as Event["type"]) ||
    (encounterDate !== null && !dateIsValid(encounterDate)) ||
    (reportDate !== null && !dateIsValid(reportDate)) ||
    (visitLabel !== null && (typeof visitLabel !== "string" || !visitLabel.trim() || visitLabel.length > 100)) ||
    typeof label !== "string" || !label.trim() || label.length > 100 ||
    typeof wording !== "string" || !wording.trim() || wording.length > 1500 ||
    !Array.isArray(citationIds) || !citationIds.length || citationIds.length > 20 ||
    !citationIds.every(id => typeof id === "string" && segments.has(id))) return;
  const ids: string[] = [...new Set<string>(citationIds)];
  const excerpts = ids.map(id => normalize(segments.get(id)!.text));
  const quote = normalize(wording);
  const evidence = excerpts.join(" ");
  if (!quote || !excerpts.some(text => text.includes(quote)) ||
    (visitLabel && !evidence.toLowerCase().includes(normalize(visitLabel).toLowerCase())) ||
    (encounterDate && !dateInEvidence(encounterDate, evidence)) ||
    (reportDate && !dateInEvidence(reportDate, evidence))) return;
  const hasMeasurement = typeof value === "number" && Number.isFinite(value) && typeof unit === "string" &&
    measurementInEvidence(value, unit, type === "lab" ? quote : evidence);
  if (type !== "lab" && (value !== undefined || unit !== undefined) && !hasMeasurement) return;
  if (studyAccession !== undefined && (type !== "imaging-report" || typeof studyAccession !== "string" ||
    !/^[A-Z0-9]{1,24}$/.test(studyAccession) || !new RegExp(`\\bSTUDY-${studyAccession}\\b`, "i").test(evidence))) return;
  if (referralReason !== undefined && (type !== "referral" || typeof referralReason !== "string" ||
    !normalize(referralReason) || !excerpts.some(text => text.includes(normalize(referralReason))))) return;
  if (regimen !== undefined && (type !== "medication" || typeof regimen !== "string" ||
    !normalize(regimen) || !excerpts.some(text => text.includes(normalize(regimen))))) return;
  if (ambiguousVisit !== undefined && (typeof ambiguousVisit !== "boolean" || (ambiguousVisit && encounterDate !== null))) return;
  const event: Event = {
    id: "", type: type as Event["type"], encounterDate, reportDate, visitLabel,
    label: label.trim(), wording: wording.trim(), citationIds: ids,
  };
  if (hasMeasurement) Object.assign(event, { value, unit });
  if (typeof studyAccession === "string") event.studyAccession = studyAccession;
  if (typeof referralReason === "string") event.referralReason = referralReason.trim();
  if (typeof regimen === "string") event.regimen = regimen.trim();
  if (ambiguousVisit) event.ambiguousVisit = true;
  event.id = Bun.hash(JSON.stringify([event, ids])).toString(16);
  return event;
}

