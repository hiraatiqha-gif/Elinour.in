import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { rowToProduct } from "@/lib/products";
import ProductForm from "../ProductForm";
import styles from "../../../admin.module.css";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireAdmin();

  const [{ data: row }, { data: cats }] = await Promise.all([
    supabase.from("products").select("*").eq("id", decodeURIComponent(id)).maybeSingle(),
    supabase.from("products").select("category"),
  ]);

  if (!row) notFound();

  const categories = Array.from(new Set((cats ?? []).map((r) => r.category as string))).sort();

  return (
    <>
      <div className={styles.pageHeader}>
        <h1>Edit: {row.name}</h1>
      </div>
      <ProductForm product={rowToProduct(row)} categories={categories} />
    </>
  );
}
