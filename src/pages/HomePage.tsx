import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ShieldCheck, Truck, Headphones, CreditCard, Laptop, Smartphone, Tv, Keyboard, Wifi, Watch, HardDrive, Monitor } from 'lucide-react';
import { api } from '../services/api';
import type { Category, Product } from '../types';
import { ProductCard } from '../components/product/ProductCard';
import { QuickViewModal } from '../components/product/QuickViewModal';
import { ProductImage } from '../components/common/ProductImage';

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
  laptops: <Laptop className="h-5 w-5" />,
  smartphones: <Smartphone className="h-5 w-5" />,
  audio: <Headphones className="h-5 w-5" />,
  'smart-tvs': <Tv className="h-5 w-5" />,
  accessories: <Keyboard className="h-5 w-5" />,
  networking: <Wifi className="h-5 w-5" />,
  'smart-home': <Watch className="h-5 w-5" />,
  'storage-devices': <HardDrive className="h-5 w-5" />,
  computers: <Monitor className="h-5 w-5" />,
};

export function HomePage() {
  const [collectionTab, setCollectionTab] = useState<'featured' | 'new-arrivals' | 'best-sellers' | 'deals'>('featured');
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  const homeConfigQuery = useQuery({
    queryKey: ['storefront-home'],
    queryFn: async () => (await api.get('/storefront/home')).data.data,
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: async (): Promise<Category[]> => (await api.get('/categories')).data.data,
  });

  const productsQuery = useQuery({
    queryKey: ['home-collection', collectionTab],
    queryFn: async (): Promise<Product[]> => {
      if (collectionTab === 'deals') {
        const res = await api.get('/products?deals=true&limit=6');
        return res.data.data.items;
      }
      const res = await api.get(`/products/${collectionTab}`);
      return (res.data.data || []).slice(0, 6);
    },
  });

  const heroBanner = homeConfigQuery.data?.banners?.[0];
  const heroImage = heroBanner?.image_url || '/src/assets/images/hero_technara_flagship_1795801307892.jpg';

  return (
    <div>
      {/* Hero Showcase */}
      <section className="bg-[#0B1528] text-white border-b border-slate-800">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center gap-6">
            <p className="text-xs font-medium tracking-wide text-cyan-400">
              Tech-Nara Online Store · Technology Made Accessible
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.08] text-balance">
              {heroBanner?.title || 'Discover Your Next Technology.'}
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
              {heroBanner?.subtitle ||
                'Shop quality electronics, computers, accessories, and smart devices at competitive KES prices with Safaricom M-Pesa checkout.'}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/products"
                className="px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Shop Now</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/products?deals=true"
                className="px-6 py-3 rounded-lg border border-slate-600 hover:border-slate-400 text-slate-100 text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                Explore Deals
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="w-full h-full min-h-[280px] lg:min-h-[380px] rounded-2xl overflow-hidden border border-slate-800 bg-slate-900">
              <ProductImage
                src={heroImage}
                alt="Tech-Nara flagship laptop, titanium smartphone, and studio headphones"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Hardware Categories Grid */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Shop by Category</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Genuine hardware curated for engineering, productivity, and entertainment.
            </p>
          </div>
          <Link
            to="/categories"
            className="text-sm font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
          >
            All Categories
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {(categoriesQuery.data || []).slice(0, 6).map((cat) => (
            <Link
              key={cat.id}
              to={`/products?category=${cat.slug}`}
              className="group rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col gap-3 hover:border-blue-600 dark:hover:border-blue-500 transition-colors"
            >
              <div className="h-10 w-10 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 group-hover:bg-blue-50 dark:group-hover:bg-blue-950 group-hover:text-blue-700 dark:group-hover:text-blue-400 flex items-center justify-center transition-colors">
                {CATEGORY_ICONS[cat.slug] || <Monitor className="h-5 w-5" />}
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{cat.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {cat.product_count ?? 0} items
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Curated Collection with Interactive Segmented Tabs */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Curated Hardware</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              In-stock devices backed by local warranty and transparent KES pricing.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
            {(
              [
                ['featured', 'Featured'],
                ['new-arrivals', 'New Arrivals'],
                ['best-sellers', 'Best Sellers'],
                ['deals', 'Special Deals'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCollectionTab(key)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  collectionTab === key
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {productsQuery.isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-[380px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {(productsQuery.data || []).map((product) => (
              <ProductCard key={product.id} product={product} onQuickView={setQuickViewProduct} />
            ))}
          </div>
        )}

        <div className="mt-8 text-center">
          <Link
            to="/products"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold text-slate-900 dark:text-white hover:border-blue-600 transition-colors"
          >
            <span>Browse Full Storefront</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Why Tech-Nara? Value Row */}
      <section className="max-w-[1320px] mx-auto px-4 sm:px-6 py-14 border-t border-slate-200 dark:border-slate-800 mt-8">
        <div className="mb-8">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Why Tech-Nara</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: <ShieldCheck className="h-5 w-5 text-blue-700 dark:text-blue-400" />,
              title: 'Genuine Warranty Hardware',
              body: 'Every laptop, smartphone, and display ships sealed with manufacturer serial verification.',
            },
            {
              icon: <CreditCard className="h-5 w-5 text-blue-700 dark:text-blue-400" />,
              title: 'M-Pesa & Secure Checkout',
              body: 'Instant Safaricom STK Push prompts, bank transfer, cards, and Cash on Delivery.',
            },
            {
              icon: <Truck className="h-5 w-5 text-blue-700 dark:text-blue-400" />,
              title: 'Fast Nationwide Dispatch',
              body: 'Same-day courier delivery within Nairobi and tracked next-day shipping across Kenya.',
            },
            {
              icon: <Headphones className="h-5 w-5 text-blue-700 dark:text-blue-400" />,
              title: 'Dedicated Tech Support',
              body: 'Direct ticket support from our Westlands engineering desk before and after purchase.',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3"
            >
              <div className="h-10 w-10 rounded-lg bg-blue-50 dark:bg-blue-950/60 flex items-center justify-center">
                {item.icon}
              </div>
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">{item.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      <QuickViewModal product={quickViewProduct} onClose={() => setQuickViewProduct(null)} />
    </div>
  );
}
