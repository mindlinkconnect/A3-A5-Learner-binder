// The company's chat AI as a run needs it. MCP owns the combos, provider connections and skills
// (docs/superpowers/specs/2026-12-12-database-per-app-design.md, step 2): every app asks it, MCP itself answers in-process.
import { askOwner } from '../core/requests/index.js';
import type { ComboNode } from './combo-types.js';
import type { ProviderConnection, SkillText } from './run.js';

export type ChatCombo = { id: string; slug: string; company_id: string | null; root: ComboNode };
export type ChatSetup = {
    combo: ChatCombo;
    /** The connections of the combo's owner (the company, or the platform) */
    conns: ProviderConnection[];
    /** With links: that owner's active combos, which the chat combo can hand over to, and the skills they all use */
    combos: ChatCombo[];
    skills: [string, SkillText][];
};

/** The chat combo picked on Proxy › Combo (the company's own, else the platform-wide one), or null when none is. */
export const chatSetup = (companyId: string | null, links = false) =>
    askOwner<ChatSetup | null>('mcp', 'ai.chatSetup', { company_id: companyId, links });
