import { InquiryForm } from "../inquiry-form";

export default async function Wholesale({ searchParams }: { searchParams: Promise<{ saved?: string; issue?: string }> }) {
  return <InquiryForm kind="WHOLESALE" {...await searchParams} />;
}
