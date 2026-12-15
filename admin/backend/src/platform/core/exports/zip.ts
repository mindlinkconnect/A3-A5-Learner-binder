import archiver from 'archiver';

/** A zip of text files, by file name */
export async function zipFiles(files: Record<string, string>): Promise<Buffer> {
    const zip = archiver('zip', { zlib: { level: 9 } });
    const parts: Buffer[] = [];
    const done = new Promise<Buffer>((resolve, reject) => { zip.on('data', (b: Buffer) => parts.push(b)); zip.on('end', () => resolve(Buffer.concat(parts))); zip.on('error', reject); });
    for (const [name, body] of Object.entries(files)) zip.append(body, { name });
    await zip.finalize();
    return done;
}
