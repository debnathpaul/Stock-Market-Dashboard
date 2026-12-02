export const num = (n, d = 2) =>
  n == null ? '—' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

export const signed = (n) => (n == null ? '—' : `${n > 0 ? '+' : ''}${num(n)}`);
export const dir = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : '');

export const big = (n) =>
  n == null ? '—' : Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n);

// Yahoo's marketState -> plain words
export const stateText = (s) =>
  ({ REGULAR: 'Market open', CLOSED: 'Market closed', PRE: 'Pre-market', POST: 'After hours' }[s] || s || '—');
