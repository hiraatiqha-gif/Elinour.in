import "server-only";
import { unstable_cache } from "next/cache";
import { supabasePublic } from "@/lib/supabase/public";

export const PRODUCTS_TAG = "products";

/** Map a DB row (snake_case) to the camelCase shape the UI uses. */
export function rowToProduct(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    category: row.category,
    price: row.price,
    comparePrice: row.compare_price,
    description: row.description ?? "",
    shortDescription: row.short_description ?? "",
    materials: row.materials ?? [],
    size: row.size,
    weight: row.weight,
    images: row.images ?? [],
    tags: row.tags ?? [],
    featured: row.featured,
    inStock: row.in_stock,
    customizable: row.customizable,
    whatsappCheckoutName: row.whatsapp_checkout_name ?? row.name,
    sortOrder: row.sort_order,
  };
}

/** Map the camelCase product shape back to a DB row. */
export function productToRow(p) {
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category,
    price: p.price,
    compare_price: p.comparePrice ?? null,
    description: p.description ?? "",
    short_description: p.shortDescription ?? "",
    materials: p.materials ?? [],
    size: p.size ?? null,
    weight: p.weight ?? null,
    images: p.images ?? [],
    tags: p.tags ?? [],
    featured: !!p.featured,
    in_stock: p.inStock ?? true,
    customizable: !!p.customizable,
    whatsapp_checkout_name: p.whatsappCheckoutName ?? p.name,
    sort_order: p.sortOrder ?? 0,
  };
}

/**
 * All products, cached and tagged so admin writes can revalidate them.
 * The catalogue is small (<few hundred rows), so everything else is
 * derived from this one cached query.
 */
export const getAllProducts = unstable_cache(
  async () => {
    const { data, error } = await supabasePublic
      .from("products")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) throw new Error(`Failed to load products: ${error.message}`);
    return data.map(rowToProduct);
  },
  ["products:all"],
  { tags: [PRODUCTS_TAG] }
);

export async function getProductBySlug(slug) {
  const products = await getAllProducts();
  return products.find((p) => p.slug === slug);
}

export async function getProductById(id) {
  const products = await getAllProducts();
  return products.find((p) => p.id === id);
}

export async function getCategories() {
  const products = await getAllProducts();
  return Array.from(new Set(products.map((p) => p.category))).sort();
}

export async function getProductsByTag(tag) {
  const products = await getAllProducts();
  return products.filter((p) => p.tags.includes(tag));
}

export async function getRelatedProducts(productId, limit = 4) {
  const products = await getAllProducts();
  const product = products.find((p) => p.id === productId);
  if (!product) return [];
  return products
    .filter((p) => p.category === product.category && p.id !== productId)
    .slice(0, limit);
}
