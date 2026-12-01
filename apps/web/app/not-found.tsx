import Link from 'next/link';
import { Wordmark } from './(site)/wordmark.tsx';

// Branded 404 for unmatched URLs and notFound() calls; reuses the sign-in card styles from globals.css.
export default function NotFound() {
  return (
    <main className="center signin">
      <div className="card auth">
        <Link href="/" className="brand" aria-label="Vioi, về trang chủ"><Wordmark height={30} /></Link>
        <h1>Không tìm thấy trang này</h1>
        <p className="auth-sub">Có thể đường dẫn đã cũ hoặc gõ nhầm. Bạn thử quay lại trang chủ nhé.</p>
        <p style={{ textAlign: 'center', margin: 0 }}><Link href="/">Về trang chủ</Link></p>
      </div>
    </main>
  );
}
