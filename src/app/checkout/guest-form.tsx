"use client";

import { useActionState } from "react";
import { placeGuestOrder, type CheckoutState } from "./actions";

const initialState: CheckoutState = {};

export function GuestForm({ intent, termsUrl, privacyUrl }: { intent: string; termsUrl: string; privacyUrl: string }) {
  const [state, submit, pending] = useActionState(placeGuestOrder, initialState);
  return <form action={submit} className="guest-form order-line">
    <h2>Дані отримувача</h2>
    {state.error && <p role="alert">{state.error}</p>}
    <input name="intent" type="hidden" value={intent} />
    <div hidden><label>Сайт<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
    <label>Ім’я<input name="firstName" autoComplete="given-name" maxLength={100} required /></label>
    <label>Прізвище<input name="lastName" autoComplete="family-name" maxLength={100} required /></label>
    <label>Телефон<input name="phone" type="tel" autoComplete="tel" placeholder="+380…" maxLength={40} required /></label>
    <label className="terms-checkbox"><input type="checkbox" name="acceptTerms" required />
      <span>Погоджуюся з <a href={termsUrl} target="_blank" rel="noreferrer">умовами замовлення</a> та ознайомився з <a href={privacyUrl} target="_blank" rel="noreferrer">політикою конфіденційності</a>.</span>
    </label>
    <button className="primary" disabled={pending}>{pending ? "Оформлюємо…" : "Оформити замовлення"}</button>
  </form>;
}
