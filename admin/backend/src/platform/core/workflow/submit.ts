// The approval workflow is Office's: its engine and tables live there. Other apps submit their documents to it, and
// hear back through its workflow.instance.approved / .rejected events.
import { askOwner } from '../requests/index.js';

export interface WorkflowActor {
    id: string;
    role_id?: string | null;
    permission?: { hierarchy_rank?: any } | null;
    first_name?: string;
    last_name?: string;
    username?: string;
}

/** Starts the approval of a document at Office. Only the fields the approval and its audit need leave this app. */
export function submitForApproval(actor: WorkflowActor, input: { document_type: string; document_id: string; document_label?: string; context?: any }) {
    const { id, role_id, first_name, last_name, username } = actor;
    const who = { id, role_id, first_name, last_name, username, permission: { hierarchy_rank: actor.permission?.hierarchy_rank ?? null } };
    return askOwner('office', 'workflow.submit', { actor: who, input });
}
