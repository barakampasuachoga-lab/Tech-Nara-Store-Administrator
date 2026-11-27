import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit2, Archive, AlertTriangle, X } from 'lucide-react';
import { api, extractErrorMessage } from '../../services/api';
import { useToast } from '../../contexts/ToastContext';
import { formatDateTime, formatKES, statusColorClass } from '../../utils/format';

const DEFAULT_IMG = '/src/assets/images/prod_laptop_pro_1795801308645.jpg';

export function AdminProductsTab() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<any | null>(null);

  const productsQuery = useQuery({
    queryKey: ['admin-products', search],
    queryFn: async () => (await api.get(`/admin/products?q=${encodeURIComponent(search)}`)).data.data as any[],
  });

  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => (await api.get('/admin/categories')).data.data as any[],
  });

  const brandsQuery = useQuery({
    queryKey: ['admin-brands'],
    queryFn: async () => (await api.get('/admin/brands')).data.data as any[],
  });

  const archiveMutation = useMutation({
    mutationFn: async (id: string) => api.delete(`/admin/products/${id}`),
    onSuccess: () => {
      showToast('Product archived.', 'info');
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const openNewModal = () => {
    const firstCat = categoriesQuery.data?.[0]?.id || '';
    const firstBrand = brandsQuery.data?.[0]?.id || '';
    setEditing({
      id: null,
      name: '',
      sku: `TN-${Math.floor(1000 + Math.random() * 9000)}`,
      shortDescription: '',
      description: '',
      categoryId: firstCat,
      brandId: firstBrand,
      price: 25000,
      discountPrice: '',
      costPrice: 18000,
      stockQuantity: 10,
      stockThreshold: 5,
      status: 'Active',
      isFeatured: false,
      isNewArrival: true,
      isBestSeller: false,
      imagesText: DEFAULT_IMG,
      specsText: 'Warranty: 1 Year Tech-Nara Care\nCondition: Brand New Sealed',
    });
  };

  const openEditModal = (p: any) => {
    setEditing({
      id: p.id,
      name: p.name,
      sku: p.sku,
      shortDescription: p.short_description,
      description: p.description,
      categoryId: p.category_id,
      brandId: p.brand_id,
      price: p.price,
      discountPrice: p.discount_price ?? '',
      costPrice: p.cost_price ?? 0,
      stockQuantity: p.stock_quantity,
      stockThreshold: p.stock_threshold,
      status: p.status,
      isFeatured: Boolean(p.is_featured),
      isNewArrival: Boolean(p.is_new_arrival),
      isBestSeller: Boolean(p.is_best_seller),
      imagesText: (p.images || []).map((i: any) => i.url).join('\n') || DEFAULT_IMG,
      specsText: (p.specifications || []).map((s: any) => `${s.key}: ${s.value}`).join('\n'),
    });
  };

  const saveMutation = useMutation({
    mutationFn: async (form: any) => {
      const images = form.imagesText
        .split('\n')
        .map((s: string) => s.trim())
        .filter(Boolean);
      const specifications = form.specsText
        .split('\n')
        .map((line: string) => {
          const idx = line.indexOf(':');
          if (idx === -1) return null;
          return { key: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() };
        })
        .filter((x: any) => x && x.key && x.value);

      const payload = {
        name: form.name,
        sku: form.sku,
        shortDescription: form.shortDescription,
        description: form.description,
        categoryId: form.categoryId,
        brandId: form.brandId,
        price: Number(form.price),
        discountPrice: form.discountPrice === '' ? null : Number(form.discountPrice),
        costPrice: Number(form.costPrice || 0),
        stockQuantity: Number(form.stockQuantity),
        stockThreshold: Number(form.stockThreshold),
        status: form.status,
        isFeatured: Boolean(form.isFeatured),
        isNewArrival: Boolean(form.isNewArrival),
        isBestSeller: Boolean(form.isBestSeller),
        images: images.length ? images : [DEFAULT_IMG],
        specifications,
      };

      if (form.id) {
        return api.put(`/admin/products/${form.id}`, payload);
      }
      return api.post('/admin/products', payload);
    },
    onSuccess: () => {
      showToast('Product saved.', 'success');
      setEditing(null);
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['products'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          placeholder="Search products or SKU..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-64 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={openNewModal}
          className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold inline-flex items-center gap-1.5"
        >
          <Plus className="h-4 w-4" />
          <span>Add Product</span>
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 dark:bg-slate-800/60 text-left text-xs font-semibold text-slate-500 border-b border-slate-200 dark:border-slate-800">
            <tr>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">SKU</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Price</th>
              <th className="px-4 py-3 text-right">Stock</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {(productsQuery.data || []).map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <td className="px-4 py-3 font-medium">{p.name}</td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.sku}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{p.category_name}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">{formatKES(p.discount_price ?? p.price)}</td>
                <td className="px-4 py-3 text-right font-mono tabular-nums">
                  <span className={p.stock_quantity <= p.stock_threshold ? 'text-amber-600 font-bold' : ''}>
                    {p.stock_quantity}
                  </span>
                </td>
                <td className={`px-4 py-3 text-xs font-semibold ${statusColorClass(p.status)}`}>{p.status}</td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      aria-label={`Edit ${p.name}`}
                      className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => archiveMutation.mutate(p.id)}
                      aria-label={`Archive ${p.name}`}
                      className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Product Form Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveMutation.mutate(editing);
            }}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="font-display text-lg font-bold">{editing.id ? 'Edit Product' : 'Create New Product'}</h2>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Product Name</label>
                <input
                  required
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">SKU</label>
                <input
                  required
                  value={editing.sku}
                  onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={editing.categoryId}
                  onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  {(categoriesQuery.data || []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Brand</label>
                <select
                  value={editing.brandId}
                  onChange={(e) => setEditing({ ...editing, brandId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  {(brandsQuery.data || []).map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Price (KES)</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={editing.price}
                  onChange={(e) => setEditing({ ...editing, price: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Discount Price (Optional KES)</label>
                <input
                  type="number"
                  min={1}
                  value={editing.discountPrice}
                  onChange={(e) => setEditing({ ...editing, discountPrice: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Cost Price (Admin Only KES)</label>
                <input
                  type="number"
                  min={0}
                  value={editing.costPrice}
                  onChange={(e) => setEditing({ ...editing, costPrice: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
                >
                  <option value="Active">Active</option>
                  <option value="Draft">Draft</option>
                  <option value="OutOfStock">OutOfStock</option>
                  <option value="Archived">Archived</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Stock Quantity</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editing.stockQuantity}
                  onChange={(e) => setEditing({ ...editing, stockQuantity: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Low-Stock Threshold</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editing.stockThreshold}
                  onChange={(e) => setEditing({ ...editing, stockThreshold: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Short Summary</label>
              <input
                required
                minLength={5}
                value={editing.shortDescription}
                onChange={(e) => setEditing({ ...editing, shortDescription: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Full Description</label>
              <textarea
                required
                minLength={10}
                rows={3}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Image URLs (One per line)</label>
                <textarea
                  rows={3}
                  value={editing.imagesText}
                  onChange={(e) => setEditing({ ...editing, imagesText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Specifications (Key: Value per line)</label>
                <textarea
                  rows={3}
                  value={editing.specsText}
                  onChange={(e) => setEditing({ ...editing, specsText: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={editing.isFeatured} onChange={(e) => setEditing({ ...editing, isFeatured: e.target.checked })} />
                <span>Featured</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={editing.isNewArrival} onChange={(e) => setEditing({ ...editing, isNewArrival: e.target.checked })} />
                <span>New Arrival</span>
              </label>
              <label className="flex items-center gap-1.5">
                <input type="checkbox" checked={editing.isBestSeller} onChange={(e) => setEditing({ ...editing, isBestSeller: e.target.checked })} />
                <span>Best Seller</span>
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={saveMutation.isPending} className="px-5 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold">
                {saveMutation.isPending ? 'Saving...' : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export function AdminCategoriesBrandsTab() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [newCat, setNewCat] = useState({ name: '', description: '' });
  const [newBrand, setNewBrand] = useState({ name: '', description: '' });

  const categoriesQuery = useQuery({
    queryKey: ['admin-categories'],
    queryFn: async () => (await api.get('/admin/categories')).data.data as any[],
  });

  const brandsQuery = useQuery({
    queryKey: ['admin-brands'],
    queryFn: async () => (await api.get('/admin/brands')).data.data as any[],
  });

  const createCat = useMutation({
    mutationFn: async () => api.post('/admin/categories', newCat),
    onSuccess: () => {
      showToast('Category added.', 'success');
      setNewCat({ name: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      queryClient.invalidateQueries({ queryKey: ['categories'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const createBrand = useMutation({
    mutationFn: async () => api.post('/admin/brands', newBrand),
    onSuccess: () => {
      showToast('Brand added.', 'success');
      setNewBrand({ name: '', description: '' });
      queryClient.invalidateQueries({ queryKey: ['admin-brands'] });
      queryClient.invalidateQueries({ queryKey: ['brands'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h3 className="font-display text-lg font-bold">Categories</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createCat.mutate();
          }}
          className="flex gap-2"
        >
          <input
            required
            placeholder="New category name"
            value={newCat.name}
            onChange={(e) => setNewCat((p) => ({ ...p, name: e.target.value }))}
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold">Add</button>
        </form>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          {(categoriesQuery.data || []).map((c) => (
            <div key={c.id} className="py-2.5 flex justify-between items-center">
              <span className="font-medium">{c.name}</span>
              <span className="text-xs font-mono text-slate-500">{c.slug}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h3 className="font-display text-lg font-bold">Brands</h3>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            createBrand.mutate();
          }}
          className="flex gap-2"
        >
          <input
            required
            placeholder="New brand name"
            value={newBrand.name}
            onChange={(e) => setNewBrand((p) => ({ ...p, name: e.target.value }))}
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          />
          <button type="submit" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold">Add</button>
        </form>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          {(brandsQuery.data || []).map((b) => (
            <div key={b.id} className="py-2.5 flex justify-between items-center">
              <span className="font-medium">{b.name}</span>
              <span className="text-xs font-mono text-slate-500">{b.slug}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminInventoryTab() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [adj, setAdj] = useState({ productId: '', movementType: 'Restock', quantityChange: 5, notes: '' });

  const inventoryQuery = useQuery({
    queryKey: ['admin-inventory'],
    queryFn: async () => (await api.get('/admin/inventory')).data.data as { items: any[]; movements: any[] },
  });

  const adjustMutation = useMutation({
    mutationFn: async () =>
      api.post('/admin/inventory/adjustments', {
        ...adj,
        quantityChange: Number(adj.quantityChange),
      }),
    onSuccess: () => {
      showToast('Inventory movement recorded.', 'success');
      setAdj((p) => ({ ...p, notes: '' }));
      queryClient.invalidateQueries({ queryKey: ['admin-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => showToast(extractErrorMessage(err), 'error'),
  });

  const items = inventoryQuery.data?.items || [];
  const lowStock = items.filter((i) => i.stock_quantity <= i.stock_threshold);

  return (
    <div className="space-y-6">
      {lowStock.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/30 p-4 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-amber-900 dark:text-amber-300">
              {lowStock.length} Product(s) at or below stock threshold
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-400 mt-0.5">
              {lowStock.map((i) => `${i.name} (${i.stock_quantity})`).join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* Stock Adjustment Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          adjustMutation.mutate();
        }}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
      >
        <h3 className="font-display text-base font-bold">Record Stock Movement</h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            required
            value={adj.productId}
            onChange={(e) => setAdj({ ...adj, productId: e.target.value })}
            className="sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="">Select product...</option>
            {items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} (Current: {p.stock_quantity})
              </option>
            ))}
          </select>
          <select
            value={adj.movementType}
            onChange={(e) => setAdj({ ...adj, movementType: e.target.value })}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="Restock">Restock (+)</option>
            <option value="Purchase">Purchase (+)</option>
            <option value="Return">Return (+)</option>
            <option value="Adjustment">Adjustment (+/-)</option>
            <option value="Damaged">Damaged (-)</option>
          </select>
          <input
            type="number"
            required
            value={adj.quantityChange}
            onChange={(e) => setAdj({ ...adj, quantityChange: Number(e.target.value) })}
            placeholder="Qty delta (+ or -)"
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm font-mono"
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <input
            required
            placeholder="Reason / Supplier PO reference..."
            value={adj.notes}
            onChange={(e) => setAdj({ ...adj, notes: e.target.value })}
            className="flex-1 min-w-[220px] rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
          />
          <button type="submit" disabled={adjustMutation.isPending} className="px-5 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold">
            Apply Stock Movement
          </button>
        </div>
      </form>

      {/* Movements Audit Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h3 className="font-display text-base font-bold">Recent Inventory Movements</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 pr-4">Date</th>
                <th className="py-2.5 pr-4">Product</th>
                <th className="py-2.5 pr-4">Type</th>
                <th className="py-2.5 pr-4 text-right">Delta</th>
                <th className="py-2.5 pr-4 text-right">Prev → New</th>
                <th className="py-2.5">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(inventoryQuery.data?.movements || []).map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 pr-4 font-mono text-slate-500 whitespace-nowrap">{formatDateTime(m.created_at)}</td>
                  <td className="py-2.5 pr-4 font-medium">{m.product_name}</td>
                  <td className="py-2.5 pr-4 font-semibold">{m.movement_type}</td>
                  <td className={`py-2.5 pr-4 text-right font-mono font-bold ${m.quantity_change > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">
                    {m.previous_stock} → {m.new_stock}
                  </td>
                  <td className="py-2.5 text-slate-600 dark:text-slate-300">{m.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
