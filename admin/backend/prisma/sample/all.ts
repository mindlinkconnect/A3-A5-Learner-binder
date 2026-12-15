// Every app's sample data as the all-apps account (all@workstation.local, signed up for every app), in the order they
// build on each other: accounts (finance) before stock posts, workflows (office) before ops submits, ops' products before
// sales and pos, and finance's invoices after the orders they bill.  npm run prisma:seed:all
import { runApps, type Step } from './lib.js';
import { finance, invoices } from './finance.js';
import { office } from './office.js';
import { operations } from './ops.js';
import { sales } from './sales.js';
import { pos } from './pos.js';
import { hr } from './hr.js';
import { binder } from './binder.js';
import { mcp } from './mcp.js';
const STEPS: Step[] = [
    ['finance', finance], ['office', office], ['ops', operations], ['sales', sales], ['finance', invoices],
    ['pos', pos], ['hr', hr], ['binder', binder], ['mcp', mcp],
];
runApps(STEPS, 'all').catch((e) => { console.error(e.message ?? e); process.exit(1); });
