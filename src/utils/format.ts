export function formatKES(amount: number | null | undefined): string {
  const num = Number(amount || 0);
  return `KES ${num.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getStockLabel(qty: number, threshold = 5): { label: string; tone: 'emerald' | 'amber' | 'rose' } {
  if (qty <= 0) return { label: 'Out of Stock', tone: 'rose' };
  if (qty <= threshold) return { label: `Low Stock (${qty} left)`, tone: 'amber' };
  return { label: 'In Stock', tone: 'emerald' };
}

export const KENYAN_COUNTIES = [
  'Nairobi',
  'Mombasa',
  'Kisumu',
  'Nakuru',
  'Kiambu',
  'Uasin Gishu',
  'Machakos',
  'Kajiado',
  'Nyeri',
  'Meru',
  'Kilifi',
  'Kakamega',
  'Kericho',
  'Laikipia',
  'Thika',
];

export function statusColorClass(status: string): string {
  switch (status) {
    case 'Paid':
    case 'Delivered':
    case 'Active':
    case 'Approved':
    case 'Resolved':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Processing':
    case 'Shipped':
    case 'ReadyForDispatch':
    case 'InProgress':
      return 'text-blue-700 dark:text-blue-400';
    case 'Pending':
    case 'AwaitingPayment':
    case 'Open':
      return 'text-amber-700 dark:text-amber-400';
    case 'Cancelled':
    case 'Failed':
    case 'Suspended':
    case 'Rejected':
    case 'Refunded':
      return 'text-rose-700 dark:text-rose-400';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}
