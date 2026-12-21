/**
 * End-to-end test of the admin product actions against a running server.
 *
 *   npm run build && npm start            (in one terminal)
 *   node --env-file=.env.local scripts/test-admin-actions.mjs [baseUrl]
 *
 * It calls the REAL server actions (saveProduct / setInStock / deleteProduct)
 * over HTTP exactly like the admin UI does, signed in as a temporary admin
 * user, and checks the database, Supabase Storage and the public storefront
 * after every change. Everything it creates (users, a test product, test
 * images) is removed at the end, even on failure. Real products are never
 * modified.
 */
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const BASE = process.argv[2] || "http://localhost:3123";
const SUPA_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = "product-images";
const PREFIX = `${SUPA_URL}/storage/v1/object/public/${BUCKET}/`;
const TEST_ID = `zz-e2e-test-${Date.now()}`;
const SAMPLE_JPEG = "public/products/customer_photo1.jpeg";

const svc = createClient(SUPA_URL, SERVICE, { auth: { persistSession: false } });

// ── tiny test runner ────────────────────────────────────────────────────
const results = [];
async function test(name, fn) {
  try {
    await fn();
    results.push({ name, ok: true });
    console.log(`  ✓ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, err: err.message });
    console.log(`  ✗ ${name}\n      → ${err.message}`);
  }
}
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};
const eq = (a, b, what) =>
  assert(JSON.stringify(a) === JSON.stringify(b), `${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);

// ── server-action plumbing ──────────────────────────────────────────────
const manifest = JSON.parse(await readFile(".next/server/server-reference-manifest.json", "utf8"));
const actionId = (name) => {
  const hit = Object.entries(manifest.node).find(([, v]) => v.exportedName === name);
  if (!hit) throw new Error(`action ${name} not found in build manifest — rebuild first`);
  return hit[0];
};
const ACTIONS = {
  saveProduct: { id: actionId("saveProduct"), page: "/admin/products/new" },
  setInStock: { id: actionId("setInStock"), page: "/admin/products" },
  deleteProduct: { id: actionId("deleteProduct"), page: "/admin/products" },
};

/** Call a server action exactly like the browser does. Returns its result, or {redirected} */
async function callAction(name, args, cookie) {
  const { id, page } = ACTIONS[name];
  const res = await fetch(BASE + page, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Next-Action": id,
      Accept: "text/x-component",
      "Content-Type": "text/plain;charset=UTF-8",
      Origin: BASE,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(args),
  });
  const redirect = res.headers.get("x-action-redirect") || res.headers.get("location");
  if (redirect || (res.status >= 300 && res.status < 400)) {
    return { redirected: redirect || `HTTP ${res.status}` };
  }
  const text = await res.text();
  const m = text.match(/^1:(\{.*\})$/m);
  if (!m) throw new Error(`unexpected action response (${res.status}): ${text.slice(0, 200)}`);
  return JSON.parse(m[1]);
}

/** Sign in and return the auth cookie header the SSR client would set. */
async function signInCookie(email, password) {
  const jar = new Map();
  const client = createServerClient(SUPA_URL, ANON, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`sign-in failed: ${error.message}`);
  return { cookie: [...jar].map(([n, v]) => `${n}=${v}`).join("; "), client };
}

async function makeUser(isAdmin) {
  const email = `e2e-${isAdmin ? "admin" : "user"}-${Date.now()}@example.invalid`;
  const password = crypto.randomUUID();
  const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`createUser: ${error.message}`);
  if (isAdmin) await svc.from("admins").insert({ user_id: data.user.id });
  return { id: data.user.id, email, password };
}

const getRow = async (id = TEST_ID) =>
  (await svc.from("products").select("*").eq("id", id).maybeSingle()).data;

const page = async (path) => {
  const res = await fetch(BASE + path, { redirect: "manual" });
  return { status: res.status, html: await res.text() };
};

/** Check the bucket itself (public URLs can be CDN-cached after deletion). */
const storageExists = async (url) => {
  const objectPath = decodeURIComponent(url.slice(PREFIX.length));
  const dir = objectPath.slice(0, objectPath.lastIndexOf("/"));
  const name = objectPath.slice(objectPath.lastIndexOf("/") + 1);
  const { data } = await svc.storage.from(BUCKET).list(dir, { search: name });
  return (data ?? []).some((f) => f.name === name);
};

// ── fixtures ────────────────────────────────────────────────────────────
const created = { users: [], files: [] };
const baseInput = (imgs) => ({
  name: "E2E Test Ring",
  slug: TEST_ID,
  category: "rings",
  price: 1234,
  comparePrice: null,
  shortDescription: "e2e short description",
  description: "e2e full description",
  materials: ["Resin"],
  size: "Adjustable",
  weight: "5g",
  images: imgs,
  tags: [],
  featured: false,
  inStock: true,
  customizable: false,
  whatsappCheckoutName: null,
  sortOrder: 9999,
});

async function main() {
  console.log(`Testing admin actions against ${BASE}  (test product: ${TEST_ID})\n`);

  const admin = await makeUser(true);
  const nonAdmin = await makeUser(false);
  created.users.push(admin.id, nonAdmin.id);
  const { cookie, client: adminClient } = await signInCookie(admin.email, admin.password);
  const { cookie: userCookie } = await signInCookie(nonAdmin.email, nonAdmin.password);

  // Upload images the way the form does (browser → Storage as the admin)
  const jpeg = await readFile(SAMPLE_JPEG);
  const upload = async (n) => {
    const path = `${TEST_ID}/img-${n}.jpeg`;
    const { error } = await adminClient.storage
      .from(BUCKET)
      .upload(path, new Blob([jpeg], { type: "image/jpeg" }), { contentType: "image/jpeg" });
    if (error) throw new Error(`upload ${n}: ${error.message}`);
    created.files.push(path);
    return PREFIX + path;
  };

  let input;
  let img1, img2, img3;

  console.log("Images / storage");
  await test("admin can upload an image to Storage", async () => {
    img1 = await upload(1);
    img2 = await upload(2);
    img3 = await upload(3);
    assert(await storageExists(img1), "uploaded file not in bucket");
    eq((await fetch(img1, { method: "HEAD" })).status, 200, "public URL status");
  });
  await test("non-image upload is rejected by the bucket", async () => {
    const { error } = await adminClient.storage
      .from(BUCKET)
      .upload(`${TEST_ID}/bad.txt`, new Blob(["hello"], { type: "text/plain" }), { contentType: "text/plain" });
    if (!error) created.files.push(`${TEST_ID}/bad.txt`);
    assert(error, "text file was accepted");
  });
  await test("next/image can serve a Storage image (remotePatterns)", async () => {
    const r = await fetch(`${BASE}/_next/image?url=${encodeURIComponent(img1)}&w=640&q=75`);
    eq(r.status, 200, "status");
    assert(r.headers.get("content-type")?.startsWith("image/"), "not an image");
  });

  console.log("\nCreate");
  await test("create product → saved and live on the shop", async () => {
    input = baseInput([img1]);
    const r = await callAction("saveProduct", [input], cookie);
    eq(r, { ok: true, id: TEST_ID }, "result");
    const row = await getRow();
    eq(row.name, "E2E Test Ring", "name");
    const p = await page(`/shop/${TEST_ID}`);
    eq(p.status, 200, "product page status");
    assert(p.html.includes("E2E Test Ring"), "name not on page");
    assert(p.html.includes("₹1,234"), "price not on page");
  });
  await test("create with an existing slug → error", async () => {
    const r = await callAction("saveProduct", [{ ...baseInput([img1]), slug: "sorbet-arm-cuff" }], cookie);
    eq(r.ok, false, "ok");
    assert(/already exists/.test(r.error), r.error);
  });

  // Each update: change one field, save through the action, verify DB (+ storefront)
  const update = async (patch) => {
    input = { ...input, ...patch };
    const r = await callAction("saveProduct", [input, TEST_ID], cookie);
    assert(r.ok, `save failed: ${r.error}`);
    return getRow();
  };

  console.log("\nUpdate — one field at a time");
  await test("name", async () => {
    const row = await update({ name: "E2E Renamed Ring" });
    eq(row.name, "E2E Renamed Ring", "db name");
    assert((await page(`/shop/${TEST_ID}`)).html.includes("E2E Renamed Ring"), "storefront not updated");
  });
  await test("price", async () => {
    const row = await update({ price: 2500 });
    eq(row.price, 2500, "db price");
    assert((await page(`/shop/${TEST_ID}`)).html.includes("₹2,500"), "storefront price not updated");
  });
  await test("compare-at price (set)", async () => {
    const row = await update({ comparePrice: 3000 });
    eq(row.compare_price, 3000, "db compare_price");
    assert((await page(`/shop/${TEST_ID}`)).html.includes("₹3,000"), "compare price not shown");
  });
  await test("compare-at price (clear)", async () => {
    const row = await update({ comparePrice: null });
    eq(row.compare_price, null, "db compare_price");
  });
  await test("short description", async () => {
    const row = await update({ shortDescription: "new short desc" });
    eq(row.short_description, "new short desc", "db");
  });
  await test("full description", async () => {
    const row = await update({ description: "A brand new full description." });
    eq(row.description, "A brand new full description.", "db");
    assert((await page(`/shop/${TEST_ID}`)).html.includes("A brand new full description."), "not on page");
  });
  await test("materials", async () => {
    const row = await update({ materials: ["Pearls", "Gold Wire"] });
    eq(row.materials, ["Pearls", "Gold Wire"], "db");
  });
  await test("size", async () => {
    const row = await update({ size: "Free size" });
    eq(row.size, "Free size", "db");
  });
  await test("weight", async () => {
    const row = await update({ weight: "12g approx" });
    eq(row.weight, "12g approx", "db");
  });
  await test("category", async () => {
    const row = await update({ category: "earrings" });
    eq(row.category, "earrings", "db");
    assert((await page(`/shop/${TEST_ID}`)).html.includes("category=earrings"), "breadcrumb not updated");
  });
  await test("tags (bestseller + new-arrival + custom)", async () => {
    const row = await update({ tags: ["bestseller", "new-arrival", "limited"] });
    eq(row.tags, ["bestseller", "new-arrival", "limited"], "db");
  });
  await test("tags (clear)", async () => {
    const row = await update({ tags: [] });
    eq(row.tags, [], "db");
  });
  await test("featured on/off", async () => {
    eq((await update({ featured: true })).featured, true, "on");
    eq((await update({ featured: false })).featured, false, "off");
  });
  await test("customizable on/off", async () => {
    eq((await update({ customizable: true })).customizable, true, "on");
    eq((await update({ customizable: false })).customizable, false, "off");
  });
  await test("in stock off/on via the form", async () => {
    eq((await update({ inStock: false })).in_stock, false, "off");
    eq((await update({ inStock: true })).in_stock, true, "on");
  });
  await test("WhatsApp checkout name (set + clear)", async () => {
    eq((await update({ whatsappCheckoutName: "E2E WA Name" })).whatsapp_checkout_name, "E2E WA Name", "set");
    // cleared → stored as the product name (the default)
    eq((await update({ whatsappCheckoutName: null })).whatsapp_checkout_name, input.name, "cleared");
  });
  await test("sort order", async () => {
    eq((await update({ sortOrder: 5000 })).sort_order, 5000, "db");
  });
  await test("slug (URL) change → new URL works, old URL 404s, id unchanged", async () => {
    const oldSlug = input.slug;
    const row = await update({ slug: `${TEST_ID}-renamed` });
    eq(row.id, TEST_ID, "id");
    eq(row.slug, `${TEST_ID}-renamed`, "db slug");
    eq((await page(`/shop/${TEST_ID}-renamed`)).status, 200, "new url");
    eq((await page(`/shop/${oldSlug}`)).status, 404, "old url");
  });

  console.log("\nUpdate — images");
  await test("add images", async () => {
    const row = await update({ images: [img1, img2, img3] });
    eq(row.images, [img1, img2, img3], "db");
  });
  await test("reorder images (main image changes)", async () => {
    const row = await update({ images: [img3, img1, img2] });
    eq(row.images, [img3, img1, img2], "db");
  });
  await test("remove an image → file deleted from Storage", async () => {
    const row = await update({ images: [img3, img2] });
    eq(row.images, [img3, img2], "db");
    assert(!(await storageExists(img1)), "removed image still in Storage");
    assert(await storageExists(img3), "kept image was deleted");
  });
  await test("removing an image still used by another product keeps the file", async () => {
    // Temporarily give a second test product the same image
    const otherId = `${TEST_ID}-other`;
    await svc.from("products").insert({ id: otherId, slug: otherId, name: "x", category: "rings", price: 1, images: [img2] });
    try {
      const row = await update({ images: [img3] });
      eq(row.images, [img3], "db");
      assert(await storageExists(img2), "shared image was deleted");
    } finally {
      await svc.from("products").delete().eq("id", otherId);
    }
  });

  console.log("\nIn-stock toggle (products table checkbox)");
  await test("setInStock(false) → hidden from shop listing", async () => {
    eq(await callAction("setInStock", [TEST_ID, false], cookie), { ok: true, id: TEST_ID }, "result");
    eq((await getRow()).in_stock, false, "db");
    const shop = await page("/shop");
    assert(/E2E Renamed Ring[^]*?inStock\\?":false/.test(shop.html) || !shop.html.includes("E2E Renamed Ring"), "shop still lists it as in stock");
  });
  await test("setInStock(true)", async () => {
    eq(await callAction("setInStock", [TEST_ID, true], cookie), { ok: true, id: TEST_ID }, "result");
    eq((await getRow()).in_stock, true, "db");
  });
  await test("setInStock on a missing product → error", async () => {
    const r = await callAction("setInStock", ["does-not-exist-xyz", false], cookie);
    eq(r.ok, false, "ok");
  });

  console.log("\nValidation — each should be rejected and change nothing");
  const before = await getRow();
  const rejects = async (label, patch, expect) =>
    test(label, async () => {
      const r = await callAction("saveProduct", [{ ...input, ...patch }, TEST_ID], cookie);
      eq(r.ok, false, "ok");
      assert(expect.test(r.error), `wrong message: ${r.error}`);
      eq(await getRow(), before, "row changed");
    });
  await rejects("empty name", { name: "  " }, /Name is required/);
  await rejects("slug with spaces/capitals", { slug: "Bad Slug" }, /Slug/);
  await rejects("bad category", { category: "Rings & Things" }, /Category/);
  await rejects("negative price", { price: -5 }, /can't be negative/);
  await rejects("decimal price", { price: 99.5 }, /whole number/);
  await rejects("price not a number", { price: "abc" }, /must be a number/);
  await rejects("compare price lower than price", { comparePrice: 100 }, /Compare-at price must be higher/);
  await rejects("compare price equal to price", { comparePrice: input.price }, /Compare-at price must be higher/);
  await rejects("image from outside our Storage", { images: ["https://example.com/x.jpg"] }, /uploaded through the admin/);
  await rejects("old /public image path", { images: ["/products/sorbet-arm-cuff-1.jpeg"] }, /uploaded through the admin/);
  await rejects("slug taken by another product", { slug: "sorbet-arm-cuff" }, /already exists/);
  await rejects("decimal sort order", { sortOrder: 1.5 }, /Sort order/);
  await test("update a product that no longer exists → error", async () => {
    const r = await callAction("saveProduct", [input, "does-not-exist-xyz"], cookie);
    eq(r.ok, false, "ok");
    assert(/no longer exists/.test(r.error), r.error);
  });

  console.log("\nAuthorization");
  await test("signed out → save blocked", async () => {
    const r = await callAction("saveProduct", [{ ...input, name: "HACKED" }, TEST_ID], null);
    assert(r.redirected, `expected redirect, got ${JSON.stringify(r)}`);
    eq((await getRow()).name, input.name, "row changed");
  });
  await test("signed in but not an admin → save blocked", async () => {
    const r = await callAction("saveProduct", [{ ...input, name: "HACKED" }, TEST_ID], userCookie);
    assert(r.redirected || r.ok === false, `expected rejection, got ${JSON.stringify(r)}`);
    eq((await getRow()).name, input.name, "row changed");
  });
  await test("not an admin → delete blocked", async () => {
    const r = await callAction("deleteProduct", [TEST_ID], userCookie);
    assert(r.redirected || r.ok === false, `expected rejection, got ${JSON.stringify(r)}`);
    assert(await getRow(), "row was deleted");
  });
  await test("not an admin → in-stock toggle blocked", async () => {
    const r = await callAction("setInStock", [TEST_ID, false], userCookie);
    assert(r.redirected || r.ok === false, `expected rejection, got ${JSON.stringify(r)}`);
    eq((await getRow()).in_stock, true, "row changed");
  });

  console.log("\nDelete");
  await test("delete product → row gone, page 404, images removed from Storage", async () => {
    const imgs = (await getRow()).images;
    eq(await callAction("deleteProduct", [TEST_ID], cookie), { ok: true, id: TEST_ID }, "result");
    eq(await getRow(), null, "row");
    eq((await page(`/shop/${input.slug}`)).status, 404, "page");
    for (const u of imgs) assert(!(await storageExists(u)), `image still in Storage: ${u}`);
  });
  await test("delete again → error", async () => {
    const r = await callAction("deleteProduct", [TEST_ID], cookie);
    eq(r.ok, false, "ok");
  });

  console.log("\nReal products untouched");
  await test("sorbet-arm-cuff unchanged and 75 products still present", async () => {
    const { count } = await svc.from("products").select("*", { count: "exact", head: true });
    eq(count, 75, "product count");
    eq((await getRow("sorbet-arm-cuff")).name, "Sorbet Arm Cuff", "sorbet name");
  });
}

try {
  await main();
} catch (err) {
  console.log(`\nAborted: ${err.message}`);
  results.push({ name: "setup", ok: false, err: err.message });
} finally {
  // cleanup — always
  await svc.from("products").delete().like("id", "zz-e2e-test-%");
  const { data: leftovers } = await svc.storage.from(BUCKET).list(TEST_ID);
  const paths = [...new Set([...created.files, ...(leftovers ?? []).map((f) => `${TEST_ID}/${f.name}`)])];
  if (paths.length) await svc.storage.from(BUCKET).remove(paths);
  for (const id of created.users) await svc.auth.admin.deleteUser(id);
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed. Cleanup done.`);
  process.exitCode = failed.length ? 1 : 0;
}
