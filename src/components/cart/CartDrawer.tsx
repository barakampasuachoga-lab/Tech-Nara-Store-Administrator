import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { X, Minus, Plus, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { useCart } from '../../contexts/CartContext';
import { formatKES } from '../../utils/format';
import { ProductImage } from '../common/ProductImage';

export function CartDrawer() {
  const { cart, isDrawerOpen, closeDrawer, updateQuantity, removeItem } = useCart();
  const navigate = useNavigate();

  if (!isDrawerOpen) return null;

  const remainingForFree = Math.max(0, cart.freeShippingThreshold - cart.subtotal);
  const progressPct = Math.min(100, Math.round((cart.subtotal / (cart.freeShippingThreshold || 25000)) * 100));

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label="Shopping Cart">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Your Cart ({cart.itemCount})
            </h2>
          </div>
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close cart"
            className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {cart.items.length > 0 && (
          <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-600 dark:text-slate-300 mb-1.5">
              {remainingForFree === 0
                ? 'You qualify for Free Standard Delivery across Kenya.'
                : `Add ${formatKES(remainingForFree)} more for Free Standard Delivery.`}
            </p>
            <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div className="h-full bg-blue-600 transition-all duration-300" style={{ width: `${progressPct}%` }} />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4 divide-y divide-slate-100 dark:divide-slate-800">
          {cart.items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 gap-4">
              <ShoppingBag className="h-10 w-10 text-slate-300 dark:text-slate-600 stroke-[1.5]" />
              <div>
                <p className="font-display font-semibold text-slate-900 dark:text-white">Your cart is empty</p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Explore laptops, smartphones, and audio devices from Tech-Nara.
                </p>
              </div>
              <Link
                to="/products"
                onClick={closeDrawer}
                className="py-2.5 px-5 rounded-lg bg-blue-700 text-white text-sm font-medium hover:bg-blue-800"
              >
                Browse Products
              </Link>
            </div>
          ) : (
            cart.items.map((item) => (
              <div key={item.id} className="py-4 flex gap-4">
                <Link
                  to={`/products/${item.slug}`}
                  onClick={closeDrawer}
                  className="h-20 w-24 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0"
                >
                  <ProductImage src={item.imageUrl} alt={item.name} />
                </Link>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <Link
                      to={`/products/${item.slug}`}
                      onClick={closeDrawer}
                      className="text-sm font-semibold text-slate-900 dark:text-white hover:text-blue-700 line-clamp-1"
                    >
                      {item.name}
                    </Link>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {formatKES(item.unitPrice)} each
                    </p>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-md">
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, Math.max(1, item.quantity - 1))}
                        disabled={item.quantity <= 1}
                        aria-label="Decrease quantity"
                        className="h-8 w-8 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-40"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-mono tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(item.id, item.quantity + 1)}
                        disabled={item.quantity >= item.stockQuantity}
                        aria-label="Increase quantity"
                        className="h-8 w-8 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-40"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                        {formatKES(item.lineTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="text-slate-400 hover:text-rose-600 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {cart.items.length > 0 && (
          <div className="p-6 border-t border-slate-200 dark:border-slate-800 space-y-4 bg-slate-50/70 dark:bg-slate-900">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal</span>
                <span className="font-mono font-medium text-slate-900 dark:text-white tabular-nums">
                  {formatKES(cart.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Estimated Standard Shipping</span>
                <span className="font-mono tabular-nums">
                  {cart.estimatedShipping === 0 ? 'Free' : formatKES(cart.estimatedShipping)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  navigate('/cart');
                }}
                className="py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                View Cart
              </button>
              <button
                type="button"
                onClick={() => {
                  closeDrawer();
                  navigate('/checkout');
                }}
                className="py-2.5 px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium flex items-center justify-center gap-1.5"
              >
                <span>Checkout</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
