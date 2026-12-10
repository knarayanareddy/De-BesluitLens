import Link from "next/link";
import { nl } from "@/lib/dict/nl";
import { en } from "@/lib/dict/en";

export default function NotFound() {
  return (
    <div className="space-y-4 py-10">
      <h1 className="display text-4xl">
        {nl.notFound.title} <span className="text-ink-3">/ {en.notFound.title}</span>
      </h1>
      <p className="text-ink-2">
        {nl.notFound.text} <span lang="en">{en.notFound.text}</span>
      </p>
      <p className="flex gap-4">
        <Link href="/nl" className="btn">
          {nl.notFound.back}
        </Link>
        <Link href="/en" className="btn btn-ghost">
          {en.notFound.back}
        </Link>
      </p>
    </div>
  );
}
