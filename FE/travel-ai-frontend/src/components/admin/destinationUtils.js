export const getRegencyValue = (item) => item?.regency || '-';

export const getCategoryValue = (item) => {
  if (!item) return '-';

  if (item.category && typeof item.category === 'object') {
    return (
      item.category.name ||
      item.category.title ||
      (item.category_id ? `Kategori #${item.category_id}` : '-')
    );
  }

  return (
    item.category_name ||
    (item.category_id ? `Kategori #${item.category_id}` : '-')
  );
};

export const getTicketPriceValue = (item) => {
  const value = item?.ticket_price;

  if (value === null || value === undefined || value === '') return '-';

  const amount = Number(value);

  if (!Number.isFinite(amount)) return String(value);
  if (amount === 0) return 'Gratis';

  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
};