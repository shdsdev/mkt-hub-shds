# Requester in Archived Requests Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Show who submitted each external signature request in active and archived request cards.

**Architecture:** Reuse the existing `requesterEmail` field from `ExternalRequestInboxRow`; no database or action changes are needed.

**Tech Stack:** React, TypeScript, Vitest.

## Task 1: Render and test requester identity

- [ ] Add a visible `Solicitado por: ...` line to the archived request card.
- [ ] Add a regression assertion covering the requester in the archived section.
- [ ] Run the focused request inbox test.
