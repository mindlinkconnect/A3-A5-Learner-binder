import type { ApolloServerPlugin } from '@apollo/server';
import { getOrgContext, requireBranchId } from './context.js';
import { isBranchScoped } from './branch-scope.js';
import { topLevelFields } from './page-guard.js';
export const branchGuardPlugin: ApolloServerPlugin = {
    async requestDidStart() {
        return {
            async didResolveOperation({ operation, document }) {
                if (!operation || operation.operation !== 'mutation') return;
                // Through fragments too: `mutation { ...F }` must not slip past.
                if (!getOrgContext().individual && topLevelFields(operation, document).some(isBranchScoped)) {
                    requireBranchId();
                }
            },
        };
    },
};