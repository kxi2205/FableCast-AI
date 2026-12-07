import { ArrowLeft, Shield } from "lucide-react";
import { Link } from "react-router-dom";
import { BRAND } from "../config/brand";

interface LegalPageProps {
  doc: "privacy" | "terms";
}

export function LegalPage({ doc }: LegalPageProps) {
  const isPrivacy = doc === "privacy";

  return (
    <div className="mx-auto w-full max-w-3xl px-3 py-4 sm:px-7 sm:py-8">
      <Link
        to="/"
        className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to {BRAND.name}
      </Link>

      <div className="cosmic-card space-y-5 rounded-2xl p-5 sm:rounded-3xl sm:p-8">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-white sm:text-2xl">
                {isPrivacy ? "Privacy Policy" : "Terms of Service"}
              </h1>
              <p className="text-[11px] text-zinc-400">
                {BRAND.name} • Last updated December 2026
              </p>
            </div>
          </div>
          <Link
            to={isPrivacy ? "/terms" : "/privacy"}
            className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-semibold text-violet-200 hover:bg-white/10"
          >
            {isPrivacy ? "Terms →" : "Privacy →"}
          </Link>
        </div>

        {isPrivacy ? (
          <div className="space-y-4 text-xs leading-relaxed text-zinc-300 sm:text-sm">
            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">1. Information We Collect</h2>
              <p>
                When you create an account on {BRAND.name}, we store your username, email address,
                encrypted password hash, display name, optional bio, profile picture, and content
                preferences (such as Mature 18+ visibility and default narrative mode). We also
                store the character bots, stories, personas, and chats you create so you can access
                them across sessions.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">2. Private Chats vs. Public Content</h2>
              <p>
                Your 1-on-1 chats and story playthroughs are private by default and visible only to
                your account. Content becomes publicly readable only if you explicitly choose to
                publish a character bot, story, or playthrough. You can unpublish or delete your
                content at any time from My Library.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">3. AI Processing &amp; Third Parties</h2>
              <p>
                Messages sent in interactive scenes are processed through third-party AI model
                providers solely to generate in-character responses. We do not sell your personal
                information.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">4. Advertising &amp; Cookies</h2>
              <p>
                To keep chatting 100% free, public reading pages (Stories and Community Reads) may
                display non-intrusive ads served by Google AdSense or similar partners, which may
                use cookies to serve relevant ads. Private chat rooms remain completely ad-free,
                and {BRAND.name} Plus removes public-page ads entirely.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">5. Your Controls</h2>
              <p>
                You can update your profile, toggle Mature 18+ filtering, change your password, or
                delete your characters, stories, personas, and chats directly inside your Account
                and Library pages.
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-4 text-xs leading-relaxed text-zinc-300 sm:text-sm">
            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">1. Acceptance of Terms</h2>
              <p>
                By using {BRAND.name}, you agree to these Terms of Service. You must be at least 13
                years old to use the platform (and at least 18 years old to enable or create
                Mature 18+ content).
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">2. User-Generated Content</h2>
              <p>
                You retain ownership of the original character bots, stories, and published
                playthroughs you write on {BRAND.name}. By setting a character or story to Public,
                you grant {BRAND.name} a license to display it on the platform and allow other users
                to interact with or recast it (if you enable Story Recasting) with creator credit.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">3. Book Imports &amp; Copyright</h2>
              <p>
                You are responsible for ensuring you have the right to upload any manuscripts or
                files imported into Story Studio. Do not publicly distribute copyrighted works
                without permission.
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">4. Acceptable Use</h2>
              <p>
                You agree not to publish illegal content, harass other users, attempt to abuse
                platform APIs, or bypass safety and rating controls. Mature themes must be properly
                tagged as Mature (18+).
              </p>
            </section>

            <section className="space-y-1.5">
              <h2 className="text-sm font-bold text-white">5. AI-Generated Output</h2>
              <p>
                Character dialogue and story narrations are generated by AI models for creative
                entertainment and do not represent real-world advice or the views of {BRAND.name}.
              </p>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
