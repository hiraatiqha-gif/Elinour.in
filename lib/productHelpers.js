/**
 * Pure, client-safe product helpers.
 * Data access lives in lib/products.js (server only).
 */

/**
 * Format price as Indian Rupee
 */
export const formatPrice = (price) => {
  return `₹${Number(price).toLocaleString("en-IN")}`;
};

/**
 * Calculate discount percentage
 */
export const getDiscountPercentage = (price, comparePrice) => {
  if (!comparePrice) return 0;
  return Math.round(((comparePrice - price) / comparePrice) * 100);
};

/**
 * Filter an in-memory product list with multiple criteria
 */
export const filterProductList = (
  products,
  { category, tag, search, inStock = true } = {}
) => {
  let filtered = products;

  if (category) {
    filtered = filtered.filter((p) => p.category === category);
  }

  if (tag) {
    filtered = filtered.filter((p) => p.tags.includes(tag));
  }

  if (search) {
    const lowerSearch = search.toLowerCase();
    filtered = filtered.filter(
      (p) =>
        p.name.toLowerCase().includes(lowerSearch) ||
        p.shortDescription.toLowerCase().includes(lowerSearch)
    );
  }

  if (inStock) {
    filtered = filtered.filter((p) => p.inStock);
  }

  return filtered;
};

/**
 * Generate SEO metadata for a product
 */
export const generateProductMeta = (product) => {
  return {
    title: `${product.name} | Luxury Jewelry`,
    description: product.shortDescription || product.description.substring(0, 160),
    openGraph: {
      title: product.name,
      description: product.shortDescription,
      images: [
        {
          url: product.images[0],
          width: 800,
          height: 800,
          alt: product.name,
        },
      ],
    },
  };
};
