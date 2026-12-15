// Profile photo (Binder #56, every app's profile): uploaded through the private file store (encrypted at rest, scanned,
// typed by its bytes) and opened only through a signed link that expires. User.profile_image_path keeps either a
// sign-in provider's picture (a web address) or, for an uploaded photo, "pf:<storage key>|<type>|<size>".
import type { Request, Response } from 'express';
import prisma from '../../lib/prisma.js';
import { issueUploadTicket, linkValid, signedQuery, streamFile } from '../../lib/private-files.js';

const SCOPE = 'profile-photo';
const PREFIX = 'pf:';
const MAX_PHOTO = 8 * 1024 * 1024;

/** The stored photo behind a profile_image_path, or null for none or a provider's picture. */
export function storedPhoto(path: string | null | undefined) {
    if (!path?.startsWith(PREFIX)) return null;
    const [storage_key, mime_type, size] = path.slice(PREFIX.length).split('|');
    return storage_key && mime_type ? { storage_key, mime_type, size: Number(size) || 0, file_name: 'photo' } : null;
}

/** Checks the photo, then gives a one-time code to send its bytes with. The new photo replaces the old once stored. */
export function startPhotoUpload(user: { id: string }, input: { file_name?: unknown; mime_type?: unknown; size?: unknown }) {
    const size = Number(input?.size);
    if (size > MAX_PHOTO) throw new Error('The photo is over 8 MB. Choose a smaller one.');
    return issueUploadTicket({
        folder: `profile/${user.id}`, size, file_name: String(input?.file_name ?? 'photo').replace(/[\\/\0]/g, '_').slice(0, 255), declared: String(input?.mime_type ?? ''),
        accept: (mime) => ['image/jpeg', 'image/png', 'image/webp'].includes(mime), reject_message: 'Use a JPEG, PNG or WebP photo.',
        onStored: async (f) => {
            await prisma.user.update({ where: { id: user.id }, data: { profile_image_path: `${PREFIX}${f.storage_key}|${f.mime_type}|${f.size}` } });
            return { ok: true };
        },
    });
}

/** The address the signed-in user's own photo is shown from: a signed link (10 minutes), a provider's picture, or null. */
export function photoUrl(user: { id: string; profile_image_path?: string | null }, viewerId: string) {
    if (storedPhoto(user.profile_image_path)) return `/profile-photo/${user.id}?${signedQuery(SCOPE, user.id, viewerId)}`;
    return /^https?:\/\//.test(user.profile_image_path ?? '') ? user.profile_image_path! : null;
}

/** GET /profile-photo/:userId?u&e&s: the signed link is the credential (issued only to a signed-in viewer). */
export async function photoRoute(req: Request, res: Response) {
    const id = String(req.params.userId);
    if (!linkValid(SCOPE, id, req.query as Record<string, unknown>)) { res.status(403).type('text/plain').send('This link has expired.'); return; }
    const u = await prisma.user.findUnique({ where: { id }, select: { profile_image_path: true } });
    const f = storedPhoto(u?.profile_image_path);
    if (!f) { res.status(404).type('text/plain').send('No photo.'); return; }
    res.set('Cache-Control', 'private, max-age=600');
    await streamFile(res, f, false);
}
