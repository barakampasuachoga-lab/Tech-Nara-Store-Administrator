import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Heart, ShoppingBag, Star } from 'lucide-react';
import type { Product } from '../../types';
import { formatKES, getStockLabel } from '../../utils/format';
import { useCart } from '../../contexts/CartContext';
import { ProductImage } from '../common/ProductImage';

interface ProductCardProps {
  product: Product;
  onQuickView?: (product: Product) => void;
}

export function ProductCard({ product, onQuickView }: ProductCardProps) {
  const { addToCart, wishlistIds, toggleWishlist } = useCart();
  const [adding, setAdding] = useState(false);

  const primaryImg = product.images?.[0]?.url;
  const stock = getStockLabel(product.stockQuantity, product.stockThreshold);
  const inWishlist = wishlistIds.has(product.id);
  const hasDiscount = product.discountPrice !== null && product.discountPrice < product.price;
  const savingsPct = hasDiscount
    ? Math.round(((product.price - product.discountPrice!) / product.price) * 100)
    : 0;

  const handleAdd = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (product.stockQuantity <= 0 || adding) return;
    setAdding(true);
    try {
      await addToCart(product.id, 1, true);
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="group flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800/70 overflow-hidden">
        <Link to={`/products/${product.slug}`} className="block w-full h-full">
          <ProductImage
            src={primaryImg}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </Link>

        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          {onQuickView && (
            <button
              type="button"
              onClick={() => onQuickView(product)}
              aria-label={`Quick view ${product.name}`}
              className="h-9 w-9 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
            >
              <Eye className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => toggleWishlist(product.id)}
            aria-label={inWishlist ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            className={`h-9 w-9 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 flex items-center justify-center transition-colors ${
              inWishlist
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-700 dark:text-slate-200 hover:text-rose-600'
            }`}
          >
            <Heart className={`h-4 w-4 ${inWishlist ? 'fill-current' : ''}`} />
          </button>
        </div>
      </div>

      <div className="flex flex-col flex-1 p-5 gap-3">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 truncate">
          <span className="font-medium text-slate-700 dark:text-slate-300">{product.brandName}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{product.categoryName}</span>
          {hasDiscount && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-blue-700 dark:text-blue-400">Save {savingsPct}%</span>
            </>
          )}
        </div>

        <Link
          to={`/products/${product.slug}`}
          className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
        >
          {product.name}
        </Link>

        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-1 tabular-nums">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {product.ratingAverage ? product.ratingAverage.toFixed(1) : '4.8'}
            </span>
            <span>({product.reviewCount})</span>
          </div>
          <span
            className={
              stock.tone === 'emerald'
                ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                : stock.tone === 'amber'
                ? 'text-amber-700 dark:text-amber-400 font-medium'
                : 'text-rose-700 dark:text-rose-400 font-medium'
            }
          >
            {stock.label}
          </span>
        </div>

        <div className="mt-auto pt-3 border-t border-slate-100 dark:border-slate-800 flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="text-base font-bold text-slate-900 dark:text-white font-mono">
              {formatKES(product.effectivePrice)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-slate-400 line-through font-mono">
                {formatKES(product.price)}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleAdd}
          disabled={product.stockQuantity <= 0 || adding}
          className="w-full py-2.5 px-4 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 dark:hover:bg-blue-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
        >
          <ShoppingBag className="h-4 w-4" />
          <span>{product.stockQuantity <= 0 ? 'Out of Stock' : adding ? 'Adding...' : 'Add to Cart'}</span>
        </button>
      </div>
    </article>
  );
}
