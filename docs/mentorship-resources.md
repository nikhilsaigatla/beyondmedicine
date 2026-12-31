# Mentorship research resources

Open **Courses → Research Resources** (`/portal/courses?section=resources`). The Mentor Dashboard also has a Teaching resources shortcut. Approved members use the existing portal access gate; course enrollment and submission permissions remain enforced by the existing database policies.

The mentorship team's uploaded “Beyond Medicine Mentor Playbook” was converted into native portal components. Its teaching content includes five sessions (Orientation and Research 101–104), 89 slides, 12 assignment templates, five rubrics, 16 activity instructions, three student research guides, and a separate mentor handbook. The native design retains the mint/teal presentation palette and uses the portal's existing navigation, forms, and dialogs. The workspace stays within the portal viewport; long documents and lessons scroll inside its content panel.

Students can read learning outcomes, browse slides, answer practice questions, run activity timers, use the field mashup and source sorter, read rubrics and guides, and copy or download templates. Document downloads are standalone HTML files; Google Docs receives formatted HTML and plain text through the clipboard. Slides can be downloaded as a standalone printable HTML handout, opened in presentation mode, or shown fullscreen when the browser supports it.

Mentors and officers additionally receive lesson plans, preparation checklists, speaker notes, activity instructions, the mentor handbook, feedback comments, message templates, and classroom grouping/name-picking tools. Teaching material is loaded through an authenticated server function after active membership and database roles are checked. It is not included in the public JavaScript bundle. Classroom participant names are held in page memory only.

**Use in a course** creates a hidden assignment in a course the mentor manages. The mentor selects a title and optional due date; the source template's reference schedule never sets a deadline automatically. The draft includes the template text and a direct resource link. Review and publish from Coursework. No courses, enrollments, submissions, events, or member messages are created automatically by opening the resource library.

Within Coursework's submission review, **Assess with the research program rubric** requires a score for each criterion and accepts supporting evidence. Applying computes the average out of four and fills the grade/feedback draft. The existing **Save feedback** action publishes it using the existing submission policies. The uploaded prototype's automatic grader requires `window.claude`, a hosting-specific API unavailable in this portal. It has been replaced with mentor-scored rubric assessment; there is no automatic AI grade or external transfer of student submissions.

The planning timeline preserves the supplied August–November 2026 cohort reference dates, including milestones in 2027, and labels them as reference dates. Members must use their assigned Coursework and Calendar schedule. The prototype's hardcoded WhatsApp invitation and QR codes are not embedded; communication slides open the portal's existing Messages workflow. Preparation notes were adjusted to match these portal workflows.

Source content lives in `src/lib/portal/mentorship/curriculum.json` and `teaching.server.json`. Only reviewed curriculum HTML is rendered as HTML. Student work and freeform feedback remain text/Markdown. Future curriculum edits should preserve that boundary and run `npm run test:portal`.

Validation includes curriculum counts and cross-references, safe static HTML, quiz answers, reference dates, rubric scoring, balanced group generation, teaching access failures, Start endpoint initialization, the full portal database suite, TypeScript, targeted ESLint, and a production build. Authenticated visual interaction could not be checked because this session has no connected browser.

This feature requires no database migration, additional secrets, or new external service.
