import { askOwner } from '../requests/index.js';
/**
 * What a workspace's subscription includes beyond AI usage: feature keys on its plan (AiUsagePlan.features), e.g.
 * "fiscal:zatca_qr", or "fiscal:*" for every fiscal connector. The plan is the one the workspace bought, else the
 * platform default. A platform with no plans at all (a single shop running its own copy) has every feature.
 */
export type PlanFeature = { key: string; label: string; group: string };

const registry: PlanFeature[] = [];
export function registerPlanFeatures(list: PlanFeature[]) {
    for (const f of list) if (!registry.some((r) => r.key === f.key)) registry.push(f);
}
export const planFeatureList = () => [...registry];

/** Valid keys only, deduplicated; "group:*" stands for the whole group */
export function cleanFeatures(keys: unknown): string[] {
    const known = new Set([...registry.map((f) => f.key), ...registry.map((f) => `${f.key.split(':')[0]}:*`)]);
    return [...new Set((Array.isArray(keys) ? keys : []).filter((k): k is string => typeof k === 'string' && known.has(k)))].sort();
}

export const hasFeature = (features: string[] | null, key: string) =>
    features === null || features.includes(key) || features.includes(`${key.split(':')[0]}:*`);

/** The workspace's plan (the one it bought, else the platform default): MCP owns the plans, so it answers. */
export const workspacePlan = (companyId: string) =>
    askOwner<{ name: string | null; features: string[] | null }>('mcp', 'plan.of', { company_id: companyId });
/** The workspace's feature keys, or null when no plan applies (everything allowed) */
export const workspaceFeatures = async (companyId: string) => (await workspacePlan(companyId)).features;
