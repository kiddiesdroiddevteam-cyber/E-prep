# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The primary users are students preparing for Nigerian entrance and secondary-school examinations. They study from phones and desktop browsers, and need to make a useful practice session quickly: choose an exam or topic, answer questions, manage time, and understand what to review next.

Supported exam options include Common Entrance, Junior WAEC, JAMB, WAEC, NECO, and Post-UTME where question access is available.

## Product Purpose

iWanPass helps students prepare through exam-aware practice, timed quizzes and mocks, answer review, and progress history. The AI tutor supports this core study workflow with explanations and practice examples.

The product should help a learner move from choosing what to study, to answering, to reviewing mistakes and returning to weak areas. It does not promise an exam result or replace a student's course materials.

## Positioning

iWanPass brings several revision paths into one study account: past questions, topic-based quizzes, PDF-based quizzes, drills drawn from questions the student previously missed, and an AI tutor. Practice history and review make it possible to continue from prior work instead of treating every session as isolated.

## Operating Context

- Students use the app for short revision sessions as well as timed exam practice.
- Past-question sessions are organized around exam, subject, and year or sample.
- Mock setup follows exam-specific formats. The current JAMB mock uses English plus three selected subjects, 180 questions, and 120 minutes. Other supported exam mocks use one subject, 30 questions, and 30 minutes.
- Students may switch between study sources while building a session. The current implementation clears an uploaded PDF when the student switches away; preserve the upload or make the discard explicit in a future change.
- Results and post-quiz reviews are part of the ongoing dashboard workflow.

## Capabilities and Constraints

- Past-question access is filtered by the student's available exam access.
- Topic quizzes use generated questions based on a chosen study topic.
- PDF quizzes use material supplied by the student.
- Weakness Drill gathers questions the student previously answered incorrectly. Question retrieval happens after the student starts the drill, not while browsing setup choices.
- The AI tutor supports exam study with explanations, worked examples, and practice prompts. It is a supporting feature; access can depend on an active exam plan.
- Quiz setup supports practice and mock sessions with a visible session summary and configurable timing where applicable.
- The product uses account access and exam plans. Do not present plan-dependent features as available when the current account cannot use them; explain the requirement next to the relevant choice.
- Product copy must describe the actual question source and session format. Do not imply generated questions are official past questions or that a mock exactly matches a live exam unless the format is verified.

## Brand Commitments

- Keep the product name iWanPass and preserve the blue color in its logo in both light and dark themes.
- Support light and dark appearance and responsive mobile and desktop layouts.
- The user has asked for a gradient-free site.
- Use clear, encouraging language that does not overpromise exam outcomes.

## Evidence on Hand

The repository contains the live product UI, question setup and quiz flow, dashboard and review paths, AI tutor, access and subscription flows, and the existing brand assets. Relevant implementation includes components/quiz/QuizSetup.tsx, pages/QuizFlowPage.tsx, pages/DashboardPage.tsx, and pages/AITutorPage.tsx.

No verified testimonials, outcome statistics, or independent claims about exam success are recorded here. Do not invent them.

## Product Principles

1. **Respect the exam.** Keep subject, year, timing, and mock structure clear and accurate for each supported exam.
2. **Make the next action obvious.** A student should understand the source, session size, time, and access requirements before starting.
3. **Turn practice into feedback.** Make missed answers and saved reviews easy to revisit.
4. **Keep AI in a supporting role.** Use it to explain and practise; retain clear source provenance and avoid unsupported claims.
5. **Protect the student's setup.** Switching modes should not silently discard entered or uploaded work.

## Accessibility & Inclusion

The web product must work with touch, keyboard, and assistive technology at phone and desktop sizes. Preserve visible focus, semantic control state, readable contrast in both themes, and reduced-motion behavior. No formal conformance target has been recorded; do not claim WCAG conformance without an audit.
