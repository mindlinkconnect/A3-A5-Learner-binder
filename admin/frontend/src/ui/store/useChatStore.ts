import { create } from 'zustand';
import { io, Socket } from 'socket.io-client';
import { useAuthStore } from './useAuthStore';
import { apiUrl } from '../lib/shop-network';
export interface ChatMessage {
  id: string;
  chat_id: string;
  user_id: string;
  content: string;
  created_at: string;
}
export interface ChatAssignment {
  id: string;
  chat_id: string;
  admin_id?: string;
  admin?: {
    id: string;
    first_name: string;
    last_name: string;
    profile_image_path: string | null;
  };
  status: 'active' | 'inactive';
  created_at: string;
  unassigned_at?: string;
}
export interface ChatTicket {
  id: string;
  chat_id: string;
  role_id: string;
  role?: { id: string; name: string };
  title: string;
  description?: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  created_by: string;
  creator?: { id: string; first_name: string; last_name: string };
  ai_enabled: boolean;
  created_at: string;
  updated_at: string;
}
export interface ChatSession {
  id: string;
  user_id: string;
  user?: {
    id: string;
    first_name: string;
    last_name: string;
    email: string;
  };
  status: 'open' | 'closed' | 'resolved';
  messages: ChatMessage[];
  assignments: ChatAssignment[];
  tickets: ChatTicket[];
  created_at: string;
  updated_at: string;
}
interface ChatState {
  socket: Socket | null;
  connected: boolean;
  session: ChatSession | null;
  typing: boolean;
  error: string | null;
  connect: () => void;
  disconnect: () => void;
  sendMessage: (content: string) => void;
  setTyping: (typing: boolean) => void;
}
export const useChatStore = create<ChatState>((set, get) => ({
  socket: null,
  connected: false,
  session: null,
  typing: false,
  error: null,
  connect: () => {
    const currentSocket = get().socket;
    if (currentSocket) return;
    const token = useAuthStore.getState().token;
    if (!token) return;
    const baseURL = apiUrl();
    const socket = io(baseURL, {
      path: '/chat',
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socket.on('connect', () => {
      set({ connected: true, error: null });
      socket.emit('chat:customer_init');
    });
    socket.on('disconnect', () => set({ connected: false }));
    socket.on('chat:session', (data: { session: ChatSession }) => {
      set({ session: data.session });
    });
    socket.on('chat:message', (data: { chatId: string; message: ChatMessage }) => {
      set((state) => {
        if (!state.session || state.session.id !== data.chatId) return state;
        if (state.session.messages.find(m => m.id === data.message.id)) return state;
        return { session: { ...state.session, messages: [...state.session.messages, data.message] } };
      });
    });
    socket.on('chat:typing', (data: { chatId: string; userId: string; typing: boolean }) => {
      set((state) => {
        if (!state.session || state.session.id !== data.chatId) return state;
        return { typing: data.typing };
      });
    });
    socket.on('chat:error', (data: { message: string }) => {
      set({ error: data.message });
      console.error('[Chat Error]', data.message);
    });
    set({ socket });
  },
  disconnect: () => {
    const { socket } = get();
    if (socket) {
      socket.disconnect();
      set({ socket: null, connected: false, session: null });
    }
  },
  sendMessage: (content: string) => {
    const { socket, session } = get();
    if (socket && session) socket.emit('chat:message', { chatId: session.id, content });
  },
  setTyping: (typing: boolean) => {
    const { socket, session } = get();
    if (socket && session) socket.emit('chat:typing', { chatId: session.id, typing });
  },
}));