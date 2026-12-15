import React, { useEffect, useState, useRef } from 'react';
import { Headset, X, Send } from 'lucide-react';
import { useChatStore } from '../../store/useChatStore';
export function CustomerSupportPanel({ onClose }: { onClose: () => void }) {
  const { connect, session, sendMessage, setTyping, typing } = useChatStore();
  const [input, setInput] = useState('');
  const messagesEndRef  = useRef<HTMLDivElement>(null);
  const typingTimerRef  = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    connect();
  }, [connect]);
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session?.messages, typing]);
  const handleSend = () => {
    if (input.trim()) {
      sendMessage(input.trim());
      setInput('');
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      setTyping(false);
    }
  };
  const handleInputChange = (value: string) => {
    setInput(value);
    setTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => setTyping(false), 2500);
  };
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handleSend();
    }
  };
  return (
    <div className="w-[360px] md:w-[400px] shrink-0 border-r border-border bg-transparent flex flex-col shadow-sm z-10 transition-all duration-300 ease-in-out">
      <div className="h-14 border-b border-border flex items-center justify-between px-4 shrink-0">
        <h3 className="font-semibold flex items-center gap-2 text-sm">
          <Headset className="w-4 h-4 text-info" /> 
          Customer Support
        </h3>
        <button 
          onClick={onClose} 
          className="w-8 h-8 flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex flex-col h-full overflow-hidden p-4">
        <div className="flex-1 overflow-y-auto space-y-4 pr-2 custom-scrollbar">
          <div className="bg-muted/50 rounded-xl p-4 text-sm text-foreground">
            <p>Hello! How can we help you today?</p>
            {session?.assignments && session.assignments.length > 0 ? (
              <p className="text-xs text-success mt-2">
                You are connected with {session.assignments[0].admin?.first_name ?? 'a support representative'}.
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mt-2">
                A support representative will be with you shortly.
              </p>
            )}
          </div>
          {session?.messages.map((msg) => {
            const isCustomer = msg.user_id === session.user_id;
            return (
              <div key={msg.id} className={`flex ${isCustomer ? 'justify-end' : 'justify-start'}`}>
                <div className={`rounded-xl p-3 text-sm max-w-[85%] ${
                  isCustomer 
                    ? 'bg-info text-background' 
                    : 'bg-muted text-foreground'
                }`}>
                  {msg.content}
                </div>
              </div>
            );
          })}
          {typing && (
            <div className="flex justify-start">
              <div className="bg-muted rounded-xl p-3 text-sm text-muted-foreground animate-pulse">
                Agent is typing...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
        <div className="pt-4 mt-auto">
          <div className="relative">
            <input 
              type="text" 
              value={input}
              onChange={(e) => handleInputChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your message..." 
              className="w-full bg-muted/50 border border-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-1 focus:ring-info pr-12"
            />
            <button 
              onClick={handleSend}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center bg-info text-background rounded-lg hover:bg-info/90 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}