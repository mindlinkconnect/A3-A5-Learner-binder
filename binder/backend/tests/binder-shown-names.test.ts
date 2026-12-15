// #56 The name learners and families see for staff: the one each chose ("Teacher Ana"), else first and last name.
import { describe, expect, it, vi } from 'vitest';

const findMany = vi.fn(async (_: any) => [
    { id: 'ana', first_name: 'Ana', last_name: 'Reyes', display_name: 'Teacher Ana', profile_image_path: 'pf:profile/ana/k1|image/png|1000' },
    { id: 'ben', first_name: 'Ben', last_name: 'Cruz', display_name: null, profile_image_path: null },
    { id: 'cy', first_name: 'Cy', last_name: 'Lim', display_name: '   ' },
]);
vi.mock('@tracker/platform/lib/prisma.js', () => ({ default: { user: { findMany } } }));
const { shownNames, shownPhotos } = await import('../src/modules/binder/service.js');

describe('names families see', () => {
    it('uses the chosen name, else the full name; a blank choice counts as none', async () => {
        const names = await shownNames(['ana', 'ben', 'cy', 'ana', null]);
        expect(Object.fromEntries(names)).toEqual({ ana: 'Teacher Ana', ben: 'Ben Cruz', cy: 'Cy Lim' });
        expect(findMany.mock.calls[0][0].where).toEqual({ id: { in: ['ana', 'ben', 'cy'] } });
    });
    it('asks nothing for no ids', async () => {
        findMany.mockClear();
        expect((await shownNames([null, undefined])).size).toBe(0);
        expect(findMany).not.toHaveBeenCalled();
    });
});

describe('teacher photos families see', () => {
    it("gives a link that works for this parent to each teacher's own photo, and nothing for a teacher without one", async () => {
        const photos = await shownPhotos(['ana', 'ben', null], 'parent1');
        expect(photos.get('ana')).toMatch(/^\/profile-photo\/ana\?u=parent1&e=\d+&s=/);
        expect(photos.get('ben')).toBeNull();
    });
});
