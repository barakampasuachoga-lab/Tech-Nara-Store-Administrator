import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Smartphone, Truck, ShieldCheck, Tag, Loader2, XCircle } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { formatKES, KENYAN_COUNTIES } from '../utils/format';
import type { Address } from '../types';

const checkoutSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email is required'),
  phone: z.string().min(9, 'Valid Kenyan phone number required (e.g. 0712345678)'),
  county: z.string().min(2, 'County is required'),
  town: z.string().min(2, 'Town is required'),
  estate: z.string().optional(),
  street: z.string().min(2, 'Street / Road is required'),
  building: z.string().optional(),
  instructions: z.string().optional(),
  deliveryMethod: z.enum(['Standard', 'Express', 'Pickup']),
  paymentMethod: z.enum(['M-Pesa', 'Cash on Delivery', 'Bank Transfer', 'Card']),
});

type CheckoutValues = z.infer<typeof checkoutSchema>;

export function CheckoutPage() {
  const { user } = useAuth();
  const { cart } = useCart();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number; description?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Post-order M-Pesa STK state
  const [placedOrder, setPlacedOrder] = useState<any | null>(null);
  const [stkSession, setStkSession] = useState<any | null>(null);
  const [mpesaPhone, setMpesaPhone] = useState('');
  const [stkLoading, setStkLoading] = useState(false);

  const addressesQuery = useQuery({
    queryKey: ['account-addresses', user?.id],
    enabled: Boolean(user),
    queryFn: async (): Promise<Address[]> => (await api.get('/account/addresses')).data.data || [],
  });

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fullName: user?.name || '',
      email: user?.email || '',
      phone: user?.phone || '',
      county: 'Nairobi',
      town: 'Westlands',
      street: '',
      deliveryMethod: 'Standard',
      paymentMethod: 'M-Pesa',
    },
  });

  useEffect(() => {
    if (user) {
      setValue('fullName', user.name);
      setValue('email', user.email);
      if (user.phone) setValue('phone', user.phone);
    }
  }, [user, setValue]);

  const applySavedAddress = (addr: Address) => {
    setValue('fullName', addr.full_name);
    setValue('phone', addr.phone);
    setValue('county', addr.county);
    setValue('town', addr.town);
    setValue('estate', addr.estate || '');
    setValue('street', addr.street);
    setValue('building', addr.building || '');
    setValue('instructions', addr.instructions || '');
    showToast(`Applied "${addr.label}" address`, 'info');
  };

  const deliveryMethod = watch('deliveryMethod');
  const paymentMethod = watch('paymentMethod');

  const computedShipping =
    deliveryMethod === 'Pickup'
      ? 0
      : deliveryMethod === 'Express'
      ? 850
      : cart.subtotal >= cart.freeShippingThreshold
      ? 0
      : 350;

  const discount = appliedCoupon?.discountAmount || 0;
  const estimatedTotal = Math.max(0, cart.subtotal - discount + computedShipping);

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    try {
      const res = await api.post('/checkout/validate-coupon', { code: couponInput.trim() });
      setAppliedCoupon(res.data.data);
      showToast(res.data.message, 'success');
    } catch (err) {
      setAppliedCoupon(null);
      showToast(extractErrorMessage(err, 'Invalid coupon code'), 'error');
    }
  };

  const onSubmit = async (values: CheckoutValues) => {
    setSubmitting(true);
    try {
      const res = await api.post('/checkout', {
        ...values,
        couponCode: appliedCoupon?.code || undefined,
      });
      const orderData = res.data.data;
      setPlacedOrder(orderData);
      setMpesaPhone(values.phone);
      queryClient.invalidateQueries({ queryKey: ['cart'] });
      showToast(`Order ${orderData.orderNumber} placed.`, 'success');

      if (values.paymentMethod === 'M-Pesa') {
        setStkLoading(true);
        try {
          const stkRes = await api.post('/payments/initiate', {
            orderId: orderData.orderId,
            phoneNumber: values.phone,
          });
          setStkSession(stkRes.data.data);
        } finally {
          setStkLoading(false);
        }
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const triggerStkPush = async () => {
    if (!placedOrder) return;
    setStkLoading(true);
    try {
      const res = await api.post('/payments/initiate', {
        orderId: placedOrder.orderId,
        phoneNumber: mpesaPhone,
      });
      setStkSession(res.data.data);
      showToast(res.data.message, 'info');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setStkLoading(false);
    }
  };

  const simulateDarajaCallback = async (resultCode: number) => {
    if (!stkSession?.checkoutRequestId) return;
    setStkLoading(true);
    try {
      const res = await api.post('/payments/mpesa/callback', {
        Body: {
          stkCallback: {
            CheckoutRequestID: stkSession.checkoutRequestId,
            ResultCode: resultCode,
            ResultDesc:
              resultCode === 0
                ? 'The service request is processed successfully.'
                : resultCode === 1032
                ? 'Request cancelled by user'
                : 'Insufficient balance in M-Pesa account',
            CallbackMetadata:
              resultCode === 0
                ? {
                    Item: [{ Name: 'MpesaReceiptNumber', Value: `TN${Date.now().toString().slice(-7)}` }],
                  }
                : undefined,
          },
        },
      });
      if (res.data.success) {
        showToast('M-Pesa payment verified! Redirecting to receipt...', 'success');
        navigate(`/orders/${placedOrder.orderId}`);
      } else {
        showToast(res.data.message || 'Payment not completed', 'error');
        setStkSession((prev: any) => ({ ...prev, status: res.data.data?.status || 'Failed' }));
      }
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setStkLoading(false);
    }
  };

  // Post-Order Confirmation & M-Pesa Verification View
  if (placedOrder) {
    return (
      <div className="max-w-[780px] mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-6">
          <div className="flex items-start gap-4">
            <CheckCircle2 className="h-9 w-9 text-emerald-600 shrink-0" />
            <div>
              <p className="text-xs font-mono text-slate-500">Order Reference: {placedOrder.orderNumber}</p>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                {placedOrder.paymentMethod === 'M-Pesa'
                  ? 'Order Reserved — Awaiting M-Pesa Confirmation'
                  : 'Order Confirmed'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                Total verified amount:{' '}
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {formatKES(placedOrder.totalAmount)}
                </span>
              </p>
            </div>
          </div>

          {placedOrder.paymentMethod === 'M-Pesa' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-6 space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Smartphone className="h-4 w-4 text-emerald-600" />
                <span>Safaricom M-Pesa Daraja STK Push</span>
              </div>

              {stkLoading ? (
                <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Contacting Safaricom Daraja Gateway...</span>
                </div>
              ) : stkSession ? (
                <div className="space-y-4">
                  <div className="text-xs font-mono text-slate-600 dark:text-slate-400 space-y-1">
                    <p>CheckoutRequestID: {stkSession.checkoutRequestId}</p>
                    <p>MSISDN: {stkSession.phoneNumber} · Current Status: {stkSession.status}</p>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    Orders remain <strong>AwaitingPayment</strong> until Safaricom posts an authoritative callback verification.
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => simulateDarajaCallback(0)}
                      className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                    >
                      Verify Sandbox Callback (Success)
                    </button>
                    <button
                      type="button"
                      onClick={() => simulateDarajaCallback(1032)}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                    >
                      <XCircle className="h-3.5 w-3.5 text-rose-600" />
                      <span>Simulate Cancel / Timeout</span>
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2 items-center">
                <input
                  type="tel"
                  value={mpesaPhone}
                  onChange={(e) => setMpesaPhone(e.target.value)}
                  placeholder="254712345678"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={triggerStkPush}
                  disabled={stkLoading}
                  className="px-4 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
                >
                  Re-send STK Prompt
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to={`/orders/${placedOrder.orderId}`}
              className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              View Order & Printable Invoice
            </Link>
            <Link
              to="/products"
              className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="max-w-[700px] mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">Your cart is empty</h1>
        <Link to="/products" className="inline-block px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold">
          Browse Electronics
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10">
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800 mb-8">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Checkout</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Complete your delivery details and select M-Pesa, Card, Bank Transfer, or Cash on Delivery.
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Step 1: Customer Information */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">1. Customer Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Full Name</label>
                <input
                  {...register('fullName')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
                {errors.fullName && <p className="text-xs text-rose-600 mt-1">{errors.fullName.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Email</label>
                <input
                  type="email"
                  {...register('email')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
                {errors.email && <p className="text-xs text-rose-600 mt-1">{errors.email.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Phone (M-Pesa / Contact)</label>
                <input
                  type="tel"
                  placeholder="0712345678"
                  {...register('phone')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
                {errors.phone && <p className="text-xs text-rose-600 mt-1">{errors.phone.message}</p>}
              </div>
            </div>
          </section>

          {/* Step 2: Delivery Address */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold">2. Delivery Address</h2>
              {addressesQuery.data && addressesQuery.data.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {addressesQuery.data.map((addr) => (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => applySavedAddress(addr)}
                      className="px-3 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium hover:border-blue-600"
                    >
                      Use {addr.label} ({addr.town})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">County</label>
                <select
                  {...register('county')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  {KENYAN_COUNTIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Town / Suburb</label>
                <input
                  {...register('town')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
                {errors.town && <p className="text-xs text-rose-600 mt-1">{errors.town.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Estate / Zone</label>
                <input
                  {...register('estate')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Street / Road</label>
                <input
                  {...register('street')}
                  placeholder="e.g. Ring Road Westlands"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
                {errors.street && <p className="text-xs text-rose-600 mt-1">{errors.street.message}</p>}
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Building / Floor / Suite</label>
                <input
                  {...register('building')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Delivery Instructions (Optional)</label>
              <input
                {...register('instructions')}
                placeholder="Gate code, reception contact, or preferred drop-off window"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>
          </section>

          {/* Step 3: Delivery Method */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">3. Delivery Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  val: 'Standard',
                  title: 'Standard Delivery',
                  desc: cart.subtotal >= cart.freeShippingThreshold ? 'Free (Qualifies over KES 25k)' : 'KES 350 · 1-2 business days',
                },
                { val: 'Express', title: 'Express Courier', desc: 'KES 850 · Same-day Nairobi' },
                { val: 'Pickup', title: 'Westlands Pickup', desc: 'KES 0 · Ready in 2 hours' },
              ].map((opt) => (
                <label
                  key={opt.val}
                  className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                    deliveryMethod === opt.val
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <input type="radio" value={opt.val} {...register('deliveryMethod')} className="sr-only" />
                  <p className="text-sm font-semibold">{opt.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{opt.desc}</p>
                </label>
              ))}
            </div>
          </section>

          {/* Step 4: Payment Method */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <h2 className="font-display text-lg font-bold">4. Payment Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { val: 'M-Pesa', title: 'M-Pesa STK Push', desc: 'Safaricom Daraja instant phone prompt' },
                { val: 'Card', title: 'Visa / Mastercard', desc: 'Encrypted card authorization' },
                { val: 'Bank Transfer', title: 'Bank Transfer (RTGS / EFT)', desc: 'Corporate & institutional billing' },
                { val: 'Cash on Delivery', title: 'Cash on Delivery', desc: 'Pay courier on delivery verification' },
              ].map((opt) => (
                <label
                  key={opt.val}
                  className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                    paymentMethod === opt.val
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <input type="radio" value={opt.val} {...register('paymentMethod')} className="sr-only" />
                  <p className="text-sm font-semibold">{opt.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{opt.desc}</p>
                </label>
              ))}
            </div>
          </section>
        </div>

        {/* Step 5: Order Review Sidebar */}
        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-display text-lg font-bold">Order Review</h2>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto pr-1">
            {cart.items.map((item) => (
              <div key={item.id} className="py-2.5 flex justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium truncate">{item.name}</p>
                  <p className="text-xs text-slate-500 font-mono">Qty {item.quantity}</p>
                </div>
                <span className="font-mono font-semibold tabular-nums shrink-0">{formatKES(item.lineTotal)}</span>
              </div>
            ))}
          </div>

          {/* Coupon Input */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <label className="text-xs font-semibold flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <Tag className="h-3.5 w-3.5" />
              <span>Promo Coupon (Try NARA10 or TECH2500)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="Enter code"
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-sm font-mono uppercase"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Apply
              </button>
            </div>
            {appliedCoupon && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                {appliedCoupon.code} applied (-{formatKES(appliedCoupon.discountAmount)})
              </p>
            )}
          </div>

          <div className="space-y-2 text-sm border-t border-slate-200 dark:border-slate-800 pt-4">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums">{formatKES(cart.subtotal)}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{formatKES(discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Shipping ({deliveryMethod})</span>
              <span className="font-mono tabular-nums">{computedShipping === 0 ? 'Free' : formatKES(computedShipping)}</span>
            </div>
            <div className="flex justify-between text-base font-bold pt-2 border-t border-slate-200 dark:border-slate-800">
              <span>Total</span>
              <span className="font-mono tabular-nums text-slate-950 dark:text-white">{formatKES(estimatedTotal)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-50"
          >
            {submitting ? 'Securing Inventory & Placing Order...' : 'Place Order'}
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck className="h-4 w-4 text-blue-700 shrink-0" />
            <span>Prices & stock validated atomically on the Tech-Nara server.</span>
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Truck className="h-4 w-4 text-blue-700 shrink-0" />
            <span>Same-day dispatch across Nairobi for confirmed orders.</span>
          </div>
        </aside>
      </form>
    </div>
  );
}
