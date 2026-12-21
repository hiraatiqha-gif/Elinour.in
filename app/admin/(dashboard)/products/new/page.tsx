import { requireAdmin } from "@/lib/auth";
import ProductForm from "../ProductForm";
import styles from "../../../admin.module.css";

export default async function NewProductPage() {
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("products").select("category");
  const categories = Array.from(new Set((data ?? []).map((r) => r.category as string))).sort();

  return (
    <>
      <div className={styles.pageHeader}>
        <h1>New product</h1>
      </div>
      <ProductForm categories={categories} />
    </>
  );
}
