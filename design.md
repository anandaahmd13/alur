# Design — SignInPage integration

Scope: integrate the supplied `sign-in.tsx` (split-hero sign-in + testimonials) into Alur.
Nothing is applied to `src/` yet — the code in §10–§12 is the source of truth, copy it out when the
screen is actually needed. §1–§9 are the reasoning behind it; the rules in §2–§4 apply to every new
screen, not just this one. English to match the rest of `/docs`.

## 0. Does this need to exist?

Alur is a local Tauri desktop app. `grep -riE "auth|login|token"` over `src/` returns exactly one
hit, and it is `Field.tsx` (an `autocomplete` attribute) — there is no auth layer, no backend, no
user record, no session. A sign-in page has nothing to sign in to, and "Continue with Google"
cannot work without an OAuth client + redirect handler that does not exist.

Recommendation: build it only as an unwired component behind a dev preview, and treat the
"where does it live in the app" question as blocked until there is an actual identity story
(cloud sync, shared task DB, team mailbox). Everything below assumes that.

## 1. Stack audit

| Requirement | Status |
| --- | --- |
| TypeScript | yes — `tsconfig.json`, `strict: true` |
| Tailwind | yes — v4.1 via `@tailwindcss/vite`, no config file, tokens in `@theme` in `src/index.css` |
| `components/ui` folder | yes — `src/components/ui/` (Button, Field, StatusDot, PanelHeader, barrel `index.ts`) |
| shadcn/ui | no — no `components.json`, no Radix, no `clsx`/`tailwind-merge`/`cva`, no `@/*` alias |

So: no shadcn CLI setup needed, and no Tailwind/TS setup needed. The `components/ui` folder already
exists and already serves its purpose here — one place for presentational primitives with no store
or Tauri imports, so they stay trivially reusable and testable. New file goes in it unchanged:
`src/components/ui/SignInPage.tsx` (PascalCase, matching its siblings).

Do **not** run `npx shadcn init`. It would write a `:root`/`.dark` oklch palette plus
`darkMode`/`@custom-variant` scaffolding into `src/index.css`, colliding with the existing `@theme`
token set, and add `clsx` + `tailwind-merge` to duplicate `src/lib/cn.ts`. Nothing in this component
needs Radix.

Import style: relative (`../../lib/cn`). The demo's `@/components/ui/sign-in` path does not resolve —
there is no path alias in `tsconfig.json` or `vite.config.ts`. Adding one is a separate,
repo-wide decision; not part of this change.

## 2. What breaks if the file is pasted as-is

Tailwind v4 silently emits nothing for a class whose token is undefined — no build error, no
warning, just an unstyled element. Most of this component's colors are shadcn semantic names that
Alur does not define:

| In component | Resolves? | Use instead |
| --- | --- | --- |
| `bg-background` | no | `bg-surface` |
| `text-foreground`, `text-foreground/80` | no | `text-fg`, `text-fg/80` |
| `text-muted-foreground` | no | `text-muted` |
| `bg-primary`, `text-primary-foreground` | no | `bg-accent`, `text-white` |
| `bg-card/40` | no | `bg-surface-raised/40` |
| `hover:bg-secondary` | no | `hover:bg-surface-overlay` |
| `border-border`, `bg-foreground/5` | yes | keep |

Also non-functional as written:

- `font-geist` — no such font token; Inter is already the body font. Drop the class.
- `dark:bg-zinc-800/40` — no `dark` variant is configured and the app is dark-only. Drop it.
- `violet-400` / `violet-500` accents — the app's accent is sky (`--color-accent`, focus ring).
  Use sky so there is one accent, not two.
- `.animate-element`, `.animate-slide-right`, `.animate-testimonial`, `.animate-delay-*`,
  `.custom-checkbox` — **none of these classes exist.** The supplied CSS block only provides three
  `@keyframes`; the classes that consume them were never included. Without them every animated
  element renders in its final state (harmless) and the checkbox is browser-default (fine).
- The `tw-animate-css` import in the supplied CSS is unused — the only keyframes referenced are the
  three custom ones. Skip the dependency.

## 3. Motion decisions

The supplied CSS gives three `@keyframes` and none of the classes that consume them; those classes
plus a reduced-motion reset are written out in **§11** (one copy, that is the one to paste).

Two things deliberately *not* added as CSS:

- **Delays.** Drop `.animate-delay-*` entirely; write `[animation-delay:300ms]` inline. Tailwind v4
  arbitrary properties cover it, so 12 hand-written delay classes become zero.
- **Checkbox.** Drop `.custom-checkbox`; use `accent-sky-600` on the native `<input type=checkbox>`.
  Native `accent-color` gives a themed checkbox with working keyboard and screen-reader behavior,
  which a restyled div never does for free.

## 4. Accessibility fixes (required, not polish)

The component as supplied has four defects that must be fixed while transcribing:

1. `<label>` elements wrap no input and carry no `htmlFor` — the email and password labels are not
   associated with their fields. Add `id`/`htmlFor` pairs.
2. The show/hide-password button has no accessible name (icon only). Add
   `aria-label={showPassword ? "Hide password" : "Show password"}`.
3. "Reset password" and "Create Account" are `<a href="#">` with `preventDefault` — they are
   actions, not destinations. Make them `<button type="button">`.
4. Hero `<img>`/testimonial avatars use `alt="avatar"`; use the person's name, and mark the
   decorative hero background (already a CSS `background-image`, so it is correctly invisible to AT).

Inputs also need `autoComplete="email"` / `"current-password"` and `required` — validation at the
form boundary stays in.

## 5. Dependencies

`lucide-react` is requested for exactly two glyphs (`Eye`, `EyeOff`). Two inline `<svg>` paths are
~8 lines and add nothing to the install graph; the Google mark is already inline SVG in the snippet.
Recommendation: inline them, skip the dependency. If a later screen needs a real icon set, add
`lucide-react` then and swap both call sites — it is a two-line change.

## 6. Assets

`heroImageSrc` and the testimonial avatars are remote URLs (Unsplash, randomuser.me). A Tauri
window has a CSP and is expected to work offline; remote images will be blank in a packaged build
unless `img-src` is widened in `src-tauri/tauri.conf.json`. For a real screen, ship a local asset
under `public/`. For the dev preview, remote URLs are acceptable — the supplied Unsplash and
randomuser URLs are used as given.

## 7. Placement

There is no router; `App.tsx` renders the dashboard shell directly. Until auth exists:

```tsx
if (location.hash === "#signin") return <SignInPage ... />;
```

One line at the top of `App()`, reachable at `localhost:1420/#signin`, zero store changes, deletable
in one line. The demo file (`demo.tsx`) is not copied in — its handlers are `alert()` stubs; fold the
two or three needed callbacks into that preview branch.

Responsive behavior is unchanged from the original: single column below `md`, hero appears at `md`,
second testimonial at `xl`, third at `2xl`. Alur's minimum window size should be checked against the
`md` breakpoint.

## 8. Verification

`pnpm test` already runs `tsc --noEmit`, which catches the import path and prop-type problems but
**not** the silent-unstyled-class problem from §2 — that is the failure mode most likely to ship
unnoticed, because it looks like a styling opinion rather than a bug. The guard is
`scripts/check-tokens.mjs` in §12: plain `node`, no framework, wired into the `test` script.

## 9. Open questions

- What is signing in, and to what? Without an answer, §0 stands and this stays a preview.
- Google OAuth in Tauri needs a loopback listener or deep link, plus a client secret that cannot
  live in the bundle. Out of scope here.
- Do the testimonials belong in a local developer tool at all? They read as marketing-site
  furniture; a desktop orchestrator's sign-in probably wants a hero and nothing else.

---

## 10. `src/components/ui/SignInPage.tsx`

Every §2 token swap, §3 delay decision, §4 a11y fix, and §5 icon inlining is already applied here.
Copy verbatim; do not re-derive from the original snippet.

Note on reuse: this screen does **not** use the existing `Button`/`Input` primitives. Those are
dashboard-density by design (`px-2 py-0.5`, `text-xs`) and a full-page auth form needs `py-4` /
`text-sm`. Forcing them here would mean adding a size variant used exactly once. Local elements
instead — see §13.

```tsx
import { useId, useState } from "react";

// Two glyphs from lucide, inlined — see §5. Stroke-based so they inherit currentColor.
const EyeIcon = ({ off }: { off: boolean }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-5 w-5"
    aria-hidden="true"
  >
    {off ? (
      <>
        <path d="M9.9 4.24A9.1 9.1 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M6.61 6.61A18.2 18.2 0 0 0 1 12s4 8 11 8a9.1 9.1 0 0 0 5.39-1.61" />
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
        <path d="m1 1 22 22" />
      </>
    ) : (
      <>
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
        <circle cx="12" cy="12" r="3" />
      </>
    )}
  </svg>
);

const GoogleIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 48 48" aria-hidden="true">
    <path
      fill="#FFC107"
      d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-2.641-.21-5.236-.389-7.917z"
    />
    <path
      fill="#FF3D00"
      d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571l6.19 5.238C42.022 35.026 44 30.038 44 24c0-2.641-.21-5.236-.389-7.917z"
    />
  </svg>
);

export interface Testimonial {
  avatarSrc: string;
  name: string;
  handle: string;
  text: string;
}

export interface SignInPageProps {
  title?: React.ReactNode;
  description?: React.ReactNode;
  heroImageSrc?: string;
  testimonials?: Testimonial[];
  onSignIn?: (event: React.FormEvent<HTMLFormElement>) => void;
  onGoogleSignIn?: () => void;
  onResetPassword?: () => void;
  onCreateAccount?: () => void;
}

const field =
  "rounded-2xl border border-border bg-fg/5 backdrop-blur-sm transition-colors " +
  "focus-within:border-accent focus-within:bg-accent/10";

const TestimonialCard = ({
  testimonial,
  delay,
}: {
  testimonial: Testimonial;
  delay: string;
}) => (
  <figure
    className="animate-testimonial flex w-64 items-start gap-3 rounded-3xl border border-white/10 bg-surface-raised/40 p-5 backdrop-blur-xl"
    style={{ animationDelay: delay }}
  >
    <img
      src={testimonial.avatarSrc}
      alt={testimonial.name}
      className="h-10 w-10 rounded-2xl object-cover"
    />
    <div className="text-sm leading-snug">
      <figcaption className="font-medium">{testimonial.name}</figcaption>
      <p className="text-muted">{testimonial.handle}</p>
      <p className="mt-1 text-fg/80">{testimonial.text}</p>
    </div>
  </figure>
);

export function SignInPage({
  title = <span className="font-light tracking-tighter text-fg">Welcome</span>,
  description = "Access your account and continue your journey with us",
  heroImageSrc,
  testimonials = [],
  onSignIn,
  onGoogleSignIn,
  onResetPassword,
  onCreateAccount,
}: SignInPageProps) {
  const [showPassword, setShowPassword] = useState(false);
  // useId, not hardcoded ids: the screen may mount twice (preview + real route).
  const emailId = useId();
  const passwordId = useId();

  return (
    <div className="flex h-[100dvh] w-full flex-col bg-surface text-fg md:flex-row">
      {/* Left: form */}
      <section className="flex flex-1 items-center justify-center p-8">
        <div className="w-full max-w-md">
          <div className="flex flex-col gap-6">
            <h1 className="animate-element text-4xl font-semibold leading-tight [animation-delay:100ms] md:text-5xl">
              {title}
            </h1>
            <p className="animate-element text-muted [animation-delay:200ms]">{description}</p>

            <form className="space-y-5" onSubmit={onSignIn}>
              <div className="animate-element [animation-delay:300ms]">
                <label htmlFor={emailId} className="text-sm font-medium text-muted">
                  Email Address
                </label>
                <div className={field}>
                  <input
                    id={emailId}
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="Enter your email address"
                    className="w-full rounded-2xl bg-transparent p-4 text-sm focus:outline-none"
                  />
                </div>
              </div>

              <div className="animate-element [animation-delay:400ms]">
                <label htmlFor={passwordId} className="text-sm font-medium text-muted">
                  Password
                </label>
                <div className={field}>
                  <div className="relative">
                    <input
                      id={passwordId}
                      name="password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      className="w-full rounded-2xl bg-transparent p-4 pr-12 text-sm focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-3 flex items-center rounded text-muted hover:text-fg focus-visible:ring-1 focus-visible:ring-focus-ring focus-visible:outline-none"
                    >
                      <EyeIcon off={showPassword} />
                    </button>
                  </div>
                </div>
              </div>

              <div className="animate-element flex items-center justify-between text-sm [animation-delay:500ms]">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    name="rememberMe"
                    className="h-4 w-4 accent-accent"
                  />
                  <span className="text-fg/90">Keep me signed in</span>
                </label>
                <button
                  type="button"
                  onClick={onResetPassword}
                  className="rounded text-accent hover:underline focus-visible:ring-1 focus-visible:ring-focus-ring focus-visible:outline-none"
                >
                  Reset password
                </button>
              </div>

              <button
                type="submit"
                data-no-press
                className="animate-element w-full rounded-2xl bg-accent py-4 font-medium text-white [animation-delay:600ms] hover:bg-accent/90 focus-visible:ring-1 focus-visible:ring-focus-ring focus-visible:outline-none"
              >
                Sign In
              </button>
            </form>

            <div className="animate-element relative flex items-center justify-center [animation-delay:700ms]">
              <span className="w-full border-t border-border" />
              <span className="absolute bg-surface px-4 text-sm text-muted">Or continue with</span>
            </div>

            <button
              type="button"
              onClick={onGoogleSignIn}
              data-no-press
              className="animate-element flex w-full items-center justify-center gap-3 rounded-2xl border border-border py-4 [animation-delay:800ms] hover:bg-surface-overlay focus-visible:ring-1 focus-visible:ring-focus-ring focus-visible:outline-none"
            >
              <GoogleIcon />
              Continue with Google
            </button>

            <p className="animate-element text-center text-sm text-muted [animation-delay:900ms]">
              New to our platform?{" "}
              <button
                type="button"
                onClick={onCreateAccount}
                className="rounded text-accent hover:underline focus-visible:ring-1 focus-visible:ring-focus-ring focus-visible:outline-none"
              >
                Create Account
              </button>
            </p>
          </div>
        </div>
      </section>

      {/* Right: hero + testimonials. Decorative — CSS background, invisible to AT. */}
      {heroImageSrc && (
        <section className="relative hidden flex-1 p-4 md:block">
          <div
            className="animate-slide-right absolute inset-4 rounded-3xl bg-cover bg-center [animation-delay:300ms]"
            style={{ backgroundImage: `url(${heroImageSrc})` }}
          />
          {testimonials.length > 0 && (
            <div className="absolute bottom-8 left-1/2 flex w-full -translate-x-1/2 justify-center gap-4 px-8">
              <TestimonialCard testimonial={testimonials[0]} delay="1000ms" />
              {testimonials[1] && (
                <div className="hidden xl:flex">
                  <TestimonialCard testimonial={testimonials[1]} delay="1200ms" />
                </div>
              )}
              {testimonials[2] && (
                <div className="hidden 2xl:flex">
                  <TestimonialCard testimonial={testimonials[2]} delay="1400ms" />
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
```

Barrel entry — append to `src/components/ui/index.ts`:

```ts
export { SignInPage, type Testimonial, type SignInPageProps } from "./SignInPage";
```

## 11. CSS — append to `src/index.css`

Goes after the existing press-feedback rules, before the `.xterm` block.

```css
/* Entry animations. Delays are inline per-element ([animation-delay:300ms]) —
   no .animate-delay-* ladder to maintain. */
@keyframes fadeSlideIn {
  to {
    opacity: 1;
    filter: blur(0);
    transform: translateY(0);
  }
}

@keyframes slideRightIn {
  to {
    opacity: 1;
    filter: blur(0);
    transform: translateX(0);
  }
}

@keyframes testimonialIn {
  to {
    opacity: 1;
    filter: blur(0);
    transform: translateY(0) scale(1);
  }
}

.animate-element {
  opacity: 0;
  filter: blur(6px);
  transform: translateY(12px);
  animation: fadeSlideIn 0.6s var(--ease-out) forwards;
}

.animate-slide-right {
  opacity: 0;
  filter: blur(8px);
  transform: translateX(24px);
  animation: slideRightIn 0.8s var(--ease-out) forwards;
}

.animate-testimonial {
  opacity: 0;
  filter: blur(6px);
  transform: translateY(16px) scale(0.98);
  animation: testimonialIn 0.6s var(--ease-out) forwards;
}

/* Not optional: entry animations must not run for reduced-motion users, and the
   end state must still be visible (these start at opacity 0). */
@media (prefers-reduced-motion: reduce) {
  .animate-element,
  .animate-slide-right,
  .animate-testimonial {
    animation: none;
    opacity: 1;
    filter: none;
    transform: none;
  }
}
```

## 12. Wiring and the check

Preview branch — first lines of `App()` in `src/App.tsx`:

```tsx
// ponytail: hash check, not a router — there is one extra screen and no auth (§0).
// Upgrade path: add a router when a second route needs params or history.
if (location.hash === "#signin") {
  return (
    <SignInPage
      heroImageSrc="https://images.unsplash.com/photo-1642615835477-d303d7dc9ee9?w=2160&q=80"
      testimonials={[
        {
          avatarSrc: "https://randomuser.me/api/portraits/women/57.jpg",
          name: "Sarah Chen",
          handle: "@sarahdigital",
          text: "Amazing platform! The user experience is seamless and the features are exactly what I needed.",
        },
        {
          avatarSrc: "https://randomuser.me/api/portraits/men/64.jpg",
          name: "Marcus Johnson",
          handle: "@marcustech",
          text: "This service has transformed how I work. Clean design, powerful features, and excellent support.",
        },
      ]}
      onSignIn={(e) => {
        e.preventDefault();
        console.log(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    />
  );
}
```

`scripts/check-tokens.mjs` — catches the §2 failure mode, which `tsc` cannot see:

```js
// Asserts every custom color utility in src/**/*.tsx has a --color-* token in
// index.css's @theme. Tailwind v4 emits nothing for an undefined token: no
// error, just an unstyled element. This is the only guard against that.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const BUILTIN =
  /^(inherit|current|transparent|black|white|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)$/;

const css = readFileSync("src/index.css", "utf8");
const theme = css.slice(css.indexOf("@theme"), css.indexOf("\n}", css.indexOf("@theme")));
const defined = new Set([...theme.matchAll(/--color-([\w-]+):/g)].map((m) => m[1]));

const walk = (dir) =>
  readdirSync(dir).flatMap((e) => {
    const p = join(dir, e);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".tsx") ? [p] : [];
  });

const bad = [];
for (const file of walk("src")) {
  const src = readFileSync(file, "utf8");
  // Utility prefix, then a token name, stopping before any /opacity modifier.
  for (const m of src.matchAll(
    /\b(?:bg|text|border|ring|fill|stroke|decoration|outline|divide|accent|from|via|to)-([a-z][a-z\d-]*)/g,
  )) {
    const name = m[1];
    if (BUILTIN.test(name.split("-")[0]) || defined.has(name)) continue;
    // Longest-prefix match: text-fg-secondary is defined, text-fg is too.
    if ([...defined].some((d) => name === d)) continue;
    bad.push(`${file}: ${m[0]}`);
  }
}

// Known-good non-color utilities that share these prefixes.
const IGNORE =
  /-(xs|sm|base|lg|xl|\dxl|micro|caption|left|right|center|justify|start|end|balance|pretty|wrap|nowrap|clip|ellipsis|solid|dashed|dotted|none|hidden|visible|auto|current|cover|contain|top|bottom|middle|baseline|\d+)$/;
const real = bad.filter((b) => !IGNORE.test(b));

if (real.length) {
  console.error("Undefined color tokens (will render unstyled):\n" + real.join("\n"));
  process.exit(1);
}
console.log("check-tokens: ok");
```

Wire it in `package.json`:

```json
"test": "pnpm mcp:smoke && pnpm --filter @alur/mcp-server test:path && node scripts/check-tokens.mjs && pnpm exec tsc --noEmit"
```

The `IGNORE` regex is a heuristic — the prefixes are shared with non-color utilities (`text-sm`,
`border-solid`). It will need a new entry occasionally. That is cheaper than the alternative, which
is not noticing an unstyled screen.

## 13. Rules this establishes for future screens

1. **Colors come from `@theme` in `src/index.css`.** No shadcn semantic names
   (`background`/`foreground`/`primary`/`card`/`secondary`/`muted-foreground`) — they are undefined
   here and fail silently. Table in §2.
2. **One accent: sky** (`--color-accent`, `--color-focus-ring`). Pasted components bringing their
   own violet/indigo get converted.
3. **Dashboard primitives stay dashboard-density.** `Button`/`Field` in `src/components/ui/` are
   sized for panel chrome. A marketing- or auth-scale screen writes its own elements rather than
   growing a size variant with one caller.
4. **Every entry animation ships its `prefers-reduced-motion` reset** in the same block. An
   `opacity: 0` start state without one is an invisible screen, not a missing flourish.
5. **Animation delays are inline** (`[animation-delay:300ms]`), never a class ladder.
6. **A11y is not a follow-up:** `htmlFor`/`id` on every label, accessible name on every icon-only
   button, `<button>` for actions and `<a>` only for navigation, real `alt` text, native form
   controls (`accent-color`) over restyled divs.
7. **No new dependency for what a few lines cover.** Two icons are two inline SVGs.
8. **Remote images need a CSP decision** before they ship in a packaged Tauri build (§6).

skipped: real auth, OAuth, local hero asset, path alias, router.
add when: there is a backend to authenticate against (§0).
