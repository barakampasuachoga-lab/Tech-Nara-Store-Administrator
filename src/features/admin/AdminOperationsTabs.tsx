import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Check, X as XIcon } from 'lucide-react';
import { api, extractErrorMessage, getAccessToken } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { formatDate, formatDateTime, formatKES, statusColorClass } from '../../utils/format';

export function AdminOrdersTab() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const ordersQuery = useQuery({
    queryKey: ['admin-orders', search, statusFilter],
    queryFn: async () =>
      (await api.get(`/admin/orders?q=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`)).data.data as any[],
  });

  const updateStatus = useMutation({
    mutationFn: async ({ id, orderStatus }: { id: string; orderStatus: string }) =>
      api.put(`/admin/orders/${id}/status`, { orderStatus }),
    onSuccess: () => {
      showToast('Order status updated.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const updatePayment = useMutation({
    mutationFn: async ({ id, paymentStatus }: { id: string; paymentStatus: string }) =>
      api.put(`/admin/orders/${id}/payment-status`, { paymentStatus }),
    onSuccess: () => {
      showToast('Payment status updated.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap gap-3">
          <input
            type="search"
            placeholder="Order # or customer..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-60 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="">All Statuses</option>
            {['Pending', 'AwaitingPayment', 'Paid', 'Processing', 'ReadyForDispatch', 'Shipped', 'Delivered', 'Cancelled', 'Refunded'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Method</th>
              <th className="px-4 py-3">Payment Status</th>
              <th className="px-4 py-3">Order Status</th>
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(ordersQuery.data || []).map((o) => (
              <tr key={o.id}>
                <td className="px-4 py-3 font-mono font-semibold">
                  <Link to={`/orders/${o.id}`} className="text-blue-700 dark:text-blue-400 hover:underline">
                    {o.order_number}
                  </Link>
                  <div className="text-[11px] text-slate-400">{formatDate(o.created_at)}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium">{o.customer_name}</div>
                  <div className="text-slate-500">{o.customer_email}</div>
                </td>
                <td className="px-4 py-3">{o.payment_method}</td>
                <td className="px-4 py-3">
                  <select
                    value={o.payment_status}
                    onChange={(e) => updatePayment.mutate({ id: o.id, paymentStatus: e.target.value })}
                    className={`rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-semibold ${statusColorClass(o.payment_status)}`}
                  >
                    {['Pending', 'Processing', 'Paid', 'Failed', 'Cancelled', 'Refunded'].map((ps) => (
                      <option key={ps} value={ps}>{ps}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <select
                    value={o.order_status}
                    onChange={(e) => updateStatus.mutate({ id: o.id, orderStatus: e.target.value })}
                    className={`rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-semibold ${statusColorClass(o.order_status)}`}
                  >
                    {['Pending', 'AwaitingPayment', 'Paid', 'Processing', 'ReadyForDispatch', 'Shipped', 'Delivered', 'Cancelled', 'Returned', 'Refunded'].map((os) => (
                      <option key={os} value={os}>{os}</option>
                    ))}
                  </select>
                </td>
                <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">{formatKES(o.total_amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminCustomersTab() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');

  const customersQuery = useQuery({
    queryKey: ['admin-customers', search],
    queryFn: async () => (await api.get(`/admin/customers?q=${encodeURIComponent(search)}`)).data.data as any[],
  });

  const toggleStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'Active' | 'Suspended' }) =>
      api.put(`/admin/customers/${id}/status`, { status }),
    onSuccess: (res) => {
      showToast(res.data.message, 'info');
      queryClient.invalidateQueries({ queryKey: ['admin-customers'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-4">
      <input
        type="search"
        placeholder="Search customers by name, email, phone..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-72 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
      />
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3 text-right">Orders</th>
              <th className="px-4 py-3 text-right">Total Spend</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(customersQuery.data || []).map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3">
                  <div className="font-medium">{c.name}</div>
                  <div className="text-xs text-slate-500">{c.email}</div>
                </td>
                <td className="px-4 py-3 font-mono text-xs">{c.phone || '—'}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{c.order_count}</td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatKES(c.total_spent)}</td>
                <td className={`px-4 py-3 text-xs font-semibold ${statusColorClass(c.status)}`}>{c.status}</td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleStatus.mutate({ id: c.id, status: c.status === 'Active' ? 'Suspended' : 'Active' })}
                    className="px-3 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    {c.status === 'Active' ? 'Suspend' : 'Reactivate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminPaymentsTab() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const paymentsQuery = useQuery({
    queryKey: ['admin-payments'],
    queryFn: async () => (await api.get('/admin/payments')).data.data as any[],
  });

  const reconcile = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'Paid' | 'Failed' | 'Refunded' }) =>
      api.post(`/admin/payments/${id}/reconcile`, { status }),
    onSuccess: () => {
      showToast('Payment reconciled.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-payments'] });
      queryClient.invalidateQueries({ queryKey: ['admin-orders'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-500 border-b border-slate-200 dark:border-slate-800">
          <tr>
            <th className="px-4 py-3">Order</th>
            <th className="px-4 py-3">Method</th>
            <th className="px-4 py-3">M-Pesa Receipt / Ref</th>
            <th className="px-4 py-3 text-right">Amount</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Reconcile</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {(paymentsQuery.data || []).map((p) => (
            <tr key={p.id}>
              <td className="px-4 py-3 font-mono font-semibold">{p.order_number}</td>
              <td className="px-4 py-3">{p.method}</td>
              <td className="px-4 py-3 font-mono text-slate-500">{p.mpesa_receipt_number || p.checkout_request_id || '—'}</td>
              <td className="px-4 py-3 text-right font-mono font-bold tabular-nums">{formatKES(p.amount)}</td>
              <td className={`px-4 py-3 font-semibold ${statusColorClass(p.status)}`}>{p.status}</td>
              <td className="px-4 py-3 text-right space-x-2">
                {p.status !== 'Paid' && (
                  <button
                    type="button"
                    onClick={() => reconcile.mutate({ id: p.id, status: 'Paid' })}
                    className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold"
                  >
                    Mark Paid
                  </button>
                )}
                {p.status === 'Paid' && (
                  <button
                    type="button"
                    onClick={() => reconcile.mutate({ id: p.id, status: 'Refunded' })}
                    className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 font-semibold"
                  >
                    Refund
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminCouponsTab() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    code: '',
    description: '',
    discountType: 'Percentage',
    discountValue: 10,
    minPurchaseAmount: 10000,
    usageLimit: 100,
  });

  const couponsQuery = useQuery({
    queryKey: ['admin-coupons'],
    queryFn: async () => (await api.get('/admin/coupons')).data.data as any[],
  });

  const createCoupon = useMutation({
    mutationFn: async () =>
      api.post('/admin/coupons', {
        ...form,
        discountValue: Number(form.discountValue),
        minPurchaseAmount: Number(form.minPurchaseAmount),
        usageLimit: Number(form.usageLimit),
      }),
    onSuccess: () => {
      showToast('Coupon created.', 'success');
      setForm({ code: '', description: '', discountType: 'Percentage', discountValue: 10, minPurchaseAmount: 10000, usageLimit: 100 });
      queryClient.invalidateQueries({ queryKey: ['admin-coupons'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => api.put(`/admin/coupons/${id}`, { isActive }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin-coupons'] }),
  });

  return (
    <div className="space-y-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          createCoupon.mutate();
        }}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
      >
        <h3 className="font-display text-base font-bold">Create Promotional Coupon</h3>
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
          <input
            required
            placeholder="CODE (e.g. NARA15)"
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono uppercase"
          />
          <select
            value={form.discountType}
            onChange={(e) => setForm({ ...form, discountType: e.target.value })}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="Percentage">Percentage (%)</option>
            <option value="Fixed">Fixed (KES)</option>
          </select>
          <input
            type="number"
            required
            min={1}
            value={form.discountValue}
            onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
            placeholder="Value"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
          />
          <input
            type="number"
            min={0}
            value={form.minPurchaseAmount}
            onChange={(e) => setForm({ ...form, minPurchaseAmount: Number(e.target.value) })}
            placeholder="Min KES"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
          />
          <button type="submit" className="rounded-lg bg-blue-700 text-white text-sm font-semibold px-4 py-2">
            Create Coupon
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Discount</th>
              <th className="px-4 py-3">Min Order</th>
              <th className="px-4 py-3 text-right">Usage</th>
              <th className="px-4 py-3 text-right">State</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(couponsQuery.data || []).map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-mono font-bold">{c.code}</td>
                <td className="px-4 py-3 font-mono">
                  {c.discount_type === 'Percentage' ? `${c.discount_value}%` : formatKES(c.discount_value)}
                </td>
                <td className="px-4 py-3 font-mono">{formatKES(c.min_purchase_amount)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  {c.used_count} / {c.usage_limit ?? '∞'}
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => toggleActive.mutate({ id: c.id, isActive: !c.is_active })}
                    className={`px-3 py-1 rounded text-xs font-semibold border ${
                      c.is_active ? 'border-emerald-300 text-emerald-700' : 'border-slate-300 text-slate-500'
                    }`}
                  >
                    {c.is_active ? 'Active' : 'Inactive'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminReviewsTab() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const reviewsQuery = useQuery({
    queryKey: ['admin-reviews'],
    queryFn: async () => (await api.get('/admin/reviews')).data.data as any[],
  });

  const moderate = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'Approved' | 'Rejected' }) =>
      api.put(`/admin/reviews/${id}/status`, { status }),
    onSuccess: () => {
      showToast('Review status updated.', 'info');
      queryClient.invalidateQueries({ queryKey: ['admin-reviews'] });
    },
  });

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
      {(reviewsQuery.data || []).map((r) => (
        <div key={r.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs text-slate-500">
              <span className="font-semibold text-slate-900 dark:text-white">{r.product_name}</span> · {r.author_name} ·{' '}
              <span className="font-mono">{r.rating}/5</span> ·{' '}
              <span className={statusColorClass(r.status)}>{r.status}</span>
            </div>
            <p className="text-sm font-semibold">{r.title}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">{r.comment}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => moderate.mutate({ id: r.id, status: 'Approved' })}
              className="px-3 py-1.5 rounded-lg border border-emerald-300 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Approve</span>
            </button>
            <button
              type="button"
              onClick={() => moderate.mutate({ id: r.id, status: 'Rejected' })}
              className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold inline-flex items-center gap-1"
            >
              <XIcon className="h-3.5 w-3.5" />
              <span>Reject</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminSupportTab() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const ticketsQuery = useQuery({
    queryKey: ['admin-support'],
    queryFn: async () => (await api.get('/admin/support')).data.data as any[],
  });

  const replyMutation = useMutation({
    mutationFn: async ({ id, message, status }: { id: string; message: string; status: string }) =>
      api.post(`/admin/support/${id}/reply`, { message, status }),
    onSuccess: (_, vars) => {
      showToast('Reply sent to customer.', 'success');
      setReplyText((p) => ({ ...p, [vars.id]: '' }));
      queryClient.invalidateQueries({ queryKey: ['admin-support'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-4">
      {(ticketsQuery.data || []).length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-sm text-slate-500">
          No support tickets open right now.
        </div>
      ) : (
        (ticketsQuery.data || []).map((t) => (
          <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex flex-wrap justify-between gap-2 text-xs">
              <div>
                <span className="font-mono font-bold">{t.ticket_number}</span> ·{' '}
                <span className="font-semibold">{t.subject}</span> ({t.name} · {t.email})
              </div>
              <span className={`font-semibold ${statusColorClass(t.status)}`}>{t.status}</span>
            </div>
            <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
              {(t.messages || []).map((m: any) => (
                <div key={m.id}>
                  <span className="font-semibold">{m.sender_role}: </span>
                  <span className="text-slate-600 dark:text-slate-300">{m.message}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <input
                placeholder="Write support response..."
                value={replyText[t.id] || ''}
                onChange={(e) => setReplyText((p) => ({ ...p, [t.id]: e.target.value }))}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  if ((replyText[t.id] || '').trim()) {
                    replyMutation.mutate({ id: t.id, message: replyText[t.id], status: 'Resolved' });
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold"
              >
                Reply & Resolve
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

export function AdminReportsAuditSettingsTab({ mode }: { mode: 'reports' | 'audit' | 'settings' }) {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const auditQuery = useQuery({
    queryKey: ['admin-audit-logs'],
    enabled: mode === 'audit',
    queryFn: async () => (await api.get('/admin/audit-logs')).data.data as any[],
  });

  const settingsQuery = useQuery({
    queryKey: ['admin-settings'],
    enabled: mode === 'settings',
    queryFn: async () => (await api.get('/admin/settings')).data.data as Record<string, string>,
  });

  const [settingsDraft, setSettingsDraft] = useState<Record<string, string> | null>(null);

  const saveSettings = useMutation({
    mutationFn: async (payload: Record<string, string>) => api.put('/admin/settings', payload),
    onSuccess: () => {
      showToast('Store settings saved.', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
      queryClient.invalidateQueries({ queryKey: ['storefront-home'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const downloadCsv = async (type: 'sales' | 'orders' | 'inventory' | 'customers') => {
    try {
      const token = getAccessToken();
      const resp = await fetch(`/api/v1/admin/reports/${type}?format=csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) throw new Error('Export failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `technara-${type}-report.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${type} CSV report.`, 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    }
  };

  if (mode === 'reports') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {(
          [
            ['sales', 'Sales & Revenue Report', 'Complete transaction totals, discounts, shipping, and KES revenue.'],
            ['orders', 'Orders Fulfillment Report', 'Order lifecycle statuses, payment methods, and customer contacts.'],
            ['inventory', 'Inventory Valuation Report', 'Current stock levels, thresholds, cost prices, and retail prices.'],
            ['customers', 'Customer Lifetime Value Report', 'Registered accounts, order counts, and cumulative KES spend.'],
          ] as const
        ).map(([type, title, desc]) => (
          <div key={type} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-bold">{title}</h3>
              <p className="text-xs text-slate-500 mt-1">{desc}</p>
            </div>
            <button
              type="button"
              onClick={() => downloadCsv(type)}
              className="self-start px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        ))}
      </div>
    );
  }

  if (mode === 'audit') {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Entity</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(auditQuery.data || []).map((log) => (
              <tr key={log.id}>
                <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">{formatDateTime(log.created_at)}</td>
                <td className="px-4 py-2.5">{log.user_email || 'System'}</td>
                <td className="px-4 py-2.5 font-mono font-semibold">{log.action}</td>
                <td className="px-4 py-2.5">{log.entity_type}</td>
                <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{log.details || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const currentSettings = settingsDraft || settingsQuery.data || {};
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        saveSettings.mutate(currentSettings);
      }}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-w-2xl"
    >
      <h3 className="font-display text-lg font-bold">Tech-Nara Store & Delivery Configuration</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {[
          ['store_name', 'Brand Name'],
          ['store_slogan', 'Brand Slogan'],
          ['store_email', 'Support Email'],
          ['store_phone', 'Support Phone'],
          ['standard_shipping_fee', 'Standard Shipping (KES)'],
          ['free_shipping_threshold', 'Free Shipping Threshold (KES)'],
          ['express_shipping_fee', 'Express Shipping (KES)'],
          ['tax_rate_percent', 'Tax Rate (%)'],
        ].map(([key, label]) => (
          <div key={key}>
            <label className="block text-xs font-semibold mb-1">{label}</label>
            <input
              value={currentSettings[key] ?? ''}
              onChange={(e) => setSettingsDraft({ ...currentSettings, [key]: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
            />
          </div>
        ))}
      </div>
      <button type="submit" disabled={saveSettings.isPending} className="px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold">
        Save Settings
      </button>
    </form>
  );
}
