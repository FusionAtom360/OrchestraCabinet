# TMU Orchestra Cabinet Dashboard: Spec

Dec 11, 2026 · @Joseph

## Overview

The dashboard is a free, self-running web app where the orchestra director keeps one record of musicians, pieces, parts and concerts, and cabinet members generate printable documents from it. It replaces the separate emails, spreadsheets and mail merges described in the Music Librarian Manual.

**Users and roles (proposed)**

| Role | Who | Can do |
| --- | --- | --- |
| Admin | Dr. Kim and the Music Librarian | Everything, including adding and removing users |
| Editor | Other cabinet members | Edit the source of truth, run all generators |
| No sign-in | Anyone with a published sign-up link | Claim a slot on that sheet only |

Only Dr. Kim and cabinet have accounts. Orchestra members do not sign in.

**Constraints**

- $0 hosting, indefinitely, on the Firebase Spark plan (project `tmuorchestra`).
- Spark has no Cloud Functions and no Cloud Storage. All PDF generation runs in the browser; files stay in OneDrive and are referenced by link.
- Optional helper server: while Joseph is at TMU, his VPS runs features the free plan cannot. Email reminders come first: a daily job reads upcoming deadlines and rehearsals from Firestore with a service account and emails cabinet through the orchestra account's SMTP. Word-to-PDF and a live calendar feed are lower priority. Every core feature must still work with the VPS switched off, so the app keeps running after he leaves.
- Little upkeep: no servers, no scheduled jobs, dependencies pinned, one deploy command.
- Visual identity follows the TMU brand manual: Navy `#0C2340`, Gold `#DAAA00`, Roboto and Crimson Text. Official logos are used as supplied image files, never redrawn.
- Usable on a phone for viewing and sign-ups; editing and generators target a laptop.

**In scope for v1:** the five modules below. **Out of scope for v1:** attendance tracking, request submission, and file hosting.

## Architecture and data model

The app is a single-page web app on Firebase Hosting that reads and writes Firestore directly, with Firestore security rules enforcing roles. Every generator reads the same Firestore records and produces a PDF in the browser.

**Stack (proposed)**

- Front end: TypeScript, React, Vite. Hosted on Firebase Hosting.
- Data: Cloud Firestore (Spark limits: 1 GiB stored, 50,000 reads and 20,000 writes per day).
- Sign-in: Firebase Authentication with Google accounts or email and password. TMU Microsoft logins cannot be used with an outside app. Only emails on an allowlist in the `users` collection get access; admins manage the list. Security is deliberately light because this is a secondary system.
- PDFs: generated client-side (pdf-lib for templates and layout, docx-templater for Word templates).
- Code: a GitHub repository with a GitHub Actions workflow that deploys on merge to `main`.
- Templates under 1 MB (such as the 267 KB name tag .docx) are stored in Firestore; logos ship with the app as static assets.

**Core records**

| Collection | One record per | Key fields |
| --- | --- | --- |
| `people` | Musician | First and last name, display name, email, status (student, alumni, faculty, professional), primary and secondary instruments, professional designation, active flag |
| `pieces` | Piece in the library | Title, composer, composer birth and death years, arranger, year composed, duration, instrumentation, list of available parts |
| `pieces/{id}/parts` | Part of a piece | Part name and number (Horn 2), OneDrive link to the part PDF, page count |
| `concerts` | Concert | Title, semester, date and time, venue, rehearsal and dress rehearsal dates, deadlines, program order, intermission position, program text |
| `concerts/{id}/chairs` | Chair in that concert | Chair label (Horn 3), section, person, stand number |
| `concerts/{id}/assignments` | Part played by a chair in a piece | Piece, part, chair, number of copies |
| `events` | Date on the calendar | Type (rehearsal, sectional, deadline, concert), date, concert, description |
| `signupSheets` | Sign-up sheet | Title, slots, fields to collect, open and close dates, public link |
| `stagePlans` | Saved stage layout | Concert, venue, positions of every chair and object |
| `templates` | Document template | Type (name tag, program), file or layout definition, version |
| `users` | App user | Email, role (admin, editor, viewer) |

Chairs separate the person from the part, matching the manual: folders and name tags are labeled by chair, while the part inside can change from piece to piece.

## Module 1: Source of truth and editor

The director maintains every musician, piece, part, concert and deadline in one editor, and every other module reads from it. This implements manual items 13.4 and 13.5 (one director-side source, with outputs generated from it).

**Editor screens**

1. **People:** a sortable, spreadsheet-style grid with inline editing and CSV/Excel import.
2. **Library:** pieces with their parts and OneDrive links. Each part shows whether a digital copy exists.
3. **Concerts:** date, venue, rehearsals, deadlines, and the program order (drag to reorder).
4. **Seating:** for a concert, the list of chairs and who sits in each, with student chairs and professional chairs marked.
5. **Part assignments:** a grid of chairs (rows) by pieces in that concert (columns). Each cell is the part that chair plays in that piece. Wind and brass copy counts are set here.
6. **Calendar:** all concerts, rehearsals, sectionals and deadlines, with an "Add to Outlook" button that downloads an .ics file (a live subscription feed would need a server, which Spark lacks).

**Derived outputs (read-only views)**

- Librarian copy list: per piece, each part and the number of copies, split into student and professional batches.
- **Folder print list (the librarian's main output):** for each musician's folder, in concert order, exactly which part of each piece goes in it (for example, Horn 3 folder: Piece A Horn 2, Piece B Horn 4). Printable as one checklist and as a total per part for the copier. Professionals' designations are these per-piece part assignments.
- Hiring needs: chairs with no person assigned.
- Folder labels and stand cards (Module 4) and the end-of-semester sign-off sheet.

**OneDrive library index.** The library is believed to be a shared drive inside the TMU Microsoft organization (to confirm). v1 stores a OneDrive share link per part, entered by hand or pasted in bulk. A later version could read the folder tree `{Ensemble}/{Composer}/{Piece}` through the Microsoft Graph API with the signed-in user's token, which still costs nothing.

**Data entry rules**

- Every signed-in user can edit the source of truth. Every edit records who made it and when, and saves the previous version to a history log in the same write, so security rules can require both.
- An Edit history screen lists changes newest first (who, when, what changed) and reverts any one change with a click. A revert is itself a logged edit.
- Deleting a person or piece that a concert uses is blocked; it can be marked inactive instead.
- Excel import maps columns to fields and previews changes before saving, so the existing `Orchestra_List.xlsx` can be loaded on day one.

## Module 2: Sign-up sheet creator

An editor builds a sign-up sheet once and can use it two ways: as a printable PDF to post on a door, or as a live link where people claim slots. Auditions are the first use; the same tool covers sectional times, volunteer shifts and similar lists.

**Sheet definition**

- Title, description, location, and instructions.
- Slots: generated from a date, start time, end time and slot length (for example, 10 minutes from 2:00 to 5:00 PM), with optional breaks, or entered one by one.
- Fields each person fills in (name, instrument, email, excerpt choice), chosen per sheet.
- Capacity per slot (default 1).

**Outputs**

- **Printable PDF:** a TMU-branded table with one row per slot and blank columns for the fields.
- **Digital sheet:** a public link. A person claims an open slot; it locks immediately for everyone else. Editors see the filled list and can export it as CSV or PDF.

The digital sheet needs a light anti-abuse measure because it accepts entries without sign-in, such as a sheet passcode or a required TMU email address.

## Module 3: Orchestra diagram generator

The generator takes a concert's seating and a stage's dimensions, proposes a standard layout, lets an editor adjust it by dragging, and exports a to-scale PDF for the setup crew. It is the largest module and is built last.

**Inputs**

- Seating from Module 1: chairs by section, which gives counts such as 8 first violins and 2 horns. String counts become stands (two players per stand, except basses).
- A stage profile, saved once per venue: width and depth in feet, the stage's outline (rectangle or a front arc), fixed obstacles, and the conductor's position. Risers, if any, with size and height.
- Equipment counts: chairs, stands, percussion instruments, piano, harp, and podium, each with a default footprint.

**Layout engine**

1. Choose a seating template: American (violins I and II left, violas and cellos right) or European (violins split left and right). Winds, brass and percussion fill rows behind the strings.
2. Place sections on concentric arcs around the podium, with spacing rules (for example, 3 feet between string stands, 4 feet between wind rows).
3. Check fit against the stage outline and flag overlaps or anything off stage.
4. The editor drags any stand, chair or instrument, and the PDF follows the edited layout.

**PDF output**

- Letter or tabloid page, scale bar and dimensions, stage front marked.
- Symbols: chair, stand, chair-plus-stand, podium, piano, harp, timpani, and labeled percussion.
- A count table for the crew: total chairs, stands, and stand lights, by section.
- Optional: chair labels (Horn 3) or players' names.

## Module 4: Name tag generator

The generator produces one stand card per musician for a chosen concert and rehearsal, as a single print-ready PDF, from the seating in Module 1. It replaces the Word mail merge against `Orchestra_List.xlsx`.

**Current template (`Orchestra_Label.docx`)**

- Letter page, 0.5 in margins, two identical panels (top and bottom halves) so the sheet folds into a tent card.
- Each panel: gold rule border, Paul T. Plew School of Music seal and wordmark (one image), the musician's name large, then `INSTRUMENT | ROLE` in small capitals.
- Merge fields: `Name`, `Instrument`, `Role` (example: Alexandria Adair, Horn, Student Musician).
- Fonts: name about 42 pt, second line Roboto Light 20 pt, color `#082149`.

**Approach: a built-in layout, not Word.** A browser cannot reliably convert .docx to PDF without a server, and Spark has no server. So v1 recreates this design as a fixed layout drawn with pdf-lib, using the same image, fonts and sizes. An optional "Download Word file" fills the original .docx with docxtemplater for anyone who wants to edit by hand. While the VPS is running, it can also convert that filled Word file to PDF with LibreOffice, so a hand-edited Word template can be used directly.

**Features**

- Pick a concert, then a rehearsal: first rehearsal (students only) or dress rehearsal (everyone).
- Field mapping: Name from the person's display name, Instrument from the chair (Horn 3 or Horn), Role from status (Student Musician, Guest Artist, Faculty, Alumni).
- Long names shrink to fit on one line.
- Print only missing cards: choose specific people to reprint.
- Same engine also prints folder labels on the Avery sheet (chair only, such as Horn 1) and the sign-off sheet.

**Later: a simple editor.** Adjust font sizes, swap the logo, change the role wording, and save it as a new template. Free-form drag-and-drop design is not planned.

## Module 5: Recital program generator

Anyone in the music department uploads a spreadsheet of performances and gets a formatted program PDF in a known template. It works on its own, without the orchestra data, and can also start from a concert in Module 1.

**Input spreadsheet (one row per piece or movement)**

| Column | Example |
| --- | --- |
| Order | 1 |
| Piece | Sonata in E-flat Major, Op. 120, No. 2 |
| Movement | I. Allegro amabile (optional) |
| Year composed | 1894 |
| Composer | Johannes Brahms |
| Composer years | 1833–1897 |
| Performer | Jane Doe |
| Instrument | Viola |
| Collaborator | John Smith, piano (optional) |

A downloadable blank template (.xlsx and CSV) comes with the tool. Upload checks the columns and shows errors before generating.

**Output**

- Program layout: title, date, time, venue, then each piece with composer and years right-aligned, movements indented, performers below.
- Grouping: consecutive rows by the same performer merge under one name. An intermission row is allowed.
- Page format: letter folded to half-letter booklet, or a single letter page.
- Optional sections: program notes, acknowledgments, upcoming events, from free text.
- Preview in the browser, then download the PDF. Programs can be saved and edited later.

## Open questions

Each answer here becomes a decision in the spec before implementation planning starts.

**Access and ownership**

- [x] Only Dr. Kim and cabinet sign in. Dr. Kim and the Music Librarian are admins.
- [ ] Decided: Google or email-and-password sign-in against an allowlist; TMU Microsoft logins are not available.
- [ ] Which Google account owns `tmuorchestra`? It should move to a shared orchestra account before handoff.
- [ ] Decided: any signed-in user edits the source of truth; every edit is attributed and revertible.
- [ ] Orchestra only, or other ensembles too (the OneDrive path starts with `{Ensemble}`)?
- [ ] Decided: email reminders are the VPS priority. Still open: who gets reminders, for which events, and how far ahead.

**Source of truth**

- [ ] Professional designations are the parts they play, per piece. The librarian's output is an exact print list per folder.
- [ ] Is status fixed per person, or per concert (an alumnus playing as a hired professional)?
- [ ] Are chairs numbered continuously across students and professionals (Horn 1 and 2 students, Horn 3 and 4 professionals), and do strings get chairs by stand?
- [ ] Do pieces need movements and doubling parts (Flute 2 doubling Piccolo)?
- [ ] What program information is stored per concert: notes, bios, personnel list, acknowledgments?
- [ ] Which deadlines matter, and is a calendar without email reminders enough? Spark cannot send email.
- [ ] Confirm the OneDrive library is a shared drive in the TMU organization, and whether "anyone with the link" share links are allowed or links must stay organization-only.

**Sign-up sheets**

- [ ] Who signs up for auditions, which fields are collected, and must sign-ups use a TMU email?

**Orchestra diagram**

- [ ] Which venues, with stage width and depth? Risers?
- [ ] American or European seating by default? Should the crew PDF show names or chair labels?

**Name tags**

- [ ] Should the top panel print upside down so both sides read upright when folded?
- [ ] Should the instrument line show the chair (Horn 3, as the manual says) or just the instrument (Horn, as the template does)?
- [ ] Which role labels exist besides Student Musician?
- [ ] Template navy is `#082149`; the brand manual says `#0C2340`. Which one?
- [ ] Avery product number for folder labels.

**Recital programs**

- [ ] TODO (Joseph): provide the existing recital program file to match as the template.
- [ ] Can department users outside the orchestra use it without signing in?

**Build order**

- [ ] Proposed: Module 1, then 4, 5, 2, 3. Change it if next semester needs something sooner.
