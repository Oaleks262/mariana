import Link from "next/link";
import { notFound } from "next/navigation";
import { isStorePage } from "../../domain/store-pages";
import { getInformation } from "../../server/storefront-content";
import { storeQuestions, studioInstagram } from "../../domain/store-content";
import { publicMetadata } from "../../server/seo";
import { StoreFooter, StoreHeader } from "../store-header";
import { telegramSupportUrl } from "../../server/telegram-order-config";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ info: string }> }) {
  const { info } = await params;
  const page = isStorePage(info) ? await getInformation(info) : null;
  return publicMetadata(`${page?.title ?? "Інформація"} — Vovkun Gypsum Studio`, `/${encodeURIComponent(info)}`,
    page?.body.slice(0, 160), Boolean(page));
}

export default async function InformationPage({ params }: { params: Promise<{ info: string }> }) {
  const { info } = await params;
  if (!isStorePage(info)) notFound();
  const page = await getInformation(info);
  if (!page) notFound();
  const telegram = info === "contacts" || info === "returns" ? telegramSupportUrl() : null;
  return <><StoreHeader /><main className="section shell reading-page"><article>
    <h1>{page.title}</h1>
    <div className="store-prose">{page.body}</div>
    {info === "faq" && <div className="store-faq">{storeQuestions.map(({ question, answer }) =>
      <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>}
    {(info === "about" || info === "contacts" || info === "returns" || info === "privacy" || info === "terms-of-use") && <p><a href={studioInstagram}>Instagram Vovkun Gypsum Studio</a></p>}
    {telegram && <p><a href={telegram}>Telegram-бот Vovkun Gypsum Studio</a></p>}
    {info === "delivery-payment" && <p><Link href="/order/tracking">Відстежити замовлення</Link></p>}
  </article></main><StoreFooter /></>;
}
