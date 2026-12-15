// Dev only: links the seeded parent (admin's npm run prisma:seed:account) to Lia (the Binder sample) as her mother, as an
// accepted family invite would. Run after both, with the Binder's copies filled (it reads the account from them).
import { db } from '../src/db.js';

const EMAIL = 'parent@workstation.local';
async function main() {
    const parent = await db.user.findUnique({ where: { email: EMAIL }, select: { id: true } });
    if (!parent) throw new Error(`No ${EMAIL} in the Binder's copy yet: run admin's npm run prisma:seed:account, then start the Binder`);
    const schools = (await db.userCompanyRole.findMany({ where: { user_id: parent.id }, select: { company_id: true } })).map((m) => m.company_id);
    const lia = await db.binderLearner.findFirst({ where: { company_id: { in: schools }, learner_number: 'LN-1004' } });
    if (!lia) throw new Error("No Lia (LN-1004) at the parent's school yet: run admin's npm run prisma:seed:binder first");
    if (await db.binderGuardian.findFirst({ where: { learner_id: lia.id, user_id: parent.id } })) return console.log(`${EMAIL} is already Lia's guardian`);
    await db.binderGuardian.create({ data: { company_id: lia.company_id, learner_id: lia.id, user_id: parent.id, name: 'Mila Bautista', relationship: 'mother', email: EMAIL, access: 'full', language: 'fil', created_by_id: lia.created_by_id ?? parent.id } });
    console.log(`${EMAIL} linked to Lia as her mother`);
}
main().catch((e) => { console.error(e.message ?? e); process.exitCode = 1; }).finally(() => db.$disconnect());
