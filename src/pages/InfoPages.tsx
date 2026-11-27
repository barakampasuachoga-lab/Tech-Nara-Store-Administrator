import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { MapPin, Phone, Mail, Clock, CheckCircle2 } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export function AboutPage() {
  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-14 space-y-10">
      <div className="space-y-4">
        <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">About Tech-Nara</p>
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
          Technology Made Accessible.
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          Tech-Nara is an electronics and enterprise hardware retail platform headquartered in Westlands, Nairobi. We partner directly with global manufacturers and authorized distributors to bring sealed laptops, 5G smartphones, studio audio, networking infrastructure, and precision accessories to individuals and teams across Kenya.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          {
            title: 'Verified Supply Chain',
            body: 'Every SKU carries traceable serial numbers and local warranty coverage.',
          },
          {
            title: 'Transparent KES Pricing',
            body: 'All taxes and delivery calculations are verified server-side with instant M-Pesa receipts.',
          },
          {
            title: 'Engineering Desk Support',
            body: 'Our technical team helps configure workstations, mesh Wi-Fi networks, and enterprise orders.',
          },
        ].map((card) => (
          <div key={card.title} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">{card.title}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{card.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ContactPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [category, setCategory] = useState('Order Support');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [ticketRef, setTicketRef] = useState<string | null>(null);

  const submitMutation = useMutation({
    mutationFn: async () => {
      const res = await api.post('/support/contact', { name, email, category, subject, message });
      return res.data;
    },
    onSuccess: (res) => {
      setTicketRef(res.data?.ticketNumber || 'Received');
      showToast(res.message, 'success');
      setSubject('');
      setMessage('');
    },
    onError: (err) => {
      showToast(extractErrorMessage(err), 'error');
    },
  });

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10">
      <div className="lg:col-span-5 space-y-6">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Contact Support</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
            Reach our Nairobi customer support and technical hardware specialists for order tracking, corporate procurement, or warranty inquiries.
          </p>
        </div>

        <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
          <div className="flex items-start gap-3">
            <MapPin className="h-4 w-4 text-blue-700 mt-1 shrink-0" />
            <span>Westlands Commercial Centre, Ring Road, Nairobi, Kenya</span>
          </div>
          <div className="flex items-center gap-3">
            <Phone className="h-4 w-4 text-blue-700 shrink-0" />
            <span className="font-mono">+254 711 082 400</span>
          </div>
          <div className="flex items-center gap-3">
            <Mail className="h-4 w-4 text-blue-700 shrink-0" />
            <span>support@technara.co.ke</span>
          </div>
          <div className="flex items-center gap-3">
            <Clock className="h-4 w-4 text-blue-700 shrink-0" />
            <span>Mon–Sat: 8:30 AM – 6:30 PM EAT</span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7">
        {ticketRef ? (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-white dark:bg-slate-900 p-8 space-y-3">
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
            <h2 className="font-display text-xl font-bold">Inquiry Logged ({ticketRef})</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Our support team has logged your ticket and will respond to your email shortly. Signed-in customers can also track replies inside the Customer Dashboard.
            </p>
            <button
              type="button"
              onClick={() => setTicketRef(null)}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-sm font-medium"
            >
              Send Another Message
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitMutation.mutate();
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">Topic</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option>Order Support</option>
                  <option>M-Pesa Payment</option>
                  <option>Technical Pre-Sales</option>
                  <option>Warranty & Returns</option>
                  <option>Corporate Bulk Quote</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Subject</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Order number or device inquiry"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">Message</label>
              <textarea
                required
                minLength={10}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="How can our team assist you?"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitMutation.isPending}
              className="px-6 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-50"
            >
              {submitMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function PolicyPage({ type }: { type: 'shipping' | 'returns' | 'privacy' }) {
  const content = {
    shipping: {
      title: 'Shipping & Delivery Information',
      sections: [
        ['Nairobi Same-Day Dispatch', 'Orders confirmed before 2:00 PM EAT qualify for same-day courier delivery across Nairobi and Kiambu.'],
        ['Free Standard Delivery Threshold', 'Orders totaling KES 25,000 or more qualify for complimentary Standard Delivery across Kenya. Orders below KES 25,000 incur a flat KES 350 courier fee.'],
        ['Express & Showroom Pickup', 'Express priority dispatch is available for KES 850, or collect directly from our Westlands Commercial Centre hub at no cost.'],
      ],
    },
    returns: {
      title: 'Returns & Warranty Policy',
      sections: [
        ['7-Day Unopened Return Window', 'Eligible unopened electronics in factory-sealed packaging may be returned within 7 days of delivery.'],
        ['Manufacturer Warranty', 'All laptops, smartphones, displays, and audio devices carry a minimum 12-month official warranty serviced via Tech-Nara Care.'],
        ['Order Cancellation', 'Orders in Pending, Awaiting Payment, Paid, or Processing status can be cancelled directly from your Customer Dashboard with automatic stock release.'],
      ],
    },
    privacy: {
      title: 'Privacy Policy & Terms of Service',
      sections: [
        ['Data Security', 'Tech-Nara uses scrypt password hashing, rotating HttpOnly refresh tokens, and encrypted payment callbacks. We never store raw M-Pesa PINs or card secrets.'],
        ['Order History Preservation', 'Invoices and historical order snapshots are retained securely for warranty verification and accounting compliance.'],
      ],
    },
  }[type];

  return (
    <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-14 space-y-8">
      <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">{content.title}</h1>
      <div className="space-y-6">
        {content.sections.map(([h, p]) => (
          <div key={h} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">{h}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{p}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
