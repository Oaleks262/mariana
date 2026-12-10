import type { Metadata } from "next";
import Link from "next/link";
import { currentAdmin } from "./session";
import { logout } from "./login/actions";

// Admin pages always resolve the session against the runtime database.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await currentAdmin();
  return <>
    {session && <header className="site-header">
      <div className="shell head-row">
        <nav aria-label="Адміністрування">
          <Link href="/admin">Огляд</Link>
          <Link href="/admin/products">Товари й категорії</Link>
          <Link href="/admin/content">Сторінки сайту</Link>
          <Link href="/admin/blog">Блог</Link>
          {session.admin.role === "OWNER" && <>
            <Link href="/admin/orders">Замовлення</Link>
            <Link href="/admin/inventory">Залишки</Link>
            <Link href="/admin/production">Виробництво</Link>
            <Link href="/admin/returns">Повернення</Link>
            <Link href="/admin/delivery">Доставка</Link>
            <Link href="/admin/audit">Журнал дій</Link>
            <Link href="/admin/reports">Звіти</Link>
            <Link href="/admin/expenses">Витрати</Link>
            <Link href="/admin/promotions">Промокоди</Link>
            <Link href="/admin/inquiries">Звернення</Link>
            <Link href="/admin/users">Користувачі</Link>
            <Link href="/admin/launch">Готовність до запуску</Link>
          </>}
        </nav>
        <form action={logout}><button className="text-button">Вийти</button></form>
      </div>
    </header>}
    {children}
  </>;
}
