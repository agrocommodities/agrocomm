export type DocumentType = "CPF" | "CNPJ";

export type DocumentStatus =
  | { state: "empty" }
  | { state: "incomplete" | "valid" | "invalid"; type: DocumentType };

const CPF_LENGTH = 11;
const CNPJ_LENGTH = 14;

/** Strips the mask, keeping letters: CNPJs may be alphanumeric since 2026. */
export function normalizeDocument(value: string): string {
  return value.toUpperCase().replace(/[^0-9A-Z]/g, "");
}

/** Only CNPJs have letters or more than 11 characters. */
export function detectDocumentType(value: string): DocumentType {
  const document = normalizeDocument(value);
  return document.length > CPF_LENGTH || /[A-Z]/.test(document)
    ? "CNPJ"
    : "CPF";
}

/** Progressive mask, safe to apply on every keystroke. */
export function formatDocument(value: string): string {
  const document = normalizeDocument(value).slice(0, CNPJ_LENGTH);
  const separators: Record<number, string> =
    detectDocumentType(document) === "CPF"
      ? { 3: ".", 6: ".", 9: "-" }
      : { 2: ".", 5: ".", 8: "/", 12: "-" };
  return [...document]
    .map((char, index) => (separators[index] ?? "") + char)
    .join("");
}

/** Modulo 11 check digit, with weights cycling from 2 to maxWeight. */
function checkDigit(base: string, maxWeight: number): number {
  let sum = 0;
  let weight = 2;
  for (let i = base.length - 1; i >= 0; i--) {
    // ASCII code minus 48: digits keep their value, A = 17, B = 18...
    sum += (base.charCodeAt(i) - 48) * weight;
    weight = weight === maxWeight ? 2 : weight + 1;
  }
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

function hasValidCheckDigits(document: string, maxWeight: number): boolean {
  if (/^(.)\1+$/.test(document)) return false;
  const base = document.slice(0, -2);
  const first = checkDigit(base, maxWeight);
  const second = checkDigit(`${base}${first}`, maxWeight);
  return document.endsWith(`${first}${second}`);
}

export function validateDocument(value: string): DocumentStatus {
  const document = normalizeDocument(value);
  if (!document) return { state: "empty" };

  const type = detectDocumentType(document);
  const length = type === "CPF" ? CPF_LENGTH : CNPJ_LENGTH;
  if (document.length < length) return { state: "incomplete", type };

  const valid =
    type === "CPF"
      ? /^\d{11}$/.test(document) && hasValidCheckDigits(document, 11)
      : /^[0-9A-Z]{12}\d{2}$/.test(document) &&
        hasValidCheckDigits(document, 9);
  return { state: valid ? "valid" : "invalid", type };
}
