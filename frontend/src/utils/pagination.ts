export type PageItem = number | 'ellipsis';

/**
 * Build the list of page buttons shown in the pagination control.
 * Always keeps the first/last page and the pages around the current one.
 */
export function buildPageItems(page: number, totalPages: number): PageItem[] {
  if (totalPages <= 1) return [];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages = new Set<number>([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);

  const items: PageItem[] = [];
  let previous = 0;
  for (const value of sorted) {
    if (previous && value - previous > 1) items.push('ellipsis');
    items.push(value);
    previous = value;
  }
  return items;
}
