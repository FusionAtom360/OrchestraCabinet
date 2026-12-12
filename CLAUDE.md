# CLAUDE.md

Project: TMU Orchestra Cabinet dashboard. Firebase project `tmuorchestra`.
Spec: docs/SPEC.md. Plan: docs/PLAN.md.
Priorities, in order: costs $0 and runs unattended, correct printed output, ease of use for non-technical cabinet members, looks.

## Workflow
- Work on exactly one task ID per session. Before writing code, read the task in docs/PLAN.md and every spec section it cites.
- Write failing tests first, then implement, then run `pnpm check` until it passes.
- Commit as `T-xxx: title`, append one line to docs/PROGRESS.md, push to origin, and stop. Never start the next task.
- If the spec is ambiguous, contradictory or impossible, stop and write docs/QUESTIONS.md with options and a recommendation. Never guess.
- Never edit docs/SPEC.md. A deviation needs an entry in docs/DECISIONS.md approved by the owner.
- Do not add features, options or abstractions the task does not ask for.

## Hard rules
- Spark plan only. Never use Cloud Functions, Cloud Storage, Extensions, or anything that needs the Blaze plan. firebase.json declares Hosting and Firestore only.
- Every feature in src/ must work with the VPS switched off. Only vps/ may depend on the VPS.
- src/core and src/pdf never import Firebase or touch the DOM. Only src/data imports Firebase.
- Every Firestore write to a source-of-truth collection goes through `writeWithHistory`, which writes the change and its history entry in one batch. Rules reject a write without its history entry.
- Queries are bounded (limit or a concert filter) and listeners run only on open screens. Stay far below 50,000 reads and 20,000 writes per day.
- Dates are stored as Firestore Timestamps and shown in America/Los_Angeles.
- Brand: Navy #0C2340, Gold #DAAA00, Roboto and Crimson Text. Gold is never used for text on white (it fails contrast). Logos are used only from src/assets, never redrawn, recolored or distorted.
- Screens meet WCAG 2.1 AA: labels on every input, keyboard reachable, visible focus.
- PDF output is deterministic: fixed metadata dates, embedded fonts, same data gives the same bytes.
- A new dependency goes in docs/DEPENDENCIES.md with license and reason, and the license check must pass.
- A task without tests is not done. Unit tests beside code, rules tests in tests/rules, Playwright for flows.
- Never write secrets (service account keys, SMTP passwords, deploy tokens) to files, logs, commits or chat. The Firebase web config is public by design and may be committed.

## Commands
- `pnpm check`: prettier check, eslint (including the import boundaries above), tsc, vitest, rules tests in the emulator, license check, production build, and the Spark guard.
- `pnpm dev`: app against the local emulator with seeded fixtures.
- `pnpm golden`: regenerate golden PDFs and text extracts. Review every diff by hand before committing.
