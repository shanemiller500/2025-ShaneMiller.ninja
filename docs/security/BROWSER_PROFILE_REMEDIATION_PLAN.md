# Committed browser profiles: findings and remediation plan

Investigated 2026-11-29, read-only. **No git history was rewritten, nothing was deleted, and no other session's work was touched.** The only change made is a `.gitignore` guard on the `worktree-louisiana-l1` branch so new profiles cannot be committed. Actions below need your approval.

## What was committed

| Directory | Files | First commit |
| --- | ---: | --- |
| `.chrome-land-check/` | 146 | `d1f4dc3` (2026-10-18, "commit message") |
| `.chrome-land-phase1/` | 146 | `4ed743b` (2026-10-25, "land updates") |
| `.edge-land-phase1/` | 179 | `4ed743b` |

These are profiles from headless Chrome and Edge runs of the Land Intelligence browser checks. No later commit modified them.

**Exposure.** Both commits are on `origin/main`. The GitHub repository answers an unauthenticated API request (HTTP 200), so it is **public**, and these files are publicly downloadable from history. No other remote branch contains them.

## What the files contain

The files were checked in place: databases were opened read-only from copies, and other files were scanned for patterns. Only counts and categories were recorded; no value was printed.

| Item | Finding |
| --- | --- |
| Cookies (`Default/Network/Cookies`, all 3 profiles) | **0 rows.** |
| Saved passwords (`Login Data`, `Login Data For Account`) | **0 rows.** |
| Autofill, payment cards, addresses, token service (`Web Data`) | **0 rows** in each table. |
| Browsing history (`History`) | **0 URLs.** |
| Signed-in browser account (`Local State` profile cache) | **None.** |
| `Local State` encryption key (`os_crypt.encrypted_key`) | **Present** in all 3. It is wrapped with Windows DPAPI, so only the original Windows account on the original machine can unwrap it. No data in these profiles is encrypted with it, because the stores are empty. |
| Crash dumps (`Crashpad/reports/*.dmp`, 4 files, 1.3–7.3 MB) | Process memory snapshots. The pattern scan found **no API keys (OpenAI, Google, GitHub), bearer tokens, JWTs, `password=` strings, or environment-variable names**. They contain **20–32 references to the local Windows user profile path** each. One Edge dump has default new-tab and sign-in host names and 3 short email-like strings; none is the account owner's address. |
| Journals / WAL files | 6 non-empty (quota manager, UKM metrics, load statistics). Browser telemetry stores; the pattern scan found no credential-like content. |
| Other files | Caches with `google.com` start-page entries, Top Sites placeholders, SmartScreen region lists. No personal content found. |

**Assessment: low severity.** No credentials, cookies, session tokens or browsing data were committed. The residual disclosure is the Windows username (in file paths inside the crash dumps) and machine and browser build details. The DPAPI-wrapped key is not usable off the original machine.

Scan limits: the scan matched known secret formats and simple patterns. A crash dump could hold other process memory that those patterns do not recognize. If that risk matters, choose option B below.

## Recommended remediation (needs approval)

**Option A, recommended: stop tracking and keep history as is.**

1. After the concurrent session's work on `main` is committed (do not disturb its working tree), on a short branch:

   ```bash
   git rm -r --cached .chrome-land-check .chrome-land-phase1 .edge-land-phase1
   git commit -m "Stop tracking headless browser profiles"
   ```

2. Merge the `.gitignore` guard from `worktree-louisiana-l1` (or apply it in the same commit).
3. Delete the three local directories from disk once no running check uses them.

   - Effect: future clones and the default branch no longer carry them, and no collaborator's history changes.
   - Limitation: the files stay in public history at `d1f4dc3` and `4ed743b`.

**Option B: purge from history (only if you judge the crash dumps sensitive).**

- Run `git filter-repo --path .chrome-land-check --path .chrome-land-phase1 --path .edge-land-phase1 --invert-paths` on a fresh mirror clone, then force-push every branch.
- This rewrites shared history. Every clone, worktree (including this one and the other session's), open branch (`claude/eloquent-*`) and Vercel deployment reference would need to be re-based or re-cloned.
- GitHub may keep cached views and pull-request refs until GitHub Support removes them.
- Forks, if any, keep their copies.
- Given the findings above, this is not recommended unless you want certainty about the dump contents.

**No credential rotation is indicated**, because no credential was found. As a precaution, rotate only if those browser profiles were ever used for a manual sign-in. The empty login and cookie stores give no sign that they were.

## Prevention (done on the Louisiana branch)

- `.gitignore` now ignores `/.chrome-*/`, `/.edge-*/`, `/.chromium-*/` and `/.browser-profile*/` at the repository root.
- The current browser-check scripts (`scripts/land-intelligence/check-distress-browser.mjs`, `scripts/build-resume.mjs`) already create profiles in the OS temp folder.
- The Louisiana Phase 1 browser checks used a profile in the session scratchpad, outside the repository.
- Optional: a pre-commit check rejecting paths matching `(^|/)(Cookies|Login Data|Local State)$` or `\.dmp$`.
