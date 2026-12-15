import prisma from '../../lib/prisma.js';
import { requireTenantId, getCompanyId } from '../tenancy/context.js';
export interface SequenceOptions {
    docType: string;
    prefix?: string;
    companyId?: string;
    yearly?: boolean;
    padding?: number;
    tenantId?: string;
}
type TxClient = Pick<typeof prisma, 'numberSequence'>;
export async function nextDocumentNumber(tx: TxClient, opts: SequenceOptions): Promise<string> {
    const tenantId = opts.tenantId ?? requireTenantId();
    const companyId = opts.companyId ?? getCompanyId() ?? '';
    const period = opts.yearly ? String(new Date().getFullYear()) : '';
    const prefix = opts.prefix ?? opts.docType;
    const key = {
        tenant_id: tenantId,
        company_id: companyId,
        doc_type: opts.docType,
        period,
    };
    await tx.numberSequence.upsert({
        where: { tenant_id_company_id_doc_type_period: key },
        update: {},
        create: { ...key, prefix, padding: opts.padding ?? 5 },
    });
    const updated = await tx.numberSequence.update({
        where: { tenant_id_company_id_doc_type_period: key },
        data: { next_value: { increment: 1 } },
    });
    const value = updated.next_value - 1;
    const padded = String(value).padStart(updated.padding, '0');
    return period ? `${updated.prefix || prefix}-${period}-${padded}` : `${updated.prefix || prefix}-${padded}`;
}