// Turns files attached to a combo test run into what the backend accepts: text, or an image as base64.
// The PDF, Word and Excel readers are loaded only when such a file is attached.
export type RunFile = { name: string; mime: string; text?: string; data?: string };
const MAX_TEXT = 300_000; // backend limit per file
const MAX_IMAGE = 5 * 1024 * 1024;
const IMAGE = /^image\/(png|jpeg|webp|gif)$/;
const TEXT_EXT = /\.(json|jsonl|csv|tsv|md|markdown|txt|xml|ya?ml|html?|log|ini|toml|sql|js|mjs|ts|tsx|jsx|py|java|go|rs|c|cc|cpp|h|hpp|cs|php|rb|sh|ps1|css|scss|svg|env|conf)$/i;
export const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,.pdf,.docx,.xlsx,.xls,.ods,.csv,.tsv,.json,.jsonl,.md,.markdown,.txt,.xml,.yaml,.yml,.html,.log,.sql,text/*';
const clip = (text: string) => (text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 60)}\n\n[… cut here: the file has ${text.length} characters]` : text);
const base64 = (f: File) => new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
});
async function pdfText(f: File): Promise<string> {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
        const content = await (await doc.getPage(i)).getTextContent();
        pages.push(`[Page ${i}]\n${content.items.map((it) => ('str' in it ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('')}`);
    }
    const text = pages.join('\n\n');
    if (!text.replace(/\[Page \d+\]/g, '').trim()) throw new Error(`${f.name}: no text in this PDF (a scan?). Attach its pages as images instead`);
    return text;
}
async function docxText(f: File): Promise<string> {
    const mammoth = await import('mammoth');
    return (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value;
}
async function sheetText(f: File): Promise<string> {
    const XLSX = await import('xlsx');
    const book = XLSX.read(await f.arrayBuffer());
    return book.SheetNames.map((n) => `## Sheet: ${n}\n${XLSX.utils.sheet_to_csv(book.Sheets[n])}`).join('\n\n');
}
export async function readRunFile(f: File): Promise<RunFile> {
    const mime = f.type || 'application/octet-stream';
    if (IMAGE.test(mime)) {
        if (f.size > MAX_IMAGE) throw new Error(`${f.name}: images can be at most 5 MB`);
        return { name: f.name, mime, data: await base64(f) };
    }
    const ext = f.name.toLowerCase().split('.').pop();
    let text: string;
    if (ext === 'pdf' || mime === 'application/pdf') text = await pdfText(f);
    else if (ext === 'docx') text = await docxText(f);
    else if (ext === 'doc') throw new Error(`${f.name}: old .doc files can't be read, save it as .docx`);
    else if (ext === 'xlsx' || ext === 'xls' || ext === 'ods') text = await sheetText(f);
    else if (mime.startsWith('text/') || mime === 'application/json' || TEXT_EXT.test(f.name)) text = await f.text();
    else throw new Error(`${f.name}: can't read this kind of file yet`);
    return { name: f.name, mime, text: clip(text) };
}
