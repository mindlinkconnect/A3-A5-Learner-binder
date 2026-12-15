import { create } from 'zustand';
import { persist } from 'zustand/middleware';
export interface Branch {
  id: string;
  name: string;
  code: string | null;
}
interface BranchState {
  selected: Branch | null;          
  setSelected: (branch: Branch | null) => void;
}
export const useBranchStore = create<BranchState>()(
  persist(
    (set) => ({
      selected: null,
      setSelected: (branch) => set({ selected: branch }),
    }),
    { name: 'branch-storage' }
  )
);