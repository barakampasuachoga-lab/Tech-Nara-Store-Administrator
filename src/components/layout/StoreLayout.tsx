import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Search, ShoppingBag, Heart, User as UserIcon, Menu, X, Sun, Moon } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCart } from '../../contexts/CartContext';
import { useToast } from '../../contexts/ToastContext';
import { CartDrawer } from '../cart/CartDrawer';

export function StoreLayout({ children }: { children: React.ReactNode }) {
  const { user, isDark, toggleTheme } = useAuth();
  const { cart, openDrawer } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    setSearchOpen(false);
    navigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
  };

  const handleNewsletter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    showToast('Subscribed to Tech-Nara product releases and KES deals.', 'success');
    setNewsletterEmail('');
  };

  const accountHref = user ? '/account/dashboard' : '/login';
  const accountLabel = user ? 'Account' : 'Sign In';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <Link
            to="/"
            className="font-display text-xl font-extrabold tracking-tight text-slate-950 dark:text-white whitespace-nowrap shrink-0"
          >
            Tech-Nara
          </Link>

          {/* Zone 2: 5 concise single-line text links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300" aria-label="Primary navigation">
            <NavLink
              to="/products"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white transition-colors ${
                  isActive ? 'text-blue-700 dark:text-blue-400 font-semibold' : ''
                }`
              }
            >
              Shop
            </NavLink>
            <NavLink
              to="/categories"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white transition-colors ${
                  isActive ? 'text-blue-700 dark:text-blue-400 font-semibold' : ''
                }`
              }
            >
              Categories
            </NavLink>
            <NavLink
              to="/products?deals=true"
              className="whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              Deals
            </NavLink>
            <NavLink
              to="/about"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white transition-colors ${
                  isActive ? 'text-blue-700 dark:text-blue-400 font-semibold' : ''
                }`
              }
            >
              About
            </NavLink>
            <NavLink
              to="/contact"
              className={({ isActive }) =>
                `whitespace-nowrap shrink-0 hover:text-slate-950 dark:hover:text-white transition-colors ${
                  isActive ? 'text-blue-700 dark:text-blue-400 font-semibold' : ''
                }`
              }
            >
              Contact
            </NavLink>
          </nav>

          {/* Zone 3: Utility Icons + Primary Account CTA */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search products"
              className="h-10 w-10 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Search className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="h-10 w-10 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              to={user ? '/account/dashboard?tab=wishlist' : '/login'}
              aria-label="Wishlist"
              className="hidden sm:flex h-10 w-10 rounded-lg items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Heart className="h-4 w-4" />
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              aria-label="Open shopping cart"
              className="relative h-10 px-2.5 rounded-lg flex items-center gap-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="text-xs font-mono font-semibold tabular-nums">{cart.itemCount}</span>
            </button>

            <Link
              to={accountHref}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <UserIcon className="h-3.5 w-3.5" />
              <span>{accountLabel}</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden h-10 w-10 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Inline Search Strip when toggled */}
        {searchOpen && (
          <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 sm:px-6 py-3">
            <form onSubmit={handleSearchSubmit} className="max-w-2xl mx-auto flex gap-2">
              <input
                type="search"
                autoFocus
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search laptops, smartphones, SKUs, or brands..."
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-blue-700 text-white text-sm font-medium hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                Search
              </button>
            </form>
          </div>
        )}

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-4 space-y-2">
            {[
              ['Shop All', '/products'],
              ['Categories', '/categories'],
              ['Deals & Offers', '/products?deals=true'],
              ['About Tech-Nara', '/about'],
              ['Contact Support', '/contact'],
              [accountLabel, accountHref],
            ].map(([label, to]) => (
              <Link
                key={to}
                to={to}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {label}
              </Link>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1">{children}</main>

      {/* Tech-Nara Footer */}
      <footer className="bg-slate-950 text-slate-300 border-t border-slate-800 no-print">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <span className="font-display text-xl font-extrabold text-white tracking-tight block">Tech-Nara</span>
            <p className="text-sm text-slate-400 leading-relaxed">
              Technology Made Accessible. Curated enterprise and personal electronics across Kenya with verified local warranty and M-Pesa checkout.
            </p>
            <p className="text-xs text-slate-500">Westlands Commercial Centre, Nairobi · +254 711 082 400</p>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Storefront</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li><Link to="/products" className="hover:text-white transition-colors">All Electronics</Link></li>
              <li><Link to="/products?deals=true" className="hover:text-white transition-colors">Current Deals</Link></li>
              <li><Link to="/categories" className="hover:text-white transition-colors">Hardware Categories</Link></li>
              <li><Link to="/about" className="hover:text-white transition-colors">About Tech-Nara</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Customer Service</h3>
            <ul className="space-y-2 text-sm text-slate-400">
              <li><Link to="/account/dashboard" className="hover:text-white transition-colors">Track Your Order</Link></li>
              <li><Link to="/contact" className="hover:text-white transition-colors">Contact Support</Link></li>
              <li><Link to="/policies/shipping" className="hover:text-white transition-colors">Shipping Information</Link></li>
              <li><Link to="/policies/returns" className="hover:text-white transition-colors">Return & Warranty Policy</Link></li>
              <li><Link to="/policies/privacy" className="hover:text-white transition-colors">Privacy & Terms</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Hardware Updates</h3>
            <p className="text-sm text-slate-400">Receive restock alerts and KES promotional codes.</p>
            <form onSubmit={handleNewsletter} className="flex gap-2">
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="you@domain.co.ke"
                className="flex-1 min-w-0 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium whitespace-nowrap shrink-0"
              >
                Join
              </button>
            </form>
          </div>
        </div>

        <div className="border-t border-slate-800/80 py-5 px-4 sm:px-6">
          <div className="max-w-[1320px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span>© {new Date().getFullYear()} Tech-Nara Online Store. All rights reserved.</span>
            <div className="flex items-center gap-4">
              <span>Technology Made Accessible</span>
              <span>Currency: KES</span>
            </div>
          </div>
        </div>
      </footer>

      <CartDrawer />
    </div>
  );
}
