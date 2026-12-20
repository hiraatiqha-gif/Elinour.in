import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { rowToProduct } from "@/lib/products";
import ProductsTable from "./ProductsTable";
import styles from "../../admin.module.css";

export default async function AdminProductsPage() {
  const { supabase } = await requireAdmin();

  // Read directly (uncached) so the admin always sees the latest state.
  const { data, error } = await supabase
    .from("products")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    return <p className={styles.errorText}>Failed to load products: {error.message}</p>;
  }

  const products = data.map(rowToProduct);

  return (
    <>
      <div className={styles.pageHeader}>
        <h1>Products ({products.length})</h1>
        <Link href="/admin/products/new" className={styles.primaryBtn}>
          + New product
        </Link>
      </div>
      <ProductsTable products={products} />
    </>
  );
}
