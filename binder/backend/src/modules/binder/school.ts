// Admin's rows the Binder changes (database per app): asked of admin, which owns them, then brought into the Binder's
// copies at once so the next read sees the change.
import { askOwner } from '@tracker/platform/core/requests/index.js';
import { copyNow } from '@tracker/platform/core/replica/index.js';

/** The school's Binder switches in its company settings (admin merges them, keeping everything else). */
export async function setSchoolSettings(companyId: string, settings: Record<string, unknown>) {
    await askOwner('admin', 'company.setSettings', { company_id: companyId, settings });
    await copyNow('Company', [{ id: companyId }]);
}
