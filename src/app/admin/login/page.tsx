import { login } from "./actions";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <main className="section shell">
    <h1>Вхід до керування магазином</h1>
    {error && <p role="alert">Не вдалося увійти. Перевірте дані або спробуйте пізніше.</p>}
    <form className="filters" action={login}>
      <label>Електронна пошта<input type="email" name="email" autoComplete="username" maxLength={254} required /></label>
      <label>Пароль<input type="password" name="password" autoComplete="current-password" maxLength={128} required /></label>
      <button className="primary">Увійти</button>
    </form>
  </main>;
}
