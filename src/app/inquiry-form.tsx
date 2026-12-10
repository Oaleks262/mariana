import { randomUUID } from "node:crypto";
import Link from "next/link";
import { checkoutSettings } from "../server/checkout";
import { submitInquiry } from "./inquiry-actions";

export async function InquiryForm({ kind, saved, issue }: { kind: "CUSTOM" | "WHOLESALE"; saved?: string; issue?: string }) {
  const settings = await checkoutSettings();
  return <main className="section shell">
    <Link href="/">На головну</Link>
    <h1>{kind === "CUSTOM" ? "Індивідуальні замовлення" : "Оптові замовлення"}</h1>
    {saved === "1" && <p role="status">Запит прийнято. Майстерня зв’яжеться з вами для уточнення деталей.</p>}
    {issue === "1" && <p role="alert">Запит не збережено. Перевірте дані або спробуйте пізніше.</p>}
    {!settings && <p>Форма звернення поки недоступна.</p>}
    {settings && saved !== "1" && <form action={submitInquiry} className="guest-form order-line">
      <input type="hidden" name="id" value={randomUUID()} /><input type="hidden" name="kind" value={kind} />
      <div hidden><label>Сайт<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label>Ім’я<input name="name" autoComplete="name" minLength={2} maxLength={120} required /></label>
      <label>Телефон<input name="phone" type="tel" autoComplete="tel" maxLength={40} required /></label>
      <label>Що потрібно виготовити, кількість і бажаний строк<textarea name="details" minLength={8} maxLength={2000} rows={6} required /></label>
      <label className="terms-checkbox"><input name="consent" type="checkbox" required />
        <span>Дозволяю використати контактні дані для відповіді на запит. <a href={settings.privacyUrl} target="_blank" rel="noreferrer">Політика конфіденційності</a>.</span>
      </label>
      <button className="primary">Подати запит</button>
    </form>}
  </main>;
}
