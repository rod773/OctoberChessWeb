'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageSquare, Send, Bot, User, Loader2 } from 'lucide-react';
import type { GameState, Side } from '@/lib/chess';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

function formatBoard(board: GameState['board']): string {
  const files = 'abcdefgh';
  const rows: string[] = [];
  for (let y = 7; y >= 0; y--) {
    const row: string[] = [];
    for (let x = 0; x < 8; x++) {
      const p = board[x][y];
      if (!p) { row.push('.'); continue; }
      const letter = p.type === 'knight' ? 'N' : p.type[0].toUpperCase();
      row.push(p.side === 'white' ? letter : letter.toLowerCase());
    }
    rows.push(`${y + 1} ${row.join(' ')}`);
  }
  return `${files.split('').join(' ')}\n${rows.join('\n')}\n${files}`;
}

function formatMoveHistory(history: GameState['moveHistory']): string {
  if (history.length === 0) return 'No moves played yet.';
  const files = 'abcdefgh';
  return history.map((m, i) => {
    const num = Math.floor(i / 2) + 1;
    const turn = i % 2 === 0 ? 'W' : 'B';
    const from = `${files[m.from.x]}${m.from.y + 1}`;
    const to = `${files[m.to.x]}${m.to.y + 1}`;
    const cap = m.captured ? `x${m.captured.type}` : '';
    const promo = m.promotion ? `=${m.promotion}` : '';
    const castle = m.castling === 'kingside' ? 'O-O' : m.castling === 'queenside' ? 'O-O-O' : '';
    const move = castle || `${from}${cap ? 'x' : ''}${to}${promo}`;
    return `${num}.${turn} ${move}`;
  }).join(', ');
}

function buildContext(gs: GameState): string {
  const board = formatBoard(gs.board);
  const moves = formatMoveHistory(gs.moveHistory);
  const turn = gs.turn;
  const cr = gs.castlingRights;
  const castling = [
    cr.whiteKingside ? 'K' : '', cr.whiteQueenside ? 'Q' : '',
    cr.blackKingside ? 'k' : '', cr.blackQueenside ? 'q' : '',
  ].filter(Boolean).join('') || 'none';

  return `You are a chess assistant. Analyze the current game and answer the user's questions. Be concise and helpful.

Current game state:
- Turn: ${turn}
- Castling rights: ${castling}
- En passant target: ${gs.enPassantTarget ? `${String.fromCharCode(97 + gs.enPassantTarget.x)}${gs.enPassantTarget.y + 1}` : 'none'}
- Moves played: ${moves}

Board (uppercase = white, lowercase = black):
${board}`;
}

export default function ChatPanel({ gameState }: { gameState: GameState }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);
  useEffect(() => { if (isOpen) inputRef.current?.focus(); }, [isOpen]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    const userMsg: ChatMessage = { role: 'user', content: text };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    const systemMsg = { role: 'system' as const, content: buildContext(gameState) };
    const apiMessages = [
      systemMsg,
      ...messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
      { role: 'user' as const, content: text },
    ];

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages }),
      });

      if (!res.ok) {
        const err = await res.json();
        setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${err.error || 'API request failed'}` }]);
        setIsLoading(false);
        return;
      }

      const reader = res.body?.getReader();
      if (!reader) { setIsLoading(false); return; }

      const decoder = new TextDecoder();
      let assistantContent = '';
      let buffer = '';

      setMessages(prev => [...prev, { role: 'assistant', content: '' }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') continue;
          try {
            const parsed = JSON.parse(data);
            if (parsed.content) {
              assistantContent += parsed.content;
              setMessages(prev => {
                const updated = [...prev];
                updated[updated.length - 1] = { role: 'assistant', content: assistantContent };
                return updated;
              });
            }
          } catch { /* skip */ }
        }
      }
    } catch (err) {
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: 'assistant',
          content: `Error: ${err instanceof Error ? err.message : 'Connection failed'}`,
        };
        return updated;
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="w-full">
      <motion.button
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.6 }}
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between bg-[#111110] hover:bg-[#1a1812] rounded-xl px-4 py-3 border border-[#1f1c15] transition-colors"
      >
        <span className="flex items-center gap-2 text-[#c9a84c] font-semibold text-sm uppercase tracking-wider">
          <MessageSquare size={14} />
          Chess AI Chat
        </span>
        <span className="text-[#5a4a2a] text-xs">
          {isOpen ? '▼' : '▶'}
        </span>
      </motion.button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="bg-[#111110] border border-t-0 border-[#1f1c15] rounded-b-xl">
              <div className="h-64 overflow-y-auto p-3 space-y-3">
                {messages.length === 0 && (
                  <div className="flex flex-col items-center justify-center h-full text-[#5a4a2a] text-xs space-y-2">
                    <Bot size={24} className="text-[#3a3220]" />
                    <p>Ask about the game position,</p>
                    <p>suggested moves, or threats.</p>
                  </div>
                )}
                {messages.map((msg, i) => (
                  <div key={i} className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    {msg.role === 'assistant' && (
                      <div className="w-6 h-6 rounded-full bg-[#1a1812] border border-[#2a2215] flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Bot size={12} className="text-[#c9a84c]" />
                      </div>
                    )}
                    <div
                      className={`max-w-[80%] rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-[#c9a84c]/15 text-[#d4b35c] border border-[#c9a84c]/20'
                          : 'bg-[#0e0d0a] text-[#a09070] border border-[#1a1812]'
                      }`}
                    >
                      {msg.content || (isLoading && i === messages.length - 1 ? (
                        <span className="inline-flex items-center gap-1 text-[#5a4a2a]">
                          <Loader2 size={12} className="animate-spin" /> Thinking...
                        </span>
                      ) : '')}
                    </div>
                    {msg.role === 'user' && (
                      <div className="w-6 h-6 rounded-full bg-[#c9a84c]/20 border border-[#c9a84c]/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <User size={12} className="text-[#c9a84c]" />
                      </div>
                    )}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>

              <div className="p-3 border-t border-[#1a1812]">
                <div className="flex gap-2">
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && sendMessage()}
                    placeholder="Ask about the game..."
                    disabled={isLoading}
                    className="flex-1 bg-[#0e0d0a] border border-[#1a1812] rounded-lg px-3 py-2 text-xs text-[#c9a84c] placeholder-[#3a3220] focus:outline-none focus:border-[#c9a84c]/30 disabled:opacity-50"
                  />
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={sendMessage}
                    disabled={!input.trim() || isLoading}
                    className="bg-[#c9a84c] hover:bg-[#d4b35c] text-[#0a0a0a] rounded-lg px-3 py-2 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                  >
                    <Send size={14} />
                  </motion.button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
