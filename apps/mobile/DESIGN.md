# LostLink interface

## Intent

Operate mode: find or publish a report, then privately coordinate an item's return. Uses a **Utilitarian Editorial Monochrome** visual system (`minimalist-ui` + `animate`), defaulting to a warm charcoal dark tone (`#0d0d0e` canvas, `#131315` cards) with an optional warm bone light theme (`#f7f6f3` canvas, `#ffffff` cards) and system sync, while preserving existing Vietnamese terminology.

## Tokens

Source: `src/theme.tsx`.
- **Dark mode (Default)**: Matte charcoal `#0d0d0e` canvas, `#131315` card surfaces, `#18181b` secondary surfaces, and `1px solid #242428` hairline borders. Primary actions use crisp off-white `#f3f3f2` with `#111113` dark ink. Muted spot accents distinguish found reports (`#132219` bg / `#65c48c` text) and lost reports (`#211c12` bg / `#e2b34c` text); `#261618` / `#e57373` marks errors.
- **Light mode**: Warm bone `#f7f6f3` canvas, `#ffffff` cards, `#f0efeb` secondary surfaces, `1px solid #e4e3de` borders, `#141413` charcoal primary actions, and muted spot pastels (`#edf3ec` / `#346538` found, `#fbf3db` / `#956400` lost, `#fdebec` / `#9f2f2d` error).

Spacing uses `4/8/12/16/24/32/48`. Radii are sharp and architectural (no puffy pills): `4–5px` for kbd hints and compact uppercase status badges, `6px` for buttons, icon squares, avatars and filter chips, `7px` for inputs and search bar, and `10px` maximum for bento cards and containers. No heavy drop shadows. Web pairs **Newsreader** (editorial serif display headings), **Plus Jakarta Sans** (UI/body), and **JetBrains Mono** (counts, IDs, dates, shortcuts).

## Structure

Top utilitarian `56px` navbar features a square monogram mark `[L]`, inline underline-active navigation tabs, a primary `+ Đăng tin` button, a compact 3-way `[☀ | 🖥 | ☾]` theme switcher, and a `@handle` user badge.

Discovery caps at `1240px` and opens with an asymmetric 2-column Bento row (editorial hero card with subtle dot-matrix texture on the left; 2×2 factual displayed-record overview tiles on the right), followed by a compact search bar with `/` shortcut badge, kind tabs, `#danh-mục` topic tags, and a 2-column main split (2-column editorial report cards on the left + `THAO TÁC NHANH` sidebar on the right). Report detail, editor, and claim conversation screens use balanced 2-column desktop layouts and stack cleanly below `1040px` with a bottom navigation bar.

## Controls, icons and motion

Custom thicker-stroke (`2.05px`) architectural SVG icons (`src/icons.tsx`) accompany visible labels and remain decorative in the accessibility tree. Purposeful GPU-accelerated motion (`src/motion.tsx`) uses exponential ease-out (`cubic-bezier(0.16, 1, 0.3, 1)`) for staggered `translateY(12px)` entrances (`FadeInView`), `scale(0.98)` tactile button presses (`ScalePressable`), subtle `translateY(-2px)` card hover shifts, and calm `SkeletonBox` placeholders. All animations automatically disable under `prefers-reduced-motion` / `isReduceMotionEnabled`.

## Private conversation, handover and account review

Messages display sender names (`(bạn)` on own messages) inside sharp `8px`-radius architectural bubbles. Inline meeting coordination, holder-only `Xác nhận đã giao đồ` completion, nonreceipt reporting, admin case records, and sanction appeals preserve all privacy, RLS, and factual wording rules.
