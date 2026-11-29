# 05 — Release, Branching & Deployment Runbook

Production release architecture for `ims-portal` (`@ims/client` + `@ims/platform` on Vercel), aligned with `ims-core-management` (Azure VPS).

---

## 1. Branching & Environment Flow

```text
feature/*, fix/* ──(Squash & Merge PR)──► main ──► staging.<yourdomain>
                                            │
                              (Merge Commit PR ONLY)
                                            ▼
hotfix/* ──────────(Merge Commit PR)────► release ──► <yourdomain> (Production)
                                            │
                             ┌──────────────┴──────────────┐
                             ▼                             ▼
                   Auto-tags vX.Y.Z &            If hotfix detected:
                 creates GitHub Release        Auto-opens PR release → main
```

| Branch | Environment | Merge Method Allowed | Deploys To |
| :--- | :--- | :--- | :--- |
| `feature/*`, `fix/*` | PR Preview | — | Ephemeral Vercel Preview URL |
| `main` | Staging | **Squash & Merge** (for features/fixes) + **Merge Commit** (only for `release` → `main` hotfix sync) | `staging.<yourdomain>` |
| `release` | Production | **Merge Commit ONLY** *(never Squash or Rebase)* | `<yourdomain>` (Production) |

---

## 2. One-Time Setup Checklist

### A. GitHub Repository Settings (`Exion-Labs/ims-portal`)
1. **`Settings → General → Pull Requests`:**
   - Enable **Allow merge commits** and **Allow squash merging** (disable **Allow rebase merging**).
   - Enable **Automatically delete head branches**.
2. **`Settings → Actions → General → Workflow permissions`:**
   - Check **Allow GitHub Actions to create and approve pull requests** (enables automatic `release` → `main` PRs after hotfixes).
3. **`Settings → Rules → Rulesets → New branch ruleset` (`release`):**
   - **Target branch:** `release`
   - Check **Restrict deletions** and **Block force pushes**.
   - Check **Require a pull request before merging** → Required approvals: `1`, **Allowed merge methods: Merge commit ONLY**.
   - Check **Require status checks to pass** → add check `ci`.
4. **`Settings → Rules → Rulesets → New branch ruleset` (`main`):**
   - **Target branch:** `main`
   - Check **Restrict deletions** and **Block force pushes**.
   - Check **Require a pull request before merging** → Required approvals: `1`, **Allowed merge methods: Squash** and **Merge commit** *(use Squash for all feature/fix PRs; use Merge commit only when merging a `release` → `main` hotfix sync PR)*.
   - Check **Require status checks to pass** → add check `ci`.

### B. Vercel Project Settings
1. **Production Branch:** `Settings → Environments → Production` → set branch to `release`.
2. **Staging Domain:** `Settings → Domains` → add `staging.<yourdomain>` and assign it to the **`main`** branch.
3. **Scoped Environment Variables (`Settings → Environment Variables`):**
   Both `PROXY_SECRET` (`@ims/client`) and `IMS_PROXY_SECRET` (`@ims/platform`) must match `IMS_PROXY_SECRET` on the target `ims-core-management` instance:

   | Variable | Production (`release`) | Preview / `main` (Staging) |
   | :--- | :--- | :--- |
   | `BACKEND_URL` | Prod backend URL | Staging backend URL |
   | `PROXY_SECRET` | Prod secret | Staging secret |
   | `IMS_PROXY_SECRET` | Same prod secret | Same staging secret |

---

## 3. Standard Operating Playbooks

### Playbook 1: Shipping a Feature or Bug Fix
1. Branch from `main`: `git checkout -b feature/my-feature origin/main`.
2. Open a PR targeting `main` with a Conventional Commit title:
   - `feat: ...` → bumps minor (`v0.1.0` → `v0.2.0`) on next release
   - `fix: ...` → bumps patch (`v0.1.0` → `v0.1.1`) on next release
   - `feat!: ...` → bumps major (`v1.0.0`) on next release
3. Verify the Vercel Preview URL and wait for `ci` to pass, then click **Squash and merge**.
4. Smoke-test on `staging.<yourdomain>`.

### Playbook 2: Cutting a Production Release (`main` → `release`)
1. If the release requires backend changes in `ims-core-management`, release **backend first** (`main` → `release`) and confirm health before releasing `ims-portal`.
2. Open a PR with base `release` and compare `main`.
3. Review **Commits** and **Files changed**, get approval, and click **Create a merge commit**.
4. Vercel deploys Production; `.github/workflows/release.yml` automatically tags `vX.Y.Z` and creates the GitHub Release notes.
5. **Ignore** GitHub's banner saying `release is ahead of main` after normal releases (those merge commits contain `0` file diffs).

### Playbook 3: Urgent Production Hotfix
- **If `main` has no unshipped staging work:** Fix via a normal PR to `main` → verify staging → release `main` → `release`.
- **If `main` contains unfinished staging features:**
  1. Branch from `release`: `git checkout -b hotfix/critical-issue origin/release`.
  2. Open PR `hotfix/critical-issue` → `release` and merge with **Create a merge commit**.
  3. Production deploys immediately, tags a patch version, and `.github/workflows/release.yml` **automatically opens a `release` → `main` back-merge PR**.
  4. Merge that `release` → `main` PR using **Create a merge commit** (not Squash).

### Playbook 4: Emergency Rollback (5 Seconds)
1. Do **not** start with `git revert` during an outage.
2. Open **Vercel Dashboard → Deployments** → locate the previous healthy Production build → click **`⋯` → Instant Rollback**.
3. Once production is stable, fix the root cause via `hotfix/*` or `main`.
