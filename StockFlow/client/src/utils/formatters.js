export const formatCurrency = (value) => {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
};

export const formatNumber = (value) => {
  return new Intl.NumberFormat('en-US').format(Number(value || 0));
};

export const formatDateTime = (isoDate) => {
  if (!isoDate) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoDate));
};

export const formatDate = (isoDate) => {
  if (!isoDate) return '—';
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(isoDate));
};

export const getStockStatus = (quantity, minStockLevel) => {
  if (quantity <= 0) {
    return {
      label: 'Out of Stock',
      badgeClass: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20',
      dotClass: 'bg-red-500',
    };
  }
  if (quantity <= minStockLevel) {
    return {
      label: 'Low Stock',
      badgeClass: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    label: 'In Stock',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20',
    dotClass: 'bg-emerald-500',
  };
};
