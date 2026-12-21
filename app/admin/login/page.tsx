import LoginForm from "./LoginForm";
import styles from "../admin.module.css";

export const metadata = { title: "Admin login | Elinour", robots: { index: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;

  return (
    <div className={styles.loginWrap}>
      <div className={styles.loginCard}>
        <h1 className={styles.loginTitle}>Elinour Admin</h1>
        {error === "not-admin" && (
          <p className={styles.errorText}>This account doesn&apos;t have admin access.</p>
        )}
        <LoginForm />
      </div>
    </div>
  );
}
