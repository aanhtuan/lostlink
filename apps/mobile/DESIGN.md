# LostLink interface

## Intent

Operate mode: find or publish a report, then privately coordinate an item's return. Use the Deep Navy & Warm Gold visual identity (no green) while preserving existing Vietnamese terminology. Light surfaces serve reading descriptions and comparing photos in varied daytime settings. The application currently declares light mode in app.json.

## Tokens

Source: src/theme.ts. Pure white `#ffffff` canvas with soft slate-mist `#f5f7fa` secondary surfaces and hairline `#e3e9f0` dividers. Deep navy `#1e3a5f` (hover `#162c49`, soft `#edf3fa`) marks primary actions and active accents; midnight navy `#0f1d30` is primary ink; `#52647a` is muted text. Warm gold (`#9a5b04` / `#c27803` dot) with a text label distinguishes lost reports, deep navy (`#1e3a5f`) with a text label distinguishes found reports; red surfaces identify errors. No invented statistics or AI ownership confidence.

Spacing uses 4/8/12/16/24/32/48. Pill radii (`999`) for primary controls, search bar, chips and badges; `14` for text inputs; `16–18` for report photo frames and form surfaces. Interactive controls maintain accessible hit targets (`>= 40–48`). Web uses Be Vietnam Pro with system sans fallback; body 15/24, helper text 13.5/20, section headings 19/26 and page headings 30/38 (25/33 on narrow screens).

## Structure

The primary path is floating pill search bar (keyword, area, image upload) → horizontal category icon strip & kind segmented toggle / AI search → photo-first report grid → private claim. Search suggestions never establish ownership. Category and kind filters apply immediately and remain compact so report cards appear above the fold. Image selection includes a preview and removal action. A result count describes only displayed records.

Discovery caps at 1328 (forms/details at 1184, narrow auth at 544); gutters are 16 on narrow screens and 32 on wide screens. Below 1040, navigation moves into a four-destination bottom bar with a safe-area container; at 1040 and above the header contains pill navigation links and a single `+ Đăng tin` action. Report cards form a borderless 4-column photo-first grid (`4:3` rounded frames with floating frosted status pills) on wide desktop, 3 columns on medium desktop, 2 columns on tablet, and 1 column on mobile; suggestions inside a detail panel use compact rows.

## Controls and states

Use shared Button, Field and Chips. Preserve visible labels and keyboard focus; show pressed/hover/disabled/loading states. Lucide outline icons accompany text and are decorative in the accessibility tree; controls carry the accessible name. Private thumbnails continue through the authenticated media endpoint. Missing photos use a calm cool-mist `4:3` frame with category icons and an explicit label, never fabricated photos.

No decorative animation or moving content. Web/native reduced-motion and text-scaling checks are documented separately. Native camera, physical device, dark theme and screen-reader acceptance are not inferred from browser checks.

## Private conversation

Messages show the sender's account name, with “(bạn)” on the current user's messages. Own messages align right on the soft green surface; received messages align left on the page-colored surface. Names wrap with message content. Only the two participants may fetch these names through the scoped claim RPC.

Meeting coordination lives inside the conversation. A calendar action opens a labelled inline form; the latest proposal is a compact meeting card with proposer, place, local time, status and available actions. Cancellation stays visible. Use existing shared controls and semantic colors; keep failed drafts available for retry and close the form after successful submission.

## Handover and account review

After an accepted appointment, only the holder sees “Xác nhận đã giao đồ”. This immediately completes the return and notifies the recipient, without a code or recipient confirmation. The recipient can open the notification and report nonreceipt. Use neutral completion wording, not a claim of independent proof. Keep the action available after a failed request and show its error inline; complaints remain available after completion.

Account explains the policy, sanctions and appeals, including during suspension. Case records disclose both participants' statements and appointment/handover facts without private chat or ownership evidence. Admin decisions require findings and a reason, with a preview before saving; sanctions additionally require confirmation that both parties had a chance to respond. Show duration and review results in text, not color alone.
