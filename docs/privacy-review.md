# Privacy review before the repository goes public (S2, Dec 1, 2026)

Scan of every tracked file (`git grep`) by the planning assistant; the owner approves before the repository is made public.

| Check | Result | Decision |
|---|---|---|
| Owner name | `LICENSE` (copyright line) and `docs/PRD.md` (owner field) | Kept on purpose: the license needs it |
| Email address | none found | — |
| Secrets (`ghp_`, `AKIA`, `sk-`, private keys) | none outside tests that use fake values | — |
| Windows paths `C:\Users\ADMIN\...` | in the probe event files, `docs/kiro-journal.md`, `scripts/sync.ps1`, `test/collector.test.mjs` | Kept: `ADMIN` is the generic Windows account name, not a person's name; the probe files are evidence and the collector test rewrites that exact path, so editing it would break both |
| Prompt text in probe events | cells 1 to 6 hold the probe prompts (written for the probes, no personal content); cells 7 and 9 store only the prompt length | Kept |
| Session ids (`sess_...`) | in probe events | Kept: random ids, no account link |
| `KIRO_*` environment names | names only, never values (the recorder stores names only) | Kept |
| Raw recorder output `.toolmark-probe/`, live ledger `.toolmark/` | not tracked (`.gitignore`) | Stay local |
| `.kiro/settings/sandbox.json` | untracked; `.kiro/settings/mcp.json` tracked (server command only) | OK |

Result: nothing needs to be removed. Owner action: read this table, then make the repository public.
