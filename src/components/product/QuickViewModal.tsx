import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { X, ShoppingBag, ArrowRight, Minus, Plus } from 'lucide-react';
import type { Product } from '../../types';
import { formatKES, getStockLabel } from '../../utils/format';
import { useCart } from '../../contexts/CartContext';
import { ProductImage } from '../common/ProductImage';

interface QuickViewModalProps {
  product: Product | null;
  onClose: () => void;
}

export function QuickViewModal({ product, onClose }: QuickViewModalProps) {
  const { addToCart } = useCart();
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);

  if (!product) return null;

  const stock = getStockLabel(product.stockQuantity, product.stockThreshold);
  const images = product.images?.length ? product.images : [];
  const currentUrl = images[activeImg]?.url || images[0]?.url;

  const handleAdd = async () => {
    await addToCart(product.id, qty, true);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div className="relative w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick view"
          className="absolute top-4 right-4 z-10 h-9 w-9 rounded-lg bg-white/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="bg-slate-100 dark:bg-slate-800/60 p-6 flex flex-col gap-3">
          <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-white dark:bg-slate-900">
            <ProductImage src={currentUrl} alt={product.name} />
          </div>
          {images.length > 1 && (
            <div className="flex gap-2">
              {images.map((img, i) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImg(i)}
                  className={`h-14 w-16 rounded-lg overflow-hidden border ${
                    i === activeImg ? 'border-blue-600' : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <ProductImage src={img.url} alt={product.name} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-6 flex flex-col gap-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span>{product.brandName}</span> · <span>{product.categoryName}</span> ·{' '}
            <span className="font-mono">{product.sku}</span>
          </div>

          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white leading-tight">
            {product.name}
          </h2>

          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {product.shortDescription}
          </p>

          <div className="flex items-baseline gap-3 tabular-nums">
            <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {formatKES(product.effectivePrice)}
            </span>
            {product.discountPrice && (
              <span className="text-sm line-through text-slate-400 font-mono">
                {formatKES(product.price)}
              </span>
            )}
          </div>

          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">{stock.label}</div>

          {product.specifications?.length > 0 && (
            <dl className="border-t border-slate-200 dark:border-slate-800 pt-3 grid grid-cols-1 gap-1.5 text-xs">
              {product.specifications.slice(0, 4).map((sp) => (
                <div key={sp.id} className="flex justify-between gap-2">
                  <dt className="text-slate-500 dark:text-slate-400">{sp.key}</dt>
                  <dd className="font-medium text-slate-800 dark:text-slate-200 text-right">{sp.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="mt-auto pt-3 flex items-center gap-3">
            <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="h-10 w-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-8 text-center text-sm font-mono tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(Math.max(1, product.stockQuantity), q + 1))}
                aria-label="Increase quantity"
                className="h-10 w-10 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-slate-900"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleAdd}
              disabled={product.stockQuantity <= 0}
              className="flex-1 py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium flex items-center justify-center gap-2 disabled:opacity-45"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>Add to Cart</span>
            </button>
          </div>

          <Link
            to={`/products/${product.slug}`}
            onClick={onClose}
            className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
          >
            <span>View Full Specifications</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
