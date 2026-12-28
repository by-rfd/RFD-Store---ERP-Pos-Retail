import * as XLSX from 'xlsx';

function ensureXlsxName(filename: string): string {
  const base = filename.replace(/\.(csv|xlsx|xls)$/i, '');
  return `${base}.xlsx`;
}

export function downloadExcelXlsx(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number>>,
  sheetName = 'Data',
): void {
  const aoa = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = headers.map((h, idx) => {
    const maxLen = Math.max(
      h.length,
      ...rows.slice(0, 100).map((r) => String(r[idx] ?? '').length),
    );
    return { wch: Math.min(42, Math.max(12, maxLen + 3)) };
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31) || 'Data');
  XLSX.writeFile(wb, ensureXlsxName(filename));
}

export function downloadExcelTemplateXlsx(
  filename: string,
  headers: string[],
  sampleRows: Array<Array<string | number>>,
  guideRows?: Array<Array<string | number>>,
): void {
  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.aoa_to_sheet([headers, ...sampleRows]);
  wsData['!cols'] = headers.map((h, idx) => {
    const maxLen = Math.max(
      h.length,
      ...sampleRows.map((r) => String(r[idx] ?? '').length),
    );
    return { wch: Math.min(42, Math.max(14, maxLen + 4)) };
  });
  XLSX.utils.book_append_sheet(wb, wsData, 'Template_Import');

  if (guideRows && guideRows.length > 0) {
    const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 24 }, { wch: 64 }];
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk');
  }

  XLSX.writeFile(wb, ensureXlsxName(filename));
}

export async function parseExcelOrCsvFile(file: File): Promise<string[][]> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || file.type === 'text/csv') {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    return lines.map((line) => {
      const cells: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if ((ch === ',' || ch === ';') && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    });
  }

  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const ws = wb.Sheets[firstSheet];
  const raw = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(ws, {
    header: 1,
    defval: '',
  });
  return raw
    .map((row) => row.map((cell) => String(cell ?? '').trim()))
    .filter((row) => row.some((c) => c.length > 0));
}
