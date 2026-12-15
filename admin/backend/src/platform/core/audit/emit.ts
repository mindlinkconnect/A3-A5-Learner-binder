import prisma from '../../lib/prisma.js';
import { getOrgContext } from '../org/context.js';
export interface AuditInput {
    actor: { id: string; first_name?: string; last_name?: string; username?: string } | null;
    action: 'create' | 'update' | 'delete' | 'archive' | 'view' | 'sign' | 'amend' | 'void' | 'export' | 'release' | 'print' | 'open' | 'share' | 'break_glass' | 'role_grant' | 'role_revoke';
    entity: string;
    entity_id?: string | null;
    target_label?: string;
    route_path?: string | null;
    changes?: { before?: unknown; after?: unknown } | null;
    ip_address?: string | null;
}
// Any app's transaction: each app's client has its own (identical) AuditLog types
type TxClient = { auditLog: { create(args: { data: any }): Promise<unknown> } };
/**
 * Writes an audit row tagged with the active company. Without `tx` a failure is only logged;
 * with `tx` (a business transaction) it throws, so the change fails when its audit can't be written.
 */
export async function emitAudit(input: AuditInput, tx?: TxClient): Promise<void> {
    const actorName = input.actor
        ? `${input.actor.first_name ?? ''} ${input.actor.last_name ?? ''} (${input.actor.username ?? ''})`.trim()
        : 'System';
    try {
        await (tx ?? prisma).auditLog.create({
            data: {
                actor_id: input.actor?.id ?? null,
                actor_name: actorName,
                company_id: getOrgContext().companyId,
                action: input.action,
                entity: input.entity,
                entity_id: input.entity_id ?? null,
                target_label: input.target_label ?? '',
                route_path: input.route_path ?? null,
                changes: (input.changes as any) ?? undefined,
                ip_address: input.ip_address ?? null,
            },
        });
    } catch (err) {
        if (tx) throw err;
        console.error('[audit] failed to write audit log:', err);
    }
}
