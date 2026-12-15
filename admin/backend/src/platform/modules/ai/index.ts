import { requireUser, Ctx } from '../_shared.js';
import * as svc from './service.js';
export const aiTypeDefs =  `
  type ErpAiAnswer {
    answer: String!
    "false = the chat combo is missing or failed (answer explains)"
    used_agent: Boolean!
  }
  extend type Mutation {
    "Ask the AI assistant about your own account (active company + subdomain only) — answered by the combo picked on Proxy › Combo"
    askErp(question: String!): ErpAiAnswer!
  }
`;
export const aiResolvers = {
    Mutation: {
        askErp: (_: unknown, { question }: { question: string }, ctx: Ctx) => {
            const user = requireUser(ctx);
            const q = question.trim();
            if (!q) throw new Error('Question is required');
            if (q.length > 2000) throw new Error('Question is too long (2000 characters max)');
            return svc.askErp(user, q);
        },
    },
};
