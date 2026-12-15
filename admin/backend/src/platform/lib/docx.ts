// A plain Word document (.docx) from a title, a few lines under it, and headed sections of text. Just the four parts
// Word needs, zipped with archiver; text is escaped, and characters XML can't hold are dropped.
import archiver from 'archiver';

export type DocxInput = { title: string; meta?: string[]; sections: { heading: string; body: string }[]; footer?: string };

const xml = (s: string) => s
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** One paragraph; single line breaks inside it stay line breaks. */
const para = (text: string, style?: string) =>
    `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ''}<w:r>${text.split('\n').map((l, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${xml(l)}</w:t>`).join('')}</w:r></w:p>`;
/** Paragraphs are separated by blank lines. */
const paras = (body: string, style?: string) => body.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => para(p, style)).join('');

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`;
const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Meta"><w:name w:val="Meta"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:color w:val="555555"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style>
</w:styles>`;

export function docxXml(d: DocxInput) {
    const body = [
        para(d.title, 'Title'),
        ...(d.meta ?? []).filter(Boolean).map((m) => para(m, 'Meta')),
        ...d.sections.flatMap((s) => [para(s.heading, 'Heading1'), paras(s.body)]),
        d.footer ? paras(d.footer, 'Meta') : '',
    ].join('');
    // US Letter with 1-inch margins.
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

export function buildDocx(d: DocxInput): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        const zip = archiver('zip', { zlib: { level: 9 } });
        const parts: Buffer[] = [];
        zip.on('data', (b: Buffer) => parts.push(b));
        zip.on('end', () => resolve(Buffer.concat(parts)));
        zip.on('error', reject);
        zip.append(CONTENT_TYPES, { name: '[Content_Types].xml' });
        zip.append(RELS, { name: '_rels/.rels' });
        zip.append(DOC_RELS, { name: 'word/_rels/document.xml.rels' });
        zip.append(STYLES, { name: 'word/styles.xml' });
        zip.append(docxXml(d), { name: 'word/document.xml' });
        zip.finalize().catch(reject);
    });
}
