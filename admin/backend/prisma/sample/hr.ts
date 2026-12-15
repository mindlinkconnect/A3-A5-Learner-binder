// HR: payroll rules, employees, pay rates, cutoffs, leave, schedules, punches, a holiday, a draft payroll run, recruiting.
import { call, section, day, at, HR_COUNTRY, isEntry, runApps, type Session } from './lib.js';
export async function hr(s: Session) {
    await section('Employees, pay rates and cutoffs', async () => (await call(s, '{ hrEmployees { id } }')).hrEmployees.length > 0, async () => {
        // Reading the settings creates the lookups and the country's contribution tables (hr/settings.ts).
        const settings = (await call(s, '{ hrPayrollSettings }')).hrPayrollSettings;
        // No preset matches the company's currency (USD), so load one: contributions and tax show on the payslips.
        if (!settings?.country) await call(s, 'mutation($c: String!) { applyHrCountryPreset(country: $c) }', { c: HR_COUNTRY });
        const lookups = await call(s, '{ hrRows(table: "lookups") }');
        const lookup = (kind: string, name: string) => lookups.hrRows.find((r: any) => r.kind === kind && r.name === name)?.id;
        const people = [
            { employee_no: 'E-001', first_name: 'Alex', last_name: 'Santos', email: 'alex.santos@demo.example', gender: 'male', hired_at: day(-700), emp_status_id: lookup('emp_status', 'Regular'), leave_credits: 15, salary: 32000 },
            { employee_no: 'E-002', first_name: 'Bea', last_name: 'Reyes', email: 'bea.reyes@demo.example', gender: 'female', hired_at: day(-400), emp_status_id: lookup('emp_status', 'Regular'), leave_credits: 15, salary: 28000 },
            { employee_no: 'E-003', first_name: 'Carlo', last_name: 'Diaz', email: 'carlo.diaz@demo.example', gender: 'male', hired_at: day(-60), emp_status_id: lookup('emp_status', 'Probationary'), leave_credits: 5, salary: 22000 },
        ];
        for (const { salary, ...input } of people) {
            const emp = (await call(s, 'mutation($i: EmployeeInput!) { createEmployee(input: $i) { id } }', { i: { ...input, rate_type: 'monthly', pay_type: 'semi_monthly' } })).createEmployee.id;
            await call(s, 'mutation($d: JSON!) { saveHrRow(table: "employee_rates", data: $d) }', { d: { employee_id: emp, salary_rate: salary, date_effective: input.hired_at } });
        }
        await call(s, 'mutation($y: Int!) { generateHrCutoffs(pay_type: "semi_monthly", year: $y) }', { y: new Date().getFullYear() });
    });
    // The staff demo logins (prisma/seed-account.ts) open their own payslips and leave in My HR
    for (const [no, email] of [['E-001', 'employee@workstation.local'], ['E-003', 'cashier@workstation.local']]) {
        await section(`Login for employee ${no}`, async () => {
            const emp = (await call(s, '{ hrEmployees { employee_no user_id } }')).hrEmployees.find((e: any) => e.employee_no === no);
            return !emp || !!emp.user_id;
        }, async () => {
            const user = (await call(s, 'query($q: String) { users(search: $q, limit: 5) { id email } }', { q: email })).users.find((u: any) => u.email === email);
            const emp = (await call(s, '{ hrEmployees { id employee_no } }')).hrEmployees.find((e: any) => e.employee_no === no);
            if (user && emp) await call(s, 'mutation($id: ID!, $i: EmployeeInput!) { updateEmployee(id: $id, input: $i) { id } }', { id: emp.id, i: { user_id: user.id } });
        });
    }
    await section('Leave, schedules and attendance', async () => (await call(s, '{ leaveRequests { id } }')).leaveRequests.length > 0, async () => {
        await call(s, 'mutation($d: JSON!) { saveHrRow(table: "holidays", data: $d) }', { d: { name: 'Founders Day', date: day(20), type: 'regular', absent_pct: 100, present_pct: 200 } });
        const { hrEmployees } = await call(s, '{ hrEmployees { id employee_no } }');
        const emp = (no: string) => hrEmployees.find((e: any) => e.employee_no === no)?.id;
        await call(s, 'mutation($e: String!, $f: String!, $t: String!) { createLeaveRequest(employee_id: $e, type: "Vacation", start_date: $f, end_date: $t, reason: "Family trip", approve: true) { id } }', { e: emp('E-001'), f: day(10), t: day(12) });
        await call(s, 'mutation($e: String!, $f: String!, $t: String!) { createLeaveRequest(employee_id: $e, type: "Sick", start_date: $f, end_date: $t, reason: "Flu") { id } }', { e: emp('E-002'), f: day(1), t: day(1) });
        await call(s, 'mutation($e: [ID!]!, $f: String!, $t: String!) { saveHrSchedules(employee_ids: $e, kind: "shift", date_from: $f, date_to: $t, time_start: "08:00", time_end: "17:00", place: "Main store") }', {
            e: hrEmployees.map((x: any) => x.id), f: day(-7), t: day(14),
        });
        for (const no of ['E-001', 'E-002', 'E-003']) {
            await call(s, 'mutation($e: ID!, $t: String) { createManualPunch(employee_id: $e, direction: "in", captured_at: $t, note: "Sample") { __typename } }', { e: emp(no), t: at(-1, '08:02') });
            await call(s, 'mutation($e: ID!, $t: String) { createManualPunch(employee_id: $e, direction: "out", captured_at: $t, note: "Sample") { __typename } }', { e: emp(no), t: at(-1, '17:05') });
        }
    });
    await section('Payroll run (draft)', async () => (await call(s, '{ payrollRuns { id } }')).payrollRuns.length > 0, async () => {
        // The latest semi-monthly cutoff that has ended: computed and left as a draft to review, approve and pay.
        const cutoffs = (await call(s, '{ hrRows(table: "cutoffs") }')).hrRows
            .filter((c: any) => c.pay_type === 'semi_monthly' && String(c.date_to).slice(0, 10) < day())
            .sort((a: any, b: any) => String(b.date_to).localeCompare(String(a.date_to)));
        if (!cutoffs[0]) throw new Error('no finished semi-monthly cutoff yet');
        const { createPayrollRun } = await call(s, 'mutation($c: ID!) { createPayrollRun(cutoff_id: $c, notes: "Sample run") { run { id } notices } }', { c: cutoffs[0].id });
        for (const n of createPayrollRun.notices) console.log(`    payroll notice: ${n}`);
    });
    // Its own step, so demo data loaded before this existed gets it too: without these an approved run posts nothing
    await section('Payroll ledger accounts', async () => (await call(s, '{ payrollAccounts { account_id } }')).payrollAccounts.every((k: any) => k.account_id), async () => {
        const chart = (await call(s, '{ accounts { id code name } }')).accounts;
        const accounts = new Map<string, string>(chart.map((a: any) => [a.code, a.id]));
        const byName = new Map<string, string>(chart.map((a: any) => [String(a.name).toLowerCase(), a.id]));
        const account = async (code: string, name: string, type: string) => byName.get(name.toLowerCase()) ?? accounts.get(code)
            ?? (await call(s, 'mutation($c: String!, $n: String!, $t: String!) { createAccount(code: $c, name: $n, type: $t) { id } }', { c: code, n: name, t: type })).createAccount.id;
        const fixed: Record<string, [string, string, string]> = {
            payroll_salaries_expense: ['6200', 'Salaries Expense', 'expense'],
            payroll_employer_contrib_expense: ['6210', 'Employer Contributions Expense', 'expense'],
            tips_payable: ['2150', 'Tips Payable', 'liability'],
            payroll_wtax_payable: ['2210', 'Withholding Tax Payable', 'liability'],
            payroll_loans_receivable: ['1300', 'Employee Loans Receivable', 'asset'],
            payroll_payable: ['2200', 'Salaries Payable', 'liability'],
        };
        let next = 2220;
        for (const k of (await call(s, '{ payrollAccounts { key label account_id } }')).payrollAccounts) {
            if (k.account_id) continue;
            // One payable per contribution (SSS, PhilHealth, Pag-IBIG...): "SSS payable, incl. its loans (credit)" → "SSS Payable"
            while (!fixed[k.key] && accounts.has(String(next))) next++;
            const [code, name, type] = fixed[k.key] ?? [String(next++), `${String(k.label).split(' payable')[0]} Payable`, 'liability'];
            await call(s, 'mutation($k: String!, $a: String!) { setPayrollAccount(key: $k, account_id: $a) { key } }', { k: k.key, a: await account(code, name, type) });
        }
    });
    await section('Job posting and applicants', async () => (await call(s, '{ jobPostings { id } }')).jobPostings.length > 0, async () => {
        const job = (await call(s, 'mutation { createJobPosting(title: "Barista", location: "Main store", employment_type: "full_time", description: "Make great coffee and greet customers.", openings: 2) { id } }')).createJobPosting.id;
        await call(s, 'mutation($j: ID!) { createJobApplication(posting_id: $j, candidate_name: "Dina Cruz", email: "dina.cruz@example.com", phone: "555-0301", notes: "2 years at a cafe") { id } }', { j: job });
        await call(s, 'mutation($j: ID!) { createJobApplication(posting_id: $j, candidate_name: "Evan Lim", email: "evan.lim@example.com", phone: "555-0302") { id } }', { j: job });
    });
}
// Run on its own: npx tsx prisma/sample/hr.ts  (npm run prisma:seed::hr)
if (isEntry(import.meta.url)) runApps([['hr', hr]]).catch((e) => { console.error(e.message ?? e); process.exit(1); });
