"""Hutkay scraper.

Website: https://hutkay.com.pk
All products: https://hutkay.com.pk/collections/all
Strategy: shopify_json
"""
from brands.engine import run

CONFIG = {
    "name": "Hutkay",
    "slug": "hutkay",
    "website": "https://hutkay.com.pk",
    "strategy": "shopify_json",
    "origin": "https://hutkay.com.pk",
    "all_products_url": "https://hutkay.com.pk/collections/all",
    "api_url": "https://hutkay.com.pk/collections/all/products.json"
}


def scrape(**kwargs):
    return run(CONFIG, **kwargs)
