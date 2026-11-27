import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Heart, Minus, Plus, ShoppingBag, Star, Truck, ShieldCheck, ArrowLeft } from 'lucide-react';
import { api, extractErrorMessage } from '../services/api';
import type { Product } from '../types';
import { formatDate, formatKES, getStockLabel } from '../utils/format';
import { useCart } from '../contexts/CartContext';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ProductImage } from '../components/common/ProductImage';
import { ProductCard } from '../components/product/ProductCard';

export function ProductDetailsPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { addToCart, wishlistIds, toggleWishlist } = useCart();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [selectedImg, setSelectedImg] = useState(0);
  const [qty, setQty] = useState(1);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');

  const detailQuery = useQuery({
    queryKey: ['product-detail', slug],
    enabled: Boolean(slug),
    queryFn: async () => {
      const res = await api.get(`/products/slug/${slug}`);
      return res.data.data as { product: Product; related: Product[] };
    },
  });

  const product = detailQuery.data?.product;
  const related = detailQuery.data?.related || [];

  const reviewsQuery = useQuery({
    queryKey: ['product-reviews', product?.id],
    enabled: Boolean(product?.id),
    queryFn: async () => (await api.get(`/products/${product!.id}/reviews`)).data.data as any[],
  });

  useEffect(() => {
    setSelectedImg(0);
    setQty(1);
  }, [slug]);

  const submitReviewMutation = useMutation({
    mutationFn: async () => {
      await api.post(`/products/${product!.id}/reviews`, {
        rating: reviewRating,
        title: reviewTitle,
        comment: reviewComment,
      });
    },
    onSuccess: () => {
      showToast('Verified review published.', 'success');
      setReviewTitle('');
      setReviewComment('');
      queryClient.invalidateQueries({ queryKey: ['product-reviews', product?.id] });
      queryClient.invalidateQueries({ queryKey: ['product-detail', slug] });
    },
    onError: (err) => {
      showToast(extractErrorMessage(err), 'error');
    },
  });

  if (detailQuery.isLoading) {
    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12">
        <div className="h-[460px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold">Product Not Found</h1>
        <Link to="/products" className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
          <ArrowLeft className="h-4 w-4" />
          <span>Return to Storefront</span>
        </Link>
      </div>
    );
  }

  const images = product.images?.length ? product.images : [];
  const activeUrl = images[selectedImg]?.url || images[0]?.url;
  const stock = getStockLabel(product.stockQuantity, product.stockThreshold);
  const inWishlist = wishlistIds.has(product.id);
  const hasDiscount = product.discountPrice !== null && product.discountPrice < product.price;

  const handleBuyNow = async () => {
    await addToCart(product.id, qty, false);
    navigate('/checkout');
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10 space-y-14">
      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <Link to="/" className="hover:text-slate-900 dark:hover:text-white">Home</Link>
        <span>/</span>
        <Link to={`/products?category=${product.categorySlug}`} className="hover:text-slate-900 dark:hover:text-white">
          {product.categoryName}
        </Link>
        <span>/</span>
        <span className="text-slate-900 dark:text-white font-medium truncate">{product.name}</span>
      </div>

      {/* Contiguous Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left Sticky Gallery */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
          <div className="aspect-[4/3] w-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <ProductImage src={activeUrl} alt={product.name} />
          </div>
          {images.length > 1 && (
            <div className="flex gap-3">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImg(i)}
                  className={`h-20 w-24 rounded-xl overflow-hidden border-2 transition-colors ${
                    i === selectedImg ? 'border-blue-600' : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <ProductImage src={img.url} alt={`${product.name} view ${i + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right Purchase Info */}
        <div className="lg:col-span-6 space-y-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-800 dark:text-slate-200">{product.brandName}</span>
            {' · '}
            <span>{product.categoryName}</span>
            {' · '}
            <span className="font-mono">SKU: {product.sku}</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
            {product.name}
          </h1>

          <div className="flex items-center gap-4 text-sm">
            <div className="flex items-center gap-1 tabular-nums">
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              <span className="font-semibold">{product.ratingAverage ? product.ratingAverage.toFixed(1) : '4.8'}</span>
              <span className="text-slate-500">({product.reviewCount} reviews)</span>
            </div>
            <span className="text-slate-300 dark:text-slate-700">|</span>
            <span
              className={`font-medium ${
                stock.tone === 'emerald'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : stock.tone === 'amber'
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {stock.label}
            </span>
          </div>

          <div className="flex items-baseline gap-3 pt-2 tabular-nums">
            <span className="text-3xl font-bold font-mono text-slate-950 dark:text-white">
              {formatKES(product.effectivePrice)}
            </span>
            {hasDiscount && (
              <span className="text-base line-through font-mono text-slate-400">{formatKES(product.price)}</span>
            )}
          </div>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{product.description}</p>

          <div className="pt-2 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center border border-slate-300 dark:border-slate-700 rounded-lg">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="h-11 w-11 flex items-center justify-center text-slate-700 dark:text-slate-200"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center text-sm font-mono font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, product.stockQuantity), q + 1))}
                  aria-label="Increase quantity"
                  className="h-11 w-11 flex items-center justify-center text-slate-700 dark:text-slate-200"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => addToCart(product.id, qty, true)}
                disabled={product.stockQuantity <= 0}
                className="flex-1 min-w-[160px] h-11 px-6 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Add to Cart</span>
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className={`h-11 w-11 rounded-lg border flex items-center justify-center transition-colors ${
                  inWishlist
                    ? 'border-rose-300 bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:border-rose-800'
                    : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:text-rose-600'
                }`}
              >
                <Heart className={`h-4 w-4 ${inWishlist ? 'fill-current' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              onClick={handleBuyNow}
              disabled={product.stockQuantity <= 0}
              className="w-full h-11 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold disabled:opacity-45"
            >
              Buy Now with M-Pesa / Card
            </button>
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>Free Nairobi & nationwide shipping over KES 25,000</span>
            </div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>Official Tech-Nara warranty & sealed unit guarantee</span>
            </div>
          </div>
        </div>
      </div>

      {/* Specifications & Reviews */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">Technical Specifications</h2>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {product.specifications.map((sp) => (
              <div key={sp.id} className="px-5 py-3.5 flex justify-between gap-4 text-sm">
                <span className="text-slate-500 dark:text-slate-400">{sp.key}</span>
                <span className="font-medium text-slate-900 dark:text-white text-right">{sp.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Customer Reviews ({reviewsQuery.data?.length || 0})
          </h2>

          <div className="space-y-4">
            {(reviewsQuery.data || []).length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No reviews published yet for this model.
              </p>
            ) : (
              (reviewsQuery.data || []).map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {rev.author_name} {rev.is_verified_purchase ? '· Verified Buyer' : ''}
                    </span>
                    <span>{formatDate(rev.created_at)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`h-3.5 w-3.5 ${
                          i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'
                        }`}
                      />
                    ))}
                    <span className="ml-2 text-sm font-semibold text-slate-900 dark:text-white">{rev.title}</span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{rev.comment}</p>
                </div>
              ))
            )}
          </div>

          {user && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitReviewMutation.mutate();
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
            >
              <h3 className="font-display text-sm font-bold">Write a Verified Purchase Review</h3>
              <div className="flex items-center gap-2">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Rating:</label>
                <select
                  value={reviewRating}
                  onChange={(e) => setReviewRating(Number(e.target.value))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} Stars
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                required
                minLength={3}
                placeholder="Summary headline"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <textarea
                required
                minLength={10}
                rows={3}
                placeholder="Share your experience with performance, build quality, and delivery..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={submitReviewMutation.isPending}
                className="px-5 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800 disabled:opacity-50"
              >
                {submitReviewMutation.isPending ? 'Publishing...' : 'Submit Review'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="space-y-6 pt-8 border-t border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Related Electronics</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
