// Menu photos are shrunk in the browser before they are sent: a phone photo of 3–5 MB becomes a JPEG of about 100 KB.

/** The size that fits inside max × max, keeping the shape; never enlarges */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
    const scale = Math.min(1, max / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** Reads a picked or camera photo (turned upright) and returns it as a JPEG data URL at most `max` pixels across */
export async function shrinkPhoto(file: File, max = 800, quality = 0.82): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error('Choose a photo');
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
    if (!bitmap) throw new Error('This photo can\'t be read here — try a JPEG or PNG');
    const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser can\'t prepare the photo');
    // White behind a transparent PNG, since JPEG has no transparency
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    return canvas.toDataURL('image/jpeg', quality);
}
