# Dependencies

| Package | Version | License | Reason | Task |
| --- | --- | --- | --- | --- |
| react, react-dom | 19.3 | MIT | UI framework (Spec Architecture) | T-001 |
| vite | 8.4 | MIT | Build and dev server | T-001 |
| @vitejs/plugin-react | 6.3 | MIT | React support in Vite | T-001 |
| typescript | 6.0 (pinned ~6; typescript-eslint does not support 7.0) | Apache-2.0 | Strict typing | T-001 |
| vitest, jsdom | 5.1, 31.2 | MIT | Unit tests and DOM environment | T-001 |
| @testing-library/react, @testing-library/jest-dom | 16.3, 8.0 | MIT | Component tests | T-001 |
| eslint, @eslint/js, typescript-eslint, eslint-plugin-react-hooks, globals | 10.16, 10.0, 8.75, 7.1, 17.15 | MIT | Linting | T-001 |
| prettier | 3.10 | MIT | Formatting | T-001 |
| @types/react, @types/react-dom, @types/node | latest | MIT | Type definitions | T-001 |
| firebase | 13.5 | Apache-2.0 | Firestore client used by the rules tests now, and by src/data later | T-004 |
| @firebase/rules-unit-testing | 6.0 | Apache-2.0 | Firestore rules tests against the emulator | T-004 |
| firebase-tools (external tool, not in package.json, D-002) | 15.39.0 | MIT | Firestore emulator and deploy, run via `pnpm dlx` | T-004 |
| zod | 4.6 | MIT | Record schemas and validation in src/core (Spec Architecture, Core records) | T-101 |
| @playwright/test | 1.66 | Apache-2.0 | End-to-end sign-in flow against the emulators (PLAN section 2, tests/e2e) | T-102 |
| @testing-library/user-event | 14.6 | MIT | Typing and clicking in component tests | T-102 |
| @fontsource/roboto, @fontsource/crimson-text | 5.3, 5.3 | OFL-1.1 | Self-hosted brand fonts for the UI and headings (Q-004 option 1) | T-104 |
| axe-core (dev only, D-004) | 4.14 | MPL-2.0 | Accessibility tests in vitest and Playwright, used directly with no wrapper | T-104 |
| fflate | 0.8.4 | MIT | Unzips .xlsx files for the spreadsheet import in src/core (Q-010 option 1; no dependencies of its own) | T-202 |
| pdf-lib | 1.17.1 | MIT | PDF layout and drawing in the browser (Spec Architecture, Stack) | T-301 |
| @pdf-lib/fontkit | 1.1.1 | MIT | Embeds Roboto and Crimson Text in pdf-lib documents | T-301 |
| pako (via pdf-lib and fontkit, not in package.json) | 1.0.11 | (MIT AND Zlib) | zlib port that pdf-lib needs; allowed by name only, D-013 | T-301 |
| pdfjs-dist (dev only) | 6.5 | Apache-2.0 | Text extract in the golden PDF harness and tests (src/pdf/goldenHarness.ts); not imported by the app | T-301 |
