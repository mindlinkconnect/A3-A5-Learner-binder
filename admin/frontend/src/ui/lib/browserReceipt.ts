/**
 * Printing a receipt without a receipt printer: the server lays the receipt out exactly as the printer would
 * (posReceipt), and the browser prints it on a narrow page from a hidden frame. Unlike a thermal printer, the
 * browser prints any script, so item names in Japanese, Arabic or Thai come out as typed.
 */
import QRCode from 'qrcode';

export type ReceiptLine = { s: string; bold: boolean; big: boolean; align: string; qr?: string | null };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** qrImages: a picture for each fiscal QR code's data (drawn beforehand, see qrImages) */
export function receiptHtml(lines: ReceiptLine[], title: string, qrImages: Record<string, string> = {}): string {
    const body = lines.map((l) => {
        if (l.qr) return qrImages[l.qr] ? `<div style="text-align:center"><img src="${qrImages[l.qr]}" alt="QR code" style="width:38mm;height:38mm"></div>` : '';
        const style = [l.bold && 'font-weight:700', l.big && 'font-size:1.6em', l.align !== 'left' && `text-align:${l.align === 'right' ? 'right' : 'center'}`].filter(Boolean).join(';');
        return `<div${style ? ` style="${style}"` : ''}>${esc(l.s) || '&nbsp;'}</div>`;
    }).join('');
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page { size: 80mm auto; margin: 4mm; }
body { margin: 0; font: 11px/1.35 ui-monospace, Menlo, Consolas, monospace; white-space: pre; color: #000; }
</style></head><body>${body}</body></html>`;
}

/** The receipt's QR codes as PNG data URLs */
export async function qrImages(lines: ReceiptLine[]): Promise<Record<string, string>> {
    const codes = [...new Set(lines.map((l) => l.qr).filter((q): q is string => !!q))];
    return Object.fromEntries(await Promise.all(codes.map(async (c) => [c, await QRCode.toDataURL(c, { width: 300, margin: 1, errorCorrectionLevel: 'M' })] as const)));
}

export function printHtml(html: string) {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(frame);
    const doc = frame.contentDocument!;
    doc.open(); doc.write(html); doc.close();
    setTimeout(() => {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        setTimeout(() => frame.remove(), 1000);
    }, 50);
}
