---
name: iWanPass
description: Responsive exam-preparation UI for Nigerian learners
colors:
  primary: "#2E69BF"
  primary-deep: "#1E4E90"
  primary-container: "#EAF2FC"
  tertiary: "#F3B13F"
  neutral-bg: "#F4F7FC"
  surface: "#FFFFFF"
  outline: "#E2EAF5"
  on-surface: "#172947"
  on-surface-variant: "#60718B"
typography:
  display:
    fontFamily: "Roboto Flex, ui-sans-serif, system-ui, sans-serif"
    fontSize: "35px"
    fontWeight: 700
    lineHeight: 1.14
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Roboto Flex, ui-sans-serif, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "Roboto Flex, ui-sans-serif, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 700
    lineHeight: 1.25
rounded:
  sm: "11px"
  md: "14px"
  card: "16px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
components:
  question-source-selected:
    backgroundColor: "{colors.primary-container}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.card}"
    padding: "16px"
---

# Design System: iWanPass

## Overview

**Creative North Star: “The Exam Studio”**

iWanPass should feel like a focused study workspace built for real exam preparation. Material 3 Expressive supplies the design language: confident hierarchy, meaningful shape, clear tonal surfaces, and small purposeful motion. Expressiveness should help students identify a useful study path; it should not compete with the question or add decoration without meaning.

The blue brand remains the primary action and selection color. Use tonal surfaces and shape to add character, with no gradients. Keep exam logos in their original brand colors in dark mode. Carry the same control behavior across desktop and phone layouts.

**Key Characteristics:**

- Blue-led, gradient-free surfaces.
- Source choices explain their outcome before selection.
- Selected state is prominent and persistent without a radio circle or check badge.
- Motion is brief, useful, and removed when reduced motion is requested.
- The same contrast and hierarchy work in light and dark themes.

## Colors

The palette uses a cool study canvas, crisp surfaces, deep readable text, and one blue brand family. Gold is an accent for emphasis and keyboard focus; green is reserved for positive progress or confirmation.

### Primary

- **Brand blue** (#2E69BF): primary actions, active links, and key selection borders in light mode.
- **Deep blue** (#1E4E90): pressed or stronger active states and text on pale blue containers.
- **Pale blue** (#EAF2FC): selected containers and subtle brand emphasis in light mode.

### Tertiary

- **Warm gold** (#F3B13F): focus ring and restrained attention accents. Do not use it as a second competing primary color.

### Neutral

- **Study canvas** (#F4F7FC): page background.
- **Surface** (#FFFFFF): form panels and cards in light mode.
- **Outline** (#E2EAF5): low-emphasis boundaries.
- **Ink** (#172947): primary text.
- **Muted ink** (#60718B): secondary text and helper copy.

### Dark theme

Use the live theme tokens in App.css: brand #79AAF4, deep brand #5590E2, brand container #1D3654, canvas #0D1420, surface #151F2E, outline #2B394C, primary text #EDF3FB, and secondary text #A8B5C7. Selected source cards need both a distinct fill and a visible border. Keep descriptions readable; avoid reducing locked content until it becomes illegible.

### Named Rules

**The One Blue Rule.** One blue family carries selection and primary actions. Source options may have category icons, but do not assign each source a competing accent color.

**The Stable Selected State.** Hover may add a subtle tonal shift; it must never reduce contrast or make the selected source look unselected.

## Typography

**Display / Body / Label Font:** Roboto Flex is used for headings, body copy, controls, and labels. The large landing hero headline keeps Kodchasan as a distinct brand accent. Use the existing role-based size and spacing scale.

### Hierarchy

- **Display** (700, 35px, 1.14 line height, -0.035em tracking): page heading.
- **Title** (700, 18–22px, compact line height): card title and panel heading.
- **Body** (400, 15–17px, 1.45–1.55 line height): explanatory and question content.
- **Label** (700, 14px, 1.25 line height): field labels and source names.
- **Supporting copy** (400–500, 12–14px, 1.4–1.5 line height): concise descriptions, counts, and hints.

Avoid using small muted text for essential differences between the study paths. Keep helper copy at a readable size and let it wrap naturally.

### Decorative artwork

Use the original freeform accents sparingly across the landing and study surfaces. Keep the hero zig-zag line as the authored accent and place decorative shapes near the edges so they stay clear of headings and controls.

## Layout

The quiz setup uses a centered content width up to 1180px. At desktop widths, setup content and its session summary sit in a two-column layout; the summary stays aligned to the form while the main page scrolls. At narrower widths, the form uses the available width and the start action remains reachable in a bottom action bar.

### Question source picker

The source picker and its selected setup live inside the single quiz setup panel. Do not draw another border or surface around the source group. Selecting a source moves a blue selection surface between the source buttons and animates the setup content's height with a spring, creating a Material 3 container-transform transition. The motion respects the operating system's reduced-motion preference.

The source choices are organized by the student's task rather than shown as four equal, unrelated options:

- **Past questions** is the exam-bank path. Students then choose the exam, subject, and year; practice or mock is configured as a session type inside this path.
- **Build a quiz** is the custom-question path. A second choice selects a topic or the student's PDF.
- **Weakness drill** is the review path for questions the student previously missed.

This structure follows a competitor review completed on 30 December 2026. Pass.ng describes a flow of choosing an exam and subjects, selecting Study or timed Exam mode, then reviewing and improving weak areas. Myschool's JAMB simulator starts with subjects and test mode, followed by exam year. TestDriller describes customizable practice by topic, question count, year, and duration. The shared pattern is to put exam context and session format together, while keeping personalized practice and mistake review legible as different jobs. Sources: [Pass.ng](https://pass.ng/), [Myschool JAMB CBT Simulator](https://myschool.ng/classroom/exam/jamb), and [TestDriller UTME listing](https://play.google.com/store/apps/details?id=com.iafsawii.testdriller).

- Keep the three top-level paths together as one clearly named group inside the setup panel; do not wrap them in a second card.
- Show the three top-level paths with their outcome descriptions visible before selection. When Build a quiz is selected, expose the Topic and PDF subtype choices directly below it.
- Use three columns on wide screens, two columns at tablet widths, and one column on narrow phones.
- Keep source-specific setup fields immediately below the group. The setup panel should not grow into a large promotional section.
- Keep the mobile action bar and its session summary reachable without covering the source group or last form control. On short phone viewports, place it after the form instead of floating over the controls.

### Source choice content

| Source | Short description |
| --- | --- |
| Past questions | Choose an exam, subject, and year. |
| Build a quiz | Create questions from a topic or your PDF. |
| Weakness drill | Review questions you got wrong. |

Keep both custom quiz subtypes visible as a clear second choice after Build a quiz is selected. Keep the plan explanation near the disabled custom quiz path, and make the access requirement visible without requiring a click.

## Elevation & Depth

The existing interface uses restrained card shadows: 0 12px 32px rgba(31, 61, 104, .075) for cards and 0 18px 42px rgba(31, 61, 104, .14) for floating surfaces. Dark mode uses deeper, lower-glare shadows. Preserve tonal separation first; use shadows only to show a surface floating over another surface.

For the question source group, use the main setup panel as its only parent surface. Keep default options quiet and reserve the strongest visual emphasis for the selected option. Avoid stacking a shadow, thick outline, colored fill, icon badge, and checkmark all at once.

## Shapes

The current system uses 11px controls, 14px compact selections, and 16px cards. Preserve this compact base. For the proposed source cards, use a 16–20px radius and a small, consistent increase in corner softness for the selected state. Shape change should reinforce selection, not make the grid feel irregular.

Use a 2px brand border with a pale-blue selected fill in light mode. In dark mode, use the existing brighter brand border and dark-blue container. Do not use a radio circle or a separate selection checkmark; the filled and outlined card is the selection cue.

## Components

### Question source choices

Each source choice is a button with aria-pressed, a 15px title, and a concise 12px outcome description. The icon is optional and must not be the only label. The custom quiz subtype uses a compact two-option segmented control.

- **Default:** quiet transparent segment within the main setup panel, ink title, muted description.
- **Hover:** small tonal background shift; don't move other choices.
- **Selected:** a shared blue container moves between choices. Keep the title and description at readable contrast in light and dark themes.
- **Focus:** retain a clearly visible 3px focus ring with offset. Do not remove it when adding the selected treatment.
- **Disabled:** keep the title readable, explain the plan requirement beside Build a quiz, and provide a clear path to view plans. Avoid using opacity alone as the explanation.
- **Pressed:** use a brief, restrained press response. Disable nonessential motion for reduced-motion users.

### Source group

Use the visible legend “Question source”. Keep each path's description inside its option so students can compare choices without moving focus. Do not repeat the selected description below the grid. Keep an adjacent plan note only when it adds information not already present.

### Inputs and selects

Use visible labels, a minimum 46px interaction height, the established blue focus border, and a visible focus ring. Menus should remain open when clicked and support keyboard movement. Disabled fields should explain what selection is needed to enable them.

### Primary action

Keep one primary start action per viewport. Its label should describe the session being created. The desktop summary and mobile action bar should share the same submit behavior and status.

### Feedback

Use inline loading, empty, and error states near the relevant source. For Weakness Drill, do not fetch missed questions during source browsing; fetch after the start action without adding a setup notice card.

## Do's and Don'ts

### Do:

- **Do** use the existing blue brand tokens for selection and primary actions.
- **Do** make the purpose of each source visible before the student selects it.
- **Do** preserve the source picker’s aria-pressed semantics and visible keyboard focus.
- **Do** use the same interaction states in light and dark mode.
- **Do** preserve a student's uploaded PDF when they temporarily select another source.
- **Do** honor reduced motion and allow content to reflow at narrow widths.

### Don't:

- **Don't** add gradients.
- **Don't** use one icon or color as the only distinction between source options.
- **Don't** add radio dots or a separate checkmark to the selected source card.
- **Don't** use hover styles that weaken selected-state contrast.
- **Don't** hide the reason that a source is unavailable behind a disabled control.
- **Don't** clear entered or uploaded work silently when switching sources.
