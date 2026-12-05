"""Export Leftovers scraper.

Website: https://www.exportleftovers.com
All products: https://www.exportleftovers.com/collections/all
Strategy: shopify_json
"""
from brands.engine import run

CONFIG = {
    "name": "Export Leftovers",
    "slug": "export-leftovers",
    "website": "https://www.exportleftovers.com",
    "strategy": "shopify_json",
    "origin": "https://www.exportleftovers.com",
    "all_products_url": "https://www.exportleftovers.com/collections/all",
    "api_url": "https://www.exportleftovers.com/collections/all/products.json"
}


def scrape(**kwargs):
    return run(CONFIG, **kwargs)
