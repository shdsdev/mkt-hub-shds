# Sidebar Hover Contrast

## Goal

Improve sidebar link readability when hovering in the `lark-orange` and `carbon` themes.

## Design

- `lark-orange`: use a clearly visible neutral gray hover surface with dark text and icons.
- `carbon`: use a slightly lighter gray hover surface with light text and icons.
- Preserve active-state accent styling, focus rings, navigation behavior, and existing icon hover animation.
- Scope the change to sidebar navigation styles; do not alter shared link hover behavior across the application.

## Implementation

Remove the hard-coded `hover:text-white` behavior from the shared sidebar navigation usage and express the theme-specific hover colors through the existing sidebar tokens. Increase the theme-specific `--sidebar-accent` values only as needed so the hover surface is visible without becoming an active-state treatment.

## Verification

Check the audit log and users links in both themes, including hover, active, keyboard focus, and non-hover states. Run lint and typecheck after the CSS/class change.
