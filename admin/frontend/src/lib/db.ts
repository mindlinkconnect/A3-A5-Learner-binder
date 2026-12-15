import Dexie, { type Table } from 'dexie';
export interface LoginLog {
    id?: number;
    email: string;
    timestamp: Date;
    status: 'success' | 'failed';
}
export class AuthDatabase extends Dexie {
    loginLogs!: Table<LoginLog>;
    constructor() {
        super('AuthDatabase');
        this.version(1).stores({
            loginLogs: '++id, email, timestamp, status',
        });
    }
}
export const db = new AuthDatabase();