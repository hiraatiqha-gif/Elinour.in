"use server";

import { revalidatePath, updateTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { PRODUCTS_TAG, productToRow } from "@/lib/products";

const slugRe = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BUCKET = "product-images";
const STORAGE_PREFIX = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${BUCKET}/`;

const wholeRupees = (label: string) =>
  z.coerce
    .number({ error: `${label} must be a number` })
    .int(`${label} must be a whole number of rupees`)
    .min(0, `${label} can't be negative`)
    .max(10_000_000, `${label} is too large`);

const ProductSchema = z
  .object({
  name: z.string().trim().min(1, "Name is required").max(200, "Name is too long"),
  slug: z.string().trim().regex(slugRe, "Slug: lowercase letters, numbers and dashes only"),
  category: z.string().trim().regex(slugRe, "Category: lowercase letters, numbers and dashes only"),
  price: wholeRupees("Price"),
  comparePrice: wholeRupees("Compare-at price").nullable(),
  shortDescription: z.string().trim().default(""),
  description: z.string().trim().default(""),
  materials: z.array(z.string().trim().min(1)).default([]),
  size: z.string().trim().nullable(),
  weight: z.string().trim().nullable(),
  // Product photos must live in our Storage bucket (uploaded via the form).
  images: z
    .array(
      z.string().refine((u) => u.startsWith(STORAGE_PREFIX), "Images must be uploaded through the admin")
    )
    .default([]),
  tags: z.array(z.string().trim().min(1)).default([]),
  featured: z.boolean(),
  inStock: z.boolean(),
  customizable: z.boolean(),
  whatsappCheckoutName: z.string().trim().nullable(),
  sortOrder: z.coerce.number().int("Sort order must be a whole number").default(0),
  })
  .refine((p) => p.comparePrice === null || p.comparePrice > p.price, {
    message: "Compare-at price must be higher than the price (or left empty)",
    path: ["comparePrice"],
  });

export type ProductInput = z.input<typeof ProductSchema>;
export type ActionResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Delete images from Storage, skipping any that another product still uses
 * and anything that isn't in our bucket. Best-effort: never fails the save.
 */
async function removeUnusedImages(supabase: SupabaseClient, urls: string[]) {
  const candidates = urls.filter((u) => u.startsWith(STORAGE_PREFIX));
  if (!candidates.length) return;

  // Products that still reference any of these files (after the save/delete).
  const { data: stillUsed } = await supabase
    .from("products")
    .select("images")
    .overlaps("images", candidates);
  const inUse = new Set((stillUsed ?? []).flatMap((r) => r.images as string[]));

  const paths = candidates
    .filter((u) => !inUse.has(u))
    .map((u) => decodeURIComponent(u.slice(STORAGE_PREFIX.length)));
  if (!paths.length) return;

  const { data, error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) console.error("[admin] image cleanup failed:", error.message);
  else if ((data?.length ?? 0) < paths.length)
    console.error(`[admin] image cleanup removed ${data?.length ?? 0}/${paths.length} files`);
}

function refreshStorefront() {
  updateTag(PRODUCTS_TAG);
  revalidatePath("/", "layout");
}

/** Create (no existingId) or update a product. */
export async function saveProduct(
  input: ProductInput,
  existingId?: string
): Promise<ActionResult> {
  const { supabase } = await requireAdmin();

  const parsed = ProductSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }

  const p = parsed.data;
  // New products use their slug as the stable id; ids never change after creation.
  const row = productToRow({ ...p, id: existingId ?? p.slug });

  // Remember the current images so files removed in this edit can be cleaned up.
  let previousImages: string[] = [];
  if (existingId) {
    const { data: current } = await supabase
      .from("products")
      .select("images")
      .eq("id", existingId)
      .maybeSingle();
    if (!current) return { ok: false, error: "This product no longer exists." };
    previousImages = current.images ?? [];
  }

  const query = existingId
    ? supabase.from("products").update(row).eq("id", existingId).select("id")
    : supabase.from("products").insert(row).select("id");

  const { data, error } = await query;
  if (error) {
    if (error.code === "23505") return { ok: false, error: "A product with that slug already exists." };
    return { ok: false, error: error.message };
  }
  // RLS silently filters rows it won't let you change — treat that as a failure.
  if (!data?.length) {
    return { ok: false, error: "Nothing was saved — your account may not have admin write access." };
  }

  const removed = previousImages.filter((url) => !row.images.includes(url));
  await removeUnusedImages(supabase, removed);

  refreshStorefront();
  return { ok: true, id: row.id };
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  const { supabase } = await requireAdmin();

  const { data: product } = await supabase
    .from("products")
    .select("images")
    .eq("id", id)
    .maybeSingle();

  const { data: deleted, error } = await supabase
    .from("products")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: error.message };
  if (!deleted?.length) return { ok: false, error: "Nothing was deleted — no admin write access." };

  await removeUnusedImages(supabase, product?.images ?? []);

  refreshStorefront();
  return { ok: true, id };
}

export async function setInStock(id: string, inStock: boolean): Promise<ActionResult> {
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase
    .from("products")
    .update({ in_stock: inStock })
    .eq("id", id)
    .select("id");
  if (error) return { ok: false, error: error.message };
  if (!data?.length) return { ok: false, error: "Nothing was saved — no admin write access." };
  refreshStorefront();
  return { ok: true, id };
}
