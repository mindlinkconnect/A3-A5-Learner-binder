import type { ApolloServerPlugin } from '@apollo/server';
import { OperationDefinitionNode } from 'graphql';
import { requireBranchId } from './context.js';
import { isBranchScoped } from '../org/branch-scope.js';
export const branchGuardPlugin: ApolloServerPlugin = {
    async requestDidStart() {
        return {
            async didResolveOperation({ operation }) {
                if (!operation || operation.operation !== 'mutation') return;
                if (selectsBranchScopedField(operation)) {
                    requireBranchId();
                }
            },
        };
    },
};
function selectsBranchScopedField(operation: OperationDefinitionNode): boolean {
    return operation.selectionSet.selections.some(
        (sel) => sel.kind === 'Field' && isBranchScoped(sel.name.value),
    );
}