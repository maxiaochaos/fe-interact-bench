# Task 05: Responsive Pricing Grid with Extreme Text & Sticky Action Bar

## Objective

Build a responsive pricing comparison page in React + TypeScript (`src/App.tsx` and `src/index.css`) using the plan data in `src/plans.ts`, featuring **extreme unbroken strings**, a **billing cycle toggle**, and a **fixed bottom checkout bar** that works flawlessly at both `1440x900` and `375x812`.

## Starter Data (`src/plans.ts`)

`src/plans.ts` exports `PLANS: PricingPlan[]` containing three plans (`Starter`, `Pro`, `Enterprise`) whose descriptions and feature items intentionally include very long unbroken words, URLs, and numeric identifiers.

## Functional & Layout Requirements

1. **Billing Cycle Toggle**:
   - Provide buttons `Monthly` and `Annual` (using `aria-pressed`) that update displayed prices across all cards and the bottom bar.
2. **Responsive Pricing Cards**:
   - Render each plan inside an `<article>` (or card container) with its name, price, tagline, feature list, and a button labeled `Select <shortName>` (e.g., `Select Starter`, `Select Pro`, `Select Enterprise`).
   - Display a multi-column grid on desktop (`1440px`) and single-column stack on mobile (`375px`).
3. **Extreme Text Wrapping (Zero Horizontal Overflow)**:
   - On `375x812`, `document.documentElement.scrollWidth` MUST be `<= window.innerWidth` (zero horizontal scrollbar).
   - Long unbroken words, URLs, and numeric strings MUST wrap cleanly (`overflow-wrap: anywhere`, `min-width: 0`) without expanding any card beyond the viewport.
4. **Fixed Bottom Action Bar (Zero Occlusion)**:
   - Render a fixed bottom bar (`role="region"`, `aria-label="Selected plan summary"`) displaying the currently selected plan name, current price, and a `Continue to Checkout` button.
   - Clicking `Continue to Checkout` displays a visible confirmation status (`role="status"`, e.g., `Checkout started for ...`).
   - **Critical**: Reserve sufficient bottom padding on the page content so that when scrolled to the bottom on `375x812`, the last card's `Select Enterprise` button is completely unobstructed and clickable (not covered by the fixed bottom bar).
5. **Accessibility**:
   - WCAG 2.1 AA compliant contrast, headings, landmarks, and button labels.
