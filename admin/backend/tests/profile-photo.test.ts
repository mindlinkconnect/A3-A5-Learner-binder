// Binder #56 profile photo: stored privately, recorded on the user, and shown only through a signed link that expires.
import { describe, expect, it, vi } from 'vitest';

const update = vi.fn(async (_: any) => ({}));
let ticket: any;
vi.mock('../src/platform/lib/prisma.js', () => ({ default: { user: { update, findUnique: vi.fn(async () => null) } } }));
vi.mock('../src/platform/lib/private-files.js', async (orig) => ({ ...(await orig<any>()), issueUploadTicket: (t: any) => { ticket = t; return { url: '/files/upload/x' }; } }));
const { storedPhoto, startPhotoUpload, photoUrl, photoRoute } = await import('../src/platform/core/auth/profile-photo.js');

describe('profile photo', () => {
    it('takes JPEG, PNG or WebP up to 8 MB, and records the stored file on the user', async () => {
        expect(() => startPhotoUpload({ id: 'ana' }, { size: 9 * 1024 * 1024, mime_type: 'image/jpeg' })).toThrow(/over 8 MB/);
        startPhotoUpload({ id: 'ana' }, { file_name: 'me.jpg', size: 1000, mime_type: 'image/jpeg' });
        expect(ticket.folder).toBe('profile/ana');
        expect(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'].map(ticket.accept)).toEqual([true, true, true, false, false]);
        await ticket.onStored({ storage_key: 'profile/ana/k1', mime_type: 'image/png', size: 1000 });
        expect(update.mock.calls[0][0]).toEqual({ where: { id: 'ana' }, data: { profile_image_path: 'pf:profile/ana/k1|image/png|1000' } });
    });
    it('reads back a stored photo, and leaves a provider picture or none alone', () => {
        expect(storedPhoto('pf:profile/ana/k1|image/png|1000')).toMatchObject({ storage_key: 'profile/ana/k1', mime_type: 'image/png', size: 1000 });
        expect(storedPhoto('https://avatars.example/ana.png')).toBeNull();
        expect(storedPhoto(null)).toBeNull();
    });
    it('shows a stored photo through a signed link, a provider picture as is, and nothing otherwise', () => {
        expect(photoUrl({ id: 'ana', profile_image_path: 'pf:k|image/png|1' }, 'ana')).toMatch(/^\/profile-photo\/ana\?u=ana&e=\d+&s=/);
        expect(photoUrl({ id: 'ana', profile_image_path: 'https://avatars.example/ana.png' }, 'ana')).toBe('https://avatars.example/ana.png');
        expect(photoUrl({ id: 'ana', profile_image_path: 'javascript:alert(1)' }, 'ana')).toBeNull();
        expect(photoUrl({ id: 'ana', profile_image_path: null }, 'ana')).toBeNull();
    });
    it('refuses an expired or forged link', async () => {
        const r: any = { status(n: number) { r.code = n; return r; }, type() { return r; }, send() { return r; } };
        await photoRoute({ params: { userId: 'ana' }, query: { u: 'ana', e: '1', s: 'x' } } as any, r);
        expect(r.code).toBe(403);
    });
});
