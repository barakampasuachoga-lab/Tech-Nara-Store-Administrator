import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Package,
  Tags,
  Boxes,
  ShoppingCart,
  Users,
  CreditCard,
  Percent,
  Star,
  FileBarChart,
  LifeBuoy,
  ScrollText,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  ExternalLink,
  Sun,
  Moon,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { AdminOverviewTab } from '../features/admin/AdminOverviewTab';
import { AdminProductsTab, AdminCategoriesBrandsTab, AdminInventoryTab } from '../features/admin/AdminCatalogInventoryTabs';
import {
  AdminOrdersTab,
  AdminCustomersTab,
  AdminPaymentsTab,
  AdminCouponsTab,
  AdminReviewsTab,
  AdminSupportTab,
  AdminReportsAuditSettingsTab,
} from '../features/admin/AdminOperationsTabs';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'inventory'
  | 'orders'
  | 'customers'
  | 'payments'
  | 'promotions'
  | 'reviews'
  | 'reports'
  | 'support'
  | 'audit'
  | 'settings';

export function AdminDashboard() {
  const { user, logout, isDark, toggleTheme } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [collapsed, setCollapsed] = useState(false);

  const dashboardQuery = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: async () => (await api.get('/admin/dashboard')).data.data,
  });

  const navItems: { key: AdminTab; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { key: 'products', label: 'Products', icon: <Package className="h-4 w-4" /> },
    { key: 'categories', label: 'Categories & Brands', icon: <Tags className="h-4 w-4" /> },
    { key: 'inventory', label: 'Inventory', icon: <Boxes className="h-4 w-4" /> },
    { key: 'orders', label: 'Orders', icon: <ShoppingCart className="h-4 w-4" /> },
    { key: 'customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
    { key: 'payments', label: 'Payments', icon: <CreditCard className="h-4 w-4" /> },
    { key: 'promotions', label: 'Promotions', icon: <Percent className="h-4 w-4" /> },
    { key: 'reviews', label: 'Reviews', icon: <Star className="h-4 w-4" /> },
    { key: 'reports', label: 'Reports', icon: <FileBarChart className="h-4 w-4" /> },
    { key: 'support', label: 'Support', icon: <LifeBuoy className="h-4 w-4" /> },
    { key: 'audit', label: 'Audit Logs', icon: <ScrollText className="h-4 w-4" /> },
    { key: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
  ];

  const currentLabel = navItems.find((n) => n.key === activeTab)?.label || 'Dashboard';

  return (
    <div className="min-h-screen flex bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Collapsible Sidebar */}
      <aside
        className={`${
          collapsed ? 'w-16' : 'w-64'
        } shrink-0 bg-[#0B1528] text-slate-300 border-r border-slate-800 flex flex-col transition-all duration-200`}
      >
        <div className="h-16 px-4 border-b border-slate-800 flex items-center justify-between">
          {!collapsed && (
            <Link to="/" className="font-display text-lg font-extrabold text-white tracking-tight whitespace-nowrap">
              Tech-Nara
            </Link>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label="Toggle sidebar"
            className="h-9 w-9 rounded-lg hover:bg-slate-800 flex items-center justify-center text-slate-300"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              title={collapsed ? item.label : undefined}
              className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors ${
                activeTab === item.key
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span className="shrink-0">{item.icon}</span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
            className="w-full px-3 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:bg-slate-800 flex items-center gap-3"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-400">Admin</span>
            <span className="text-slate-400">/</span>
            <h1 className="font-display font-bold text-slate-900 dark:text-white">{currentLabel}</h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <Link
              to="/"
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <span>View Storefront</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <span className="hidden sm:inline text-xs font-medium text-slate-500">{user?.email}</span>
          </div>
        </header>

        <main className="flex-1 p-6 overflow-y-auto">
          {activeTab === 'overview' && <AdminOverviewTab data={dashboardQuery.data} />}
          {activeTab === 'products' && <AdminProductsTab />}
          {activeTab === 'categories' && <AdminCategoriesBrandsTab />}
          {activeTab === 'inventory' && <AdminInventoryTab />}
          {activeTab === 'orders' && <AdminOrdersTab />}
          {activeTab === 'customers' && <AdminCustomersTab />}
          {activeTab === 'payments' && <AdminPaymentsTab />}
          {activeTab === 'promotions' && <AdminCouponsTab />}
          {activeTab === 'reviews' && <AdminReviewsTab />}
          {activeTab === 'reports' && <AdminReportsAuditSettingsTab mode="reports" />}
          {activeTab === 'support' && <AdminSupportTab />}
          {activeTab === 'audit' && <AdminReportsAuditSettingsTab mode="audit" />}
          {activeTab === 'settings' && <AdminReportsAuditSettingsTab mode="settings" />}
        </main>
      </div>
    </div>
  );
}
