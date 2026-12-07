"""Oxford scraper.

Website: https://www.oxford.com.pk
All products: https://www.oxford.com.pk/collections/all
Strategy: shopify_json
"""
from brands.engine import run

CONFIG = {
    "name": "Oxford",
    "slug": "oxford",
    "website": "https://www.oxford.com.pk",
    "strategy": "shopify_json",
    "origin": "https://www.oxford.com.pk",
    "all_products_url": "https://www.oxford.com.pk/collections/all",
    "api_url": "https://www.oxford.com.pk/collections/all/products.json"
}


def scrape(**kwargs):
    return run(CONFIG, **kwargs)
