import { create } from 'zustand';
import { persist, createJSONStorage, type StateStorage } from 'zustand/middleware';
export interface OrgCompany {
  id: string;
  name: string;
  base_currency: string;
  kind?: 'company' | 'individual';
}
interface OrgState {
  company: OrgCompany | null;
  setCompany: (company: OrgCompany | null) => void;
}
function currentUserKey(): string {
  if (typeof localStorage === 'undefined') return 'anon';
  try {
    const raw = localStorage.getItem('auth-storage');
    const id = raw ? JSON.parse(raw)?.state?.user?.id : null;
    return typeof id === 'string' && id ? id : 'anon';
  } catch {
    return 'anon';
  }
}
const perUserStorage: StateStorage = {
  getItem: (name) =>
    typeof localStorage === 'undefined' ? null : localStorage.getItem(`${name}::${currentUserKey()}`),
  setItem: (name, value) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(`${name}::${currentUserKey()}`, value);
  },
  removeItem: (name) => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(`${name}::${currentUserKey()}`);
  },
};
if (typeof localStorage !== 'undefined') localStorage.removeItem('org-storage');
export const useOrgStore = create<OrgState>()(
  persist(
    (set) => ({
      company: null,
      setCompany: (company) => set({ company }),
    }),
    { name: 'org-storage', storage: createJSONStorage(() => perUserStorage) }
  )
);