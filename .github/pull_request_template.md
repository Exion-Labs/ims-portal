## Summary

<!-- Briefly describe what changed and why -->

## Release & Verification Checklist

- [ ] PR title follows Conventional Commits (`feat: ...`, `fix: ...`, `refactor: ...`, `chore: ...`) — *required when targeting `main`*
- [ ] Target branch is `main` *(or `release` **only** for a scheduled `main` → `release` cut or urgent `hotfix/*`)*
- [ ] `pnpm typecheck` and `pnpm build` pass locally
- [ ] Verified UI changes on local dev or Vercel Preview URL
- [ ] If consuming new `ims-core-management` endpoints/fields, backend changes are backward-compatible and deployed first
