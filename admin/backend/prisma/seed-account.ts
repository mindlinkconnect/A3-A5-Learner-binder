import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../src/platform/generated/prisma/client.js';
// Test accounts (idempotent; run after prisma/seed.ts): one Owner per app, and one account signed up for every app.
// They share one company and team, so nobody lands on the workspace setup. Passwords are only set on create.
// Admin already has admin@workstation.local (seed.ts).
const PASSWORD = process.env.SEED_ACCOUNT_PASSWORD ?? 'password123';
const COMPANY = process.env.SEED_ACCOUNT_COMPANY ?? 'Demo Company';
const TEAM = 'Main';
const SKIP = ['admin'];
const adapter = new PrismaMariaDb({
  host: process.env.DATABASE_HOST ?? 'localhost',
  port: Number(process.env.DATABASE_PORT ?? 3306),
  user: process.env.DATABASE_USER ?? 'root',
  password: process.env.DATABASE_PASSWORD,
  database: process.env.DATABASE_NAME,
  connectionLimit: 5,
  allowPublicKeyRetrieval: true,
});
const prisma = new PrismaClient({ adapter });
type App = { id: string; domain: string; name: string; role_id: string; permission_id: string | null };
async function main() {
  // Each app's signup role (Owner) with its default tier (Administrator), as a signup would get.
  const groups = await prisma.securityGroup.findMany({
    where: { is_active: true, domain: { notIn: SKIP } },
    orderBy: { name: 'asc' },
    select: { id: true, domain: true, name: true },
  });
  const apps: App[] = [];
  for (const g of groups) {
    const role = await prisma.securityRole.findFirst({ where: { group_id: g.id, is_default: true, is_active: true, company_id: null } });
    if (!role) { console.log(`Skipped ${g.name}: no default signup role`); continue; }
    const link = await prisma.securityPermissionRole.findFirst({
      where: { role_id: role.id, permission: { is_active: true } },
      orderBy: [{ is_default: 'desc' }, { permission: { hierarchy_rank: 'asc' } }],
    });
    apps.push({ id: g.id, domain: g.domain!, name: g.name, role_id: role.id, permission_id: link?.permission_id ?? null });
  }
  if (!apps.length) throw new Error('No apps with a signup role: run prisma/seed.ts first.');
  const hash = await bcrypt.hash(PASSWORD, 10);
  const upsertUser = (email: string, username: string, first_name: string, last_name: string, app: App) =>
    prisma.user.upsert({
      where: { email },
      update: { role_id: app.role_id, permission_id: app.permission_id, is_active: 1 },
      create: { email, username, first_name, last_name, email_verified: true, password: hash, role_id: app.role_id, permission_id: app.permission_id },
    });
  const users: { id: string; email: string; apps: string }[] = [];
  for (const app of apps) {
    const u = await upsertUser(`${app.domain}@workstation.local`, app.domain, app.name, 'Owner', app);
    users.push({ id: u.id, email: u.email, apps: app.name });
  }
  // Every app: the first is active, the rest wait in UserGroupRole for the app switcher (see switchApp).
  const [first, ...rest] = apps;
  const all = await upsertUser('all@workstation.local', 'all', 'All', 'Apps', first);
  for (const app of rest) {
    const key = { user_id_group_id: { user_id: all.id, group_id: app.id } };
    const held = { role_id: app.role_id, permission_id: app.permission_id };
    await prisma.userGroupRole.upsert({ where: key, update: held, create: { user_id: all.id, group_id: app.id, ...held } });
  }
  // A switch made the active app wait in UserGroupRole; keep each app in one place.
  await prisma.userGroupRole.deleteMany({ where: { user_id: all.id, group_id: first.id } });
  users.push({ id: all.id, email: all.email, apps: apps.map((a) => a.name).join(', ') });
  // One company, owned by the all-apps account, with one team everyone is in.
  const company = (await prisma.company.findFirst({ where: { name: COMPANY, deleted_at: null } }))
    ?? await prisma.company.create({ data: { name: COMPANY, created_by_id: all.id } });
  const team = (await prisma.branch.findFirst({ where: { company_id: company.id, name: TEAM } }))
    ?? await prisma.branch.create({ data: { company_id: company.id, name: TEAM } });
  for (const u of users) {
    const member = await prisma.userCompanyRole.upsert({
      where: { user_id_company_id: { user_id: u.id, company_id: company.id } },
      update: {},
      create: { user_id: u.id, company_id: company.id },
    });
    await prisma.memberBranch.upsert({
      where: { member_id_branch_id: { member_id: member.id, branch_id: team.id } },
      update: {},
      create: { member_id: member.id, branch_id: team.id },
    });
  }
  // Staff accounts by job, each the app's Member role at its tier (prisma/seed.ts: what each tier sees). The cashier
  // also has HR (its own My HR page) in the app switcher; employee@ and cashier@ are linked to demo employees by
  // prisma/sample/hr.ts.
  const STAFF: [email: string, first: string, last: string, app: string, tier: string, also?: [string, string]][] = [
    ['cashier', 'Carla', 'Cashier', 'pos', 'Employee', ['hr', 'Employee']],
    ['shiftlead', 'Sam', 'Shift Lead', 'pos', 'Supervisor'],
    ['posmanager', 'Marco', 'Store Manager', 'pos', 'Manager'],
    ['employee', 'Alex', 'Employee', 'hr', 'Employee'],
    ['hrsupervisor', 'Hana', 'HR Supervisor', 'hr', 'Supervisor'],
    ['hrmanager', 'Henry', 'HR Manager', 'hr', 'Manager'],
    ['staff', 'Stella', 'Staff', 'finance', 'Employee'],
    ['bookkeeper', 'Ben', 'Bookkeeper', 'finance', 'Supervisor'],
    ['accountant', 'Ana', 'Accountant', 'finance', 'Manager'],
    ['viewer', 'Vic', 'Viewer', 'finance', 'Read Only'],
    ['salesrep', 'Rhea', 'Sales Rep', 'sales', 'Employee'],
    ['saleslead', 'Leo', 'Sales Lead', 'sales', 'Supervisor'],
    // The Binder's school (prisma/sample/binder.ts puts each in their class or care team): names from the mockup's stories.
    ['principal', 'Paolo', 'Mendoza', 'binder', 'Manager'],
    ['teacher', 'Ana', 'Reyes', 'binder', 'Employee'],
    ['counselor', 'Grace', 'Lim', 'binder', 'Employee'],
    ['casaguide', 'Carmen', 'Santos', 'binder', 'Employee'],
    ['ilcteacher', 'Ivy', 'Navarro', 'binder', 'Employee'],
    ['safeguarding', 'Ramon', 'Reyes', 'binder', 'Employee'],
  ];
  const memberRole = async (domain: string) => {
    const g = apps.find((a) => a.domain === domain);
    return g ? prisma.securityRole.findFirst({ where: { group_id: g.id, name: 'Member', company_id: null } }) : null;
  };
  const tierId = async (name: string) => (await prisma.securityPermission.findFirst({ where: { name, company_id: null } }))?.id ?? null;
  for (const [login, first, last, domain, tier, also] of STAFF) {
    const role = await memberRole(domain);
    if (!role) { console.log(`Skipped ${login}@: no ${domain} Member role`); continue; }
    const held = { role_id: role.id, permission_id: await tierId(tier) };
    const u = await prisma.user.upsert({
      where: { email: `${login}@workstation.local` },
      update: { ...held, first_name: first, last_name: last, is_active: 1 },
      create: { email: `${login}@workstation.local`, username: login, first_name: first, last_name: last, email_verified: true, password: hash, ...held },
    });
    const second = also ? await memberRole(also[0]) : null;
    if (second) {
      const hold = { role_id: second.id, permission_id: await tierId(also![1]) };
      await prisma.userGroupRole.upsert({ where: { user_id_group_id: { user_id: u.id, group_id: second.group_id! } }, update: hold, create: { user_id: u.id, group_id: second.group_id!, ...hold } });
    }
    users.push({ id: u.id, email: u.email, apps: `${apps.find((a) => a.domain === domain)!.name} ${tier}${also ? ` + ${also[0].toUpperCase()} ${also[1]}` : ''}` });
  }
  for (const u of users.slice(-STAFF.length)) {
    const member = await prisma.userCompanyRole.upsert({ where: { user_id_company_id: { user_id: u.id, company_id: company.id } }, update: {}, create: { user_id: u.id, company_id: company.id } });
    await prisma.memberBranch.upsert({ where: { member_id_branch_id: { member_id: member.id, branch_id: team.id } }, update: {}, create: { member_id: member.id, branch_id: team.id } });
  }
  // A parent in the family app (Mila Bautista, Lia's mother in the mockup). In real use a guardian joins only from an
  // emailed invite; for this dev seed the Binder links her to Lia (its npm run seed:family, after the Binder sample).
  const familyRole = await prisma.securityRole.findFirst({ where: { name: 'Guardian', company_id: null, group: { domain: 'family' } } });
  const familyTier = await tierId('Family');
  if (familyRole && familyTier) {
    const parent = await prisma.user.upsert({
      where: { email: 'parent@workstation.local' },
      update: { role_id: familyRole.id, permission_id: familyTier, first_name: 'Mila', last_name: 'Bautista', is_active: 1 },
      create: { email: 'parent@workstation.local', username: 'parent', first_name: 'Mila', last_name: 'Bautista', email_verified: true, password: hash, role_id: familyRole.id, permission_id: familyTier },
    });
    await prisma.userCompanyRole.upsert({ where: { user_id_company_id: { user_id: parent.id, company_id: company.id } }, update: {}, create: { user_id: parent.id, company_id: company.id, role_id: familyRole.id, permission_id: familyTier } });
    users.push({ id: parent.id, email: parent.email, apps: "Family (Lia's mother: binder's npm run seed:family links her)" });
  }
  console.log(`Accounts in "${company.name}" (team ${TEAM}), password "${PASSWORD}" for new ones:`);
  for (const u of users) console.log(`  ${u.email.padEnd(28)} ${u.apps}`);
}
main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
