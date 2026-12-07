import Image from "next/image";
import Link from "next/link";
import logo from "../../assets/brand/original-logo.jpg";
import { PAYMENT_LABEL_UK } from "../domain/payment";
import { getProduct, previewCatalog } from "../server/catalog";
import { getDatabase } from "../server/db";
import { storePages } from "../domain/store-pages";
import { checkoutSettings } from "../server/checkout";
import { publicMetadata } from "../server/seo";

export const dynamic = "force-dynamic";

export function generateMetadata() {
  return publicMetadata("Vovkun Gypsum Studio — майстерня гіпсового декору", "/", "Гіпсові вироби Vovkun Gypsum Studio. Каталог, доставка та оплата при отриманні.");
}

const instagram = "https://www.instagram.com/vovkun_gypsum_studio/";
const collections = [
  { name: "Гіпсові фігурки", description: "Камерна пластика для інтер’єру." },
  { name: "Декор", description: "Підсвічники, таці та вази." },
  { name: "Подарунки", description: "Ідеї для подарункових наборів." },
];

function Brand() {
  return <Link className="brand" href="/">
    <span className="emblem"><Image src={logo} alt="" /></span>
    <span>Vovkun Gypsum Studio</span>
  </Link>;
}

function PhotoPlaceholder() {
  return <figure className="photo"><figcaption>Фото ще не додано</figcaption></figure>;
}

export default async function Home() {
  const db = getDatabase();
  const [information, article, home] = await Promise.all([
    db?.storePage.findMany({
      where: { publishedAt: { not: null }, slug: { in: Object.keys(storePages) } },
      select: { slug: true, publishedTitle: true }, orderBy: { slug: "asc" },
    }) ?? [],
    db?.storePage.findFirst({ where: { slug: { startsWith: "blog/" }, publishedAt: { not: null } }, select: { slug: true } }),
    db?.storePage.findFirst({ where: { slug: "home", publishedAt: { not: null } },
      select: { publishedTitle: true, publishedBody: true, publishedHeroProductSlug: true } }),
  ]);
  const heroProduct = home?.publishedHeroProductSlug ? await getProduct(home.publishedHeroProductSlug) : null;
  const cover = heroProduct?.images[0];
  return <>
    <div className="notice">{previewCatalog ? "Попередній перегляд · Добірки демонстраційні" : PAYMENT_LABEL_UK}</div>
    <header className="site-header">
      <div className="shell head-row">
        <Brand />
        <nav aria-label="Головна навігація">
          <Link href="/catalog">Каталог</Link><Link href="/search">Пошук</Link><a href="#workshop">Майстерня</a><a href="#payment">Оплата</a><Link href="/wishlist">Обране</Link><Link href="/cart">Кошик</Link>
        </nav>
      </div>
    </header>
    <main>
      <section className="section">
        <div className={cover || previewCatalog ? "shell editorial" : "shell"}>
          <div>
            <p className="eyebrow">Майстерня гіпсового декору</p>
            <h1>{home?.publishedTitle ?? "Краса, створена руками."}</h1>
            <p className="intro">{home?.publishedBody ?? "Гіпсові вироби для особливих моментів, творчості та затишку вашого дому."}</p>
            <div className="actions"><Link className="primary" href="/catalog">Перейти до каталогу</Link><span>{PAYMENT_LABEL_UK}</span></div>
          </div>
          {cover ? <div className="photo catalog-photo"><Image src={`/api/media/${cover.id}`} alt={cover.alt} fill preload unoptimized /></div> :
            previewCatalog && <PhotoPlaceholder />}
        </div>
      </section>
      {previewCatalog && <section id="collections" className="section">
        <div className="shell">
          <h2>Добірки майстерні</h2>
          <div className="collection-grid">{collections.map(({ name, description }) =>
            <article key={name}><PhotoPlaceholder /><div className="card-copy"><h3>{name}</h3><p>{description}</p></div></article>
          )}</div>
        </div>
      </section>}
      <section id="workshop" className="section">
        <div className={previewCatalog ? "shell editorial workshop" : "shell"}>
          {previewCatalog && <PhotoPlaceholder />}
          <div><p className="eyebrow">Про майстерню</p><h2>Природна фактура гіпсу</h2><a href={instagram}>Vovkun Gypsum Studio в Instagram</a></div>
        </div>
      </section>
      <section id="payment" className="section"><div className="shell"><h2>Оплата</h2><p>{PAYMENT_LABEL_UK}</p></div></section>
    </main>
    <footer className="site-footer"><div className="shell head-row"><Brand />
      <nav aria-label="Інформація про магазин">
        {information.filter(page => page.publishedTitle).map(page =>
          <Link key={page.slug} href={`/${page.slug}`}>{page.publishedTitle}</Link>)}
        {article && <Link href="/blog">Блог</Link>}
        {checkoutSettings() && <><Link href="/custom-order">Індивідуальні замовлення</Link><Link href="/wholesale">Оптові замовлення</Link></>}
        <Link href="/order/tracking">Відстежити замовлення</Link><a href={instagram}>Instagram</a>
      </nav>
    </div></footer>
  </>;
}
