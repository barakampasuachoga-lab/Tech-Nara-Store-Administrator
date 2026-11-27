import React from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { formatDate, formatKES, statusColorClass } from '../../utils/format';

const CHART_COLORS = ['#1D4ED8', '#0891B2', '#0F172A', '#16A34A', '#D97706', '#64748B'];

export function AdminOverviewTab({ data }: { data: any }) {
  if (!data) return null;
  const { kpis, charts, recentOrders } = data;

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
        {[
          ['Total Revenue', formatKES(kpis.totalRevenue)],
          ['Monthly Sales', formatKES(kpis.monthlySales)],
          ['Weekly Sales', formatKES(kpis.weeklySales)],
          ["Today's Sales", formatKES(kpis.todaySales)],
          ['Total Orders', kpis.totalOrders],
          ['Pending Orders', kpis.pendingOrders],
          ['Pending Payments', kpis.pendingPayments],
          ['Total Customers', kpis.totalCustomers],
          ['Active Products', kpis.totalProducts],
          ['Low-Stock Alerts', kpis.lowStockProducts],
        ].map(([label, value]) => (
          <div
            key={String(label)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{label}</p>
            <p className="text-lg font-bold font-mono tabular-nums mt-1 text-slate-950 dark:text-white">{value}</p>
          </div>
        ))}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-display text-base font-bold mb-4">Revenue & Sales Trend (Last 30 Days)</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.salesOverTime || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: any) => formatKES(Number(val))} />
                <Area type="monotone" dataKey="revenue" stroke="#1D4ED8" fill="#1D4ED8" fillOpacity={0.14} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-display text-base font-bold mb-4">Orders by Status</h3>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.ordersByStatus || []}
                  dataKey="count"
                  nameKey="status"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={2}
                >
                  {(charts.ordersByStatus || []).map((_: any, i: number) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-display text-base font-bold mb-4">Sales by Category (KES)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.salesByCategory || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: any) => formatKES(Number(val))} />
                <Bar dataKey="revenue" fill="#0891B2" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-display text-base font-bold mb-4">Top-Selling Products</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-left text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2">Product</th>
                  <th className="py-2 text-right">Units</th>
                  <th className="py-2 text-right">Stock</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(charts.topProducts || []).map((p: any) => (
                  <tr key={p.id}>
                    <td className="py-2.5 font-medium pr-2">{p.name}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{p.sales_count}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{p.stock_quantity}</td>
                    <td className="py-2.5 text-right font-mono font-semibold tabular-nums">{formatKES(p.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Orders */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h3 className="font-display text-base font-bold mb-4">Recent Orders</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5">Order</th>
                <th className="py-2.5">Customer</th>
                <th className="py-2.5">Date</th>
                <th className="py-2.5">Payment</th>
                <th className="py-2.5">Status</th>
                <th className="py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(recentOrders || []).map((o: any) => (
                <tr key={o.id}>
                  <td className="py-3 font-mono font-semibold">
                    <Link to={`/orders/${o.id}`} className="text-blue-700 dark:text-blue-400 hover:underline">
                      {o.order_number}
                    </Link>
                  </td>
                  <td className="py-3">{o.customer_name}</td>
                  <td className="py-3 text-xs text-slate-500">{formatDate(o.created_at)}</td>
                  <td className={`py-3 text-xs font-semibold ${statusColorClass(o.payment_status)}`}>{o.payment_status}</td>
                  <td className={`py-3 text-xs font-semibold ${statusColorClass(o.order_status)}`}>{o.order_status}</td>
                  <td className="py-3 text-right font-mono font-bold tabular-nums">{formatKES(o.total_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
