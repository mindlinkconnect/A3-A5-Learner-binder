// The Admin app's modules (docs/SERVICES-PLAN.md): companies and teams, admin settings, email, industry packs, setup.
import { branchScopedOf } from '../platform/core/org/branch-scope.js';
import { orgTypeDefs } from './org/typeDefs.js';
import { orgResolvers } from './org/resolvers.js';
import { emailTypeDefs, emailResolvers } from './email/index.js';
import { adminSettingsTypeDefs, adminSettingsResolvers } from './adminsettings/index.js';
import { industryTypeDefs, industryResolvers } from './industry/index.js';
import { setupTypeDefs, setupResolvers } from './setup/index.js';
import { sitesTypeDefs, sitesResolvers } from './sites/index.js';

export const moduleTypeDefs = [orgTypeDefs, emailTypeDefs, adminSettingsTypeDefs, industryTypeDefs, setupTypeDefs, sitesTypeDefs];
export const moduleResolvers: Record<string, any>[] = [orgResolvers, emailResolvers, adminSettingsResolvers, industryResolvers, setupResolvers, sitesResolvers];
export const branchScopedMutations = branchScopedOf(moduleResolvers, [orgResolvers, emailResolvers, adminSettingsResolvers, sitesResolvers]);
