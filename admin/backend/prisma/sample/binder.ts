// Education Binder: fictitious learners, a class with this account as its teacher, a quarter around today,
// and a few observation entries each, so A³, the class roster and the Quarters counts have something to show.
// Synthetic data only (docs/binder/README.md): never seed real learner records.
import { deflateSync } from 'node:zlib';
import { API, PASSWORD, call, section, day, isEntry, runApps, signIn, NeedsSeed, type Session } from './lib.js';
export async function binder(s: Session) {
    await section('Learners, a class and its roster', async () => (await call(s, '{ binderClasses }')).binderClasses.length > 0, async () => {
        const have = (await call(s, '{ binderLearners }')).binderLearners;
        const learner = async (first_name: string, last_name: string, learner_number: string, date_of_birth: string) =>
            have.find((x: any) => x.learner_number === learner_number)?.id
            ?? (await call(s, 'mutation($i: JSON!) { saveBinderLearner(input: $i) }', { i: { first_name, last_name, learner_number, date_of_birth, level_code: 'GENED', grade_label: 'Grade 2' } })).saveBinderLearner.id;
        const mia = await learner('Mia', 'Johnson', 'LN-1001', '2017-03-14');
        const leo = await learner('Leo', 'Garcia', 'LN-1002', '2016-09-02');
        const ava = await learner('Ava', 'Thompson', 'LN-1003', '2018-01-21');
        const { me } = await call(s, '{ me { id } }');
        const cls = (await call(s, 'mutation($i: JSON!) { saveBinderClass(input: $i) }', { i: { name: 'Grade 2 Maple', level_code: 'GENED', description: 'Homeroom' } })).saveBinderClass.id;
        await call(s, 'mutation($id: ID!, $l: [ID!]!) { setBinderClassLearners(id: $id, learner_ids: $l) }', { id: cls, l: [mia, leo, ava] });
        await call(s, 'mutation($id: ID!, $u: [ID!]!) { setBinderClassStaff(id: $id, user_ids: $u) }', { id: cls, u: [me.id] });
    });
    await section('A quarter and observation logs', async () => (await call(s, '{ binderTerms }')).binderTerms.length > 0, async () => {
        const { binderClasses, binderLearners } = await call(s, '{ binderClasses binderLearners }');
        const cls = binderClasses[0].id;
        const year = new Date().getFullYear();
        await call(s, 'mutation($i: JSON!) { saveBinderTerm(input: $i) }', { i: { school_year: `${year}-${year + 1}`, quarter: 2, theme: 'Community', starts_on: day(-45), ends_on: day(45) } });
        const log = (learner_id: string, offset: number, kind: string, rest: Record<string, unknown>) =>
            call(s, 'mutation($i: JSON!) { logBinderObservation(input: $i) }', { i: { learner_id, class_id: cls, observed_on: day(offset), subject: 'Math', kind, ...rest } });
        const sets = [[[4, 3, 3, 3], [3, 3, 3, 3], [4, 4, 3, 3]], [[3, 2, 2, 2], [3, 3, 2, 2], [2, 2, 3, 2]], [[3, 3, 3, 2], [4, 3, 4, 3], [3, 3, 3, 3]]];
        for (const [i, st] of binderLearners.entries()) {
            const [aptitude, attitude, academic] = sets[i % sets.length];
            await log(st.id, -14, 'formative', { observations: { attention: 'Mostly focused', participation: 'Contributes often', support_needed: 'Occasional' }, ratings: { attitude, academic }, points: 18, total: 20 });
            await log(st.id, -7, 'formative', { observations: { behavior: 'Self-regulated', peer_interaction: 'Collaborative' }, ratings: { aptitude, attitude } });
            await log(st.id, -1, 'summative', { ratings: { academic }, points: 35, total: 50, note: 'Unit test' });
        }
    });
    // An earlier quarter, closed, so the A³ trend has two bars and the Today page has a drop to flag: Mia's attitude
    // was 87.5 in Q1 and is 62.5 now (mockup #3 and #24: a strong learner who has gone quiet).
    await section('An earlier, closed quarter', async () => (await call(s, '{ binderTerms }')).binderTerms.some((t: any) => t.quarter === 1), async () => {
        const { binderClasses, binderLearners } = await call(s, '{ binderClasses binderLearners }');
        const year = new Date().getFullYear();
        const q1 = (await call(s, 'mutation($i: JSON!) { saveBinderTerm(input: $i) }', { i: { school_year: `${year}-${year + 1}`, quarter: 1, theme: 'Belonging', starts_on: day(-135), ends_on: day(-46) } })).saveBinderTerm;
        const earlier = [[[3, 3, 3, 3], [3, 3, 3, 3], [3, 3, 3, 3]], [[3, 3, 3, 2], [4, 4, 3, 3], [3, 3, 3, 3]], [[3, 2, 3, 2], [3, 3, 3, 3], [3, 3, 2, 3]]];
        for (const [i, st] of binderLearners.entries()) {
            const [aptitude, attitude, academic] = earlier[i % earlier.length];
            for (const [offset, kind] of [[-100, 'formative'], [-60, 'summative']] as const) {
                await call(s, 'mutation($i: JSON!) { logBinderObservation(input: $i) }', { i: { learner_id: st.id, class_id: binderClasses[0].id, observed_on: day(offset), subject: 'Literacy', kind, ratings: { aptitude, attitude, academic } } });
            }
        }
        await call(s, 'mutation($id: ID!) { lockBinderTerm(id: $id) }', { id: q1.id });
    });

    // The demo school: learners in all three levels, a class for each with its own teacher, and the counselor on two
    // learners' care team, so every account in seed-account.ts shows its own view (docs/binder/README.md §2). The owner
    // (binder@) hands Grade 2 Maple to its homeroom teacher, so from here on the owner sees counts, not learners' scores.
    const staff = async (login: string) => {
        try {
            const t = await signIn(login);
            return { ...t, id: (await call(t, '{ me { id } }')).me.id as string };
        } catch {
            throw new NeedsSeed(`${login}@ is missing: run npm run prisma:seed:account first`);
        }
    };
    const SCHOOL = [
        { name: 'Grade 2 Maple', level: 'GENED', grade: 'Grade 2', teacher: 'teacher', learners: [['Lia', 'Bautista', 'LN-1004', '2018-05-09'], ['Marco', 'Cruz', 'LN-1005', '2018-02-17'], ['Jae', 'Dizon', 'LN-1006', '2018-08-30'], ['Pia', 'Esguerra', 'LN-1007', '2017-12-04']] },
        { name: 'Casa Sunflower', level: 'CASA', grade: 'Casa 2', teacher: 'casaguide', learners: [['Sofia', 'Ramos', 'LN-2001', '2021-04-12'], ['Mateo', 'Villanueva', 'LN-2002', '2020-11-03'], ['Bea', 'Torres', 'LN-2003', '2021-01-25']] },
        { name: 'ILC Bridge', level: 'ILC', grade: 'ILC Primary', teacher: 'ilcteacher', learners: [['Nico', 'Aquino', 'LN-3001', '2016-06-15'], ['Elle', 'Santiago', 'LN-3002', '2017-03-08']] },
    ];
    const byNumber = async () => new Map<string, string>((await call(s, '{ binderLearners }')).binderLearners.map((l: any) => [l.learner_number, l.id]));

    await section('Learners in every level, with their teachers and counselor', async () => (await byNumber()).has('LN-3002'), async () => {
        const counselor = await staff('counselor');
        const teachers = Object.fromEntries(await Promise.all(SCHOOL.map(async (c) => [c.teacher, await staff(c.teacher)] as const)));
        const have = await byNumber();
        const classes: any[] = (await call(s, '{ binderClasses }')).binderClasses;
        for (const c of SCHOOL) {
            const ids: string[] = [];
            for (const [first_name, last_name, learner_number, date_of_birth] of c.learners) {
                ids.push(have.get(learner_number) ?? (await call(s, 'mutation($i: JSON!) { saveBinderLearner(input: $i) }', { i: { first_name, last_name, learner_number, date_of_birth, level_code: c.level, grade_label: c.grade } })).saveBinderLearner.id);
            }
            const found = classes.find((x) => x.name === c.name);
            const id = found?.id ?? (await call(s, 'mutation($i: JSON!) { saveBinderClass(input: $i) }', { i: { name: c.name, level_code: c.level } })).saveBinderClass.id;
            const kept = found ? (await call(s, 'query($id: ID!) { binderClass(id: $id) }', { id })).binderClass.learners.map((l: any) => l.learner_id) : [];
            await call(s, 'mutation($id: ID!, $l: [ID!]!) { setBinderClassLearners(id: $id, learner_ids: $l) }', { id, l: [...new Set([...kept, ...ids])] });
            await call(s, 'mutation($id: ID!, $u: [ID!]!) { setBinderClassStaff(id: $id, user_ids: $u) }', { id, u: [teachers[c.teacher].id] });
        }
        // Grace supports Lia (who has gone quiet) and Jae (asked to talk to a grown-up): mockup storyboard.
        const now = await byNumber();
        for (const n of ['LN-1004', 'LN-1006']) {
            await call(s, 'mutation($l: ID!, $m: JSON!) { setBinderCareTeam(learner_id: $l, members: $m) }', { l: now.get(n), m: [{ user_id: counselor.id, role: 'counselor' }] });
        }
    });

    await section('Entries from each teacher', async () => {
        const lia = (await byNumber()).get('LN-1004');
        return !!lia && (await call(await staff('teacher'), 'query($l: ID!) { binderObservations(learner_id: $l) }', { l: lia })).binderObservations.length > 0;
    }, async () => {
        const n = await byNumber();
        const log = async (t: Awaited<ReturnType<typeof staff>>, num: string, offset: number, kind: string, rest: Record<string, unknown>) => {
            const cls = (await call(t, '{ binderClasses }')).binderClasses[0].id;
            await call(t, 'mutation($i: JSON!) { logBinderObservation(input: $i) }', { i: { learner_id: n.get(num), class_id: cls, observed_on: day(offset), kind, ...rest } });
        };
        const ana = await staff('teacher'), ivy = await staff('ilcteacher');
        // Grade 2 Maple: Lia's attitude has slipped (mockup: 69 → 56), Pia is logged today, Jae has no entries yet.
        await log(ana, 'LN-1004', -10, 'formative', { subject: 'Science', observations: { attention: 'Sometimes distracted', participation: 'Contributes when asked' }, ratings: { aptitude: [4, 3, 3, 3], attitude: [3, 2, 2, 2], academic: [3, 3, 3, 3] } });
        await log(ana, 'LN-1004', -3, 'summative', { subject: 'Math', ratings: { academic: [4, 3, 3, 3] }, points: 18, total: 20, note: 'Strong quiz, quiet in group work' });
        await log(ana, 'LN-1005', -5, 'formative', { subject: 'Literacy', observations: { attention: 'Mostly focused', peer_interaction: 'Collaborative' }, ratings: { aptitude: [3, 3, 3, 2], attitude: [3, 3, 3, 3], academic: [3, 3, 3, 2] } });
        await log(ana, 'LN-1007', 0, 'formative', { subject: 'Math', observations: { attention: 'Fully focused', participation: 'Leads' }, ratings: { aptitude: [4, 4, 3, 4], attitude: [4, 3, 4, 4], academic: [4, 4, 3, 3] } });
        // Lia's Q1, when her attitude was higher: reopen the closed quarter, add it, close it again.
        const q1 = (await call(s, '{ binderTerms }')).binderTerms.find((t: any) => t.quarter === 1);
        if (q1) {
            if (q1.locked_at) await call(s, 'mutation($id: ID!) { reopenBinderTerm(id: $id) }', { id: q1.id });
            for (const offset of [-100, -60]) await log(ana, 'LN-1004', offset, 'formative', { subject: 'Literacy', ratings: { aptitude: [4, 3, 3, 3], attitude: [3, 3, 3, 2], academic: [3, 3, 3, 3] } });
            await call(s, 'mutation($id: ID!) { lockBinderTerm(id: $id) }', { id: q1.id });
        }
        // ILC Bridge: same strands and bands as General Education, counted as its own level. (Casa has work cycles, below.)
        const ilc: [string, number[]][] = [['LN-3001', [3, 2, 3, 2]], ['LN-3002', [3, 3, 3, 3]]];
        for (const [num, r] of ilc) for (const offset of [-6, -1]) await log(ivy, num, offset, 'formative', { subject: 'Literacy', observations: { support_needed: 'Frequent', participation: 'Contributes when asked' }, ratings: { aptitude: r, attitude: r, academic: r } });
    });

    // Kid mode (#6, #112, #113), through the same path a class tablet uses: Ana opens it for Grade 2 Maple, the tablet
    // posts to /kid/* with its token, then she leaves with the PIN. Jae asks to talk, which reaches Grace (his counselor).
    await section('Kid mode: check-ins, goals and stars', async () => {
        const jae = (await byNumber()).get('LN-1006');
        return !!jae && (await call(await staff('teacher'), 'query($l: ID!) { binderVoice(learner_id: $l) }', { l: jae })).binderVoice.checkins.length > 0;
    }, async () => {
        const n = await byNumber();
        const ana = await staff('teacher');
        const maple = (await call(ana, '{ binderClasses }')).binderClasses.find((c: any) => c.name === 'Grade 2 Maple').id;
        for (const [num, goal] of [['LN-1004', 'I will share one idea in my group'], ['LN-1005', 'I will read one page by myself'], ['LN-1006', 'I will ask for help when I am stuck']]) {
            await call(ana, 'mutation($l: ID!, $g: String!) { setBinderGoal(learner_id: $l, goal: $g) }', { l: n.get(num), g: goal });
        }
        const { token } = (await call(ana, 'mutation($c: ID!) { startBinderKidMode(class_id: $c, pin: "2468") }', { c: maple })).startBinderKidMode;
        const kid = async (path: string, body: Record<string, unknown>) => {
            const r = await fetch(`${API}/binder/kid/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
            if (!r.ok) throw new Error(`/kid/${path}: ${(await r.json().catch(() => ({}))).error ?? r.status}`);
        };
        await kid('checkin', { learner_id: n.get('LN-1006'), mood: 'worried', learning: 'starting', wants_talk: true });
        await kid('checkin', { learner_id: n.get('LN-1004'), mood: 'tired', learning: 'growing', wants_talk: false });
        await kid('checkin', { learner_id: n.get('LN-1005'), mood: 'happy', learning: 'strong', wants_talk: false });
        await kid('checkin', { learner_id: n.get('LN-1007'), mood: 'okay', learning: 'growing', wants_talk: false });
        await kid('goal', { learner_id: n.get('LN-1005'), feeling: 'great', next_step: 'keep_going' });
        await kid('peer', { learner_id: n.get('LN-1005'), group_feeling: 'great', star_to_id: n.get('LN-1004'), star_reason: 'shared_ideas' });
        await kid('peer', { learner_id: n.get('LN-1007'), group_feeling: 'okay', star_to_id: n.get('LN-1004'), star_reason: 'listened' });
        await kid('peer', { learner_id: n.get('LN-1004'), group_feeling: 'hard', star_to_id: n.get('LN-1007'), star_reason: 'helped_me' });
        await kid('end', { pin: '2468' });
    });

    // Casa (#29, #30): Carmen's work cycles over eight weeks, by area and lesson stage. No rubric and no band.
    // Rubric entries made for Casa learners by an earlier version of this sample are removed first.
    await section('Casa work cycles', async () => {
        const sofia = (await byNumber()).get('LN-2001');
        return !!sofia && (await call(await staff('casaguide'), 'query($l: ID!) { binderCasaProgress(learner_id: $l) }', { l: sofia })).binderCasaProgress.recent.length > 0;
    }, async () => {
        const n = await byNumber();
        const carmen = await staff('casaguide');
        const cls = (await call(carmen, '{ binderClasses }')).binderClasses[0].id;
        for (const num of ['LN-2001', 'LN-2002', 'LN-2003']) {
            for (const o of (await call(carmen, 'query($l: ID!) { binderObservations(learner_id: $l) }', { l: n.get(num) })).binderObservations) {
                if (o.mine) await call(carmen, 'mutation($id: ID!) { deleteBinderObservation(id: $id) }', { id: o.id });
            }
        }
        // [learner, days ago, area, work, concentration, minutes, repetitions, stage, next lesson, chose it]
        const cycles: [string, number, string, string, string, number, number, string, string | null, boolean][] = [
            ['LN-2001', -44, 'sensorial', 'Pink tower', 'sustained', 15, 2, 'practicing', null, true],
            ['LN-2001', -30, 'sensorial', 'Pink tower', 'deep', 25, 4, 'mastered', 'Brown stair', true],
            ['LN-2001', -12, 'language', 'Sandpaper letters', 'deep', 20, 3, 'practicing', 'Moveable alphabet', true],
            ['LN-2001', -2, 'math', 'Number rods', 'deep', 30, 2, 'presented', 'Spindle box', true],
            ['LN-2002', -43, 'practical_life', 'Pouring water', 'brief', 6, 1, 'presented', null, false],
            ['LN-2002', -20, 'practical_life', 'Pouring water', 'sustained', 12, 3, 'practicing', 'Pouring rice to water', true],
            ['LN-2002', -6, 'sensorial', 'Knobbed cylinders', 'sustained', 14, 2, 'practicing', null, true],
            ['LN-2002', -1, 'culture', 'Land and water globe', 'brief', 5, 1, 'presented', 'Puzzle map of Asia', false],
            ['LN-2003', -40, 'practical_life', 'Buttoning frame', 'brief', 4, 1, 'presented', null, false],
            ['LN-2003', -15, 'practical_life', 'Buttoning frame', 'brief', 7, 2, 'practicing', null, true],
            ['LN-2003', -3, 'language', 'Object box', 'sustained', 10, 1, 'presented', 'Sandpaper letters', true],
        ];
        for (const [num, offset, area, work, concentration, minutes, repetitions, stage, next_lesson, chosen_freely] of cycles) {
            await call(carmen, 'mutation($i: JSON!) { logBinderWorkCycle(input: $i) }', { i: { learner_id: n.get(num), class_id: cls, observed_on: day(offset), area, work, concentration, minutes, repetitions, stage, next_lesson, chosen_freely } });
        }
    });
    // ILC individual plans (#12): Ivy's plans for Nico and Elle, with checks that put each goal in a different standing.
    await section('ILC individual plans', async () => {
        const nico = (await byNumber()).get('LN-3001');
        return !!nico && (await call(await staff('ilcteacher'), 'query($l: ID!) { binderPlans(learner_id: $l) }', { l: nico })).binderPlans.plans.length > 0;
    }, async () => {
        const n = await byNumber();
        const ivy = await staff('ilcteacher');
        const plans: [string, [string, string, number | null, number, number[]][]][] = [
            ['LN-3001', [
                ['Reads CVC words', 'Literacy', 40, 80, [50, 60, 70, 75]],
                ['Counts to 50', 'Numeracy', null, 90, [60, 61, 60]],
                ['Uses break card', 'Attitude · self-regulation', null, 80, []],
            ]],
            ['LN-3002', [
                ['Writes her name', 'Literacy', 30, 80, [70, 80, 85, 90]],
                ['Waits for a turn', 'Attitude · collaboration', 40, 75, [45, 55]],
            ]],
        ];
        for (const [num, goals] of plans) {
            const plan = (await call(ivy, 'mutation($l: ID!, $i: JSON!) { saveBinderPlan(learner_id: $l, input: $i) }', { l: n.get(num), i: { title: 'Individual plan 2026-2027', starts_on: day(-60), status: 'active' } })).saveBinderPlan.id;
            for (const [title, strand, baseline, target, values] of goals) {
                const goal = (await call(ivy, 'mutation($p: ID!, $i: JSON!) { saveBinderPlanGoal(plan_id: $p, input: $i) }', { p: plan, i: { title, strand, baseline, target, mastery_consecutive: 3 } })).saveBinderPlanGoal.id;
                for (const [i, value] of values.entries()) {
                    await call(ivy, 'mutation($g: ID!, $i: JSON!) { recordBinderPlanCheck(goal_id: $g, input: $i) }', { g: goal, i: { value, checked_on: day(-7 * (values.length - 1 - i) - 1) } });
                }
            }
        }
    });
    // Portfolio (#7, #45): a few pieces of evidence through the real upload path (encrypted at rest). The pictures are
    // generated colour cards and the voice note a short tone: stand-ins for real photos and recordings.
    await section('Portfolio evidence', async () => {
        const lia = (await byNumber()).get('LN-1004');
        return !!lia && (await call(await staff('teacher'), 'query($l: ID) { binderEvidence(learner_id: $l) }', { l: lia })).binderEvidence.length > 0;
    }, async () => {
        const n = await byNumber();
        const ana = await staff('teacher');
        const maple = (await call(ana, '{ binderClasses }')).binderClasses.find((c: any) => c.name === 'Grade 2 Maple').id;
        const items: [string, string, Buffer, string, string, string | null, string, boolean][] = [
            ['LN-1004', 'pond-diagram.png', card([47, 125, 79]), 'Pond diagram', 'Lia labeled four pond animals and explained why frogs need both water and land.', 'aptitude:Transfer to new tasks', 'Science', true],
            ['LN-1005', 'food-chain-talk.wav', tone(1.5), 'Food chain talk', 'Marco explained the food chain to his group in his own words.', 'academic:Communication', 'Science', true],
            ['LN-1006', 'main-lesson-book.png', card([183, 121, 31]), 'Main-lesson book', 'Jae finished his habitat page and added a drawing of a heron.', 'attitude:Focus and persistence', 'Literacy', false],
        ];
        for (const [num, file_name, bytes, title, description, criterion, subject, approve] of items) {
            const t = (await call(ana, 'mutation($i: JSON!) { startBinderEvidenceUpload(input: $i) }', { i: { learner_id: n.get(num), class_id: maple, title, description, criterion, subject, file_name, mime_type: file_name.endsWith('.wav') ? 'audio/wav' : 'image/png', size: bytes.length } })).startBinderEvidenceUpload;
            // t.url carries the Binder's prefix (/binder), as the gateway routes it
            const r = await fetch(`${API}${t.url}`, { method: 'POST', body: new Uint8Array(bytes), headers: { 'content-type': 'application/octet-stream' } });
            if (!r.ok) throw new Error(`upload ${file_name}: ${(await r.json().catch(() => ({}))).error ?? r.status}`);
            if (approve) await call(ana, 'mutation($id: ID!) { approveBinderEvidence(id: $id) }', { id: (await r.json()).id });
        }
    });

    // One note for the whole class (#11), confirmed by hand: each entry lands on that learner's record with the quote.
    await section('A class note', async () => {
        const ana = await staff('teacher');
        const maple = (await call(ana, '{ binderClasses }')).binderClasses.find((c: any) => c.name === 'Grade 2 Maple')?.id;
        return !!maple && (await call(ana, 'query($c: ID!) { binderClassNotes(class_id: $c) }', { c: maple })).binderClassNotes.length > 0;
    }, async () => {
        const n = await byNumber();
        const ana = await staff('teacher');
        const maple = (await call(ana, '{ binderClasses }')).binderClasses.find((c: any) => c.name === 'Grade 2 Maple').id;
        const body = 'Group work on pond habitats. Lia connected the frog life cycle to our forest unit. Marco helped Jae find the right picture card. Pia asked why tadpoles lose their tails.';
        const note = (await call(ana, 'mutation($c: ID!, $i: JSON!) { draftBinderClassNote(class_id: $c, input: $i) }', { c: maple, i: { body, held_on: day(-1), use_ai: false } })).draftBinderClassNote.note_id;
        await call(ana, 'mutation($n: ID!, $items: JSON!) { saveBinderClassNoteEntries(note_id: $n, items: $items) }', { n: note, items: [
            { learner_id: n.get('LN-1004'), criterion: 'aptitude:Transfer to new tasks', text: 'Linked the frog life cycle to the forest unit.', quote: 'Lia connected the frog life cycle to our forest unit' },
            { learner_id: n.get('LN-1005'), criterion: 'attitude:Collaboration', text: 'Helped a classmate find the right card.', quote: 'Marco helped Jae find the right picture card' },
            { learner_id: n.get('LN-1007'), criterion: 'attitude:Curiosity', text: 'Asked why tadpoles lose their tails.', quote: 'Pia asked why tadpoles lose their tails' },
        ] });
    });

    // Safeguarding and guidance (W3): the owner names the lead, the backup and the counselor (with a re-check, never
    // themselves); Ana logs a concern about Lia; Grace opens a record, sends classroom strategies and plans check-ins.
    // Restricted roles need 2-step sign-in (W7, #52). The demo accounts sign in with a password only, so this demo school
    // turns the rule off, visibly, on Staff & roles. A real school keeps it on.
    await section('Demo school: 2-step rule for restricted roles off', async () => (await call(s, '{ binderStaff }')).binderStaff.two_fa_rule === false, async () => {
        await call(s, 'mutation($p: String!) { stepUp(password: $p) }', { p: PASSWORD });
        await call(s, 'mutation { setBinderRoleTwoFaRule(on: false) }');
    });
    await section('Safeguarding roles and a case', async () => (await call(s, '{ binderStaffRoles }')).binderStaffRoles.some((r: any) => r.role === 'safeguarding_lead'), async () => {
        const n = await byNumber();
        const [ramon, paolo, grace, ana] = await Promise.all([staff('safeguarding'), staff('principal'), staff('counselor'), staff('teacher')]);
        await call(s, 'mutation($p: String!) { stepUp(password: $p) }', { p: PASSWORD });
        for (const [user_id, role] of [[ramon.id, 'safeguarding_lead'], [paolo.id, 'backup_lead'], [grace.id, 'counselor']]) {
            await call(s, 'mutation($i: JSON!) { grantBinderStaffRole(input: $i) }', { i: { user_id, role } });
        }
        const lia = n.get('LN-1004');
        const concern = (await call(ana, 'mutation($i: JSON!) { logBinderConcern(input: $i) }', { i: { learner_id: lia, what: 'Quieter in group work for two weeks. Stopped volunteering ideas.', child_words: "it doesn't matter what I think", place: 'Classroom' } })).logBinderConcern;
        await call(grace, 'query($id: ID!) { binderConcern(id: $id) }', { id: concern.id });
        await call(grace, 'mutation($i: JSON!) { createBinderRecord(input: $i) }', { i: { learner_id: lia, type: 'concern', concern_id: concern.id, assessment: 'Possible masking: strong academics, attitude falling. No immediate risk. Start low-pressure check-ins.', protective_factors: 'Trusted adult: Teacher Ana. Steady attendance.', review_on: day(9) } });
        await call(grace, 'mutation($l: ID!, $i: JSON!) { sendBinderStrategies(learner_id: $l, input: $i) }', { l: lia, i: { items: ['Offer a real choice of role in group projects', 'Ask for their ideas first, in small groups', 'Praise effort and questions, not only answers'] } });
        await call(grace, 'mutation($l: ID!, $i: JSON!) { planBinderCheckins(learner_id: $l, input: $i) }', { l: lia, i: { frequency: 'weekly', weekday: 4, time: '13:30', weeks: 6, format: 'drawing' } });
    });
    // Curriculum (W6, #46, #16, #87): the owner writes the Science strand "Living things" from Casa to Grade 3 (DepEd
    // codes left empty until the school supplies the list); Ana plans Grade 2 Maple's quarter and this week's lessons.
    await section('Curriculum: standards and a pacing plan', async () => (await call(s, '{ binderStandards }')).binderStandards.standards.length > 0, async () => {
        const STANDARDS = [
            ['Science', 'Living things', 'CASA', 'SCI-K.LT.1', 'Names animals and where they live', null],
            ['Science', 'Living things', 'G1', 'SCI-1.LT.1', 'Sorts animals by habitat', null],
            ['Science', 'Living things', 'G2', 'SCI-2.LT.1', 'Explains what a habitat provides', ['Explains a pond habitat', 'Reggio inquiry · Waldorf story', 'Diagram + oral explanation']],
            ['Science', 'Living things', 'G3', 'SCI-3.LT.1', 'Describes food chains in a habitat', null],
            ['Literacy', 'Speaking', 'G2', 'LIT-2.SP.3', 'Asks and answers questions to find out more', null],
            ['Numeracy', 'Data', 'G2', 'NUM-2.DA.1', 'Sorts and counts objects into groups and tells about them', null],
        ] as const;
        for (const [subject, strand, stage, code, statement, x] of STANDARDS)
            await call(s, 'mutation($i: JSON!) { saveBinderStandard(input: $i) }', { i: { subject, strand, stage, code, statement, status: 'approved', ...(x ? { outcome: x[0], method: x[1], evidence: x[2] } : {}) } });
        const ana = await staff('teacher');
        const maple = (await call(ana, '{ binderClasses }')).binderClasses.find((c: any) => c.name === 'Grade 2 Maple').id;
        const p = (await call(ana, 'query($c: ID!) { binderPacing(class_id: $c) }', { c: maple })).binderPacing;
        if (!p.term) return;
        const w = p.term.weeks;
        await call(ana, 'mutation($c: ID!, $i: JSON!) { saveBinderUnit(class_id: $c, input: $i) }', { c: maple, i: { term_id: p.term.id, title: 'Habitats', week_from: 1, week_to: Math.min(5, w), spiral_note: 'Returns in Grade 3 as "Ecosystems"' } });
        if (w >= 6) await call(ana, 'mutation($c: ID!, $i: JSON!) { saveBinderUnit(class_id: $c, input: $i) }', { c: maple, i: { term_id: p.term.id, title: 'Weather', week_from: 6, week_to: w } });
        const monday = new Date(p.week.monday);
        const on = (i: number) => new Date(+monday + i * 864e5).toISOString().slice(0, 10);
        const LESSONS = [
            [0, 'Pond story: main lesson', 'waldorf', 'lesson', ['SCI-2.LT.1'], 'Teacher tells the pond story', 'Groups retell one part', 'Draw the pond in the main-lesson book', 'Story candle, pond picture'],
            [1, 'Animal sorting materials', 'montessori', 'lesson', ['SCI-2.LT.1', 'NUM-2.DA.1'], 'Shows how to sort two animal cards', 'Pairs sort the full set', 'Record the groups in a table', 'Animal cards, sorting trays'],
            [2, "Learners' pond questions", 'reggio', 'lesson', ['SCI-2.LT.1', 'LIT-2.SP.3'], 'Teacher asks one question aloud', 'Groups list their questions', 'Draw one answer in the main-lesson book', 'Pond photos · question cards · main-lesson books'],
            [3, 'Food chain drawings', 'reggio', 'lesson', ['SCI-2.LT.1'], 'Model one food chain on the board', 'Groups build a chain with cards', 'Draw your own chain', 'Chain cards, crayons'],
            [4, 'Summative: habitats rubric', 'direct', 'summative', ['SCI-2.LT.1'], null, null, 'Explain a habitat with a diagram', 'Rubric sheet'],
        ] as const;
        for (const [d, title, approach, kind, standards, model, group, alone, materials] of LESSONS)
            await call(ana, 'mutation($c: ID!, $i: JSON!) { saveBinderLesson(class_id: $c, input: $i) }', { c: maple, i: { on_date: on(d), title, approach, kind, standards, minutes: 45, steps: { model, group, alone }, materials, ...(d === 2 ? { extension: 'Write a "why" question (3 learners)', support: 'Picture question cards' } : {}) } });
    });
    // Reports (W6, #47, #14, #116, #86, #101): Ana drafts Grade 2 Maple's reports for the closed quarter, rewrites Lia's,
    // finalizes and shares it (Mila reads it with the Filipino guide); Lia picks her showcase piece; the office enrolls
    // Kai into Maple from next week, so Ana sees him from that day.
    await section('Reports, a showcase pick and an enrollment', async () => {
        const ana = await staff('teacher');
        const maple = (await call(ana, '{ binderClasses }')).binderClasses.find((c: any) => c.name === 'Grade 2 Maple').id;
        return (await byNumber()).has('LN-1290') && (await call(ana, 'query($c: ID!) { binderReports(class_id: $c) }', { c: maple })).binderReports.rows.some((r: any) => r.status === 'shared');
    }, async () => {
        const ana = await staff('teacher');
        const maple = (await call(ana, '{ binderClasses }')).binderClasses.find((c: any) => c.name === 'Grade 2 Maple').id;
        await call(ana, 'mutation($c: ID!) { draftBinderReports(class_id: $c) }', { c: maple });
        const rows = (await call(ana, 'query($c: ID!) { binderReports(class_id: $c) }', { c: maple })).binderReports.rows;
        const lia = rows.find((r: any) => r.name.startsWith('Lia'));
        if (lia?.report_id && lia.status === 'draft') {
            await call(ana, 'mutation($id: ID!, $i: JSON!) { saveBinderReport(id: $id, input: $i) }', { id: lia.report_id, i: { strengths: 'Lia links ideas across units; in the pond project she explained the food chain to her group.', next_steps: 'More chances to share her own questions in small groups.' } });
            await call(ana, 'mutation($id: ID!) { finalizeBinderReport(id: $id) }', { id: lia.report_id });
        }
        if (lia?.report_id && lia.status !== 'shared') await call(ana, 'mutation($id: ID!) { shareBinderReport(id: $id) }', { id: lia.report_id });
        const sc = (await call(ana, 'query($c: ID!) { binderShowcase(class_id: $c) }', { c: maple })).binderShowcase;
        const liaS = sc.rows.find((r: any) => r.name.startsWith('Lia'));
        const pond = liaS?.pieces.find((p: any) => p.title === 'Pond diagram');
        if (pond && !liaS.pick) await call(ana, 'mutation($i: JSON!) { saveBinderShowcasePick(input: $i) }', { i: { learner_id: liaS.learner_id, term_id: sc.term.id, evidence_id: pond.id, reflection: "I'm proud because I worked out where the frog goes." } });
        const n = await byNumber();
        const kai = n.get('LN-1290') ?? (await call(s, 'mutation($i: JSON!) { saveBinderLearner(input: $i) }', { i: { first_name: 'Kai', last_name: 'Santos', learner_number: 'LN-1290', date_of_birth: '2019-03-14', level_code: 'GENED', grade_label: 'Grade 2' } })).saveBinderLearner.id;
        const e = (await call(s, 'query($l: ID!) { binderEnrollment(learner_id: $l) }', { l: kai })).binderEnrollment;
        if (!e.classes.length && !e.pending.length) await call(s, 'mutation($l: ID!, $i: JSON!) { assignBinderClass(learner_id: $l, input: $i) }', { l: kai, i: { class_id: maple, starts_on: day(5) } });
    });
    // CE modules (W7, #20, #48, #89): Ana has 17 of 29 approved and is 60% into module 18; Carmen and Ivy are earlier on.
    // The principal (a supervisor) approves each one and leaves coaching notes; Ivy's next practice observation is planned.
    await section('CE modules and coaching notes', async () => (await call(await staff('teacher'), '{ binderCeTeacher }')).binderCeTeacher.approved > 0, async () => {
        const principal = await staff('principal');
        const progress = async (login: string, approved: number, current?: [number, string]) => {
            const t = await staff(login);
            for (let n = 1; n <= approved; n++) {
                await call(t, 'mutation($n: Int!, $i: JSON!) { saveBinderCeProgress(number: $n, input: $i) }', { n, i: { percent: 100, note: `Completed module ${n}: notes and a short reflection kept in my planning book.` } });
                await call(t, 'mutation($n: Int!) { submitBinderCeModule(number: $n) }', { n });
                await call(principal, 'mutation($u: ID!, $n: Int!) { decideBinderCeModule(user_id: $u, number: $n, approve: true) }', { u: t.id, n });
            }
            if (current) await call(t, 'mutation($n: Int!, $i: JSON!) { saveBinderCeProgress(number: $n, input: $i) }', { n: approved + 1, i: { percent: current[0], note: current[1] } });
            return t;
        };
        const ana = await progress('teacher', 17, [60, 'Tried learner-led questions in the pond unit; video to upload.']);
        await progress('casaguide', 12);
        const ivy = await progress('ilcteacher', 6);
        await call(principal, 'mutation($u: ID!, $i: JSON!) { addBinderCoachingNote(teacher_id: $u, input: $i) }', { u: ana.id, i: { kind: 'practice_observation', body: 'Strong main-lesson storytelling. Next: let learners lead the Reggio questions before giving answers.', on: new Date(Date.now() - 13 * 864e5).toISOString() } });
        await call(principal, 'mutation($u: ID!, $i: JSON!) { addBinderCoachingNote(teacher_id: $u, input: $i) }', { u: ivy.id, i: { kind: 'practice_observation', body: 'Good routines; next: shorter teacher talk.', on: new Date(Date.now() - 8 * 864e5).toISOString() } });
        await call(principal, 'mutation($u: ID!, $i: JSON!) { addBinderCoachingNote(teacher_id: $u, input: $i) }', { u: ivy.id, i: { kind: 'planned', body: 'Practice observation: small-group reading.', on: new Date(Date.now() + 8 * 864e5).toISOString() } });
    });
}

/** A 160x120 PNG of one colour, a stand-in for a photo. */
function card([r, g, b]: number[]) {
    const w = 160, h = 120;
    const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    const crc = (buf: Buffer) => { let c = 0xffffffff; for (const x of buf) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunk = (type: string, data: Buffer) => { const t = Buffer.concat([Buffer.from(type), data]); const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const c = Buffer.alloc(4); c.writeUInt32BE(crc(t)); return Buffer.concat([len, t, c]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
    return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]);
}
/** A short 440 Hz WAV, a stand-in for a voice note. */
function tone(seconds: number) {
    const rate = 8000, n = Math.floor(rate * seconds), data = Buffer.alloc(n * 2);
    for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 440 * i) / rate) * 8000), i * 2);
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
    h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
    return Buffer.concat([h, data]);
}
// Run on its own: npx tsx prisma/sample/binder.ts  (npm run prisma:seed:binder)
if (isEntry(import.meta.url)) runApps([['binder', binder]]).catch((e) => { console.error(e.message ?? e); process.exit(1); });
