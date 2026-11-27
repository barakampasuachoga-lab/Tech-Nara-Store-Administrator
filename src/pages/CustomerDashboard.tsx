import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Package,
  Heart,
  User as UserIcon,
  MapPin,
  Star,
  Bell,
  LifeBuoy,
  Shield,
  LogOut,
  Trash2,
  ShoppingBag,
} from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useCart } from '../contexts/CartContext';
import { useToast } from '../contexts/ToastContext';
import { formatDate, formatDateTime, formatKES, KENYAN_COUNTIES, statusColorClass } from '../utils/format';
import type { Address, Order } from '../types';
import { ProductImage } from '../components/common/ProductImage';

type CustomerTab = 'overview' | 'orders' | 'wishlist' | 'profile' | 'addresses' | 'reviews' | 'notifications' | 'support' | 'security';

export function CustomerDashboard() {
  const { user, logout, refreshProfile } = useAuth();
  const { addToCart, toggleWishlist } = useCart();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = (searchParams.get('tab') as CustomerTab) || 'overview';
  const setTab = (tab: CustomerTab) => setSearchParams({ tab });

  // Form states
  const [profileName, setProfileName] = useState(user?.name || '');
  const [profilePhone, setProfilePhone] = useState(user?.phone || '');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');

  const [addrForm, setAddrForm] = useState({
    label: 'Home',
    fullName: user?.name || '',
    phone: user?.phone || '',
    county: 'Nairobi',
    town: 'Westlands',
    estate: '',
    street: '',
    building: '',
    isDefault: true,
  });

  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'Order Support', message: '' });
  const [ticketReply, setTicketReply] = useState<Record<string, string>>({});

  const overviewQuery = useQuery({
    queryKey: ['account-overview', user?.id],
    queryFn: async () => (await api.get('/account/overview')).data.data,
  });

  const ordersQuery = useQuery({
    queryKey: ['customer-orders', user?.id],
    queryFn: async (): Promise<Order[]> => (await api.get('/orders')).data.data || [],
  });

  const wishlistQuery = useQuery({
    queryKey: ['wishlist', user?.id],
    queryFn: async (): Promise<any[]> => (await api.get('/wishlist')).data.data || [],
  });

  const addressesQuery = useQuery({
    queryKey: ['account-addresses', user?.id],
    queryFn: async (): Promise<Address[]> => (await api.get('/account/addresses')).data.data || [],
  });

  const reviewsQuery = useQuery({
    queryKey: ['account-reviews', user?.id],
    queryFn: async () => (await api.get('/account/reviews')).data.data as { reviews: any[]; reviewableProducts: any[] },
  });

  const notificationsQuery = useQuery({
    queryKey: ['account-notifications', user?.id],
    queryFn: async () => (await api.get('/account/notifications')).data.data as any[],
  });

  const supportQuery = useQuery({
    queryKey: ['account-support', user?.id],
    queryFn: async () => (await api.get('/account/support')).data.data as any[],
  });

  const saveProfileMutation = useMutation({
    mutationFn: async () => api.put('/account/profile', { name: profileName, phone: profilePhone }),
    onSuccess: async () => {
      await refreshProfile();
      showToast('Profile updated.', 'success');
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const changePasswordMutation = useMutation({
    mutationFn: async () => api.put('/account/password', { currentPassword: curPass, newPassword: newPass }),
    onSuccess: () => {
      showToast('Password updated.', 'success');
      setCurPass('');
      setNewPass('');
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const addAddressMutation = useMutation({
    mutationFn: async () => api.post('/account/addresses', addrForm),
    onSuccess: () => {
      showToast('Delivery address saved.', 'success');
      queryClient.invalidateQueries({ queryKey: ['account-addresses'] });
      setAddrForm((p) => ({ ...p, street: '', estate: '', building: '' }));
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const deleteAddressMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/account/addresses/${id}`),
    onSuccess: () => {
      showToast('Address removed.', 'info');
      queryClient.invalidateQueries({ queryKey: ['account-addresses'] });
    },
  });

  const createTicketMutation = useMutation({
    mutationFn: async () => api.post('/account/support', ticketForm),
    onSuccess: (res) => {
      showToast(res.data.message, 'success');
      setTicketForm({ subject: '', category: 'Order Support', message: '' });
      queryClient.invalidateQueries({ queryKey: ['account-support'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const sendTicketReplyMutation = useMutation({
    mutationFn: async ({ id, message }: { id: string; message: string }) =>
      api.post(`/account/support/${id}/messages`, { message }),
    onSuccess: (_, vars) => {
      setTicketReply((p) => ({ ...p, [vars.id]: '' }));
      queryClient.invalidateQueries({ queryKey: ['account-support'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const overview = overviewQuery.data;

  const navItems: { key: CustomerTab; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: 'orders', label: 'My Orders', icon: <Package className="h-4 w-4" /> },
    { key: 'wishlist', label: 'Wishlist', icon: <Heart className="h-4 w-4" /> },
    { key: 'profile', label: 'My Profile', icon: <UserIcon className="h-4 w-4" /> },
    { key: 'addresses', label: 'Address Book', icon: <MapPin className="h-4 w-4" /> },
    { key: 'reviews', label: 'Reviews', icon: <Star className="h-4 w-4" /> },
    { key: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { key: 'support', label: 'Support', icon: <LifeBuoy className="h-4 w-4" /> },
    { key: 'security', label: 'Security', icon: <Shield className="h-4 w-4" /> },
  ];

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800 mb-8">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Customer Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Signed in as {user?.name} ({user?.email})
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/');
          }}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 self-start hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors ${
                activeTab === item.key
                  ? 'bg-slate-900 dark:bg-blue-600 text-white'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {item.key === 'notifications' && (overview?.unreadNotifications || 0) > 0 && (
                <span className="ml-auto text-xs font-mono font-bold">{overview.unreadNotifications}</span>
              )}
            </button>
          ))}
        </aside>

        <div className="lg:col-span-9 space-y-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  ['Total Orders', overview?.totalOrders ?? 0],
                  ['Active Orders', overview?.pendingOrders ?? 0],
                  ['Completed', overview?.completedOrders ?? 0],
                  ['Total Spend', formatKES(overview?.totalSpent ?? 0)],
                ].map(([label, val]) => (
                  <div
                    key={String(label)}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
                  >
                    <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
                    <p className="text-xl font-bold font-mono tabular-nums mt-1 text-slate-950 dark:text-white">{val}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold">Recent Orders</h2>
                  <button type="button" onClick={() => setTab('orders')} className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline">
                    View All Orders
                  </button>
                </div>
                {(overview?.recentOrders || []).length === 0 ? (
                  <p className="text-sm text-slate-500">You have not placed any orders yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(overview?.recentOrders || []).map((o: Order) => (
                      <div key={o.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div>
                          <Link to={`/orders/${o.id}`} className="font-mono font-semibold text-blue-700 dark:text-blue-400 hover:underline">
                            {o.order_number}
                          </Link>
                          <p className="text-xs text-slate-500">{formatDate(o.created_at)}</p>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className={`text-xs font-semibold ${statusColorClass(o.order_status)}`}>{o.order_status}</span>
                          <span className="font-mono font-bold tabular-nums">{formatKES(o.total_amount)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'orders' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold">My Orders</h2>
              {(ordersQuery.data || []).length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-slate-500">No orders yet.</p>
                  <Link to="/products" className="inline-block px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold">
                    Start Shopping
                  </Link>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs font-semibold text-slate-500 border-b border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-3 pr-4">Order</th>
                        <th className="py-3 pr-4">Date</th>
                        <th className="py-3 pr-4">Status</th>
                        <th className="py-3 pr-4">Payment</th>
                        <th className="py-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(ordersQuery.data || []).map((o) => (
                        <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-3 pr-4">
                            <Link to={`/orders/${o.id}`} className="font-mono font-semibold text-blue-700 dark:text-blue-400 hover:underline">
                              {o.order_number}
                            </Link>
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-500">{formatDate(o.created_at)}</td>
                          <td className={`py-3 pr-4 text-xs font-semibold ${statusColorClass(o.order_status)}`}>{o.order_status}</td>
                          <td className={`py-3 pr-4 text-xs font-semibold ${statusColorClass(o.payment_status)}`}>{o.payment_status}</td>
                          <td className="py-3 text-right font-mono font-bold tabular-nums">{formatKES(o.total_amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'wishlist' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h2 className="font-display text-lg font-bold">Saved Wishlist</h2>
              {(wishlistQuery.data || []).length === 0 ? (
                <p className="text-sm text-slate-500">No items saved in your wishlist yet.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(wishlistQuery.data || []).map((item: any) => (
                    <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex gap-4">
                      <div className="h-20 w-24 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                        <ProductImage src={item.image_url} alt={item.name} />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <Link to={`/products/${item.slug}`} className="font-semibold text-sm hover:text-blue-700 line-clamp-1">
                            {item.name}
                          </Link>
                          <p className="text-xs font-mono font-bold mt-1">{formatKES(item.discount_price ?? item.price)}</p>
                        </div>
                        <div className="flex items-center gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => addToCart(item.id, 1, true)}
                            className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <ShoppingBag className="h-3 w-3" />
                            <span>Move to Cart</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleWishlist(item.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                            aria-label="Remove from wishlist"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveProfileMutation.mutate();
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-w-xl"
            >
              <h2 className="font-display text-lg font-bold">My Profile</h2>
              <div>
                <label className="block text-xs font-semibold mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Email (Verified: {user?.emailVerified ? 'Yes' : 'No'})</label>
                <input
                  type="email"
                  disabled
                  value={user?.email || ''}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 px-3 py-2 text-sm text-slate-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Phone Number</label>
                <input
                  type="tel"
                  value={profilePhone || ''}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={saveProfileMutation.isPending}
                className="px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold"
              >
                Save Changes
              </button>
            </form>
          )}

          {activeTab === 'addresses' && (
            <div className="space-y-6">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <h2 className="font-display text-lg font-bold">Saved Delivery Addresses</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {(addressesQuery.data || []).map((addr) => (
                    <div key={addr.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold">
                          {addr.label} {addr.is_default ? '· Default' : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => deleteAddressMutation.mutate(addr.id)}
                          className="text-xs text-rose-600 hover:underline"
                        >
                          Delete
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{addr.full_name} · {addr.phone}</p>
                      <p className="text-xs text-slate-500">
                        {addr.street}, {addr.town}, {addr.county}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  addAddressMutation.mutate();
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
              >
                <h3 className="font-display text-base font-bold">Add New Address</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    placeholder="Label (Home / Office)"
                    required
                    value={addrForm.label}
                    onChange={(e) => setAddrForm((p) => ({ ...p, label: e.target.value }))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Recipient Full Name"
                    required
                    value={addrForm.fullName}
                    onChange={(e) => setAddrForm((p) => ({ ...p, fullName: e.target.value }))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Phone"
                    required
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm((p) => ({ ...p, phone: e.target.value }))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                  />
                  <select
                    value={addrForm.county}
                    onChange={(e) => setAddrForm((p) => ({ ...p, county: e.target.value }))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    {KENYAN_COUNTIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    placeholder="Town"
                    required
                    value={addrForm.town}
                    onChange={(e) => setAddrForm((p) => ({ ...p, town: e.target.value }))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Street / Road"
                    required
                    value={addrForm.street}
                    onChange={(e) => setAddrForm((p) => ({ ...p, street: e.target.value }))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                </div>
                <button type="submit" className="px-5 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold">
                  Save Address
                </button>
              </form>
            </div>
          )}

          {activeTab === 'reviews' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <h2 className="font-display text-lg font-bold">My Product Reviews</h2>
              {(reviewsQuery.data?.reviewableProducts || []).length > 0 && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Purchased Products Awaiting Your Review</p>
                  <div className="flex flex-wrap gap-2">
                    {reviewsQuery.data!.reviewableProducts.map((p: any) => (
                      <Link key={p.id} to={`/products/${p.slug}`} className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline">
                        Review {p.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {(reviewsQuery.data?.reviews || []).length === 0 ? (
                <p className="text-sm text-slate-500">You have not published any product reviews yet.</p>
              ) : (
                <div className="space-y-3">
                  {reviewsQuery.data!.reviews.map((r: any) => (
                    <div key={r.id} className="rounded-lg border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                      <div className="flex justify-between text-xs text-slate-500">
                        <Link to={`/products/${r.product_slug}`} className="font-semibold text-blue-700 hover:underline">
                          {r.product_name}
                        </Link>
                        <span>{r.rating}/5 · {r.status}</span>
                      </div>
                      <p className="text-sm font-semibold">{r.title}</p>
                      <p className="text-sm text-slate-600 dark:text-slate-300">{r.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold">Notifications</h2>
                <button
                  type="button"
                  onClick={async () => {
                    await api.put('/account/notifications/read-all');
                    queryClient.invalidateQueries({ queryKey: ['account-notifications'] });
                    queryClient.invalidateQueries({ queryKey: ['account-overview'] });
                  }}
                  className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Mark All Read
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(notificationsQuery.data || []).map((n: any) => (
                  <div key={n.id} className="py-3 flex justify-between gap-4">
                    <div>
                      <p className={`text-sm ${n.is_read ? 'font-medium text-slate-600 dark:text-slate-400' : 'font-bold text-slate-900 dark:text-white'}`}>
                        {n.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">{n.message}</p>
                    </div>
                    <span className="text-xs font-mono text-slate-400 whitespace-nowrap">{formatDateTime(n.created_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'support' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  createTicketMutation.mutate();
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
              >
                <h2 className="font-display text-lg font-bold">Open Support Ticket</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Subject"
                    value={ticketForm.subject}
                    onChange={(e) => setTicketForm((p) => ({ ...p, subject: e.target.value }))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  />
                  <select
                    value={ticketForm.category}
                    onChange={(e) => setTicketForm((p) => ({ ...p, category: e.target.value }))}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                  >
                    <option>Order Support</option>
                    <option>M-Pesa Verification</option>
                    <option>Warranty Claim</option>
                    <option>General</option>
                  </select>
                </div>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  placeholder="Describe your request..."
                  value={ticketForm.message}
                  onChange={(e) => setTicketForm((p) => ({ ...p, message: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
                <button type="submit" className="px-5 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold">
                  Submit Ticket
                </button>
              </form>

              <div className="space-y-4">
                {(supportQuery.data || []).map((t: any) => (
                  <div key={t.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-mono font-bold">{t.ticket_number} · {t.subject}</span>
                      <span className={`font-semibold ${statusColorClass(t.status)}`}>{t.status}</span>
                    </div>
                    <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                      {(t.messages || []).map((m: any) => (
                        <div key={m.id} className="text-xs">
                          <span className="font-semibold">{m.sender_role === 'Admin' ? 'Tech-Nara Support' : 'You'}: </span>
                          <span className="text-slate-600 dark:text-slate-300">{m.message}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2 pt-2">
                      <input
                        placeholder="Write a follow-up reply..."
                        value={ticketReply[t.id] || ''}
                        onChange={(e) => setTicketReply((p) => ({ ...p, [t.id]: e.target.value }))}
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if ((ticketReply[t.id] || '').trim()) {
                            sendTicketReplyMutation.mutate({ id: t.id, message: ticketReply[t.id] });
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold"
                      >
                        Send
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'security' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                changePasswordMutation.mutate();
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 max-w-xl"
            >
              <h2 className="font-display text-lg font-bold">Change Password</h2>
              <div>
                <label className="block text-xs font-semibold mb-1">Current Password</label>
                <input
                  type="password"
                  required
                  value={curPass}
                  onChange={(e) => setCurPass(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">New Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <button type="submit" className="px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold">
                Update Password
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
