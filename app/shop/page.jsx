import { Suspense } from "react";
import ShopContent from "@/components/Shop/ShopContent";
import { getAllProducts, getCategories } from "@/lib/products";

export default async function ShopPage() {
  const [products, categories] = await Promise.all([
    getAllProducts(),
    getCategories(),
  ]);

  return (
    <Suspense fallback={<div>Loading...</div>}>
      <ShopContent products={products} categories={categories} />
    </Suspense>
  );
}
