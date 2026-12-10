import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LibraryView } from "@/components/LibraryView";
import { listLibrary } from "@/lib/evidence/build";
import { getDict, isLang } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? { title: getDict(lang).common.nav.library } : {};
}

export default async function LibraryPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return <LibraryView entries={listLibrary()} lang={lang} t={getDict(lang)} />;
}
