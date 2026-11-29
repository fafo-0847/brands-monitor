// Sorting and filtering of the watchlist and alerts, done on the phone (the lists are small).
// No runtime imports, so node's test runner can load it directly.
import type { Alert, WatchedProduct } from '@/lib/api';

export type WatchSort = 'added_new' | 'added_old' | 'biggest_drop' | 'price_asc' | 'price_desc' | 'brand';
export type WatchShow = 'all' | 'in_stock' | 'sold_out' | 'dropped' | 'removed';
export type AlertSort = 'new' | 'old';

export const WATCH_SORTS: { key: WatchSort; label: string }[] = [
  { key: 'added_new', label: 'Recently added' },
  { key: 'added_old', label: 'Oldest added' },
  { key: 'biggest_drop', label: 'Biggest drop' },
  { key: 'price_asc', label: 'Price: low to high' },
  { key: 'price_desc', label: 'Price: high to low' },
  { key: 'brand', label: 'Brand A–Z' },
];

export const WATCH_SHOWS: { key: WatchShow; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'in_stock', label: 'In stock' },
  { key: 'sold_out', label: 'Sold out' },
  { key: 'dropped', label: 'Cheaper since watched' },
  { key: 'removed', label: 'No longer listed' },
];

const listed = (watch: WatchedProduct) => watch.product.removed_at === null;
/** Percent change since the watch was added; negative means cheaper. */
function changeOf({ price_at_watch: was, product }: WatchedProduct): number {
  return was && product.price_min !== null ? (product.price_min - was) / was : 0;
}

export function showWatch(watch: WatchedProduct, show: WatchShow, brands: string[]): boolean {
  if (brands.length > 0 && !brands.includes(watch.product.brand.slug)) return false;
  switch (show) {
    case 'in_stock': return listed(watch) && watch.product.available;
    case 'sold_out': return listed(watch) && !watch.product.available;
    case 'dropped': return changeOf(watch) < 0;
    case 'removed': return !listed(watch);
    default: return true;
  }
}

export function sortWatches(watches: WatchedProduct[], sort: WatchSort): WatchedProduct[] {
  const price = (watch: WatchedProduct) => watch.product.price_min;
  const byAdded = (a: WatchedProduct, b: WatchedProduct) => b.created_at.localeCompare(a.created_at);
  const rules: Record<WatchSort, (a: WatchedProduct, b: WatchedProduct) => number> = {
    added_new: byAdded,
    added_old: (a, b) => -byAdded(a, b),
    biggest_drop: (a, b) => changeOf(a) - changeOf(b) || byAdded(a, b),
    // Articles without a price go last either way.
    price_asc: (a, b) => (price(a) ?? Infinity) - (price(b) ?? Infinity) || byAdded(a, b),
    price_desc: (a, b) => (price(b) ?? -Infinity) - (price(a) ?? -Infinity) || byAdded(a, b),
    brand: (a, b) => a.product.brand.name.localeCompare(b.product.brand.name) || byAdded(a, b),
  };
  return [...watches].sort(rules[sort]);
}

/** Brands among the watched articles, by name, with how many articles each. */
export function watchedBrands(watches: WatchedProduct[]): { slug: string; name: string; count: number }[] {
  const bySlug = new Map<string, { slug: string; name: string; count: number }>();
  for (const { product } of watches) {
    const entry = bySlug.get(product.brand.slug) ?? { slug: product.brand.slug, name: product.brand.name, count: 0 };
    entry.count += 1;
    bySlug.set(product.brand.slug, entry);
  }
  return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function showAlerts(alerts: Alert[], kinds: string[], unreadOnly: boolean, sort: AlertSort): Alert[] {
  const kept = alerts.filter((alert) => (!unreadOnly || !alert.read_at) && (kinds.length === 0 || kinds.includes(alert.kind)));
  return sort === 'old' ? [...kept].reverse() : kept;
}
