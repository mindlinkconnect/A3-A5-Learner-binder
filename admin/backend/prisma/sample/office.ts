// Office: approval workflows for stock adjustments, purchase orders and requisitions.
import { call, section, isEntry, runApps, type Session } from './lib.js';
export async function office(s: Session) {
    // Stock adjustments and purchase orders can't be submitted without a workflow (core/workflow/engine.ts). Small ones
    // approve themselves; requisitions always wait for an Administrator, so one shows on Approvals.
    const flows: [string, string, unknown][] = [
        ['stock_adjustment', 'Stock adjustment approval', { field: 'total', op: 'gt', value: 5000 }],
        ['purchase_order', 'Purchase order approval', { field: 'total', op: 'gt', value: 1000 }],
        ['purchase_requisition', 'Requisition approval', null],
    ];
    for (const [type, name, condition] of flows) {
        await section(name, async () => (await call(s, '{ workflowDefinitions { document_type } }')).workflowDefinitions.some((d: any) => d.document_type === type), async () => {
            await call(s, 'mutation($t: String!, $n: String!, $s: [WorkflowStepInput!]!) { createWorkflowDefinition(document_type: $t, name: $n, steps: $s) { id } }', {
                t: type, n: name, s: [{ sequence: 1, name: 'Administrator approval', approver_type: 'rank', approver_ref: '90', ...(condition ? { condition } : {}) }],
            });
        });
    }
}
// Run on its own: npx tsx prisma/sample/office.ts  (npm run prisma:seed::office)
if (isEntry(import.meta.url)) runApps([['office', office]]).catch((e) => { console.error(e.message ?? e); process.exit(1); });
