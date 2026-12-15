/** An AI combo's node types and run limits: what running a combo needs (run.ts), without MCP's combo builder. */
export type Ref = { connection_id: string; model: string };
/** Where the node sits on the builder's board; layout only, ignored when running. */
export type Pos = { pos?: { x: number; y: number } };
/** How hard a reasoning model thinks; unset keeps the model's default. */
export type Think = 'off' | 'low' | 'medium' | 'high';
/** Seconds a model gets to answer before its backup takes over, unless the agent sets its own timeout. */
export const DEFAULT_TIMEOUT = 60;
export type ComboNode =
    /** Unset: a small task is answered by the agent alone; a big one (or images) goes to every sub-agent at once, then the agent combines. 'pick': its model picks whom to ask, and when. 'race': all at once, first answer that passes a check wins. */
    | (Ref & Pos & { kind: 'agent'; name: string; instructions: string; fallback: Ref[]; children: ComboNode[]; think?: Think; timeout?: number; handoff?: 'pick' | 'race'; skills?: string[] })
    | (Pos & { kind: 'combo'; name: string; combo_id: string });
/** Levels below the lead, counted through linked combos too: bounds how deep one request can fan out. */
export const MAX_DEPTH = 3;
