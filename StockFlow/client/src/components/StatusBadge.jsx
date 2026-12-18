import { getStockStatus } from '../utils/formatters';

export const StockStatusBadge = ({ quantity, minStockLevel }) => {
  const status = getStockStatus(quantity, minStockLevel);
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${status.badgeClass}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${status.dotClass}`} />
      {status.label}
    </span>
  );
};

export const TransactionTypeBadge = ({ type }) => {
  const isStockIn = type === 'stock_in';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
        isStockIn
          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20'
          : 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-600/20'
      }`}
    >
      {isStockIn ? 'Stock In' : 'Stock Out'}
    </span>
  );
};

const ROLE_STYLES = {
  admin: {
    label: 'Admin',
    className: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20',
  },
  manager: {
    label: 'Manager',
    className: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20',
  },
  security: {
    label: 'Security',
    className: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
  },
};

export const RoleBadge = ({ role }) => {
  const style = ROLE_STYLES[role] || {
    label: role ? role.charAt(0).toUpperCase() + role.slice(1) : 'Security',
    className: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/20',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${style.className}`}>
      {style.label}
    </span>
  );
};
