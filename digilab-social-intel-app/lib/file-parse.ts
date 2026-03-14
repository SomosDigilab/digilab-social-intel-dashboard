import Papa from "papaparse";
import ExcelJS from "exceljs";
import type { RawRecord } from "@/types/social";
import { normalizeKey } from "@/lib/normalize";

function normalizeRowKeys(row: Record<string, unknown>): RawRecord {
  const out: RawRecord = {};
  Object.entries(row).forEach(([key, value]) => {
    const normalized =
      value === null || typeof value === "string" || typeof value === "number"
        ? value
        : String(value ?? "");
    out[normalizeKey(key)] = normalized;
  });
  return out;
}

function parseCsvText(text: string): RawRecord[] {
  const result = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: true,
    transformHeader: (header) => normalizeKey(header),
  });

  if (result.errors.length) {
    throw new Error(`CSV parse error: ${result.errors[0].message}`);
  }

  return result.data.map((row) => normalizeRowKeys(row));
}

async function parseXlsxBuffer(buffer: ArrayBuffer): Promise<RawRecord[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const worksheet = workbook.worksheets[0];
  if (!worksheet) return [];

  const headerRow = worksheet.getRow(1);
  const headerValues = Array.isArray(headerRow.values) ? headerRow.values.slice(1) : [];
  const headers = headerValues.map((value) => normalizeKey(String(value ?? "")));

  const rows: RawRecord[] = [];
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: RawRecord = {};
    headers.forEach((header, idx) => {
      const cell = row.getCell(idx + 1).value;
      if (!header) return;
      if (cell && typeof cell === "object" && "text" in cell) {
        record[header] = String((cell as { text?: string }).text ?? "");
      } else {
        record[header] = (cell as string | number | null | undefined) ?? "";
      }
    });
    rows.push(record);
  });

  return rows;
}

export async function parseTabularFile(file: File): Promise<RawRecord[]> {
  const ext = file.name.split(".").pop()?.toLowerCase();

  if (ext === "csv" || ext === "tsv") {
    const text = await file.text();
    return parseCsvText(text);
  }

  if (ext === "xlsx") {
    const buffer = await file.arrayBuffer();
    return parseXlsxBuffer(buffer);
  }

  throw new Error("Unsupported file type. Use CSV/TSV/XLSX.");
}
