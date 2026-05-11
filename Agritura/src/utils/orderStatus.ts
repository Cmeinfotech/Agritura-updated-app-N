function prettifyStatus(status: string) {
  return status
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatOrderStatus(status: string | null | undefined, t: (key: string) => string) {
  const normalized = String(status ?? '').trim().toUpperCase();
  if (!normalized) {
    return '-';
  }

  const keyMap: Record<string, string> = {
    PAID: 'statusPaid',
    PENDING: 'statusPending',
    AUTHORIZED: 'statusAuthorized',
    PARTIALLY_PAID: 'statusPartiallyPaid',
    UNPAID: 'statusUnpaid',
    REFUNDED: 'statusRefunded',
    VOIDED: 'statusVoided',
    FULFILLED: 'statusFulfilled',
    UNFULFILLED: 'statusUnfulfilled',
    PARTIAL: 'statusPartial',
    IN_PROGRESS: 'statusInProgress',
    CANCELLED: 'statusCancelled',
    RESTOCKED: 'statusRestocked',
    OPEN: 'statusOpen'
  };

  const key = keyMap[normalized];
  return key ? t(key) : prettifyStatus(normalized);
}
