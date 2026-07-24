import React, { useState, useEffect, useRef } from 'react';
import { api } from '@/services/api';
import { X, Send, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// ─── Types ─────────────────────────────────────────────────────────────────

interface ChatMessage {
  id: string;
  content: string;
  senderId: 'me' | 'ai' | string;
  createdAt: string;
  /** Only present on AI messages */
  suggestedQuestions?: string[];
  /** Only present on AI messages */
  citations?: string[];
}

interface Contact {
  id: string;
  name: string;
  studentName?: string;
  isAi?: boolean;
}

// ─── Component ──────────────────────────────────────────────────────────────

export default function FloatingChat({
  userRole,
  addLog,
  studentId,
}: {
  userRole: string;
  addLog?: (text: string) => void;
  studentId?: string | null;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);

  // Human-to-human messages
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // AI conversation messages
  const [aiMessages, setAiMessages] = useState<ChatMessage[]>([
    {
      id: 'ai-welcome',
      content:
        "Hello! I'm your Academic Clarity AI Assistant. I can help you check academic reports, attendance details, upcoming assignments, and more. What can I do for you today?",
      senderId: 'ai',
      createdAt: new Date().toISOString(),
      suggestedQuestions: [
        "How is my child's attendance?",
        "What subjects need improvement?",
        "Are there any upcoming assignments?",
      ],
    },
  ]);

  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  // Track the active conversation ID for the AI chat session
  const [conversationId, setConversationId] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasFetchedRef = useRef<boolean>(false);

  // ── Contacts ──────────────────────────────────────────────────────────────

  const fetchContacts = async () => {
    try {
      const res = await api.get('/api/chat/contacts');
      setContacts(res.data.data || []);
    } catch (err) {
      console.error('Failed to fetch chat contacts', err);
    }
  };

  // ── Human messages ────────────────────────────────────────────────────────

  const fetchMessages = async () => {
    if (!selectedContact || selectedContact.isAi) return;
    const isInitial = !hasFetchedRef.current;
    try {
      if (isInitial) {
        setIsLoading(true);
      }
      const res = await api.get(`/api/chat/messages/${selectedContact.id}`);
      const mapped = (res.data.data || []).map((m: any) => ({
        id: m.id,
        content: m.message || m.content || '',
        senderId: m.senderId,
        createdAt: m.createdAt,
      }));
      setMessages((prev) => {
        // Keep optimistic messages that haven't been confirmed yet
        const optimistic = prev.filter(m => String(m.id).startsWith('temp-'));
        
        // Deduplicate mapped by ID
        const uniqueMapped: ChatMessage[] = [];
        const seenIds = new Set();
        for (const m of mapped) {
          if (!seenIds.has(m.id)) {
            seenIds.add(m.id);
            uniqueMapped.push(m);
          }
        }
        
        // Remove optimistic messages that have already been fetched from the server
        // (This happens if polling fetches the newly created message before the POST request resolves)
        const filteredOptimistic = optimistic.filter(o => 
          !uniqueMapped.some(um => um.senderId === o.senderId && um.content === o.content)
        );

        return [...uniqueMapped, ...filteredOptimistic];
      });
      hasFetchedRef.current = true;
    } catch (err) {
      console.error('Failed to fetch messages', err);
    } finally {
      if (isInitial) {
        setIsLoading(false);
      }
    }
  };

  // ── Lifecycle ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (isOpen) {
      fetchContacts();
      if (userRole === 'PARENT' && !selectedContact) {
        setSelectedContact({ id: 'ai-assistant', name: 'Academic Clarity AI', isAi: true });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, userRole]);

  useEffect(() => {
    if (selectedContact && !selectedContact.isAi) {
      hasFetchedRef.current = false;
      fetchMessages();
      pollIntervalRef.current = setInterval(fetchMessages, 3000);
    } else {
      setMessages([]);
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    }
    return () => {
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContact]);

  // Open a teacher chat from the parent portal "Message" button
  useEffect(() => {
    const handleOpenTeacherChat = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.teacherUserId) {
        setSelectedContact({ id: detail.teacherUserId, name: detail.teacherName, isAi: false });
        setIsOpen(true);
      }
    };
    window.addEventListener('open-teacher-chat', handleOpenTeacherChat);
    return () => window.removeEventListener('open-teacher-chat', handleOpenTeacherChat);
  }, []);

  // Scroll to bottom whenever messages change
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, aiMessages]);

  // ── Send ──────────────────────────────────────────────────────────────────

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !selectedContact || isLoading) return;

    setInputText('');

    if (selectedContact.isAi) {
      // ── AI Chat (backend LangGraph) ───────────────────────────────────
      const userMsg: ChatMessage = {
        id: 'user-' + Date.now(),
        content: trimmed,
        senderId: 'me',
        createdAt: new Date().toISOString(),
      };
      setAiMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      try {
        if (addLog) addLog(`Sending question to AI for student ${studentId}`);
        const res = await api.post('/api/ai/chat', {
          question: trimmed,
          studentId: studentId,
          conversationId: conversationId ?? undefined,
        });

        const { reply, suggestedQuestions, citations, conversationId: newConvoId } = res.data.data;

        // Persist conversation ID for multi-turn context
        if (newConvoId && newConvoId !== conversationId) {
          setConversationId(newConvoId);
        }

        const aiReply: ChatMessage = {
          id: 'ai-' + Date.now(),
          content: reply,
          senderId: 'ai',
          createdAt: new Date().toISOString(),
          suggestedQuestions: suggestedQuestions ?? [],
          citations: citations ?? [],
        };
        setAiMessages((prev) => [...prev, aiReply]);
      } catch (err: any) {
        console.error('AI chat failed', err);
        setAiMessages((prev) => [
          ...prev,
          {
            id: 'ai-err-' + Date.now(),
            content: "I'm sorry, I encountered an error connecting to the AI service. Please try again later.",
            senderId: 'ai',
            createdAt: new Date().toISOString(),
          },
        ]);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // ── Human-to-human Chat ───────────────────────────────────────────────
    const tempMsg: ChatMessage = {
      id: 'temp-' + Date.now(),
      content: trimmed,
      senderId: 'me',
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempMsg]);

    try {
      if (addLog) addLog(`Sent message to ${selectedContact.name}`);
      const res = await api.post('/api/chat/messages', {
        receiverId: selectedContact.id,
        content: trimmed,
      });
      const sentMsg = res.data.data;
      const mappedSentMsg = {
        id: sentMsg.id,
        content: sentMsg.message || sentMsg.content || '',
        senderId: sentMsg.senderId,
        createdAt: sentMsg.createdAt,
      };
      setMessages((prev) => {
        const updated = prev.map((m) => (m.id === tempMsg.id ? mappedSentMsg : m));
        const unique: ChatMessage[] = [];
        const seen = new Set();
        for (const m of updated) {
          if (!seen.has(m.id)) {
            seen.add(m.id);
            unique.push(m);
          }
        }
        return unique;
      });
    } catch (err) {
      console.error('Failed to send message', err);
      setMessages((prev) => prev.filter((m) => m.id !== tempMsg.id));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(inputText);
  };

  // ── Derived ───────────────────────────────────────────────────────────────

  const activeMessages = selectedContact?.isAi ? aiMessages : messages;
  const isAiChat = selectedContact?.isAi === true;

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      {/* ── Floating Button ── */}
      <div
        className="floating-chat-btn"
        onClick={() => setIsOpen(true)}
        style={{
          position: 'fixed',
          bottom: '2rem',
          right: '2rem',
          zIndex: 9999,
          cursor: 'pointer',
          display: isOpen ? 'none' : 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          userSelect: 'none',
        }}
      >
        {/* Speech bubble */}
        <div
          style={{
            background: '#2563eb',
            color: 'white',
            borderRadius: '12px',
            padding: '2px 6px',
            fontSize: '0.55rem',
            fontWeight: 800,
            letterSpacing: '0.08em',
            marginBottom: 6,
            boxShadow: '0 2px 8px rgba(37,99,235,0.4)',
            animation: 'robotBob 2s ease-in-out infinite',
            position: 'relative',
          }}
        >
          CHAT
          <div
            style={{
              position: 'absolute',
              bottom: -5,
              left: '50%',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '5px solid transparent',
              borderRight: '5px solid transparent',
              borderTop: '6px solid #2563eb',
            }}
          />
        </div>

        {/* Robot / Chat Icon */}
        <div
          style={{
            background: 'linear-gradient(160deg, #ffffff 60%, #eff6ff 100%)',
            border: '2.5px solid #93c5fd',
            borderRadius: '20px',
            padding: '10px 10px 6px',
            boxShadow: '0 8px 32px rgba(37,99,235,0.22), 0 2px 8px rgba(0,0,0,0.10)',
            animation: 'robotBob 2s ease-in-out infinite',
            animationDelay: '0.1s',
            transition: 'transform 0.2s, box-shadow 0.2s',
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.transform = 'scale(1.10)';
            (e.currentTarget as HTMLElement).style.boxShadow =
              '0 12px 40px rgba(37,99,235,0.32), 0 4px 12px rgba(0,0,0,0.14)';
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.transform = 'scale(1)';
            (e.currentTarget as HTMLElement).style.boxShadow =
              '0 8px 32px rgba(37,99,235,0.22), 0 2px 8px rgba(0,0,0,0.10)';
          }}
        >
          {userRole === 'PARENT' ? (
            <svg width="64" height="76" viewBox="0 0 64 76" fill="none" xmlns="http://www.w3.org/2000/svg">
              <line x1="32" y1="4" x2="32" y2="14" stroke="#888" strokeWidth="2.5" strokeLinecap="round" />
              <circle cx="32" cy="3" r="3" fill="#f97316" />
              <rect x="16" y="14" width="32" height="24" rx="8" fill="#d1d5db" />
              <rect x="19" y="17" width="26" height="18" rx="6" fill="#e5e7eb" />
              <circle cx="25" cy="26" r="4" fill="white" />
              <circle cx="39" cy="26" r="4" fill="white" />
              <circle cx="25" cy="26" r="2" fill="#1d4ed8" />
              <circle cx="39" cy="26" r="2" fill="#1d4ed8" />
              <circle cx="26" cy="25" r="0.8" fill="white" />
              <circle cx="40" cy="25" r="0.8" fill="white" />
              <path d="M27 33 Q32 37 37 33" stroke="#9ca3af" strokeWidth="1.8" strokeLinecap="round" fill="none" />
              <rect x="28" y="38" width="8" height="5" rx="2" fill="#9ca3af" />
              <rect x="12" y="43" width="40" height="26" rx="10" fill="#d1d5db" />
              <rect x="18" y="48" width="28" height="16" rx="5" fill="#f97316" />
              <circle cx="25" cy="54" r="2.5" fill="#fed7aa" />
              <circle cx="32" cy="54" r="2.5" fill="#fef08a" />
              <circle cx="39" cy="54" r="2.5" fill="#bbf7d0" />
              <rect x="22" y="59" width="20" height="3" rx="1.5" fill="#fb923c" />
              <rect x="2" y="45" width="10" height="18" rx="5" fill="#d1d5db" />
              <rect x="52" y="45" width="10" height="18" rx="5" fill="#d1d5db" />
              <circle cx="7" cy="64" r="5" fill="#9ca3af" />
              <circle cx="57" cy="64" r="5" fill="#9ca3af" />
              <rect x="17" y="68" width="12" height="7" rx="3.5" fill="#f97316" />
              <rect x="35" y="68" width="12" height="7" rx="3.5" fill="#f97316" />
            </svg>
          ) : (
            <div
              style={{
                padding: '8px',
                color: '#1d4ed8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                height: '60px',
                width: '60px',
              }}
            >
              <svg
                width="40"
                height="40"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
              </svg>
            </div>
          )}
        </div>

        <style>{`
          @keyframes robotBob {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-5px); }
          }
        `}</style>
      </div>

      {/* ── Chat Window ── */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className="floating-chat-window"
          >
            {/* Header */}
            <div
              style={{
                padding: '1rem 1.5rem',
                backgroundColor: 'var(--primary)',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                {selectedContact && (
                  <button
                    onClick={() => setSelectedContact(null)}
                    style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', padding: 0 }}
                  >
                    ←
                  </button>
                )}
                <div style={{ fontWeight: 600, fontSize: '1.1rem' }}>
                  {selectedContact ? selectedContact.name : 'Direct Messages'}
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                style={{ background: 'none', border: 'none', color: 'white', cursor: 'pointer', padding: 0 }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Content */}
            <div style={{ flex: 1, overflowY: 'auto', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column' }}>
              {!selectedContact ? (
                // ── Contact List ──
                <div style={{ padding: '1rem' }}>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1rem' }}>
                    {userRole === 'PARENT' ? 'Connect with Teachers:' : 'Connect with Parents:'}
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {/* AI contact — only for parents */}
                    {userRole === 'PARENT' && (
                      <div
                        onClick={() =>
                          setSelectedContact({ id: 'ai-assistant', name: 'Academic Clarity AI', isAi: true })
                        }
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          padding: '1rem',
                          backgroundColor: 'white',
                          borderRadius: 'var(--radius)',
                          cursor: 'pointer',
                          boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
                          border: '1px solid var(--border-light)',
                          gap: '1rem',
                        }}
                      >
                        <div
                          style={{
                            width: '40px',
                            height: '40px',
                            borderRadius: '50%',
                            backgroundColor: 'rgba(180,83,9,0.1)',
                            color: 'var(--portal-accent)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 'bold',
                          }}
                        >
                          AI
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--portal-accent)' }}>Academic Clarity AI</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>AI Assistant · Powered by Groq</div>
                        </div>
                      </div>
                    )}

                    {contacts.length === 0 && userRole !== 'PARENT' ? (
                      <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-light)' }}>
                        No contacts available.
                      </div>
                    ) : (
                      contacts.map((contact) => (
                        <div
                          key={contact.id}
                          onClick={() => setSelectedContact(contact)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            padding: '1rem',
                            backgroundColor: 'white',
                            borderRadius: 'var(--radius)',
                            cursor: 'pointer',
                            boxShadow: '0 2px 4px rgba(0,0,0,0.02)',
                            transition: 'transform 0.1s, box-shadow 0.1s',
                            border: '1px solid var(--border-light)',
                            gap: '1rem',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.transform = 'translateY(-2px)';
                            e.currentTarget.style.boxShadow = 'var(--shadow-md)';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.transform = 'translateY(0)';
                            e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.02)';
                          }}
                        >
                          <div
                            style={{
                              width: '40px',
                              height: '40px',
                              borderRadius: '50%',
                              backgroundColor: 'var(--primary-light)',
                              color: 'var(--primary)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 'bold',
                            }}
                          >
                            {contact.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{contact.name}</div>
                            {contact.studentName && (
                              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                Parent of {contact.studentName}
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : (
                // ── Chat Messages ──
                <div style={{ padding: '1.5rem 1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {isLoading && activeMessages.length === 0 && (
                    <div style={{ textAlign: 'center', color: 'var(--text-light)', marginTop: '2rem' }}>
                      <div
                        style={{
                          display: 'inline-block',
                          width: '20px',
                          height: '20px',
                          border: '2px solid var(--primary)',
                          borderTopColor: 'transparent',
                          borderRadius: '50%',
                          animation: 'spin 1s linear infinite',
                        }}
                      />
                      <div style={{ fontSize: '0.8rem', marginTop: '0.5rem' }}>Loading messages...</div>
                    </div>
                  )}

                  {activeMessages.length === 0 && !isLoading && (
                    <div style={{ textAlign: 'center', color: 'var(--text-light)', marginTop: '2rem' }}>
                      Start the conversation...
                    </div>
                  )}

                  {activeMessages.map((msg, index) => {
                    const isMe = msg.senderId === 'me' || (selectedContact && msg.senderId !== selectedContact.id && msg.senderId !== 'ai');
                    const isAiMsg = msg.senderId === 'ai';

                    const msgDate = new Date(msg.createdAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
                    const prevMsg = activeMessages[index - 1];
                    const prevMsgDate = prevMsg ? new Date(prevMsg.createdAt).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }) : null;
                    const showDateDivider = msgDate !== prevMsgDate;

                    return (
                      <React.Fragment key={msg.id}>
                        {showDateDivider && (
                          <div style={{ textAlign: 'center', margin: '1.5rem 0 1rem 0' }}>
                            <span style={{ backgroundColor: '#f1f5f9', color: '#64748b', fontSize: '0.75rem', fontWeight: 600, padding: '0.3rem 0.8rem', borderRadius: '1rem', border: '1px solid #e2e8f0', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' }}>
                              {msgDate}
                            </span>
                          </div>
                        )}
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          style={{ display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start' }}
                        >
                        {/* Bubble row */}
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: isMe ? 'flex-end' : 'flex-start',
                            alignItems: 'flex-end',
                            gap: '0.5rem',
                            width: '100%',
                          }}
                        >
                          {!isMe && isAiChat && (
                            <div
                              style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                backgroundColor: '#f97316',
                                color: 'white',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.55rem',
                                fontWeight: 'bold',
                                flexShrink: 0,
                              }}
                            >
                              AI
                            </div>
                          )}
                          {!isMe && !isAiChat && (
                            <div
                              style={{
                                width: '28px',
                                height: '28px',
                                borderRadius: '50%',
                                backgroundColor: 'var(--secondary)',
                                color: 'white',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.75rem',
                                fontWeight: 'bold',
                                flexShrink: 0,
                              }}
                            >
                              {selectedContact.name.substring(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div
                            style={{
                              backgroundColor: isMe ? 'var(--primary)' : 'white',
                              color: isMe ? 'white' : 'var(--text-primary)',
                              padding: '0.75rem 1rem',
                              borderRadius: '1rem',
                              borderBottomRightRadius: isMe ? '0.25rem' : '1rem',
                              borderBottomLeftRadius: !isMe ? '0.25rem' : '1rem',
                              maxWidth: '75%',
                              boxShadow: '0 2px 5px rgba(0,0,0,0.05)',
                              border: !isMe ? '1px solid var(--border-light)' : 'none',
                              fontSize: '0.95rem',
                              lineHeight: '1.5',
                            }}
                          >
                            {msg.content}
                            <div style={{ fontSize: '0.55rem', opacity: 0.7, marginTop: '0.25rem', textAlign: 'right' }}>
                              {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        </div>

                        {/* Citations */}
                        {isAiMsg && msg.citations && msg.citations.length > 0 && (
                          <div
                            style={{
                              marginTop: '0.35rem',
                              marginLeft: '36px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.4rem',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-light)' }}>Sources:</span>
                            {msg.citations.map((c, i) => (
                              <span
                                key={i}
                                style={{
                                  fontSize: '0.7rem',
                                  background: '#eff6ff',
                                  color: '#1d4ed8',
                                  borderRadius: '4px',
                                  padding: '1px 6px',
                                  border: '1px solid #bfdbfe',
                                }}
                              >
                                {c}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Suggested Questions Chips */}
                        {isAiMsg && msg.suggestedQuestions && msg.suggestedQuestions.length > 0 && (
                          <div
                            style={{
                              marginTop: '0.6rem',
                              marginLeft: '36px',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.35rem',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.3rem',
                                fontSize: '0.72rem',
                                color: 'var(--text-light)',
                                marginBottom: '0.1rem',
                              }}
                            >
                              <Sparkles size={11} />
                              Suggested questions
                            </div>
                            {msg.suggestedQuestions.map((q, i) => (
                              <button
                                key={i}
                                onClick={() => sendMessage(q)}
                                disabled={isLoading}
                                style={{
                                  textAlign: 'left',
                                  background: 'white',
                                  border: '1px solid #bfdbfe',
                                  borderRadius: '20px',
                                  padding: '0.4rem 0.85rem',
                                  fontSize: '0.8rem',
                                  color: '#1d4ed8',
                                  cursor: isLoading ? 'not-allowed' : 'pointer',
                                  transition: 'background 0.15s, border-color 0.15s',
                                  opacity: isLoading ? 0.6 : 1,
                                }}
                                onMouseEnter={(e) => {
                                  if (!isLoading) {
                                    (e.currentTarget as HTMLElement).style.background = '#eff6ff';
                                    (e.currentTarget as HTMLElement).style.borderColor = '#93c5fd';
                                  }
                                }}
                                onMouseLeave={(e) => {
                                  (e.currentTarget as HTMLElement).style.background = 'white';
                                  (e.currentTarget as HTMLElement).style.borderColor = '#bfdbfe';
                                }}
                              >
                                {q}
                              </button>
                            ))}
                          </div>
                        )}
                      </motion.div>
                      </React.Fragment>
                    );
                  })}

                  {/* Typing indicator */}
                  {isLoading && isAiChat && (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      style={{ display: 'flex', alignItems: 'flex-end', gap: '0.5rem' }}
                    >
                      <div
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '50%',
                          backgroundColor: '#f97316',
                          color: 'white',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.55rem',
                          fontWeight: 'bold',
                          flexShrink: 0,
                        }}
                      >
                        AI
                      </div>
                      <div
                        style={{
                          background: 'white',
                          border: '1px solid var(--border-light)',
                          borderRadius: '1rem',
                          borderBottomLeftRadius: '0.25rem',
                          padding: '0.6rem 1rem',
                          display: 'flex',
                          gap: '4px',
                          alignItems: 'center',
                        }}
                      >
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            style={{
                              width: '6px',
                              height: '6px',
                              borderRadius: '50%',
                              backgroundColor: '#94a3b8',
                              display: 'inline-block',
                              animation: `typingDot 1.2s ease-in-out infinite`,
                              animationDelay: `${i * 0.2}s`,
                            }}
                          />
                        ))}
                        <style>{`
                          @keyframes typingDot {
                            0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
                            30% { transform: translateY(-4px); opacity: 1; }
                          }
                        `}</style>
                      </div>
                    </motion.div>
                  )}

                  <div ref={chatEndRef} />
                </div>
              )}
            </div>

            {/* Input */}
            {selectedContact && (
              <div
                style={{
                  padding: '1rem',
                  borderTop: '1px solid var(--border-light)',
                  backgroundColor: 'white',
                  flexShrink: 0,
                }}
              >
                <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '0.5rem' }}>
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={isAiChat ? 'Ask about attendance, marks...' : 'Type a message...'}
                    disabled={isLoading}
                    style={{
                      flex: 1,
                      padding: '0.75rem 1rem',
                      borderRadius: '2rem',
                      border: '1px solid var(--border-light)',
                      outline: 'none',
                      backgroundColor: '#f8fafc',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim() || isLoading}
                    style={{
                      width: '45px',
                      height: '45px',
                      borderRadius: '50%',
                      backgroundColor: inputText.trim() && !isLoading ? 'var(--primary)' : 'var(--border-light)',
                      color: 'white',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: inputText.trim() && !isLoading ? 'pointer' : 'default',
                      transition: 'background-color 0.2s',
                    }}
                  >
                    <Send size={18} style={{ marginLeft: '2px' }} />
                  </button>
                </form>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
