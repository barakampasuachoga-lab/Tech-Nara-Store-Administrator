import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import { useCart } from '../contexts/CartContext';
import { formatKES } from '../utils/format';
import { ProductImage } from '../components/common/ProductImage';

export function CartPage() {
  const { cart, updateQuantity, removeItem, clearCart } = useCart();
  const navigate = useNavigate();

  if (cart.items.length === 0) {
    return (
      <div className="max-w-[900px] mx-auto px-4 sm:px-6 py-20 text-center space-y-5">
        <ShoppingBag className="h-12 w-12 mx-auto text-slate-300 dark:text-slate-600 stroke-[1.5]" />
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Your Shopping Cart is Empty</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Add electronics, computers, or accessories from our catalog to begin checkout.
        </p>
        <Link
          to="/products"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-blue-700 text-white text-sm font-semibold hover:bg-blue-800"
        >
          <span>Shop Tech-Nara</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Shopping Cart</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
            {cart.itemCount} item(s) ready for checkout
          </p>
        </div>
        <button
          type="button"
          onClick={() => clearCart()}
          className="text-xs font-semibold text-rose-600 hover:underline"
        >
          Clear Cart
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {cart.items.map((item) => (
            <div key={item.id} className="p-5 flex flex-col sm:flex-row sm:items-center gap-5">
              <Link to={`/products/${item.slug}`} className="h-24 w-32 rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                <ProductImage src={item.imageUrl} alt={item.name} />
              </Link>

              <div className="flex-1 min-w-0 space-y-1">
                <Link to={`/products/${item.slug}`} className="font-display text-base font-semibold hover:text-blue-700 block">
                  {item.name}
                </Link>
                <p className="text-xs font-mono text-slate-500">SKU: {item.sku} · {item.stockQuantity} in stock</p>
                <p className="text-sm font-mono font-medium text-slate-800 dark:text-slate-200 tabular-nums">
                  {formatKES(item.unitPrice)}
                </p>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-5">
                <div className="flex items-center border border-slate-300 dark:border-slate-700 rounded-lg">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.id, Math.max(1, item.quantity - 1))}
                    disabled={item.quantity <= 1}
                    aria-label="Decrease quantity"
                    className="h-9 w-9 flex items-center justify-center disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-8 text-center text-sm font-mono tabular-nums">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.id, item.quantity + 1)}
                    disabled={item.quantity >= item.stockQuantity}
                    aria-label="Increase quantity"
                    className="h-9 w-9 flex items-center justify-center disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                <span className="w-28 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatKES(item.lineTotal)}
                </span>

                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label={`Remove ${item.name}`}
                  className="text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <aside className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <h2 className="font-display text-lg font-bold">Order Summary</h2>
          <div className="space-y-2.5 text-sm">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Subtotal</span>
              <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {formatKES(cart.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Estimated Standard Shipping</span>
              <span className="font-mono tabular-nums">
                {cart.estimatedShipping === 0 ? 'Free' : formatKES(cart.estimatedShipping)}
              </span>
            </div>
            <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex justify-between text-base font-bold">
              <span>Estimated Total</span>
              <span className="font-mono tabular-nums">{formatKES(cart.subtotal + cart.estimatedShipping)}</span>
            </div>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Final totals, coupon discounts, and delivery fees are verified on the Tech-Nara server at checkout.
          </p>

          <button
            type="button"
            onClick={() => navigate('/checkout')}
            className="w-full py-3 px-5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </aside>
      </div>
    </div>
  );
}
