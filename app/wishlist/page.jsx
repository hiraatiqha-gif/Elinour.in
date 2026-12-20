import WishlistContent from "@/components/Wishlist/WishlistContent";
import { getAllProducts } from "@/lib/products";

export default async function WishlistPage() {
  const products = await getAllProducts();
  return <WishlistContent products={products} />;
}
