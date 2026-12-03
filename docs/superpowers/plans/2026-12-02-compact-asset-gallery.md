# Compact Asset Gallery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Reduce asset gallery footprint and make background selection visually subtle.

**Architecture:** Keep selection semantics in the existing background card, replacing the full-width selection action with a compact image button. Preserve the independent delete action and existing metadata/error behavior.

**Tech Stack:** React, Next.js, Tailwind, Lucide, Vitest.

**Spec:** User-approved visual adjustment in this conversation.

## Global Constraints

- Preserve thumbnail containment, dimensions, deletion protection, keyboard operation, and automatic dimension adoption.
- Do not change upload detection, server actions, or template scene behavior.
- Selection must remain visible through a non-color indicator and accessible state.

## Tasks

### Task 1: Compact selection cards

**Files:** Modify `background-asset-card.tsx`, `asset-list.tsx`, and `asset-list.test.tsx`.

- [x] Add a regression assertion that the selection badge is absent and a check icon is present.
- [x] Reduce card/grid spacing and thumbnail footprint.
- [x] Make the thumbnail/name selection control carry `aria-pressed` and focus styling.
- [x] Keep delete independent and preserve image-error fallback.
- [x] Run the focused gallery test.

### Task 2: Verification

- [x] Run typecheck, targeted ESLint, full tests, and production build.
- [x] Run the Impeccable detector on changed UI files.
- [x] Report browser verification limitations if authentication prevents access.
