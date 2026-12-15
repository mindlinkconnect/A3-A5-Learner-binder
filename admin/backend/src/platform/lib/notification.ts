import prisma from './prisma.js';
import { askOwner, thisApp } from '../core/requests/index.js';
// The app's one client (and pool); a second client built here broke every module test that imports notifications.
const db = prisma as any;
let _pubsub: any = null;
export function setPubSub(pubsub: any) {
    _pubsub = pubsub;
}
export type NotificationScope = 'all' | 'group' | 'role' | 'self';
export type NotificationType  = 'info' | 'success' | 'warning' | 'error';
export interface SendNotificationOptions {
    title:           string;
    message:         string;
    type?:           NotificationType;
    url?:            string;
    scope:           NotificationScope;
    target_user_id?: string;
    target_group_ids?: string[];
    target_role_ids?:  string[];
    data?:           Record<string, unknown>;
    created_by?:     string;
}
export interface NotificationPayload {
    id:         string;
    title:      string;
    message:    string;
    type:       string;
    url:        string | null;
    scope:      string;
    created_at: string;
    is_read:    boolean;
    is_archived:boolean;
}
async function resolveRecipients(opts: SendNotificationOptions): Promise<string[] | null> {
    if (opts.scope === 'all') return null;
    if (opts.scope === 'self') {
        if (!opts.target_user_id) throw new Error('target_user_id required for scope=self');
        return [opts.target_user_id];
    }
    if (opts.scope === 'group') {
        if (!opts.target_group_ids?.length) throw new Error('target_group_ids required for scope=group');
        const users = await db.user.findMany({
            where: {
                role: { group_id: { in: opts.target_group_ids } },
            },
            select: { id: true },
        });
        return users.map((u: any) => u.id);
    }
    if (opts.scope === 'role') {
        if (!opts.target_role_ids?.length) throw new Error('target_role_ids required for scope=role');
        const users = await db.user.findMany({
            where: {
                role_id: { in: opts.target_role_ids },
            },
            select: { id: true },
        });
        return users.map((u: any) => u.id);
    }
    return null;
}
/** The Binder mobile app's lock-screen push, registered by the Binder app (modules/binder/devices.ts). */
let binderPush: ((userId: string) => Promise<unknown>) | null = null;
export const setBinderPush = (fn: (userId: string) => Promise<unknown>) => { binderPush = fn; };
export async function sendNotification(opts: SendNotificationOptions): Promise<void> {
    // Notifications are Admin's tables, and Admin's server holds the live socket: an app on its own database asks it.
    // shortcut: Binder's lock-screen push (binderPush) then doesn't run; Binder's own step brings it back.
    if (process.env.OWN_DATABASE === 'on' && thisApp.name && thisApp.name !== 'admin') return void (await askOwner('admin', 'notify', opts));
    const recipients = await resolveRecipients(opts);
    const notification = await db.systemNotification.create({
        data: {
            title:           opts.title,
            message:         opts.message,
            type:            opts.type ?? 'info',
            url:             opts.url ?? null,
            scope:           opts.scope,
            target_user_id:  opts.target_user_id ?? null,
            target_group_id: opts.target_group_ids ? JSON.stringify(opts.target_group_ids) : null,
            target_role_id:  opts.target_role_ids  ? JSON.stringify(opts.target_role_ids)  : null,
            data:            opts.data ? JSON.stringify(opts.data) : null,
            created_by:      opts.created_by ?? null,
        },
    });
    const payload: NotificationPayload = {
        id:          notification.id,
        title:       notification.title ?? '',
        message:     notification.message ?? '',
        type:        notification.type ?? 'info',
        url:         notification.url ?? null,
        scope:       notification.scope ?? 'all',
        created_at:  notification.created_at?.toISOString() ?? new Date().toISOString(),
        is_read:     false,
        is_archived: false,
    };
    // The Binder mobile app's lock-screen push (#95): fixed wording only, never this notification's text.
    if (opts.scope === 'self' && opts.target_user_id && /^\/(binder|family)\b/.test(opts.url ?? '')) {
        binderPush?.(opts.target_user_id).catch(() => {});
    }
    if (_pubsub) {
        if (recipients === null) {
            _pubsub.publish('NOTIFICATION_ALL', { notificationReceived: payload });
        } else {
            for (const uid of recipients) {
                _pubsub.publish(`NOTIFICATION_USER_${uid}`, { notificationReceived: payload });
            }
        }
    }
}