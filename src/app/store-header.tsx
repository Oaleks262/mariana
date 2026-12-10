import Image from "next/image";
import Link from "next/link";
import logo from "../../assets/brand/original-logo.jpg";
import { PAYMENT_LABEL_UK } from "../domain/payment";
import { previewCatalog } from "../server/catalog";
import { stagingDemoEnabled } from "../server/staging-demo";
import { readCart } from "./storefront-cart";
import { studioInstagram } from "../domain/store-content";
import { getLegalPages } from "../server/storefront-content";
import { checkoutSettings } from "../server/checkout";
import { telegramSupportUrl } from "../server/telegram-order-config";

function Emblem() {
  return <span className="emblem"><Image src={logo} alt="" loading="eager" unoptimized /></span>;
}

export function Brand() {
  return <Link className="brand" href="/">
    <Emblem />
    <span className="brand-copy"><span>Vovkun<span className="brand-desktop-name"> Gypsum Studio</span></span>
      <small><span className="brand-desktop-name">Майстерня гіпсового декору</span><span className="brand-mobile-name">Gypsum Studio</span></small></span>
  </Link>;
}

export async function StoreHeader({ screen = "store" }: { screen?: "store" | "product" | "cart" | "checkout" }) {
  const demo = previewCatalog || stagingDemoEnabled();
  const quantity = screen !== "checkout" && screen !== "cart" ? Object.values(await readCart()).reduce((sum, value) => sum + value, 0) : 0;
  const cartLink = <Link className="store-cart-link" href="/cart" aria-label="Кошик">
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M6 8h12l1 13H5L6 8Z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/></svg>
    <span className="store-cart-text">Кошик</span><span className="cart-badge">{quantity}</span>
  </Link>;

  if (screen === "checkout") return <header className="site-header task-header"><div className="shell">
    <Link href="/cart">← Кошик</Link><Link href="/" aria-label="Vovkun Gypsum Studio"><Emblem /></Link><small>{demo ? "Гість · Демо" : "Гостьове оформлення"}</small>
  </div></header>;

  return <>
    <div className={`store-notice${screen === "store" ? "" : " store-notice-desktop"}`}><div className="shell">
      {demo && <><span className="notice-long">Демо-вітрина · товари, ціни й фото демонстраційні</span><span className="notice-short">Демо-вітрина · Тільки оплата при отриманні</span></>}
      <span>{PAYMENT_LABEL_UK}</span>
    </div></div>
    <header className="site-header"><div className={`shell head-row${screen === "store" ? "" : " desktop-product-header"}`}>
      <Brand />
      <nav className="store-nav" aria-label="Головна навігація">
        <Link href="/">Головна</Link><Link href="/catalog">Каталог</Link><Link href="/about">Про нас</Link>
        <Link href="/delivery-payment">Доставка й оплата</Link>
      </nav>
      <div className="store-links"><Link className="mobile-catalog-link" href="/catalog">Каталог</Link>{cartLink}</div>
    </div>{screen !== "store" && <div className="shell mobile-product-header">
      <Link href="/catalog">← Каталог</Link><Link href="/" aria-label="Vovkun Gypsum Studio"><Emblem /></Link>{screen === "cart" ? <small>{demo ? "Демо-кошик" : "Кошик"}</small> : cartLink}
    </div>}</header>
  </>;
}

export async function StoreFooter({ desktopOnly = false }: { desktopOnly?: boolean }) {
  const [legalPages, settings] = await Promise.all([getLegalPages(), checkoutSettings()]);
  const telegram = telegramSupportUrl();
  return <footer className={`site-footer${desktopOnly ? " store-footer-desktop" : ""}`}><div className="shell store-footer-grid">
    <div>
      <Brand />
      <p>Гіпсові фігурки, декор та подарункові добірки.</p>
      <div className="store-footer-socials">
        <a href={studioInstagram}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
          </svg>
          Instagram
        </a>
        {telegram && <a href={telegram}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m22 3-7.5 18-4.3-7.2L3 10.3 22 3ZM22 3 10.2 13.8" />
          </svg>
          Telegram
        </a>}
      </div>
    </div>
    <nav className="footer-links" aria-label="Майстерня"><strong>Майстерня</strong>
      <Link href="/about">Про нас</Link><Link href="/catalog">Каталог</Link><Link href="/blog">Блог</Link><Link href="/contacts">Контакти</Link>
      {settings && <><Link href="/custom-order">Індивідуальні замовлення</Link><Link href="/wholesale">Оптові замовлення</Link></>}
    </nav>
    <nav className="footer-links" aria-label="Допомога та правила"><strong>Допомога та правила</strong>
      <Link href="/delivery-payment">Доставка й оплата</Link><Link href="/returns">Обмін і повернення</Link><Link href="/faq">Поширені запитання</Link>
      <Link href="/order/tracking">Відстежити замовлення</Link>
      {legalPages.map(({ slug, title }) => <Link key={slug} href={`/${slug}`}>
        {slug === "privacy" ? "Конфіденційність" : slug === "terms-of-use" ? "Правила користування" : title}
      </Link>)}
    </nav>
  </div></footer>;
}
