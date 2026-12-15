/** A photo sent as base64 from the browser, checked by its bytes: shared by every app that takes photos. */
export const MAX_PHOTO_BYTES = 1_500_000;
export const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
/** The image type from the file's first bytes, so a renamed file can't pass as a picture */
export function sniffImage(b: Buffer): keyof typeof TYPES | null {
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
    if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'webp';
    return null;
}
/** Decodes "data:image/…;base64,…" or bare base64 and checks it is a picture of a sensible size */
export function decodePhoto(data: string): { bytes: Buffer; ext: keyof typeof TYPES } {
    const b64 = data.replace(/^data:[^,]*,/, '');
    if (!/^[A-Za-z0-9+/=\s]+$/.test(b64)) throw new Error('The photo didn\'t come through — try again');
    const bytes = Buffer.from(b64, 'base64');
    if (bytes.length > MAX_PHOTO_BYTES) throw new Error('The photo is too big (at most 1.5 MB)');
    const ext = sniffImage(bytes);
    if (!ext) throw new Error('Use a JPEG, PNG or WebP photo');
    return { bytes, ext };
}
