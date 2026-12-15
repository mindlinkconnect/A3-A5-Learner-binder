// Forms and privacy for families (docs/BINDER-PLAN.md W5; mockup #28, #42, #55, #65-69, #75-77, #88). Every consent is a
// form the family reads in full (English or Filipino) before signing with a typed name and a tick; declining is as easy.
// A signature is locked with a fingerprint of the exact text shown, and a signed form can't be signed again. The
// enrollment notice comes first with separate choices, nothing pre-ticked except what enrollment needs. Families can
// withdraw a consent and ask for a copy, a correction or a deletion; the school's DPO tracks each request.
// shortcut: the form texts below are our drafts for OLPMC's DPO to approve (and the Filipino for its Filipino teachers);
// move them into editable, versioned templates when the school wants to change wording itself.
import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { linkValid, signedQuery } from '@tracker/platform/lib/private-files.js';
import prisma from '../../db.js';
import { emitAudit } from '@tracker/platform/core/audit/emit.js';
import { requireStepUp } from '@tracker/platform/core/auth/security.js';
import { seal, open } from '@tracker/platform/lib/sealed.js';
import { jsonify, requireUser, type Ctx } from '@tracker/platform/modules/_shared.js';
import { companyOf, learnerName, oneOf, text, userNames } from './service.js';
import { alert, rolesOf, staffWith } from './safeguarding.js';
import { auditIn, guardianOf } from './family.js';

type Lang = 'en' | 'fil';
type Section = { heading: string; body: string };
type Form = { title: string; sections: Section[]; question?: { key: string; label: string; options: string[] } | null; consent: string };
/** The forms families sign, in both languages. A change of wording needs a new version (and a new signature). */
export const FORMS: Record<string, { version: string; en: Form; fil: Form }> = {
    mlcat: { version: '1', en: {
        title: 'MLCAT wellbeing check-in consent',
        sections: [
            { heading: 'What it is', body: 'A short check on how school and life feel for {child}. It is not a test, and {child} won\'t see any scores.' },
            { heading: 'Who does it', body: 'The guidance counselor, in a small group, reading the questions aloud. A supervising psychologist reviews the results.' },
            { heading: 'How results are used', body: 'To plan support at school. Results go to the counselor; the teacher gets classroom ideas only. Results never change grades.' },
            { heading: 'Your choices', body: '{child} can say no on the day. You can withdraw consent any time in Privacy & data.' },
        ],
        question: { key: 'contact', label: 'Best way to reach you about the results', options: ['Mobile', 'Email', 'In person at school'] },
        consent: "I am {child}'s parent or guardian, I've read this form, and I give consent.",
    }, fil: {
        title: 'Pahintulot sa pagsusuri ng kapakanan (MLCAT)',
        sections: [
            { heading: 'Ano ito', body: 'Maikling pagtingin kung kumusta ang pakiramdam ni {child} sa paaralan at sa buhay. Hindi ito pagsusulit, at hindi makikita ni {child} ang anumang marka.' },
            { heading: 'Sino ang gagawa', body: 'Ang guidance counselor, sa maliit na grupo, binabasa nang malakas ang mga tanong. Sinusuri ng isang psychologist ang mga resulta.' },
            { heading: 'Paano gagamitin ang resulta', body: 'Para planuhin ang suporta sa paaralan. Sa counselor napupunta ang resulta; mga mungkahi lang para sa klase ang natatanggap ng guro. Hindi nito binabago ang mga marka.' },
            { heading: 'Ang inyong pasya', body: 'Maaaring tumanggi si {child} sa araw na iyon. Maaari ninyong bawiin ang pahintulot anumang oras sa Privacy at datos.' },
        ],
        question: { key: 'contact', label: 'Paano kayo pinakamadaling makontak tungkol sa resulta', options: ['Mobile', 'Email', 'Personal sa paaralan'] },
        consent: 'Ako ang magulang o tagapag-alaga ni {child}, nabasa ko ang form na ito, at nagbibigay ako ng pahintulot.',
    } },
    photos: { version: '1', en: {
        title: 'Photos and voice in the portfolio',
        sections: [{ heading: 'What it means', body: "Teachers may take photos and short voice notes of {child}'s work for the portfolio. They are stored privately and shared only with you." }, { heading: 'Your choices', body: 'You can change this any time in Privacy & data.' }],
        consent: "I am {child}'s parent or guardian and I agree to photos and voice notes in the portfolio.",
    }, fil: {
        title: 'Mga larawan at boses sa portfolio',
        sections: [{ heading: 'Ibig sabihin', body: 'Maaaring kumuha ang mga guro ng larawan at maikling voice note ng gawa ni {child} para sa portfolio. Pribado itong iniimbak at sa inyo lamang ibinabahagi.' }, { heading: 'Ang inyong pasya', body: 'Maaari ninyo itong baguhin anumang oras sa Privacy at datos.' }],
        consent: 'Ako ang magulang o tagapag-alaga ni {child} at pumapayag ako sa mga larawan at voice note sa portfolio.',
    } },
    class_updates: { version: '1', en: {
        title: 'Photos in class updates',
        sections: [{ heading: 'What it means', body: "{child} may appear in photos in class updates, which other families in the class can see." }],
        consent: "I am {child}'s parent or guardian and I agree to {child} appearing in class update photos.",
    }, fil: {
        title: 'Mga larawan sa balita ng klase',
        sections: [{ heading: 'Ibig sabihin', body: 'Maaaring makita si {child} sa mga larawan sa balita ng klase, na nakikita ng ibang pamilya sa klase.' }],
        consent: 'Ako ang magulang o tagapag-alaga ni {child} at pumapayag akong makita si {child} sa mga larawan sa balita ng klase.',
    } },
    trips: { version: '1', en: {
        title: 'Field trip permission',
        sections: [{ heading: 'What it is', body: '{child} may join class field trips this school year, with teachers supervising. You are told the date and place of each trip beforehand.' }],
        question: { key: 'allergies', label: 'Any allergies or needs on trips?', options: ['None', 'Yes, I will tell the teacher'] },
        consent: "I am {child}'s parent or guardian and I give permission for field trips.",
    }, fil: {
        title: 'Pahintulot sa field trip',
        sections: [{ heading: 'Ano ito', body: 'Maaaring sumama si {child} sa mga field trip ng klase ngayong taon, kasama ang mga guro. Sasabihin sa inyo ang petsa at lugar ng bawat biyahe.' }],
        question: { key: 'allergies', label: 'May allergy o pangangailangan sa biyahe?', options: ['Wala', 'Mayroon, sasabihin ko sa guro'] },
        consent: 'Ako ang magulang o tagapag-alaga ni {child} at nagbibigay ako ng pahintulot sa mga field trip.',
    } },
    profile: { version: '1', en: {
        title: 'Learner profile consent',
        sections: [
            { heading: 'What it is', body: "After a full school year, the guidance counselor and {child}'s teachers describe how {child} learns best, to plan support. It is a description for planning, never a diagnosis or a label, and it never changes grades." },
            { heading: 'Who sees it', body: "The guidance counselor and the safeguarding lead. Two staff members must agree before it counts. It is never shown to {child}, never in report cards, and never shared with other families." },
            { heading: 'Your choices', body: 'Without your consent no profile is made, and support continues in other ways. You can withdraw consent any time in Privacy & data.' },
        ],
        consent: "I am {child}'s parent or guardian, I've read this form, and I give consent for a learner profile.",
    }, fil: {
        title: 'Pahintulot sa learner profile',
        sections: [
            { heading: 'Ano ito', body: 'Pagkatapos ng isang buong taon ng pag-aaral, ilalarawan ng guidance counselor at ng mga guro ni {child} kung paano siya pinakamahusay matuto, para planuhin ang suporta. Paglalarawan ito para sa pagpaplano, hindi kailanman diagnosis o tatak, at hindi nito binabago ang mga marka.' },
            { heading: 'Sino ang makakakita', body: 'Ang guidance counselor at ang safeguarding lead. Dapat sumang-ayon ang dalawang kawani bago ito maging opisyal. Hindi ito ipinapakita kay {child}, wala sa report card, at hindi ibinabahagi sa ibang pamilya.' },
            { heading: 'Ang inyong pasya', body: 'Kung walang pahintulot, walang profile na gagawin, at magpapatuloy ang suporta sa ibang paraan. Maaari ninyong bawiin ang pahintulot anumang oras sa Privacy at datos.' },
        ],
        consent: 'Ako ang magulang o tagapag-alaga ni {child}, nabasa ko ang form na ito, at nagbibigay ako ng pahintulot para sa learner profile.',
    } },
    privacy: { version: '1', en: {
        title: 'Enrollment privacy notice',
        sections: [
            { heading: 'What we record', body: "Observations, assessments and portfolio work about {child}'s learning, so teachers can plan and report." },
            { heading: 'Who can see it', body: "{child}'s teachers see learning records for their class. The guidance counselor sees wellbeing records when needed. You see everything shared with you. The principal sees totals only, never {child}'s records. Never: other families, app developers or advertisers. We don't sell data. Every time someone opens {child}'s records, it is logged; you can ask who has seen them." },
            { heading: 'How long we keep it', body: 'For as long as the law and the school\'s retention rules require (periods to be confirmed with the school\'s data protection officer).' },
            { heading: 'Your rights', body: 'You can see, correct and object to how records are used, ask for a copy or a deletion, and complain to the National Privacy Commission (Data Privacy Act of 2012).' },
        ],
        consent: "I am {child}'s parent or guardian and I've read this notice. Learning records are needed for enrollment.",
    }, fil: {
        title: 'Abiso sa privacy sa pagpapatala',
        sections: [
            { heading: 'Ano ang itinatala namin', body: 'Mga obserbasyon, pagtatasa at gawa sa portfolio tungkol sa pagkatuto ni {child}, para makapagplano at makapag-ulat ang mga guro.' },
            { heading: 'Sino ang makakakita', body: 'Nakikita ng mga guro ni {child} ang mga talaan ng pagkatuto para sa kanilang klase. Nakikita ng guidance counselor ang mga talaan ng kapakanan kung kailangan. Nakikita ninyo ang lahat ng ibinahagi sa inyo. Kabuuang bilang lang ang nakikita ng punong-guro. Hindi kailanman: ibang pamilya, mga developer ng app o mga advertiser. Hindi namin ibinebenta ang datos. Itinatala tuwing may magbubukas ng talaan ni {child}.' },
            { heading: 'Gaano katagal itatago', body: 'Hangga\'t hinihingi ng batas at ng patakaran ng paaralan (kukumpirmahin kasama ang data protection officer ng paaralan).' },
            { heading: 'Ang inyong mga karapatan', body: 'Maaari ninyong makita, itama at tutulan ang paggamit ng mga talaan, humingi ng kopya o pagbura, at magreklamo sa National Privacy Commission (Data Privacy Act of 2012).' },
        ],
        consent: 'Ako ang magulang o tagapag-alaga ni {child} at nabasa ko ang abisong ito. Kailangan ang mga talaan ng pagkatuto para sa pagpapatala.',
    } },
};
const fill = (f: Form, child: string): Form => {
    const r = (s: string) => s.replaceAll('{child}', child);
    return { title: r(f.title), sections: f.sections.map((s) => ({ heading: r(s.heading), body: r(s.body) })), question: f.question ? { ...f.question, label: r(f.question.label) } : null, consent: r(f.consent) };
};
export const formFingerprint = (p: { form: Form; version: string; lang: string; learner_id: string; name: string; answers: Record<string, string>; at: string }) => crypto.createHash('sha256').update(JSON.stringify(p)).digest('hex');
const langOf = (v: unknown): Lang => (v === 'fil' ? 'fil' : 'en');
const firstName = (l: { first_name: string; preferred_name?: string | null }) => l.preferred_name || l.first_name;

// ================= the family's forms (#55, #75-77) =================
export async function familyForms(ctx: Ctx, learnerId: string, lang?: string) {
    const { learner } = await guardianOf(ctx, learnerId);
    const rows = await prisma.binderConsent.findMany({ where: { learner_id: learner.id }, orderBy: { created_at: 'desc' } });
    const latest = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!latest.has(r.type)) latest.set(r.type, r);
    const L = langOf(lang);
    return jsonify([...latest.values()].filter((c) => FORMS[c.type]).map((c) => ({
        id: c.id, type: c.type, title: fill(FORMS[c.type][L], firstName(learner)).title, status: c.status, sent_at: c.sent_at, signed_at: c.signed_at, signed_by: c.signed_by_name, fingerprint: c.fingerprint?.slice(0, 10) ?? null, withdrawn_at: c.withdrawn_at,
    })));
}
const consentFor = async (ctx: Ctx, consentId: string) => {
    const c = await prisma.binderConsent.findUnique({ where: { id: consentId } });
    if (!c) throw new Error('Not found');
    const g = await guardianOf(ctx, c.learner_id);
    return { ...g, c };
};
/** The whole form in plain words before any signature (#75). */
export async function readForm(ctx: Ctx, consentId: string, lang?: string) {
    const { learner, c } = await consentFor(ctx, consentId);
    if (!FORMS[c.type]) throw new Error('Not found');
    return jsonify({ id: c.id, type: c.type, status: c.status, version: FORMS[c.type].version, lang: langOf(lang), form: fill(FORMS[c.type][langOf(lang)], firstName(learner)), signed_at: c.signed_at, signed_by: c.signed_by_name, fingerprint: c.fingerprint });
}
/** Sign (typed full name + tick + the form's question) or decline (#76). Signed forms are locked (#77). */
export async function answerForm(ctx: Ctx, consentId: string, input: any) {
    const { user, learner, c, companyId } = await consentFor(ctx, consentId);
    if (c.status !== 'sent') throw new Error(c.status === 'signed' ? 'Already signed: a signed form is locked' : 'This form is closed');
    const L = langOf(input?.lang);
    const form = fill(FORMS[c.type][L], firstName(learner));
    const at = new Date();
    if (input?.decline === true) {
        await prisma.binderConsent.update({ where: { id: c.id }, data: { status: 'declined', signed_at: null } });
        await auditIn(companyId, { actor: { id: user.id }, action: 'update', entity: 'BinderConsent', entity_id: c.id, target_label: `${c.type} consent declined by the family (${learnerName(learner)})`, route_path: '/family' });
        return jsonify({ status: 'declined' });
    }
    if (input?.consent !== true) throw new Error('Tick the box to give consent');
    const name = text(input?.name, 150, 'Your full name', true)!;
    const answers: Record<string, string> = {};
    if (form.question) {
        const a = String(input?.answers?.[form.question.key] ?? '');
        if (!form.question.options.includes(a)) throw new Error(`Answer: ${form.question.label}`);
        answers[form.question.key] = a;
    }
    const fingerprint = formFingerprint({ form, version: FORMS[c.type].version, lang: L, learner_id: learner.id, name, answers, at: at.toISOString() });
    // Compare-and-set: two taps on Sign lock it once.
    const { count } = await prisma.binderConsent.updateMany({ where: { id: c.id, status: 'sent' }, data: { status: 'signed', signed_at: at, signed_by_name: name, signed_by_user_id: user.id, signed_via: 'family_app', fingerprint } });
    if (!count) throw new Error('Already signed: a signed form is locked');
    await auditIn(companyId, { actor: { id: user.id }, action: 'sign', entity: 'BinderConsent', entity_id: c.id, target_label: `${c.type} consent signed in the family app by ${name} (${learnerName(learner)})`, route_path: '/family', changes: { after: { fingerprint, lang: L, answers } } });
    return jsonify({ status: 'signed', signed_at: at, fingerprint });
}

// ================= #77 a copy (PDF) of a signed form =================
const PDF_SCOPE = 'binder-form';
/** A link to the signed form's PDF, for its guardian; it works for 10 minutes, like the portfolio's file links. */
export async function formPdfLink(ctx: Ctx, consentId: string) {
    const { user, c } = await consentFor(ctx, consentId);
    if (c.status !== 'signed' || !FORMS[c.type]) throw new Error('Only a signed form has a copy');
    return { path: `/binder-form-pdf/${c.id}?${signedQuery(PDF_SCOPE, c.id, user.id)}` };
}
/**
 * What was signed, rebuilt from the record: the form in the language it was signed in, with the answers, both from the
 * signing's audit entry. The fingerprint is worked out again from these, so the copy shows whether it still matches.
 * The privacy notice is signed for several forms at once, so it carries no answers; both languages are tried.
 */
export function signedCopy(c: { type: string; learner_id: string; signed_by_name: string | null; signed_at: Date | null; fingerprint: string | null }, child: string, signing?: { lang?: string; answers?: Record<string, string> } | null) {
    const at = c.signed_at!.toISOString();
    const tries: Lang[] = signing?.lang ? [langOf(signing.lang)] : ['en', 'fil'];
    for (const L of tries) {
        const form = fill(FORMS[c.type][L], child);
        const answers = signing?.answers ?? {};
        if (formFingerprint({ form, version: FORMS[c.type].version, lang: L, learner_id: c.learner_id, name: c.signed_by_name ?? '', answers, at }) === c.fingerprint) return { form, lang: L, answers, verified: true };
    }
    return { form: fill(FORMS[c.type][tries[0]], child), lang: tries[0], answers: signing?.answers ?? {}, verified: false };
}
/** GET /binder-form-pdf/:id?u&e&s: the signed link is the credential (issued only after the guardian check). */
export async function formPdfRoute(req: Request, res: Response) {
    const id = String(req.params.id);
    if (!linkValid(PDF_SCOPE, id, req.query as Record<string, unknown>)) { res.status(403).type('text/plain').send('This link has expired. Open the form again in the family app.'); return; }
    const c = await prisma.binderConsent.findUnique({ where: { id }, include: { learner: true } });
    if (!c || c.status !== 'signed' || !c.signed_at || !FORMS[c.type]) { res.status(404).type('text/plain').send('This form has no signed copy.'); return; }
    const [company, signing] = await Promise.all([
        prisma.company.findUnique({ where: { id: c.company_id }, select: { name: true } }),
        prisma.auditLog.findFirst({ where: { entity: 'BinderConsent', entity_id: c.id, action: 'sign' }, orderBy: { created_at: 'desc' }, select: { changes: true } }),
    ]);
    const copy = signedCopy(c, firstName(c.learner), (signing?.changes as any)?.after ?? null);
    const PDFDocument = (await import('pdfkit')).default;
    const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: copy.form.title, Author: company?.name ?? 'School', Subject: 'Signed form (copy)' } });
    res.type('application/pdf').set('Content-Disposition', `inline; filename="${c.type}-signed-${c.signed_at.toISOString().slice(0, 10)}.pdf"`).set('Cache-Control', 'private, no-store');
    doc.pipe(res);
    const fil = copy.lang === 'fil';
    doc.fontSize(10).fillColor('#5f6676').text(`${company?.name ?? ''} · ${fil ? 'Kopya ng pinirmahang form' : 'Copy of a signed form'}`);
    doc.moveDown(0.5).fontSize(18).fillColor('#1d2433').text(copy.form.title);
    doc.fontSize(10).fillColor('#5f6676').text(`${fil ? 'Bersyon' : 'Version'} ${FORMS[c.type].version} · ${fil ? 'Para kay' : 'For'} ${firstName(c.learner)}`);
    for (const sct of copy.form.sections) {
        doc.moveDown(0.8).fontSize(12).fillColor('#1d2433').text(sct.heading, { underline: false });
        doc.moveDown(0.2).fontSize(11).fillColor('#1d2433').text(sct.body, { align: 'left' });
    }
    if (copy.form.question) doc.moveDown(0.8).fontSize(11).text(`${copy.form.question.label}: ${copy.answers[copy.form.question.key] ?? '—'}`);
    doc.moveDown(1).fontSize(11).fillColor('#1d2433').text(`${fil ? 'Sang-ayon' : 'Agreed'}: ${copy.form.consent}`);  // the built-in font has no tick mark
    doc.moveDown(1).fontSize(11).text(`${fil ? 'Pinirmahan ni' : 'Signed by'} ${c.signed_by_name ?? ''} · ${c.signed_at.toISOString().replace('T', ' ').slice(0, 16)} UTC · ${c.signed_via === 'paper' ? (fil ? 'sa papel' : 'on paper') : (fil ? 'sa family app' : 'in the family app')}`);
    doc.moveDown(0.3).fontSize(9).fillColor('#5f6676').text(`${fil ? 'Fingerprint' : 'Fingerprint'}: ${c.fingerprint ?? '—'}`);
    doc.text(copy.verified ? (fil ? 'Tugma ang fingerprint sa nakatalang form: hindi ito binago.' : 'The fingerprint matches the stored form: it has not been changed.') : (fil ? 'Hindi masuri ang fingerprint mula sa kopyang ito; ang nakatala sa paaralan ang opisyal.' : "The fingerprint couldn't be checked from this copy; the school's record is the official one."));
    doc.moveDown(0.5).text(fil ? 'Naka-lock ang pinirmahang form. Maaari mong bawiin ang pahintulot anumang oras sa Privacy & data.' : 'A signed form is locked. You can withdraw consent any time in Privacy & data.');
    doc.end();
    await auditIn(c.company_id, { actor: { id: String((req.query as any).u ?? '') }, action: 'export', entity: 'BinderConsent', entity_id: c.id, target_label: `Copy of signed ${c.type} form (${learnerName(c.learner)})`, route_path: '/family/forms' }).catch(() => {});
}

/**
 * The enrollment privacy notice (#28): read it, then separate choices. Learning records are needed for enrollment; photos
 * in the portfolio and in class updates are each a free choice, nothing pre-ticked. MLCAT is always asked separately.
 */
export async function signPrivacyNotice(ctx: Ctx, learnerId: string, input: any) {
    const { user, learner, companyId } = await guardianOf(ctx, learnerId);
    if (input?.consent !== true) throw new Error('Tick the box to confirm you read the notice');
    const name = text(input?.name, 150, 'Your full name', true)!;
    const L = langOf(input?.lang);
    const at = new Date();
    const choose = async (type: string, agree: boolean) => {
        const form = fill(FORMS[type][L], firstName(learner));
        const latest = await prisma.binderConsent.findFirst({ where: { learner_id: learner.id, type }, orderBy: { created_at: 'desc' } });
        const data = agree
            ? { status: 'signed', signed_at: at, signed_by_name: name, signed_by_user_id: user.id, signed_via: 'family_app', fingerprint: formFingerprint({ form, version: FORMS[type].version, lang: L, learner_id: learner.id, name, answers: {}, at: at.toISOString() }) }
            : { status: 'declined', signed_at: null, signed_by_name: null, fingerprint: null };
        if (latest && latest.status === 'sent') await prisma.binderConsent.update({ where: { id: latest.id }, data });
        else if (!latest || latest.status !== (agree ? 'signed' : 'declined')) await prisma.binderConsent.create({ data: { ...data, company_id: companyId, learner_id: learner.id, type, created_by_id: user.id } });
    };
    await choose('privacy', true);
    await choose('photos', input?.photos === true);
    await choose('class_updates', input?.class_updates === true);
    await auditIn(companyId, { actor: { id: user.id }, action: 'sign', entity: 'BinderConsent', entity_id: learner.id, target_label: `Privacy notice signed by ${name} (${learnerName(learner)}): photos ${input?.photos === true ? 'yes' : 'no'}, class updates ${input?.class_updates === true ? 'yes' : 'no'}`, route_path: '/family' });
    return true;
}

/** Privacy & data (#42): the family's choices for a child, with withdraw, and their requests. */
export async function privacyOverview(ctx: Ctx, learnerId: string, lang?: string) {
    const { user, learner } = await guardianOf(ctx, learnerId);
    const [rows, requests] = await Promise.all([
        prisma.binderConsent.findMany({ where: { learner_id: learner.id }, orderBy: { created_at: 'desc' } }),
        prisma.binderDataRequest.findMany({ where: { learner_id: learner.id, requested_by: user.id }, orderBy: { created_at: 'desc' } }),
    ]);
    const latest = new Map<string, (typeof rows)[number]>();
    for (const r of rows) if (!latest.has(r.type)) latest.set(r.type, r);
    const L = langOf(lang);
    return jsonify({
        first_name: firstName(learner),
        notice: fill(FORMS.privacy[L], firstName(learner)),
        choices: ['photos', 'class_updates', 'mlcat', 'trips', 'profile'].map((t) => ({ type: t, title: fill(FORMS[t][L], firstName(learner)).title, status: latest.get(t)?.status ?? 'none', consent_id: latest.get(t)?.id ?? null, signed_at: latest.get(t)?.signed_at ?? null })),
        requests: requests.map((r) => ({ id: r.id, kind: r.kind, status: r.status, created_at: r.created_at, due_on: r.due_on, messages: r.messages })),
    });
}
/** A family withdraws a consent (#65); for MLCAT the next screening is cancelled and Guidance is told. */
export async function familyWithdraw(ctx: Ctx, consentId: string) {
    const { user, learner, c, companyId } = await consentFor(ctx, consentId);
    if (c.status !== 'signed') throw new Error('There is no signed consent to withdraw');
    const cancelled = await prisma.$transaction(async (tx) => {
        await tx.binderConsent.update({ where: { id: c.id }, data: { status: 'withdrawn', withdrawn_at: new Date(), withdrawn_by_id: user.id } });
        const { count } = c.type === 'mlcat' ? await tx.binderScreeningMember.updateMany({ where: { learner_id: learner.id, removed_at: null, group: { status: 'scheduled', scheduled_at: { gt: new Date() } } }, data: { removed_at: new Date() } }) : { count: 0 };
        if (c.type === 'photos') await tx.binderEvidence.updateMany({ where: { learner_id: learner.id, shared_at: { not: null }, mime_type: { startsWith: 'image/' } }, data: { shared_at: null } });
        return count;
    });
    await auditIn(companyId, { actor: { id: user.id }, action: 'update', entity: 'BinderConsent', entity_id: c.id, target_label: `${c.type} consent withdrawn by the family (${learnerName(learner)})`, route_path: '/family' });
    if (c.type === 'mlcat') await alert(await staffWith(companyId, ['counselor', 'safeguarding_lead']), 'Consent withdrawn', 'A family withdrew MLCAT consent. Support can continue other ways. Open MLCAT in the Binder.', '/binder/mlcat');
    if (c.type === 'profile') await alert(await staffWith(companyId, ['counselor', 'safeguarding_lead']), 'Consent withdrawn', "A family withdrew learner profile consent: no profile can be assigned or co-signed. Open the learner's Profile tab in the Binder.", '/binder/mlcat');
    return { cancelled };
}

// ================= data requests (#66-69), family side and the DPO's =================
const KINDS = ['copy', 'correction', 'deletion'] as const;
const STATUSES = ['received', 'preparing', 'ready', 'done', 'refused', 'cancelled'] as const;
/** Fifteen working days from today (Monday to Friday). */
export function workingDaysFrom(start: Date, n: number) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
    while (n > 0) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n--; }
    return d;
}
/** The family confirms it's them (a fresh password re-check) before a request is sent. */
export async function requestData(ctx: Ctx, learnerId: string, input: any) {
    const { user, learner, companyId } = await guardianOf(ctx, learnerId);
    await requireStepUp((ctx as any).sessionId);
    const kind = oneOf(input?.kind, KINDS, 'Kind');
    const details = kind === 'copy'
        ? { include: (Array.isArray(input?.include) ? input.include : []).map(String).slice(0, 10), format: oneOf(input?.format, ['pdf', 'zip'] as const, 'Format', 'pdf') }
        : kind === 'correction'
            ? { record: text(input?.record, 100, 'Which record', true), wrong: text(input?.wrong, 1000, 'What is wrong', true), correct: text(input?.correct, 500, 'The correct value') }
            : { items: (Array.isArray(input?.items) ? input.items : []).map(String).slice(0, 10), note: text(input?.note, 1000, 'Note') };
    const r = await prisma.binderDataRequest.create({ data: { company_id: companyId, learner_id: learner.id, requested_by: user.id, kind, details: seal(JSON.stringify(details))!, identity_at: new Date(), due_on: workingDaysFrom(new Date(), 15), messages: [] } });
    await auditIn(companyId, { actor: { id: user.id }, action: 'create', entity: 'BinderDataRequest', entity_id: r.id, target_label: `Data request (${kind}) for ${learnerName(learner)}`, route_path: '/binder/privacy' });
    await alert(await staffWith(companyId, ['dpo']), 'A data request arrived', 'A family sent a privacy request. Open Privacy requests in the Binder.', '/binder/privacy');
    return jsonify({ id: r.id, due_on: r.due_on });
}
/**
 * #42 Privacy & my data for staff: a copy, a correction or a deletion of their own data, tracked like a family's
 * request (the DPO's list, 15 working days, messages). Confirmed with a fresh password check first.
 */
export async function requestOwnData(ctx: Ctx, input: any) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    await requireStepUp((ctx as any).sessionId);
    const kind = oneOf(input?.kind, KINDS, 'Kind');
    const details = kind === 'copy'
        ? { include: (Array.isArray(input?.include) ? input.include : []).map(String).slice(0, 10), format: oneOf(input?.format, ['pdf', 'zip'] as const, 'Format', 'pdf') }
        : kind === 'correction'
            ? { record: text(input?.record, 100, 'Which record', true), wrong: text(input?.wrong, 1000, 'What is wrong', true), correct: text(input?.correct, 500, 'The correct value') }
            : { items: (Array.isArray(input?.items) ? input.items : []).map(String).slice(0, 10), note: text(input?.note, 1000, 'Note') };
    const r = await prisma.binderDataRequest.create({ data: { company_id: companyId, learner_id: null, subject: 'self', requested_by: user.id, kind, details: seal(JSON.stringify(details))!, identity_at: new Date(), due_on: workingDaysFrom(new Date(), 15), messages: [] } });
    await emitAudit({ actor: user, action: 'create', entity: 'BinderDataRequest', entity_id: r.id, target_label: `Data request (${kind}) about their own data`, route_path: '/binder/privacy' });
    await alert(await staffWith(companyId, ['dpo']), 'A data request arrived', 'A staff member sent a privacy request about their own data. Open Privacy requests in the Binder.', '/binder/privacy');
    return jsonify({ id: r.id, due_on: r.due_on });
}
/** The staff member's own requests about their own data, newest first. */
export async function myDataRequests(ctx: Ctx) {
    const user = requireUser(ctx);
    const rows = await prisma.binderDataRequest.findMany({ where: { requested_by: user.id, subject: 'self' }, orderBy: { created_at: 'desc' } });
    return jsonify(rows.map((r) => ({ id: r.id, kind: r.kind, status: r.status, created_at: r.created_at, due_on: r.due_on, messages: r.messages, details: JSON.parse(open(r.details)!) })));
}
const requestForFamily = async (ctx: Ctx, id: string) => {
    const user = requireUser(ctx);
    const r = await prisma.binderDataRequest.findFirst({ where: { id, requested_by: user.id } });
    if (!r) throw new Error('Not found');
    return { user, r };
};
export async function familyRequestMessage(ctx: Ctx, id: string, body: string, cancel = false) {
    const { user, r } = await requestForFamily(ctx, id);
    if (['done', 'refused', 'cancelled'].includes(r.status)) throw new Error('This request is closed');
    // The requester writes as the family, or (their own data, #42) as staff.
    const from = r.subject === 'self' ? 'staff' : 'family';
    const messages = [...((r.messages as any[]) ?? []), ...(body ? [{ from, text: text(body, 2000, 'Message', true), at: new Date().toISOString() }] : [])];
    await prisma.binderDataRequest.update({ where: { id }, data: { messages, ...(cancel ? { status: 'cancelled' } : {}) } });
    const who = from === 'staff' ? 'Staff member' : 'Family';
    await auditIn(r.company_id, { actor: { id: user.id }, action: 'update', entity: 'BinderDataRequest', entity_id: id, target_label: cancel ? `${who} cancelled a data request` : `${who} replied on a data request`, route_path: '/binder/privacy' });
    return true;
}
/** The school's DPO (a school role) sees every request; nobody else. */
async function dpo(ctx: Ctx) {
    const user = requireUser(ctx);
    const companyId = companyOf(ctx);
    if (!(await rolesOf(companyId, user.id)).includes('dpo')) throw new Error('Privacy requests are for the data protection officer');
    return { user, companyId };
}
export async function dpoRequests(ctx: Ctx) {
    const { user, companyId } = await dpo(ctx);
    const rows = await prisma.binderDataRequest.findMany({ where: { company_id: companyId }, include: { learner: { select: { first_name: true, last_name: true, preferred_name: true } } }, orderBy: { created_at: 'desc' }, take: 200 });
    const names = await userNames(rows.map((r) => r.requested_by));
    await emitAudit({ actor: user, action: 'view', entity: 'BinderDataRequest', target_label: 'Privacy requests', route_path: '/binder/privacy' });
    return jsonify(rows.map((r) => ({ id: r.id, subject: r.subject, learner_name: r.learner ? learnerName(r.learner) : `${names.get(r.requested_by) ?? 'A staff member'} (their own data)`, family: names.get(r.requested_by) ?? 'Unknown', kind: r.kind, status: r.status, details: JSON.parse(open(r.details)!), due_on: r.due_on, overdue: !['done', 'refused', 'cancelled'].includes(r.status) && r.due_on < new Date(), identity_at: r.identity_at, messages: r.messages, created_at: r.created_at })));
}
export async function dpoUpdate(ctx: Ctx, id: string, input: any) {
    const { user, companyId } = await dpo(ctx);
    const r = await prisma.binderDataRequest.findFirst({ where: { id, company_id: companyId } });
    if (!r) throw new Error('Not found');
    const messages = [...((r.messages as any[]) ?? []), ...(input?.message ? [{ from: 'dpo', text: text(input.message, 2000, 'Message', true), at: new Date().toISOString() }] : [])];
    const status = input?.status ? oneOf(input.status, STATUSES, 'Status') : r.status;
    await prisma.$transaction(async (tx) => {
        await tx.binderDataRequest.update({ where: { id }, data: { status, messages, handled_by_id: user.id } });
        await emitAudit({ actor: user, action: 'update', entity: 'BinderDataRequest', entity_id: id, target_label: `Data request ${r.kind}: ${status}`, route_path: '/binder/privacy' }, tx);
    });
    await alert([r.requested_by], 'Your privacy request was updated', r.subject === 'self' ? 'Open Privacy & my data in the Binder.' : 'Open Privacy & data in the family app.', r.subject === 'self' ? '/binder/my-privacy' : '/family/privacy');
    return true;
}
