import ExcelJS from 'exceljs';
export type ExportFormat = 'csv' | 'xlsx' | 'pdf';
export interface ExportColumn {
    key: string;
    label: string;
    numeric?: boolean;
}
export interface ExportSection {
    title: string;
    rows: Record<string, unknown>[];
    totalRow?: Record<string, unknown>;
}
export interface TableData {
    title: string;
    subtitle?: string;
    columns: ExportColumn[];
    rows?: Record<string, unknown>[];
    sections?: ExportSection[];
    footerTotals?: Record<string, unknown>;
    /** Who took the file and when: on every PDF page, in the spreadsheet's header and footer, and the CSV's first line */
    watermark?: string;
}
export interface ExportResult {
    buffer: Buffer;
    mimeType: string;
    extension: string;
}
const toStr = (v: unknown): string => {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return String(v);
};
const toNum = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
};
const fmtNum = (v: unknown): string => {
    const n = toNum(v);
    return n === null ? toStr(v) : n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};
// A text cell starting with = + - @ (or tab / CR) would run as a formula when the CSV is opened in a spreadsheet:
// a leading apostrophe keeps it text (OWASP CSV injection). XLSX cells are written as strings, never formulas.
export const csvSafe = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
function generateCsv(data: TableData): Buffer {
    const esc = (v: string) => `"${csvSafe(v).replace(/"/g, '""')}"`;
    const line = (row: Record<string, unknown>) =>
        data.columns.map((c) => {
            const v = row[c.key];
            const n = c.numeric ? toNum(v) : null;
            return n !== null ? String(n) : esc(toStr(v));
        }).join(',');
    const lines: string[] = [...(data.watermark ? [esc(data.watermark)] : []), data.columns.map((c) => esc(c.label)).join(',')];
    if (data.sections) {
        for (const section of data.sections) {
            lines.push(esc(section.title));
            for (const row of section.rows) lines.push(line(row));
            if (section.totalRow) lines.push(line(section.totalRow));
        }
    }
    for (const row of data.rows ?? []) lines.push(line(row));
    if (data.footerTotals) lines.push(line(data.footerTotals));
    return Buffer.from(lines.join('\n'), 'utf-8');
}
async function generateXlsx(data: TableData): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet(data.title.slice(0, 31) || 'Report');
    ws.columns = data.columns.map((c) => ({
        key: c.key,
        width: Math.max(12, c.label.length + 4),
        style: c.numeric ? { numFmt: '#,##0.00' } : {},
    }));
    const addStyled = (row: Record<string, unknown>, bold = false) => {
        const r = ws.addRow(data.columns.map((c) => (c.numeric ? toNum(row[c.key]) : toStr(row[c.key]))));
        if (bold) r.font = { bold: true };
        return r;
    };
    if (data.watermark) {
        ws.headerFooter.oddHeader = `&R${data.watermark.replace(/&/g, '&&')}`;
        ws.headerFooter.oddFooter = `&L${data.watermark.replace(/&/g, '&&')}&R&P / &N`;
    }
    const title = ws.addRow([data.title]);
    if (data.watermark) ws.addRow([data.watermark]).font = { italic: true, size: 9, color: { argb: 'FF888888' } };
    title.font = { bold: true, size: 14 };
    if (data.subtitle) ws.addRow([data.subtitle]).font = { italic: true, size: 10 };
    ws.addRow([]);
    const header = ws.addRow(data.columns.map((c) => c.label));
    header.font = { bold: true };
    header.border = { bottom: { style: 'thin' } };
    if (data.sections) {
        for (const section of data.sections) {
            const sr = ws.addRow([section.title]);
            sr.font = { bold: true };
            for (const row of section.rows) addStyled(row);
            if (section.totalRow) addStyled(section.totalRow, true);
        }
    }
    for (const row of data.rows ?? []) addStyled(row);
    if (data.footerTotals) addStyled(data.footerTotals, true);
    const buf = await wb.xlsx.writeBuffer();
    return Buffer.from(buf as ArrayBuffer);
}
// pdfkit loads only for a PDF, so CSV and Excel exports work where it isn't installed.
async function generatePdf(data: TableData): Promise<Buffer> {
    const PDFDocument = await import('pdfkit' as string).then((m: any) => m.default ?? m).catch(() => {
        throw new Error('PDF export needs the pdfkit package; use Excel or CSV, or print the page');
    });
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ margin: 40, size: 'A4' });
        const chunks: Buffer[] = [];
        doc.on('data', (c: Buffer) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
        const left = 40;
        const pageWidth = doc.page.width - 80;
        const mark = () => {
            if (!data.watermark) return;
            const y = doc.y;
            doc.save().fontSize(7).fillColor('grey').text(data.watermark, left, doc.page.height - 30, { width: pageWidth, align: 'center', lineBreak: false }).restore();
            doc.y = y;
        };
        mark();
        doc.on('pageAdded', mark);
        const colWidth = Math.max(50, Math.floor(pageWidth / Math.max(data.columns.length, 1)));
        const ensureSpace = () => {
            if (doc.y > doc.page.height - 60) doc.addPage();
        };
        const drawRow = (row: Record<string, unknown>, opts: { bold?: boolean } = {}) => {
            ensureSpace();
            doc.font(opts.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
            const rowY = doc.y;
            data.columns.forEach((c, i) => {
                const raw = row[c.key];
                const text = c.numeric ? fmtNum(raw) : toStr(raw);
                doc.text(text.slice(0, 60), left + i * colWidth, rowY, {
                    width: colWidth - 6,
                    lineBreak: false,
                    align: c.numeric ? 'right' : 'left',
                });
            });
            doc.moveDown(0.5);
        };
        doc.fontSize(14).font('Helvetica-Bold').text(data.title, { align: 'center' });
        if (data.subtitle) doc.fontSize(9).font('Helvetica').fillColor('grey').text(data.subtitle, { align: 'center' });
        doc.fillColor('black').moveDown(0.5);
        const headerY = doc.y;
        doc.fontSize(8).font('Helvetica-Bold');
        data.columns.forEach((c, i) => {
            doc.text(c.label, left + i * colWidth, headerY, { width: colWidth - 6, lineBreak: false, align: c.numeric ? 'right' : 'left' });
        });
        doc.moveDown(0.3);
        doc.moveTo(left, doc.y).lineTo(left + pageWidth, doc.y).stroke();
        doc.moveDown(0.2);
        if (data.sections) {
            for (const section of data.sections) {
                ensureSpace();
                doc.font('Helvetica-Bold').fontSize(9).text(section.title, left, doc.y);
                doc.moveDown(0.3);
                for (const row of section.rows) drawRow(row);
                if (section.totalRow) drawRow(section.totalRow, { bold: true });
                doc.moveDown(0.3);
            }
        }
        for (const row of data.rows ?? []) drawRow(row);
        if (data.footerTotals) {
            doc.moveTo(left, doc.y).lineTo(left + pageWidth, doc.y).stroke();
            doc.moveDown(0.2);
            drawRow(data.footerTotals, { bold: true });
        }
        doc.moveDown(0.5);
        doc.fontSize(7).fillColor('grey').text(`Generated ${new Date().toISOString()}`, left);
        doc.end();
    });
}
export async function generateExport(data: TableData, format: ExportFormat): Promise<ExportResult> {
    switch (format) {
        case 'csv':
            return { buffer: generateCsv(data), mimeType: 'text/csv; charset=utf-8', extension: 'csv' };
        case 'xlsx':
            return {
                buffer: await generateXlsx(data),
                mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                extension: 'xlsx',
            };
        case 'pdf':
            return { buffer: await generatePdf(data), mimeType: 'application/pdf', extension: 'pdf' };
        default:
            throw new Error(`Unsupported export format "${format}"`);
    }
}
