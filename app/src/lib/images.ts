// Brand images are stored as links to the brand's own CDN. Shopify and Salesforce (Khaadi,
// Sapphire) image servers resize on request, so lists ask for a small copy instead of the
// full-size original (often 2000 px and 300 KB or more). Other hosts get the original.

/** Device pixels wanted for a slot `points` wide, rounded up to a few fixed sizes so the cache is shared. */
export function pixelsFor(points: number, scale: number): number {
  const wanted = points * Math.min(scale, 3);
  return [200, 400, 600, 800, 1200].find((size) => size >= wanted) ?? 1600;
}

export function sizedImage(url: string | null | undefined, width: number): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const shopify = parsed.hostname === 'cdn.shopify.com' || parsed.pathname.includes('/cdn/shop/');
    const salesforce = parsed.pathname.includes('/dw/image/v2/');
    if (shopify) parsed.searchParams.set('width', String(width));
    else if (salesforce) parsed.searchParams.set('sw', String(width));
    else return url;
    return parsed.toString();
  } catch {
    return url;
  }
}
