import { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { apiRequest, getAuthToken } from '../lib/api';
import { formatMoney, getStatusLabel, getStatusTone, isStaffRole } from '../shared/engine';
import type {
  AgentDefinition,
  AuditLogRecord,
  ChatMessageRecord,
  ConversationRecord,
  DigitalService,
  InternalNoteRecord,
  OrderRecord,
  ProviderRecord,
  PublicUser,
  SavedReply,
  SystemSettings,
} from '../shared/types';
import { StatusText } from './UiHelpers';
import { AdminAccessGate } from './AdminAccessGate';
import { AdminFinanceConsole } from './AdminFinanceConsole';
import { AdminPaymentGatewaysPanel, AdminSecurityShieldPanel } from './AccountSecurityPanels';
import { AdminMarketingPanel, AdminReportsPanel } from './AdminGrowthPanels';
import { AdminPromoStudio } from './AdminPromoStudio';
import { AdminWorkforceStudio } from './AdminWorkforceStudio';

type AdminSection =
  | 'overview'
  | 'reports'
  | 'workforce'
  | 'promo'
  | 'marketing'
  | 'security'
  | 'orders'
  | 'services'
  | 'agents'
  | 'providers'
  | 'inbox'
  | 'finance'
  | 'customers'
  | 'audit'
  | 'settings';

export function AdminView() {
  const { lang, currency, user, notify, refreshCatalog, tr } = useApp();
  const [section, setSection] = useState<AdminSection>('overview');
  const [overview, setOverview] = useState<{
    metrics: Record<string, number | null>;
    ledgerSummary: Record<string, number | boolean>;
    providers: ProviderRecord[];
    recentAudit: AuditLogRecord[];
  } | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [services, setServices] = useState<DigitalService[]>([]);
  const [agents, setAgents] = useState<AgentDefinition[]>([]);
  const [providers, setProviders] = useState<ProviderRecord[]>([]);
  const [customers, setCustomers] = useState<PublicUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  // Unified Inbox State
  const [inbox, setInbox] = useState<ConversationRecord[]>([]);
  const [savedReplies, setSavedReplies] = useState<SavedReply[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [convMessages, setConvMessages] = useState<ChatMessageRecord[]>([]);
  const [convNotes, setConvNotes] = useState<InternalNoteRecord[]>([]);
  const [replyDraft, setReplyDraft] = useState('');
  const [noteDraft, setNoteDraft] = useState('');

  const loadSection = useCallback(async (sec: AdminSection) => {
    if (!user || !isStaffRole(user.role)) return;
    try {
      if (sec === 'overview') {
        const data = await apiRequest<typeof overview>('/api/admin/overview');
        setOverview(data);
      } else if (sec === 'orders') {
        const data = await apiRequest<{ orders: OrderRecord[] }>('/api/orders');
        setOrders(data.orders);
      } else if (sec === 'services' || sec === 'marketing' || sec === 'promo') {
        const data = await apiRequest<{ services: DigitalService[] }>('/api/admin/services');
        setServices(data.services);
      } else if (sec === 'agents') {
        const data = await apiRequest<{ agents: AgentDefinition[] }>('/api/admin/agents');
        setAgents(data.agents);
      } else if (sec === 'providers') {
        const data = await apiRequest<{ providers: ProviderRecord[] }>('/api/admin/providers');
        setProviders(data.providers);
      } else if (sec === 'inbox') {
        const data = await apiRequest<{ conversations: ConversationRecord[]; savedReplies: SavedReply[] }>('/api/admin/chat/inbox');
        setInbox(data.conversations);
        setSavedReplies(data.savedReplies);
      } else if (sec === 'customers') {
        const data = await apiRequest<{ users: PublicUser[] }>('/api/admin/customers');
        setCustomers(data.users);
      } else if (sec === 'audit') {
        const data = await apiRequest<{ logs: AuditLogRecord[] }>('/api/admin/audit');
        setAuditLogs(data.logs);
      } else if (sec === 'settings') {
        const data = await apiRequest<{ settings: SystemSettings }>('/api/admin/settings');
        setSettings(data.settings);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load admin view.', 'error');
    }
  }, [user, notify]);

  useEffect(() => {
    loadSection(section);
  }, [section, loadSection]);

  const openInboxThread = async (convId: string) => {
    setSelectedConvId(convId);
    try {
      const data = await apiRequest<{
        messages: ChatMessageRecord[];
        internalNotes?: InternalNoteRecord[];
      }>(`/api/chat/conversations/${convId}`);
      setConvMessages(data.messages);
      setConvNotes(data.internalNotes || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to open thread.', 'error');
    }
  };

  if (!user || !isStaffRole(user.role)) {
    return <AdminAccessGate />;
  }

  const handleToggleService = async (srv: DigitalService) => {
    const next = srv.availability === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    try {
      await apiRequest(`/api/admin/services/${srv.id}/activation`, {
        method: 'POST',
        body: JSON.stringify({ availability: next }),
      });
      await loadSection('services');
      await refreshCatalog();
      notify(`Service ${srv.slug} updated to ${next}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Activation blocked.', 'error');
    }
  };

  const handleToggleAgent = async (agent: AgentDefinition) => {
    try {
      await apiRequest(`/api/admin/agents/${agent.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !agent.enabled }),
      });
      await loadSection('agents');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Agent update failed.', 'error');
    }
  };

  const handleCheckProvider = async (id: string) => {
    try {
      const res = await apiRequest<{ status: string; detail: string; latencyMs: number }>(
        `/api/admin/providers/${id}/health`,
        { method: 'POST' },
      );
      notify(`${res.status} (${res.latencyMs}ms): ${res.detail}`, res.status === 'HEALTHY' ? 'success' : 'info');
      loadSection('providers');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Health check failed.', 'error');
    }
  };

  const handleSendHumanReply = async () => {
    if (!selectedConvId || !replyDraft.trim()) return;
    try {
      await apiRequest(`/api/admin/chat/${selectedConvId}/reply`, {
        method: 'POST',
        body: JSON.stringify({ content: replyDraft }),
      });
      setReplyDraft('');
      await openInboxThread(selectedConvId);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reply failed.', 'error');
    }
  };

  const handleAddNote = async () => {
    if (!selectedConvId || !noteDraft.trim()) return;
    try {
      await apiRequest(`/api/admin/chat/${selectedConvId}/note`, {
        method: 'POST',
        body: JSON.stringify({ content: noteDraft }),
      });
      setNoteDraft('');
      await openInboxThread(selectedConvId);
      notify(lang === 'ar' ? 'تم حفظ الملاحظة الداخلية (مخفية عن العميل).' : 'Internal note saved (hidden from customer).', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Note failed.', 'error');
    }
  };

  const handleResolveRefund = async (refundId: string, approve: boolean) => {
    try {
      await apiRequest(`/api/admin/refunds/${refundId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ approve }),
      });
      await loadSection('finance');
      notify(approve ? 'Refund completed.' : 'Refund rejected.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to resolve refund.', 'error');
    }
  };

  const handleDownloadBackup = async () => {
    const token = getAuthToken();
    const res = await fetch('/api/admin/backup', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      notify('Backup export denied.', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'morgan-ai-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const navItems: { id: AdminSection; label: string }[] = [
    { id: 'overview', label: lang === 'ar' ? 'نظرة عامة' : 'Overview' },
    { id: 'reports', label: lang === 'ar' ? 'التقارير اليومية' : 'Daily Reports' },
    { id: 'workforce', label: lang === 'ar' ? 'فريق الروبوتات والتطوير AI' : 'AI Robots & Evolution' },
    { id: 'promo', label: lang === 'ar' ? 'استوديو الإعلانات والفيديو' : 'Promo & Video Studio' },
    { id: 'marketing', label: lang === 'ar' ? 'استوديو التسويق AI' : 'AI Marketing Studio' },
    { id: 'security', label: lang === 'ar' ? 'درع الحماية والأمان' : 'Security Shield' },
    { id: 'orders', label: lang === 'ar' ? 'الطلبات' : 'Orders' },
    { id: 'services', label: lang === 'ar' ? 'الخدمات والتفعيل' : 'Services & Gate' },
    { id: 'agents', label: lang === 'ar' ? 'وكلاء الذكاء الاصطناعي' : 'AI Agents' },
    { id: 'providers', label: lang === 'ar' ? 'المزودون والصحة' : 'Providers' },
    { id: 'inbox', label: lang === 'ar' ? 'صندوق المحادثات' : 'Chat Inbox' },
    { id: 'finance', label: lang === 'ar' ? 'المالية والسجل' : 'Ledger & Refunds' },
    { id: 'customers', label: lang === 'ar' ? 'العملاء والصلاحيات' : 'Users & RBAC' },
    { id: 'audit', label: lang === 'ar' ? 'سجل التدقيق' : 'Audit Logs' },
    { id: 'settings', label: lang === 'ar' ? 'بوابات الدفع والبنك' : 'Gateways & Payouts' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-8">
        {/* Sidebar */}
        <aside className="lg:w-60 shrink-0">
          <div className="mb-4">
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">{tr('adminTitle')}</h1>
            <div className="text-xs text-slate-500 dark:text-slate-400">{user.role}</div>
          </div>
          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-2 lg:pb-0">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`text-start px-3 py-2 text-xs sm:text-sm rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                  section === item.id
                    ? 'bg-slate-900 text-white dark:bg-blue-600'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 min-w-0 space-y-6">
          {section === 'overview' && overview && (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: lang === 'ar' ? 'العملاء' : 'Customers', value: String(overview.metrics.totalCustomers ?? 0) },
                  { label: lang === 'ar' ? 'الطلبات الممولة' : 'Funded orders', value: String(overview.metrics.fundedOrders ?? 0) },
                  { label: lang === 'ar' ? 'الخدمات المفعلة' : 'Active services', value: `${overview.metrics.activeServices}/${overview.metrics.totalServices}` },
                  { label: lang === 'ar' ? 'الرصيد الصافي' : 'Ledger net', value: formatMoney(Number(overview.ledgerSummary.netBalanceCents || 0), currency) },
                ].map((m) => (
                  <div key={m.label} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                    <div className="text-xs text-slate-500 dark:text-slate-400">{m.label}</div>
                    <div className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">{m.value}</div>
                  </div>
                ))}
              </div>
              <div className="p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                <h2 className="text-sm font-semibold mb-3">{lang === 'ar' ? 'آخر أحداث الأمان والتدقيق' : 'Recent security & audit events'}</h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {overview.recentAudit.length === 0 ? (
                    <div className="py-4 text-slate-500">No audit events yet.</div>
                  ) : (
                    overview.recentAudit.map((a) => (
                      <div key={a.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                        <span className="font-mono text-slate-800 dark:text-slate-200">{a.action}</span>
                        <span className="text-slate-500">{a.details}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {section === 'orders' && (
            <div className="overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="text-start py-3 px-4">#</th>
                    <th className="text-start py-3 px-4">{lang === 'ar' ? 'الخدمة' : 'Service'}</th>
                    <th className="text-start py-3 px-4">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="text-end py-3 px-4">{lang === 'ar' ? 'الممول' : 'Funded'}</th>
                    <th className="text-end py-3 px-4">{lang === 'ar' ? 'المحجوز' : 'Reserved'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {orders.length === 0 ? (
                    <tr><td colSpan={5} className="py-8 text-center text-slate-500">No orders yet.</td></tr>
                  ) : (
                    orders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-3 px-4 font-mono text-xs">{o.orderNumber}</td>
                        <td className="py-3 px-4">{o.serviceName[lang]}</td>
                        <td className="py-3 px-4 text-xs"><StatusText label={getStatusLabel(o.status, lang)} tone={getStatusTone(o.status)} /></td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums">{formatMoney(o.fundedAmountCentsUsd, currency)}</td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums">{formatMoney(o.reservedAmountCentsUsd, currency)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {section === 'services' && (
            <div className="overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="text-start py-3 px-4">{lang === 'ar' ? 'الخدمة' : 'Service'}</th>
                    <th className="text-start py-3 px-4">{lang === 'ar' ? 'الحالة' : 'Availability'}</th>
                    <th className="text-end py-3 px-4">{lang === 'ar' ? 'السعر' : 'Price'}</th>
                    <th className="text-end py-3 px-4">{lang === 'ar' ? 'التكلفة المتوقعة' : 'Est. cost'}</th>
                    <th className="text-end py-3 px-4">{lang === 'ar' ? 'تفعيل/إيقاف' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {services.map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 px-4 font-medium">{s.name[lang]}</td>
                      <td className="py-3 px-4 text-xs">
                        <StatusText label={s.availability} tone={s.availability === 'ACTIVE' ? 'success' : 'warning'} />
                      </td>
                      <td className="py-3 px-4 text-end font-mono tabular-nums">{formatMoney(s.priceUsdCents, currency)}</td>
                      <td className="py-3 px-4 text-end font-mono tabular-nums">{formatMoney(s.expectedExecutionCostCents, currency)}</td>
                      <td className="py-3 px-4 text-end">
                        <button
                          type="button"
                          onClick={() => handleToggleService(s)}
                          className="text-xs font-medium text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {s.availability === 'ACTIVE' ? 'Pause' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section === 'agents' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {agents.map((a) => (
                <div key={a.id} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-semibold text-sm text-slate-900 dark:text-white">{a.name[lang]}</h3>
                      <StatusText label={a.enabled ? 'Enabled' : 'Disabled'} tone={a.enabled ? 'success' : 'neutral'} />
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{a.description[lang]}</p>
                    <div className="mt-2 text-[11px] font-mono text-slate-500">
                      Tools: {a.allowedTools.join(', ')} · Max spend: {formatMoney(a.maxSpendCentsPerRun, 'USD')}
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                    <span className="font-mono text-slate-500">Runs: {a.totalRuns} (OK {a.successfulRuns})</span>
                    <button
                      type="button"
                      onClick={() => handleToggleAgent(a)}
                      className="text-blue-800 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      {a.enabled ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {section === 'providers' && (
            <div className="space-y-4">
              {providers.map((p) => (
                <div key={p.id} className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold text-sm">{p.name}</span>
                      <StatusText
                        label={p.configured ? p.mode : 'UNCONFIGURED'}
                        tone={p.configured ? (p.mode === 'LIVE' ? 'success' : 'info') : 'warning'}
                      />
                    </div>
                    <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">{p.notes}</div>
                    <div className="mt-1 text-[11px] font-mono text-slate-500">
                      Adapter: {p.adapter} · Circuit: {p.circuitState}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCheckProvider(p.id)}
                    className="px-3.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
                  >
                    Run health check
                  </button>
                </div>
              ))}
            </div>
          )}

          {section === 'inbox' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-4 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
                {inbox.length === 0 ? (
                  <div className="p-6 text-xs text-slate-500">No conversations yet.</div>
                ) : (
                  inbox.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openInboxThread(c.id)}
                      className={`w-full text-start p-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 ${
                        selectedConvId === c.id ? 'bg-slate-100 dark:bg-slate-800' : ''
                      }`}
                    >
                      <div className="text-sm font-medium">{c.customerName}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {c.chatAgentType} · {c.status} · {c.priority}
                      </div>
                    </button>
                  ))
                )}
              </div>

              <div className="lg:col-span-8 border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-4">
                {!selectedConvId ? (
                  <div className="text-sm text-slate-500">Select a conversation to view history, reply, or add private internal notes.</div>
                ) : (
                  <>
                    <div className="max-h-64 overflow-y-auto space-y-2 text-xs border-b border-slate-200 dark:border-slate-800 pb-4">
                      {convMessages.map((m) => (
                        <div key={m.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-800/60">
                          <div className="font-semibold text-[11px] text-slate-500">{m.senderName} ({m.senderRole})</div>
                          <div className="mt-1 whitespace-pre-wrap">{m.content}</div>
                        </div>
                      ))}
                    </div>

                    {/* Saved Replies */}
                    <div className="flex flex-wrap gap-2">
                      {savedReplies.map((sr) => (
                        <button
                          key={sr.id}
                          type="button"
                          onClick={() => setReplyDraft(lang === 'ar' ? sr.contentAr : sr.contentEn)}
                          className="text-[11px] px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {sr.title}
                        </button>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="Send human agent reply (visible to customer)..."
                        className="flex-1 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
                      />
                      <button
                        type="button"
                        onClick={handleSendHumanReply}
                        className="px-4 py-2 text-xs font-medium text-white bg-blue-800 dark:bg-blue-600 rounded-md cursor-pointer"
                      >
                        Reply
                      </button>
                    </div>

                    <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                        Internal Notes (Staff Only — never exposed to customers)
                      </div>
                      {convNotes.map((n) => (
                        <div key={n.id} className="p-2.5 text-xs rounded bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                          <span className="font-semibold">{n.authorName}: </span>{n.content}
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <input
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="Add private internal note..."
                          className="flex-1 px-3 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={handleAddNote}
                          className="px-4 py-2 text-xs font-medium border border-amber-600 text-amber-800 dark:text-amber-300 rounded-md cursor-pointer"
                        >
                          Save note
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {section === 'finance' && (
            <AdminFinanceConsole onResolveRefund={handleResolveRefund} />
          )}

          {section === 'customers' && (
            <div className="overflow-x-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                    <th className="text-start py-3 px-4">Name</th>
                    <th className="text-start py-3 px-4">Email</th>
                    <th className="text-start py-3 px-4">Role</th>
                    <th className="text-start py-3 px-4">Referral Code</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {customers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4 font-medium">{u.name}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-400">{u.email}</td>
                      <td className="py-3 px-4 font-mono text-xs">{u.role}</td>
                      <td className="py-3 px-4 font-mono text-xs">{u.referralCode}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section === 'audit' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {auditLogs.length === 0 ? (
                <div className="p-6 text-slate-500">No audit logs recorded yet.</div>
              ) : (
                auditLogs.map((a) => (
                  <div key={a.id} className="p-4 flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold">{a.action}</span>
                      <span className="mx-1.5 text-slate-400">·</span>
                      <StatusText label={a.severity} tone={a.severity === 'CRITICAL' ? 'danger' : a.severity === 'WARNING' ? 'warning' : 'neutral'} />
                      <div className="mt-0.5 text-slate-600 dark:text-slate-400">{a.details}</div>
                    </div>
                    <span className="font-mono text-slate-400">{a.timestamp}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {section === 'reports' && <AdminReportsPanel />}
          {section === 'workforce' && <AdminWorkforceStudio />}
          {section === 'promo' && <AdminPromoStudio catalog={services} />}
          {section === 'marketing' && <AdminMarketingPanel catalog={services} />}
          {section === 'security' && <AdminSecurityShieldPanel />}

          {section === 'settings' && settings && (
            <AdminPaymentGatewaysPanel
              settings={settings}
              onSaved={(next) => setSettings(next)}
              onDownloadBackup={handleDownloadBackup}
            />
          )}
        </div>
      </div>
    </div>
  );
}
