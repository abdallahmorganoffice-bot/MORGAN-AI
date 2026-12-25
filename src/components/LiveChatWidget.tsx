import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MessageSquare, Paperclip, Send, UserCheck, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiRequest, streamChatMessage } from '../lib/api';
import { CHAT_AGENTS } from '../shared/constants';
import type { ChatAgentType, ChatMessageRecord, ConversationRecord } from '../shared/types';

export function LiveChatWidget() {
  const {
    lang,
    user,
    chatOpen,
    setChatOpen,
    chatContextOrderId,
    navigate,
    notify,
    tr,
  } = useApp();

  const [conversation, setConversation] = useState<ConversationRecord | null>(null);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [draft, setDraft] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [sending, setSending] = useState(false);
  const [chatAgentType, setChatAgentType] = useState<ChatAgentType>('CUSTOMER_SUPPORT');
  const [chatError, setChatError] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(null);
  const [rating, setRating] = useState<number>(0);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiRequest<{ conversations: ConversationRecord[] }>('/api/chat/conversations');
      setConversations(data.conversations);
    } catch {
      // Quiet retry on next open
    }
  }, [user]);

  const openConversation = useCallback(async (convId: string) => {
    try {
      const data = await apiRequest<{ conversation: ConversationRecord; messages: ChatMessageRecord[] }>(
        `/api/chat/conversations/${convId}`,
      );
      setConversation(data.conversation);
      setMessages(data.messages);
      setRating(data.conversation.rating || 0);
      setChatError('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Unable to open chat.');
    }
  }, []);

  const ensureConversation = useCallback(async () => {
    if (!user) return;
    setChatError('');
    try {
      const res = await apiRequest<{ conversation: ConversationRecord }>('/api/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({
          chatAgentType,
          orderId: chatContextOrderId || undefined,
          language: lang,
        }),
      });
      await openConversation(res.conversation.id);
      await loadConversations();
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not start conversation.');
    }
  }, [user, chatAgentType, chatContextOrderId, lang, openConversation, loadConversations]);

  useEffect(() => {
    if (chatOpen && user) {
      loadConversations();
      if (!conversation || (chatContextOrderId && conversation.orderId !== chatContextOrderId)) {
        ensureConversation();
      }
    }
  }, [chatOpen, user, chatContextOrderId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!conversation || !draft.trim() || sending) return;
    const text = draft.trim();
    setDraft('');
    setChatError('');
    setSending(true);
    setStreamingText('');

    const optimistic: ChatMessageRecord = {
      id: `tmp_${Date.now()}`,
      conversationId: conversation.id,
      senderRole: 'CUSTOMER',
      senderId: user!.id,
      senderName: user!.name,
      content: text,
      language: lang,
      attachment: pendingAttachment || undefined,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);
    const att = pendingAttachment;
    setPendingAttachment(null);

    try {
      await streamChatMessage({
        conversationId: conversation.id,
        content: text,
        attachment: att || undefined,
        onDelta: (chunk) => setStreamingText((prev) => prev + chunk),
        onDone: async ({ error }) => {
          setStreamingText('');
          if (error) setChatError(error);
          await openConversation(conversation.id);
        },
      });
    } catch (err) {
      setStreamingText('');
      setChatError(err instanceof Error ? err.message : 'Message failed.');
    } finally {
      setSending(false);
    }
  };

  const handleEscalate = async () => {
    if (!conversation) return;
    try {
      await apiRequest(`/api/chat/conversations/${conversation.id}/escalate`, { method: 'POST' });
      await openConversation(conversation.id);
      notify(lang === 'ar' ? 'تم تصعيد المحادثة لفريق الدعم البشري.' : 'Escalated to human support.', 'info');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Escalation failed.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !conversation) return;
    if (file.size > 5 * 1024 * 1024) {
      setChatError(lang === 'ar' ? 'الحد الأقصى للملف 5 ميجابايت.' : 'Max attachment size is 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const result = String(reader.result || '');
        const base64Data = result.includes(',') ? result.split(',')[1] : result;
        const res = await apiRequest<{ attachment: typeof pendingAttachment }>(
          `/api/chat/conversations/${conversation.id}/upload`,
          {
            method: 'POST',
            body: JSON.stringify({ fileName: file.name, mimeType: file.type || 'text/plain', base64Data }),
          },
        );
        setPendingAttachment(res.attachment);
      } catch (err) {
        setChatError(err instanceof Error ? err.message : 'File upload rejected.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRate = async (score: number) => {
    if (!conversation) return;
    setRating(score);
    try {
      await apiRequest(`/api/chat/conversations/${conversation.id}/feedback`, {
        method: 'POST',
        body: JSON.stringify({ rating: score }),
      });
      notify(lang === 'ar' ? 'شكراً لتقييمك.' : 'Thank you for your feedback.', 'success');
    } catch {
      // Quiet fail
    }
  };

  if (!chatOpen) {
    return (
      <button
        type="button"
        onClick={() => setChatOpen(true)}
        aria-label={tr('chatTitle')}
        className="fixed bottom-5 end-5 z-40 inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-full shadow-lg hover:bg-blue-900 dark:hover:bg-blue-500 transition-transform active:scale-95 cursor-pointer"
      >
        <MessageSquare className="w-4 h-4" />
        <span className="hidden sm:inline">{lang === 'ar' ? 'المحادثة الفورية' : 'Live chat'}</span>
      </button>
    );
  }

  return (
    <section
      aria-label={tr('chatTitle')}
      className="fixed bottom-4 end-4 z-50 w-[min(94vw,400px)] h-[min(82vh,580px)] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">{tr('chatTitle')}</div>
          <div className="text-[11px] text-slate-300">{tr('chatSubtitle')}</div>
        </div>
        <button
          type="button"
          aria-label="Close chat"
          onClick={() => setChatOpen(false)}
          className="p-1.5 rounded hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!user ? (
        <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {lang === 'ar'
              ? 'سجّل الدخول لاستخدام الدردشة الداخلية الآمنة وحفظ سجل محادثاتك وربط طلباتك (بدون رقم هاتف).'
              : 'Sign in to use isolated native live chat with conversation history and verified order lookup — no phone number required.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setChatOpen(false);
              navigate('auth');
            }}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer"
          >
            {tr('signIn')}
          </button>
        </div>
      ) : (
        <>
          {/* Desk Selector & Escalate */}
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/80">
            <select
              aria-label="Select chat specialist desk"
              value={chatAgentType}
              onChange={(e) => setChatAgentType(e.target.value as ChatAgentType)}
              className="text-xs px-2 py-1 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded text-slate-800 dark:text-slate-200"
            >
              {CHAT_AGENTS.map((a) => (
                <option key={a.id} value={a.id}>{a.label[lang]}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleEscalate}
              disabled={!conversation || conversation.humanTakeover}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-800 dark:text-blue-400 hover:underline disabled:text-emerald-700 disabled:no-underline cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{conversation?.humanTakeover ? tr('humanAssigned') : tr('escalateHuman')}</span>
            </button>
          </div>

          {/* History switcher */}
          {conversations.length > 1 && (
            <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex gap-2 overflow-x-auto text-[11px]">
              {conversations.slice(0, 4).map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openConversation(c.id)}
                  className={`whitespace-nowrap px-2 py-0.5 rounded cursor-pointer ${
                    conversation?.id === c.id
                      ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  #{idx + 1} · {c.status}
                </button>
              ))}
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.senderRole === 'CUSTOMER' ? 'items-end' : 'items-start'}`}
              >
                <div className="text-[10px] text-slate-400 mb-0.5">{m.senderName}</div>
                <div
                  className={`max-w-[85%] px-3 py-2 rounded-lg whitespace-pre-wrap leading-relaxed ${
                    m.senderRole === 'CUSTOMER'
                      ? 'bg-blue-800 dark:bg-blue-600 text-white'
                      : m.senderRole === 'SYSTEM'
                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      : m.senderRole === 'HUMAN_AGENT'
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-slate-900 dark:text-slate-100'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {m.content}
                  {m.attachment && (
                    <div className="mt-1.5 text-[10px] opacity-80 font-mono">
                      Attachment: {m.attachment.fileName}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {streamingText && (
              <div className="flex flex-col items-start">
                <div className="text-[10px] text-slate-400 mb-0.5">Morgan AI</div>
                <div className="max-w-[85%] px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                  {streamingText}
                </div>
              </div>
            )}

            {chatError && (
              <div role="alert" className="p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-900 dark:text-amber-200">
                {chatError}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Feedback strip */}
          {messages.length >= 2 && (
            <div className="px-3 py-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
              <span>{lang === 'ar' ? 'قيّم المحادثة:' : 'Rate chat:'}</span>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleRate(n)}
                    className={`px-1.5 py-0.5 rounded cursor-pointer ${
                      rating >= n ? 'text-amber-600 font-bold' : 'text-slate-400 hover:text-slate-600'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Input */}
          <form onSubmit={handleSend} className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
            {pendingAttachment && (
              <div className="text-[11px] text-blue-800 dark:text-blue-400 flex items-center justify-between">
                <span className="truncate">{pendingAttachment.fileName}</span>
                <button type="button" onClick={() => setPendingAttachment(null)} className="text-slate-500 cursor-pointer">
                  ×
                </button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept=".txt,.md,.pdf,.png,.jpg,.jpeg,.webp,.json,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                aria-label="Attach file"
                onClick={() => fileRef.current?.click()}
                className="p-2 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={tr('chatPlaceholder')}
                aria-label={tr('chatPlaceholder')}
                className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label={tr('send')}
                className="p-2 bg-blue-800 dark:bg-blue-600 text-white rounded-md hover:bg-blue-900 dark:hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
