# Feature Specification: LostLink interface refinement

Created: 2026-11-30. Request: use Impeccable and UI UX Pro Max to improve the existing interface.

## Outcome and scope

A participant can quickly find, publish and follow the return of a lost item on Web and phone-sized screens. Refine the established green/light visual system and existing routes; preserve the private claim, evidence and media access rules. No new product claims, AI capabilities, backend workflows, or deployment.

## Acceptance

1. Discovery distinguishes keyword search, AI search, image selection and filters; every existing search path remains available on narrow screens.
2. Report cards show authenticated private thumbnails or consistent vector placeholders, type, category, title and area; loading, empty and error states are readable.
3. Primary navigation fits narrow and wide screens and exposes the selected route; participants retain back navigation and access to all existing routes.
4. Shared controls have labels, focus and pressed feedback, disabled states and at least 48-unit targets. Layout supports wrapping without horizontal overflow. Editing an existing report waits for its initial data before accepting input, with retry on load failure.
5. Authentication, publishing, private claims/chat/meetings/return and AI-outage fallback continue to pass the existing browser journey.

## Verification boundaries

Browser viewport checks cover Web responsiveness. Native export covers bundle compatibility. Neither establishes device, camera, screen-reader or physical safe-area acceptance. Retain the parent feature's device, Cloud and AI dataset gates.
