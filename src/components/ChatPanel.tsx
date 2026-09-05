'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, Send, Loader2 } from 'lucide-react';
import type { GameState } from '@/lib/chess';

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

const SUGGESTIONS = [
  'What is the best move?',
  'Analyze this position',
  'What threats exist?',
  'Suggest a strategy',
];

export default function ChatPanel({ gameState }: { gameState: GameState }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => { scrollToBottom(); }, [messages, scrollToBottom]);
  useEffect(() => { if (isOpen) textareaRef.current?.focus(); }, [isOpen]);

  const sendMessage = async (text?: string) => {
    const msg = (text || input).trim();
    if (!msg || isLoading) return;

    const userMsg: ChatMessage = { role: 'user', content: msg };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    const systemMsg = { role: 'system' as const, content: buildContext(gameState) };
    const apiMessages = [
      systemMsg,
      ...messages.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
      { role: 'user' as const, content: msg },
    ];

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiMessages }),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${data.error || 'API request failed'}` }]);
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: data.content || 'No response' }]);
      }
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${err instanceof Error ? err.message : 'Connection failed'}` }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="w-full">
      <motion.button
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.6 }}
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between bg-[#1a1625] hover:bg-[#221e30] rounded-xl px-5 py-4 border border-[#2d2640] transition-colors"
      >
        <div className="flex items-center gap-4">
          <h3 className="text-white font-semibold text-lg">AI Chat</h3>
          <div className="w-px h-8 bg-[#2d2640]" />
          <p className="text-[#8b83a0] text-xs text-left hidden sm:block">
            AI Chat is an AI chatbot that writes text.<br />
            You can use it to analyze moves, suggest strategies, or explain positions.
          </p>
        </div>
        <span className="text-[#8b83a0] text-sm">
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
            <div className="bg-[#1a1625] border border-t-0 border-[#2d2640] rounded-b-xl">
              {messages.length === 0 && (
                <div className="px-5 pt-4 pb-2">
                  <div className="grid grid-cols-2 gap-2">
                    {SUGGESTIONS.map((s, i) => (
                      <motion.button
                        key={i}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.1 + i * 0.05 }}
                        onClick={() => sendMessage(s)}
                        className="text-left px-3 py-2.5 rounded-lg bg-[#221e30] hover:bg-[#2d2640] text-[#a89cb8] text-xs border border-[#2d2640] hover:border-[#3d3650] transition-colors"
                      >
                        {s}
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {messages.length > 0 && (
                <div className="h-72 overflow-y-auto px-5 py-4 space-y-4">
                  {messages.map((msg, i) => (
                    <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-[#6c5ce7] text-white'
                            : 'bg-[#221e30] text-[#c8c0d8] border border-[#2d2640]'
                        }`}
                      >
                        {msg.content}
                      </div>
                    </div>
                  ))}
                  {isLoading && (
                    <div className="flex justify-start">
                      <div className="bg-[#221e30] border border-[#2d2640] rounded-2xl px-4 py-3 flex items-center gap-2">
                        <Loader2 size={14} className="animate-spin text-[#6c5ce7]" />
                        <span className="text-[#8b83a0] text-xs">Thinking...</span>
                      </div>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </div>
              )}

              <div className="p-3 mx-3 mb-3 bg-[#2a2a2a] rounded-2xl border border-[#3a3a3a]">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Escriba su mensaje..."
                  rows={1}
                  disabled={isLoading}
                  className="w-full bg-transparent text-white text-sm placeholder-[#7a7a7a] focus:outline-none resize-none disabled:opacity-50 min-h-[40px] max-h-[120px]"
                  style={{ height: 'auto', overflow: 'hidden' }}
                  onInput={(e) => {
                    const target = e.target as HTMLTextAreaElement;
                    target.style.height = 'auto';
                    target.style.height = Math.min(target.scrollHeight, 120) + 'px';
                  }}
                />
                <div className="flex items-center justify-between mt-1">
                  <button className="text-[#7a7a7a] hover:text-white transition-colors p-1">
                    <Plus size={20} />
                  </button>
                  <div className="flex items-center gap-2">
                    <button className="text-[#7a7a7a] hover:text-white transition-colors p-1">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                        <line x1="12" x2="12" y1="19" y2="22" />
                      </svg>
                    </button>
                    <motion.button
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      onClick={() => sendMessage()}
                      disabled={!input.trim() || isLoading}
                      className="bg-[#25D366] hover:bg-[#20bd5a] text-white rounded-full p-2 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      <Send size={18} />
                    </motion.button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
