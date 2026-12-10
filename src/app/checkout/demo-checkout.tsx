"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { carrierNames, isCarrier } from "../../domain/branch-list";
import { money } from "../../domain/catalog";
import { PAYMENT_LABEL_UK } from "../../domain/payment";
import { normalizedUkrainianPhone } from "../../domain/phone";
import { placePreviewOrder } from "./preview-actions";

type DemoLine = { id: string; name: string; quantity: number; lineTotal: number };

export function DemoCheckout({ lines, subtotal, cartValid, testBot }: {
  lines: DemoLine[]; subtotal: number; cartValid: boolean; testBot?: { username: string; token: string };
}) {
  const nameInput = useRef<HTMLInputElement>(null);
  const phoneInput = useRef<HTMLInputElement>(null);
  const [carrier, setCarrier] = useState<keyof typeof carrierNames>("NOVA_POSHTA");
  const [city, setCity] = useState("");
  const [branch, setBranch] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [reference, setReference] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const hasCity = city.trim().length >= 2;

  return <form className="order-grid checkout-grid" onChange={() => setConfirmed(false)} onSubmit={async event => {
    event.preventDefault();
    if (pending || reference || !cartValid || !hasCity || !branch || !nameInput.current || !phoneInput.current) return;
    if (nameInput.current.value.trim().length < 2) {
      nameInput.current.setCustomValidity("Вкажіть ім’я та прізвище отримувача.");
      nameInput.current.reportValidity();
      return;
    }
    if (!normalizedUkrainianPhone(phoneInput.current.value)) {
      phoneInput.current.setCustomValidity("Вкажіть коректний український номер телефону.");
      phoneInput.current.reportValidity();
      return;
    }
    setError("");
    if (testBot) {
      setPending(true);
      try {
        const result = await placePreviewOrder({ token: testBot.token, name: nameInput.current.value,
          phone: phoneInput.current.value, carrier, city, branch });
        if ("reference" in result) setReference(result.reference);
        else setError(result.error);
      } catch {
        setError("З’єднання перервано. Спробуйте ще раз.");
      } finally {
        setPending(false);
      }
    } else {
      nameInput.current.value = "";
      phoneInput.current.value = "";
      setConfirmed(true);
    }
  }}>
    <div className="checkout-steps">
      <section className="order-line checkout-step"><h2>1. Контактні дані</h2>
        <p className="demo-checkout-note">{testBot
          ? "Для перевірки бота вкажіть номер свого Telegram. Замовлення зберігається в тестовій базі. Відправлення й оплати не буде."
          : "Для перевірки використайте вигадані контакти. Форма працює у вашому браузері."}</p>
        <div className="demo-contacts">
          <label>Ім’я та прізвище<input ref={nameInput} placeholder="Олена Тестова" autoComplete="off" minLength={2} maxLength={200} required onInput={event => event.currentTarget.setCustomValidity("")} /></label>
          <label>Телефон<input ref={phoneInput} type="tel" placeholder="+380 XX XXX XX XX" autoComplete="off" maxLength={40} required onInput={event => event.currentTarget.setCustomValidity("")} /></label>
        </div>
      </section>
      <section className="order-line checkout-step"><h2>2. Доставка до відділення</h2>
        <div className="demo-contacts">
          {Object.entries(carrierNames).map(([key, label]) => <label key={key} className="demo-carrier">
            <input type="radio" name="demo-carrier" value={key} checked={carrier === key} onChange={event => {
              if (isCarrier(event.currentTarget.value)) {
                setCarrier(event.currentTarget.value);
                setBranch("");
              }
            }} /> {label}
          </label>)}
          <label>Місто<input type="search" placeholder="Населений пункт" value={city} minLength={2} maxLength={80} required onChange={event => {
            setCity(event.target.value);
            setBranch("");
          }} /></label>
          <label>Відділення<select value={branch} required onChange={event => setBranch(event.target.value)}>
            <option value="">{hasCity ? "Оберіть тестове відділення" : "Спочатку введіть місто"}</option>
            {hasCity && <><option value="1">Демо-відділення №1</option><option value="2">Демо-відділення №2</option>
              {testBot && <option value="10">Демо-відділення №10</option>}</>}
          </select></label>
        </div>
      </section>
      <section className="order-line checkout-step"><h2>3. Оплата</h2><div className="cod-box"><strong>{PAYMENT_LABEL_UK}</strong>
        <p>У деморежимі ви лише перевіряєте оформлення.</p>
      </div></section>
    </div>
    <aside className="summary"><h2>Підсумок</h2>
      {lines.length > 0 && <><ul>{lines.map(line => <li key={line.id}>{line.name} × {line.quantity} · {money(line.lineTotal)}</li>)}</ul>
        <p>Товари: {money(subtotal)}</p></>}
      {cartValid ? <button className="primary" type="submit" disabled={pending || Boolean(reference)}>
        {pending ? "Зберігаємо…" : testBot ? "Оформити тестове замовлення" : "Перевірити оформлення"}
      </button> :
        <><p>{lines.length ? "Перевірте кількість товарів у кошику." : "Додайте товар, щоб перевірити оформлення."}</p>
          <Link className="primary" href={lines.length ? "/cart" : "/catalog"}>{lines.length ? "До кошика" : "До каталогу"}</Link></>}
      <div role="status" className="demo-checkout-result">{confirmed && <><strong>Тестове оформлення пройдено.</strong>
        <p>Це симуляція. Справжнє замовлення не створено.</p></>}
        {reference && testBot && <><strong>Тестове замовлення №{reference} збережено.</strong>
          <p><a href={`https://t.me/${testBot.username}?start=orders`}>Переглянути в Telegram</a></p>
          <p><Link href="/checkout" onClick={() => window.location.reload()}>Оформити ще одне тестове замовлення</Link></p></>}
      </div>
      {error && <p role="alert">{error}</p>}
    </aside>
  </form>;
}
