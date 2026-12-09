/**
 * CSV export with protection against formula injection (CWE-1236):
 * cells starting with = + - @ tab or CR are prefixed with an apostrophe so
 * spreadsheet software treats them as text. Numbers are written raw.
 */

export type CsvCell = string | number | boolean | null | undefined | Date;

const DANGEROUS_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "true" : "false";
  let text = value instanceof Date ? value.toISOString() : value;
  if (DANGEROUS_PREFIX.test(text)) text = `'${text}`;
  if (/[",\n\r;]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(headers: string[], rows: CsvCell[][]): string {
  const lines = [headers.map(escapeCsvCell).join(","), ...rows.map((r) => r.map(escapeCsvCell).join(","))];
  // BOM so Excel opens UTF-8 (accents) correctly.
  return `﻿${lines.join("\r\n")}\r\n`;
}

export function centsToDecimal(cents: number): string {
  return (cents / 100).toFixed(2);
}
