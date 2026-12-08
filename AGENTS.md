<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## TimberX workflow rules

- The canonical website repository is `stratmarketroom/timberx-website`; work inside this repository unless the user explicitly asks to manage the outer planning/archive folder.
- Do not create, convert, vendor, or push an additional root repository for the website unless the user explicitly asks for that repository structure.
- For website changes, the normal flow is: inspect current state, edit only needed site files, run `npm run lint`, run `npm run build`, test locally when relevant, commit in this repository, then push to `origin/main`.
- Treat Vercel/GitHub deployment from `timberx-website` as the production path. Do not introduce submodules or alternative deployment structures without explicit approval.
- If the request is about making the live site reliable, verify the existing `timberx-website` workflow first before proposing any structural changes.
- When the user says to work on one specific page, keep changes isolated to that page. If editing shared components such as `components/product-page.tsx`, first check what other pages use them, then gate page-specific behavior with an explicit condition such as `isModularHomesPage` or create a page-specific component. Before saying the work is done, review `git diff` for unintended shared behavior changes, not only lint/build results.
- The site header, desktop navigation, dropdown menus, mobile menu, and footer always stay dark, even on light-themed pages such as project detail pages.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
