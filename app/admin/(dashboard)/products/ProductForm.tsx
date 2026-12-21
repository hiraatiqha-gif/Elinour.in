"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ImageWithFallback from "@/components/Shared/ImageWithFallback";
import { createClient } from "@/lib/supabase/client";
import { saveProduct, type ProductInput } from "./actions";
import styles from "../../admin.module.css";

const KNOWN_TAGS = ["bestseller", "new-arrival", "ready-to-ship"];
const BUCKET = "product-images";
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
const MAX_BYTES = 10 * 1024 * 1024;

type Product = {
  id: string;
  name: string;
  slug: string;
  category: string;
  price: number;
  comparePrice: number | null;
  shortDescription: string;
  description: string;
  materials: string[];
  size: string | null;
  weight: string | null;
  images: string[];
  tags: string[];
  featured: boolean;
  inStock: boolean;
  customizable: boolean;
  whatsappCheckoutName: string | null;
  sortOrder: number;
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const splitList = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export default function ProductForm({
  product,
  categories,
}: {
  product?: Product;
  categories: string[];
}) {
  const router = useRouter();
  const isEdit = !!product;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [name, setName] = useState(product?.name ?? "");
  const [slug, setSlug] = useState(product?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [category, setCategory] = useState(product?.category ?? "");
  const [price, setPrice] = useState(product?.price?.toString() ?? "");
  const [comparePrice, setComparePrice] = useState(product?.comparePrice?.toString() ?? "");
  const [shortDescription, setShortDescription] = useState(product?.shortDescription ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [materials, setMaterials] = useState((product?.materials ?? []).join(", "));
  const [size, setSize] = useState(product?.size ?? "");
  const [weight, setWeight] = useState(product?.weight ?? "");
  const [images, setImages] = useState<string[]>(product?.images ?? []);
  const [tags, setTags] = useState<string[]>(product?.tags ?? []);
  const [extraTags, setExtraTags] = useState(
    (product?.tags ?? []).filter((t) => !KNOWN_TAGS.includes(t)).join(", ")
  );
  const [featured, setFeatured] = useState(product?.featured ?? false);
  const [inStock, setInStock] = useState(product?.inStock ?? true);
  const [customizable, setCustomizable] = useState(product?.customizable ?? false);
  const [whatsappName, setWhatsappName] = useState(product?.whatsappCheckoutName ?? "");
  const [sortOrder, setSortOrder] = useState(product?.sortOrder?.toString() ?? "0");

  const toggleTag = (t: string) =>
    setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const moveImage = (i: number, dir: -1 | 1) =>
    setImages((prev) => {
      const next = [...prev];
      const j = i + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const removeImage = (i: number) => setImages((prev) => prev.filter((_, k) => k !== i));

  async function handleUpload(files: FileList | null) {
    if (!files?.length) return;
    const prefix = slug || slugify(name) || "product";
    setUploading(true);
    setError(null);
    const supabase = createClient();
    const uploaded: string[] = [];

    const problems: string[] = [];

    for (const file of Array.from(files)) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        problems.push(`${file.name}: only JPG, PNG, WebP, AVIF or GIF images are allowed`);
        continue;
      }
      if (file.size > MAX_BYTES) {
        problems.push(`${file.name}: larger than 10 MB`);
        continue;
      }
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from(BUCKET)
        .upload(path, file, { cacheControl: "31536000", contentType: file.type });
      if (upErr) {
        problems.push(`${file.name}: upload failed (${upErr.message})`);
        continue;
      }
      uploaded.push(supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
    }

    setImages((prev) => [...prev, ...uploaded]);
    if (problems.length) setError(problems.join(" · "));
    setUploading(false);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const allTags = Array.from(
      new Set([...tags.filter((t) => KNOWN_TAGS.includes(t)), ...splitList(extraTags)])
    );

    const input: ProductInput = {
      name,
      slug,
      category: slugify(category),
      price: Number(price),
      comparePrice: comparePrice === "" ? null : Number(comparePrice),
      shortDescription,
      description,
      materials: splitList(materials),
      size: size || null,
      weight: weight || null,
      images,
      tags: allTags,
      featured,
      inStock,
      customizable,
      whatsappCheckoutName: whatsappName || null,
      sortOrder: Number(sortOrder) || 0,
    };

    startTransition(async () => {
      const res = await saveProduct(input, product?.id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push("/admin/products");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className={styles.productForm}>
      <section className={styles.card}>
        <h2>Basics</h2>
        <div className={styles.grid2}>
          <label className={styles.field}>
            <span>Name *</span>
            <input
              value={name}
              required
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
            />
          </label>
          <label className={styles.field}>
            <span>Slug (URL) *</span>
            <input
              value={slug}
              required
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugify(e.target.value));
              }}
            />
          </label>
          <label className={styles.field}>
            <span>Category *</span>
            <input
              list="category-options"
              value={category}
              required
              onChange={(e) => setCategory(e.target.value)}
              placeholder="e.g. rings"
            />
            <datalist id="category-options">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <label className={styles.field}>
            <span>Sort order</span>
            <input type="number" value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
          </label>
          <label className={styles.field}>
            <span>Price (₹) *</span>
            <input
              type="number"
              min={0}
              step={1}
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span>Compare-at price (₹)</span>
            <input
              type="number"
              min={0}
              step={1}
              value={comparePrice}
              onChange={(e) => setComparePrice(e.target.value)}
              placeholder="Leave empty for none"
            />
          </label>
        </div>
      </section>

      <section className={styles.card}>
        <h2>Description</h2>
        <label className={styles.field}>
          <span>Short description</span>
          <input value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} />
        </label>
        <label className={styles.field}>
          <span>Full description</span>
          <textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className={styles.grid3}>
          <label className={styles.field}>
            <span>Materials (comma separated)</span>
            <input value={materials} onChange={(e) => setMaterials(e.target.value)} />
          </label>
          <label className={styles.field}>
            <span>Size</span>
            <input value={size} onChange={(e) => setSize(e.target.value)} />
          </label>
          <label className={styles.field}>
            <span>Weight</span>
            <input value={weight} onChange={(e) => setWeight(e.target.value)} />
          </label>
        </div>
      </section>

      <section className={styles.card}>
        <h2>Images</h2>
        <p className={styles.hint}>The first image is the main product image.</p>
        <div className={styles.imageGrid}>
          {images.map((src, i) => (
            <div key={src + i} className={styles.imageTile}>
              <div className={styles.imageBox}>
                <ImageWithFallback src={src} alt="" fill style={{ objectFit: "cover" }} />
              </div>
              <div className={styles.imageActions}>
                <button type="button" onClick={() => moveImage(i, -1)} disabled={i === 0}>
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => moveImage(i, 1)}
                  disabled={i === images.length - 1}
                >
                  →
                </button>
                <button type="button" className={styles.dangerLink} onClick={() => removeImage(i)}>
                  Remove
                </button>
              </div>
            </div>
          ))}
          <label className={styles.uploadTile}>
            <input
              type="file"
              accept={ALLOWED_TYPES.join(",")}
              multiple
              hidden
              disabled={uploading}
              onChange={(e) => {
                handleUpload(e.target.files);
                e.target.value = "";
              }}
            />
            {uploading ? "Uploading…" : "+ Add images"}
          </label>
        </div>
      </section>

      <section className={styles.card}>
        <h2>Merchandising</h2>
        <div className={styles.checkRow}>
          {KNOWN_TAGS.map((t) => (
            <label key={t} className={styles.check}>
              <input type="checkbox" checked={tags.includes(t)} onChange={() => toggleTag(t)} />
              {t}
            </label>
          ))}
        </div>
        <label className={styles.field}>
          <span>Other tags (comma separated)</span>
          <input value={extraTags} onChange={(e) => setExtraTags(e.target.value)} />
        </label>
        <div className={styles.checkRow}>
          <label className={styles.check}>
            <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} />
            In stock
          </label>
          <label className={styles.check}>
            <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
            Featured
          </label>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={customizable}
              onChange={(e) => setCustomizable(e.target.checked)}
            />
            Customizable
          </label>
        </div>
        <label className={styles.field}>
          <span>WhatsApp checkout name</span>
          <input
            value={whatsappName}
            onChange={(e) => setWhatsappName(e.target.value)}
            placeholder="Defaults to product name"
          />
        </label>
      </section>

      {error && <p className={styles.errorText}>{error}</p>}

      <div className={styles.formActions}>
        <button type="button" className={styles.secondaryBtn} onClick={() => router.back()}>
          Cancel
        </button>
        <button type="submit" className={styles.primaryBtn} disabled={pending || uploading}>
          {pending ? "Saving…" : isEdit ? "Save changes" : "Create product"}
        </button>
      </div>
    </form>
  );
}
