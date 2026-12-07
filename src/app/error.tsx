"use client";

export default function StoreError({ reset }: { reset: () => void }) {
  return <main className="section shell">
    <h1>Не вдалося завантажити сторінку</h1>
    <p>Спробуйте ще раз.</p>
    <button className="primary" onClick={reset}>Повторити</button>
  </main>;
}
