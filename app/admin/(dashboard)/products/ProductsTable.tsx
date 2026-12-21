"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ImageWithFallback from "@/components/Shared/ImageWithFallback";
import { formatPrice } from "@/lib/productHelpers";
import { deleteProduct, setInStock } from "./actions";
import styles from "../../admin.module.css";

type Product = {
  id: string;
  name: string;
  slug: string;
  category: string;
  price: number;
  images: string[];
  tags: string[];
  featured: boolean;
  inStock: boolean;
};

export default function ProductsTable({ products }: { products: Product[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => p.category))).sort(),
    [products]
  );

  const visible = useMemo(() => {
    const q = search.toLowerCase();
    return products.filter(
      (p) =>
        (!category || p.category === category) &&
        (!q || p.name.toLowerCase().includes(q) || p.slug.includes(q))
    );
  }, [products, search, category]);

  const run = (id: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusyId(id);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) alert(res.error);
      setBusyId(null);
      router.refresh();
    });
  };

  return (
    <>
      <div className={styles.toolbar}>
        <input
          type="search"
          placeholder="Search name or slug…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th></th>
              <th>Name</th>
              <th>Category</th>
              <th>Price</th>
              <th>Tags</th>
              <th>In stock</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr key={p.id} className={busyId === p.id && pending ? styles.busyRow : undefined}>
                <td>
                  <div className={styles.thumb}>
                    <ImageWithFallback src={p.images[0]} alt={p.name} fill style={{ objectFit: "cover" }} />
                  </div>
                </td>
                <td>
                  <Link href={`/admin/products/${encodeURIComponent(p.id)}`} className={styles.nameLink}>
                    {p.name}
                  </Link>
                  {p.featured && <span className={styles.badge}>featured</span>}
                </td>
                <td>{p.category}</td>
                <td>{formatPrice(p.price)}</td>
                <td className={styles.tagsCell}>{p.tags.join(", ")}</td>
                <td>
                  <input
                    type="checkbox"
                    checked={p.inStock}
                    disabled={pending}
                    onChange={(e) => run(p.id, () => setInStock(p.id, e.target.checked))}
                    aria-label={`${p.name} in stock`}
                  />
                </td>
                <td className={styles.rowActions}>
                  <Link
                    href={`/admin/products/${encodeURIComponent(p.id)}`}
                    className={styles.editBtn}
                  >
                    Edit
                  </Link>
                  <Link href={`/shop/${p.slug}`} target="_blank">
                    View
                  </Link>
                  <button
                    type="button"
                    className={styles.dangerLink}
                    disabled={pending}
                    onClick={() => {
                      if (confirm(`Delete "${p.name}"? This cannot be undone.`)) {
                        run(p.id, () => deleteProduct(p.id));
                      }
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className={styles.empty}>
                  No products match.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
