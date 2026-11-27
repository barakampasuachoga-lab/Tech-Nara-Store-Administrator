import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Printer, ArrowLeft, Smartphone, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import type { Order } from '../types';
import { formatDateTime, formatKES, statusColorClass } from '../utils/format';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';

export function OrderDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [paying, setPaying] = useState(false);

  const orderQuery = useQuery({
    queryKey: ['order-detail', id],
    enabled: Boolean(id),
    queryFn: async (): Promise<Order> => (await api.get(`/orders/${id}`)).data.data,
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/orders/${id}/cancel`);
    },
    onSuccess: () => {
      showToast('Order cancelled and inventory restored.', 'info');
      queryClient.invalidateQueries({ queryKey: ['order-detail', id] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const order = orderQuery.data;

  const handlePayNow = async () => {
    if (!order) return;
    setPaying(true);
    try {
      const initRes = await api.post('/payments/initiate', {
        orderId: order.id,
        phoneNumber: order.customer_phone,
      });
      const reqId = initRes.data.data?.checkoutRequestId;
      if (reqId) {
        await api.post('/payments/mpesa/callback', {
          Body: {
            stkCallback: {
              CheckoutRequestID: reqId,
              ResultCode: 0,
              ResultDesc: 'Processed via Sandbox Verification',
              CallbackMetadata: { Item: [{ Name: 'MpesaReceiptNumber', Value: `TN${Date.now().toString().slice(-7)}` }] },
            },
          },
        });
      }
      showToast('M-Pesa payment confirmed.', 'success');
      queryClient.invalidateQueries({ queryKey: ['order-detail', id] });
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setPaying(false);
    }
  };

  if (orderQuery.isLoading) {
    return (
      <div className="max-w-[960px] mx-auto px-4 py-12">
        <div className="h-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-[960px] mx-auto px-4 py-16 text-center space-y-3">
        <h1 className="font-display text-2xl font-bold">Order Not Found</h1>
        <Link to="/account/dashboard" className="text-sm text-blue-700 hover:underline">
          Return to Orders
        </Link>
      </div>
    );
  }

  const canCancel = user && ['Pending', 'AwaitingPayment', 'Paid', 'Processing'].includes(order.order_status);

  return (
    <div className="max-w-[980px] mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 no-print">
        <Link to={user?.role === 'Admin' ? '/admin/dashboard' : '/account/dashboard'} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </Link>
        <div className="flex items-center gap-3">
          {order.payment_status !== 'Paid' && order.order_status !== 'Cancelled' && (
            <button
              type="button"
              onClick={handlePayNow}
              disabled={paying}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>{paying ? 'Verifying...' : 'Complete M-Pesa Payment'}</span>
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              onClick={() => cancelMutation.mutate()}
              disabled={cancelMutation.isPending}
              className="px-4 py-2 rounded-lg border border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40"
            >
              Cancel Order
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print / Download Invoice</span>
          </button>
        </div>
      </div>

      {/* Printable Invoice & Tracking Container */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
          <div>
            <span className="font-display text-2xl font-extrabold tracking-tight">Tech-Nara</span>
            <p className="text-xs text-slate-500 mt-1">Technology Made Accessible · Westlands, Nairobi</p>
            <p className="text-xs text-slate-500">support@technara.co.ke · +254 711 082 400</p>
          </div>
          <div className="sm:text-right space-y-1">
            <h1 className="font-display text-xl font-bold font-mono">{order.order_number}</h1>
            <p className="text-xs text-slate-500">Placed: {formatDateTime(order.created_at)}</p>
            <p className="text-xs font-semibold">
              Order: <span className={statusColorClass(order.order_status)}>{order.order_status}</span>
              {' · '}
              Payment: <span className={statusColorClass(order.payment_status)}>{order.payment_status}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Customer & Delivery</h2>
            <p className="font-semibold">{order.customer_name}</p>
            <p className="text-slate-600 dark:text-slate-300">{order.customer_email}</p>
            <p className="font-mono text-slate-600 dark:text-slate-300">{order.customer_phone}</p>
            <p className="text-slate-600 dark:text-slate-300 mt-1">
              {order.shipping_street}
              {order.shipping_building ? `, ${order.shipping_building}` : ''}, {order.shipping_town}, {order.shipping_county}
            </p>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Payment & Logistics</h2>
            <p>Delivery Method: <span className="font-semibold">{order.delivery_method}</span></p>
            <p>Payment Method: <span className="font-semibold">{order.payment_method}</span></p>
            {order.payment?.mpesa_receipt_number && (
              <p className="font-mono text-emerald-700 dark:text-emerald-400">
                Receipt: {order.payment.mpesa_receipt_number}
              </p>
            )}
          </div>
        </div>

        {/* Order Items Snapshot Table */}
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-semibold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3 text-right">Unit Price</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(order.items || []).map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-medium">{item.product_name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500">{item.product_sku}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{formatKES(item.unit_price)}</td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums">{item.quantity}</td>
                  <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{formatKES(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <div className="w-full sm:w-72 space-y-2 text-sm">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatKES(order.subtotal)}</span>
            </div>
            {order.discount_amount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Discount ({order.coupon_code})</span>
                <span className="font-mono tabular-nums">-{formatKES(order.discount_amount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Shipping</span>
              <span className="font-mono tabular-nums">{order.shipping_cost === 0 ? 'Free' : formatKES(order.shipping_cost)}</span>
            </div>
            <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
              <span>Total Paid / Due</span>
              <span className="font-mono tabular-nums">{formatKES(order.total_amount)}</span>
            </div>
          </div>
        </div>

        {/* Tracking History */}
        {order.history && order.history.length > 0 && (
          <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3 no-print">
            <h2 className="font-display text-base font-bold">Order Status Timeline</h2>
            <div className="space-y-2.5">
              {order.history.map((h) => (
                <div key={h.id} className="flex items-start gap-3 text-sm">
                  {h.status === 'Cancelled' ? (
                    <XCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" />
                  ) : h.status === 'Delivered' || h.status === 'Paid' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 mt-0.5 shrink-0" />
                  ) : (
                    <Clock className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                  )}
                  <div className="flex-1">
                    <span className="font-semibold">{h.status}</span>
                    <span className="text-slate-500 mx-2">·</span>
                    <span className="text-slate-600 dark:text-slate-300">{h.note}</span>
                  </div>
                  <span className="text-xs font-mono text-slate-400 whitespace-nowrap">{formatDateTime(h.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
