import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { logout } from "../login/actions";
import styles from "../admin.module.css";

export const metadata = { title: "Admin | Elinour", robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireAdmin();

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <Link href="/admin/products" className={styles.brand}>
          Elinour Admin
        </Link>
        <nav className={styles.nav}>
          <Link href="/admin/products">Products</Link>
          <Link href="/" target="_blank">
            View store ↗
          </Link>
        </nav>
        <div className={styles.sidebarFooter}>
          <span className={styles.userEmail}>{user.email}</span>
          <form action={logout}>
            <button type="submit" className={styles.linkBtn}>
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
