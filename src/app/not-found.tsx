import Link from "next/link";

export default function NotFound() {
  return <main className="section shell">
    <h1>Сторінку не знайдено</h1>
    <Link className="primary" href="/catalog">Перейти до каталогу</Link>
  </main>;
}
