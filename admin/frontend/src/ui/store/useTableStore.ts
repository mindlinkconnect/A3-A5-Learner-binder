import { create } from 'zustand';
export type TableRow = Record<string, unknown>;
interface ModalState {
  isModalOpen: boolean;
  modalId: string | null;
  modalRow: TableRow | null;
}
interface DrawerState {
  isDrawerOpen: boolean;
  drawerId: string | null;
  drawerRow: TableRow | null;
}
interface TableStoreState extends ModalState, DrawerState {
  openModal: (modalId: string, row?: TableRow | null) => void;
  closeModal: () => void;
  openDrawer: (drawerId: string, row?: TableRow | null) => void;
  closeDrawer: () => void;
  navigateTo: (uri: string, row?: TableRow | null) => void;
  reset: () => void;
}
const initialState: ModalState & DrawerState = {
  isModalOpen:  false,
  modalId:      null,
  modalRow:     null,
  isDrawerOpen: false,
  drawerId:     null,
  drawerRow:    null,
};
export const useTableStore = create<TableStoreState>((set) => ({
  ...initialState,
  openModal: (modalId, row = null) =>
    set({ isModalOpen: true, modalId, modalRow: row }),
  closeModal: () =>
    set({ isModalOpen: false, modalId: null, modalRow: null }),
  openDrawer: (drawerId, row = null) =>
    set({ isDrawerOpen: true, drawerId, drawerRow: row }),
  closeDrawer: () =>
    set({ isDrawerOpen: false, drawerId: null, drawerRow: null }),
  navigateTo: (uri, row = null) => {
    let resolved = uri;
    if (row) {
      resolved = resolved.replace(/:([a-zA-Z_][a-zA-Z0-9_]*)/g, (_, key) =>
        encodeURIComponent(String(row[key] ?? '')),
      );
      resolved = resolved.replace(/\{([a-zA-Z_][a-zA-Z0-9_]*)\}/g, (_, key) =>
        encodeURIComponent(String(row[key] ?? '')),
      );
    }
    window.location.href = resolved;
  },
  reset: () => set(initialState),
}));
export const isModalOpenById = (id: string) =>
  useTableStore.getState().isModalOpen && useTableStore.getState().modalId === id;
export const isDrawerOpenById = (id: string) =>
  useTableStore.getState().isDrawerOpen && useTableStore.getState().drawerId === id;