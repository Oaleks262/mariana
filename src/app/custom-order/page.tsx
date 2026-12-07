import { InquiryForm } from "../inquiry-form";

export default async function CustomOrder({ searchParams }: { searchParams: Promise<{ saved?: string; issue?: string }> }) {
  return <InquiryForm kind="CUSTOM" {...await searchParams} />;
}
