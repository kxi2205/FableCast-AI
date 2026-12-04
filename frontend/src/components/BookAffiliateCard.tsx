import { BookOpen, ExternalLink } from "lucide-react";

interface BookAffiliateCardProps {
  title: string;
  affiliateUrl?: string;
}

export function BookAffiliateCard({ title, affiliateUrl }: BookAffiliateCardProps) {
  if (!affiliateUrl) return null;

  return (
    <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-amber-500/10 via-[#13162b] to-violet-900/20 p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
          <BookOpen className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            Support the Original Book
          </p>
          <p className="mt-0.5 line-clamp-1 text-xs font-bold text-white">{title}</p>
          <a
            href={affiliateUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-[11px] font-bold text-zinc-950 transition hover:bg-amber-300"
          >
            Buy the Book on Amazon
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
