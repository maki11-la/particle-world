# Particle World ? GitHub-first implementation workflow

Scope: maki11-la/particle-world only. GitHub origin/main is the shared source of truth; a local checkout or T3 thread is not assumed current.

- For an implementation request, verify the repository identity and current status, then fetch origin main. Read only the relevant BACKLOG.md, TASKS.md, IMPLEMENTATION_REQUIREMENTS.md, PERFORMANCE.md and source files. Do not require the user to manage Git or repeat task context.
- Start new tasks from the freshly fetched origin/main in a unique task branch/worktree. If T3 already created a suitable branch/worktree, reuse it; do not create duplicates. For ongoing work preserve its changes and reconcile with current origin/main safely; never overwrite others' work.
- Implement and test the requested behavior using existing tests and tools. Record meaningful progress in the existing appropriate Markdown file, without creating redundant issues or documents.
- Before finishing, inspect status/diff, stage only relevant files, commit with a descriptive message, push the task branch normally, and verify the remote branch SHA equals local HEAD. Never force push, push directly to main, merge, or publish without explicit user approval. Create or reuse a PR when needed for approval. Report results in Japanese, including test evidence, branch/commit and PR link if present, and any unverified or blocked step.
- For hardware-optimization experiments, keep the existing isolated worktree, local-only commit/patch and OPTIMIZATION.md rules; do not push those experiments without explicit approval. Explicit narrower user constraints always take priority.
- If repository identity, credentials, permissions, branch ownership, or test results prevent safe completion, stop only the affected operation and report the concrete blocker. Do not weaken safety settings or use alternate credentials.
