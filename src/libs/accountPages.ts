import type { PaginatedResponse } from '@/types';

export async function readAccountPages<K extends string, T extends PaginatedResponse & Record<K, unknown[]>>(
  field: K, read: (query: string) => Promise<T>,
): Promise<T> {
  const first = await read('');
  if (!Array.isArray(first[field])) throw new Error('Invalid account response');
  let page = first;
  const rows = [...first[field]];
  const seen = new Set<string>();
  while (page.pagination?.next_key) {
    const key = page.pagination.next_key;
    if (seen.has(key)) throw new Error('Repeated account page cursor');
    seen.add(key);
    page = await read('?' + new URLSearchParams({ 'pagination.key': key }));
    if (!Array.isArray(page[field])) throw new Error('Invalid account page');
    rows.push(...page[field]);
  }
  return { ...first, [field]: rows, pagination: { ...first.pagination, next_key: page.pagination?.next_key } };
}
