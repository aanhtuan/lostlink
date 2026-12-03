# LostLink interface

## Intent

Operate mode: find or publish a report, then privately coordinate an item's return. Preserve the green identity and existing Vietnamese terminology. Light surfaces serve reading descriptions and comparing photos in varied daytime settings. The application currently declares light mode in app.json.

## Tokens

Source: src/theme.ts. Forest green #176b52 marks primary actions and selection; dark green #173e35 is primary text. Muted text #586f64, white cards and the established #f3f6f0 page background. Amber with a text label distinguishes lost reports, green with a text label distinguishes found reports; red surfaces identify errors. No invented statistics or AI ownership confidence.

Spacing uses 4/8/12/16/24/32/48. Controls have 12-unit radii, report/form surfaces 16, small badges 24. Controls have a minimum height of 48. Body is system sans 16/25; helper text 14/22; section headings 20/28 and page headings 32/42, reduced to 27/36 on narrow screens.

## Structure

The primary path is search input → keyword or AI search → report results → private claim. Search suggestions never establish ownership. Filters remain visible on wide screens and are disclosed by a labelled button on narrow screens. Image selection includes a preview and removal action. A result count describes only displayed records.

Content caps at 1184; gutters are 16 on narrow screens and 32 on wide screens. Below 1040, navigation moves into a four-destination bottom bar with a safe-area container; at 1040 and above the header contains navigation links. Report cards form two columns on wide discovery screens and one column on narrow screens; suggestions inside a detail panel use compact rows.

## Controls and states

Use shared Button, Field and Chips. Preserve visible labels and keyboard focus; show pressed/hover/disabled/loading states. Lucide outline icons accompany text and are decorative in the accessibility tree; controls carry the accessible name. Private thumbnails continue through the authenticated media endpoint. Missing photos use category icons and an explicit label, never fabricated photos.

No decorative animation or moving content. Web/native reduced-motion and text-scaling checks are documented separately. Native camera, physical device, dark theme and screen-reader acceptance are not inferred from browser checks.

## Private conversation

Messages show the sender's account name, with “(bạn)” on the current user's messages. Own messages align right on the soft green surface; received messages align left on the page-colored surface. Names wrap with message content. Only the two participants may fetch these names through the scoped claim RPC.

Meeting coordination lives inside the conversation. A calendar action opens a labelled inline form; the latest proposal is a compact meeting card with proposer, place, local time, status and available actions. Cancellation stays visible. Use existing shared controls and semantic colors; keep failed drafts available for retry and close the form after successful submission.

## Handover and account review

After an accepted appointment, only the holder sees “Xác nhận đã giao đồ”. This immediately completes the return and notifies the recipient, without a code or recipient confirmation. The recipient can open the notification and report nonreceipt. Use neutral completion wording, not a claim of independent proof. Keep the action available after a failed request and show its error inline; complaints remain available after completion.

Account explains the policy, sanctions and appeals, including during suspension. Case records disclose both participants' statements and appointment/handover facts without private chat or ownership evidence. Admin decisions require findings and a reason, with a preview before saving; sanctions additionally require confirmation that both parties had a chance to respond. Show duration and review results in text, not color alone.
