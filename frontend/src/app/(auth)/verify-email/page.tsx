import type { Metadata } from "next";
import { VerifyEmailView } from "@/components/auth/VerifyEmailView";

export const metadata: Metadata = { title: "Email verification" };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; hash?: string; expires?: string; signature?: string }>;
}) {
  const params = await searchParams;
  return (
    <VerifyEmailView
      id={params.id ?? ""}
      hash={params.hash ?? ""}
      expires={params.expires ?? ""}
      signature={params.signature ?? ""}
    />
  );
}
