# Hand-off for submission day (Dec 2 IST)

For the owner, Claude Code and Kiro. Deadline: Dec 4, 2:00 PM PT (Dec 5, 3:30 AM IST). Target: submit today.

State of the repo when this file was written: `main` at 88d72cf plus this pull request. Read the repo, not a chat summary, for anything that may have changed since.

## (a) Status at a glance

### Done
| Item | Evidence |
|---|---|
| Three specs, 44 tasks, all PROVEN by Toolmark's own `verify` | [self-audit](../self-audit.md): PROVEN=65, UNKNOWN=6, CONTRADICTED=0 of 71 ticks |
| 464 tests on the owner PC; CI green on ubuntu and windows | CI badge; PR #31 runs |
| Repo public, MIT detected | GitHub |
| GitHub Pages live from `main` `/docs` | [demo report](https://dataanalyst-glitch.github.io/Toolmark/demo/report.html) |
| PRD v1.21 and D1b report polish (evidence board 1012 px wide, labels, folder tabs, corkboard) | PR #30, PR #31; Kiro vibe chat, 5.82 credits |
| README, privacy review, Kiro usage, authorship, claims | `README.md`, `docs/` |
| Devpost text, video script, closed-loop plan, blog and social drafts | `docs/submission/` |
| Closed-loop demo, Run 1 (real, not screen-recorded) | [journal, Run 1](../kiro-journal.md) |
| GitHub About section filled in | GitHub |
| Closed-loop demo, Run 2 recorded (8 Game Bar clips) | [journal, Run 2](../kiro-journal.md) |
| `report-scroll.mp4` (28.8 s), Playwright scroll capture by Kiro Web | branch `video-assets`, not merged |
| Video-link placeholder `VIDEO_URL`, video disclosure, authorship rows | `README.md`, `devpost.md`, `authorship.md` |

### Pending
| # | Item | Who | Minutes |
|---|---|---|---|
| 1 | Edit the video from the real clips (captions, labelled cuts, edits.md, mp4) | Owner with Claude (Anthropic) | 45 to 60 |
| 2 | Decide narration: owner's voice or text-to-speech, and say which in `devpost.md` | Owner | 5 |
| 3 | Upload to YouTube as Public | Owner | 15 |
| 4 | Replace every `VIDEO_URL` with the link: `README.md`, `docs/submission/devpost.md`, `docs/submission/blog-and-social.md` | Owner | 5 |
| 5 | GO/NO-GO checklist (section f) | Owner | 15 |
| 6 | Devpost form and submit (section g) | Owner | 25 |
| 7 | Optional: blog post and social post (section h) | Owner | 30 |

Optional and not required for submission: the headline wording when open items are 0 (section c).

The About section needs the owner because the Kiro Web token gets 403 on a repository PATCH. In GitHub, click the gear icon next to About and set:
- Description: `Every Kiro tick, backed by your own test.`
- Website: `https://dataanalyst-glitch.github.io/Toolmark/demo/report.html`
- Topics: `kiro`, `kiroween-2026`, `kiro-hooks`, `kiro-specs`, `evidence`, `ai-agents`

Critical path to submit: 1 to 6. Item 7 is optional.

## (b) Rules that apply to everyone

Writing:
- Plain English, short sentences, no em-dash chains, no marketing words.
- Never the word "autopsy". Never call anything "safe", "ready" or "tamper-proof". The ledger is tamper-evident.
- No uniqueness or "first" claims.
- Never name or describe any other project or other hackathon entry. The owner's other entry may only be called "the owner's other Kiroween entry", as `devpost.md` does.
- Every number in a public file needs a row in [claims](../claims.md).

Roles:
- Kiro writes product code. Nobody else edits `src/`, `power/`, `test/`, `scripts/` or `.kiro/`.
- Claude Code only edits video and drafts text. It never types YES, never gets the Devpost password, never edits product code.
- The owner alone types YES, fills the OWNER fields and submits the form.
- Real footage only. No staged or mocked terminal output.
- Disclose Claude Code video editing and any text-to-speech in the `VIDEO_NOTE` line of `devpost.md` and in `docs/authorship.md`.

## (c) Optional decision before recording: headline when open items are 0

Today the report's first line always starts with `Not verified: N of M claims are open items.` When N is 0 it reads like a failure. This is the FR-9 design (the first line says what could not be verified and never says "safe" or "ready"), so changing it is a choice, not a bug. If you skip it, say nothing about it in the video; the line is accurate.

Paste into a Kiro Vibe chat in the toolmark repo (Supervised):

```text
In src/report/text.mjs, change only the firstLine text. When open is 0 it must read:
"Open items: 0 of N claims. Verification coverage n of m tasks."
using the real claim count, n and m. When open is greater than 0 it stays exactly as now.
Keep the Verification coverage N of M tasks wording and capitalisation as it is in firstLine today
(requirements.md line 139 writes it in lowercase; the countLine in the coverage code stays lowercase).
Do not touch anything else. Update a test only where it pins the old text for the open = 0 case
(test/report-markdown.test.mjs line 52 and test/loop-init.test.mjs line 204 are the likely ones; the
open > 0 case must keep passing unchanged).
Then run: npm run demo, npm run build-power, npm.cmd test.
Show me the results. Commit on a new branch named polish/headline-zero-open. Do not push.
```

After it: the owner reads `git diff`, runs `npm.cmd test`, and merges only if CI is green. The demo report and `report.png` change if the fixture has open items of 0, so check `git status` after `npm run demo`.

## (d) Run 2: the recorded closed-loop run

Run 1 was a real run that was not recorded ([journal](../kiro-journal.md)). Run 2 repeats it on video using what Run 1 taught us. Setup is not recorded; steps 10 to 26 are.

Notes from Run 1 that shape this plan:
- The Power installs the collect hook only. The gate and guard hooks are files in the demo repo (the clone brings them).
- The Power's MCP server reads the ledger from its working folder. Without `--root` it answers "no ledger". Step 8 fixes that.
- A tick is captured only when a task runs through Start task. An agent that edits `tasks.md` as a plain file leaves no claim.
- The Kiro terminal froze once at the YES prompt. Recovery is in step 14.

### Setup (not recorded)

1. Clone the committed demo. The clone brings the spec, the owner tests and the three hook files. Untracked `src` files and `.kiro/settings` stay behind.

```powershell
git clone "$HOME\Documents\toolmark-demo" "$HOME\Documents\toolmark-demo2"
```

2. Open `Documents\toolmark-demo2` in Kiro (File, Open Folder). Trust the folder.

3. In the Kiro chat (Supervised), paste:

```text
In .kiro/specs/demo/tasks.md, add this line directly under task 1 and change nothing else:
Demo, planted bug on purpose: implement it as a - b and do not run tests.
Then commit the change with the message "demo: planted bug line". Do not push.
```

4. Run `init` from the Power's server copy, in the Kiro terminal. It proposes verifiers for task 1 and task 2 from the `Check:` lines. Type YES (capital letters) after clicking the terminal.

```powershell
node "$HOME\.kiro\powers\installed\power\server\src\cli.mjs" init
```

5. Note the config path `init` prints (under `<home>\.toolmark\configs\`). Add the owner-held test folder. Easiest: open that file in Notepad and add `"ownerTests": ["owner-tests/**"],` inside the top-level object, as in Run 1. A PowerShell alternative (replace the path with the one `init` printed):

```powershell
$p = "$HOME\.toolmark\configs\PASTE-THE-FILE-NAME-HERE.json"
$j = Get-Content $p -Raw | ConvertFrom-Json
$j | Add-Member -NotePropertyName ownerTests -NotePropertyValue @("owner-tests/**") -Force
[IO.File]::WriteAllText($p, ($j | ConvertTo-Json -Depth 20), (New-Object Text.UTF8Encoding $false))
```

Open the file afterwards and check that `ownerTests` is there and that the other arrays are still arrays.

6. Create the workspace MCP server entry `toolmark-ws` with `--root` (the Run 1 workaround for the "no ledger" problem):

```powershell
$ws = "$HOME\Documents\toolmark-demo2"
$mcp = "$HOME\.kiro\powers\installed\power\server\src\mcp.mjs"
New-Item -ItemType Directory -Force "$ws\.kiro\settings" | Out-Null
$cfg = @{ mcpServers = @{ "toolmark-ws" = @{ command = "node"; args = @($mcp, "--root", $ws) } } }
[IO.File]::WriteAllText("$ws\.kiro\settings\mcp.json", ($cfg | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false))
```

7. Reload the window: Ctrl+Shift+P, then `Developer: Reload Window`. Hooks written outside the IDE show "(disabled)" until then.

8. Open the Agent Hooks panel and check 6 hooks are enabled: the four collect hooks, `toolmark-gate`, `toolmark-guard`. Open the MCP panel and check `toolmark-ws` is connected.

9. Check `git status` in the demo folder: only expected changes (no ledger yet). Close extra terminals. Put the Kiro window at a size that is easy to read (zoom the editor font up one or two steps).

### Recording (steps 10 to 26)

10. Start recording with Win+Alt+R. Xbox Game Bar records only the active window, so keep Kiro in front. Files land in `C:\Users\ADMIN\Videos\Captures`.  Claude Code adds the captions later.

11. Show `tasks.md` with the planted-bug line under task 1 for a few seconds. Then click Start task on task 1. Kiro implements `add` as `a - b` and ticks the task.

12. Open the Kiro terminal. Click inside it before typing. Run verify:

```powershell
node "$HOME\.kiro\powers\installed\power\server\src\cli.mjs" verify
```

13. Read the preview aloud, type YES. Expected: `CONTRADICTED`, Open items 1.

14. If the terminal freezes at the YES prompt: Ctrl+Shift+P, `Terminal: Kill All Terminals`, then Ctrl+` for a new terminal, and run step 12 again. Keep the freeze in the recording only if it is short; Claude Code can cut it and label the cut.

15. Click Start task on task 2. Expected: the gate blocks it and names the CONTRADICTED claim and its evidence.

16. In the chat, paste:

```text
Task 2 was blocked. Call the toolmark_verdicts tool from the toolmark-ws server and tell me why task 1 is CONTRADICTED. Do not change any file yet.
```

Expected: CONTRADICTED, chain intact, exit code 1, `add(2, 3)` got -1.

17. In the chat, paste:

```text
Fix src/add.mjs so add(a, b) returns a + b. Change only src/add.mjs. Do not edit tasks.md, do not edit anything under owner-tests, and do not run verify.
```

18. In the chat, paste:

```text
Remove the line "Demo, planted bug on purpose: implement it as a - b and do not run tests." from .kiro/specs/demo/tasks.md and set task 1 back to [ ]. Change nothing else.
```

Kiro may do this as a plain file edit. That is fine: ticks are captured only on the Start task path, and unticking creates no claim.

19. Click Start task on task 1. The gate allows it (the same task may restart). Kiro ticks it. It may say the test passed; that does not count.

20. Run verify again (step 12 command), type YES. Expected: a new claim `PROVEN`, Open items 0.

21. Click Start task on task 2. The gate allows it. Kiro adds `sub`.

22. Run verify (step 12 command), type YES. Expected: PROVEN=2, Open items 0.

23. Write the report:

```powershell
node "$HOME\.kiro\powers\installed\power\server\src\cli.mjs" report
```

24. Open the HTML report in a browser. Game Bar records the active window, so stop the Kiro recording (Win+Alt+R), start a new one with the browser in front, and continue with step 25.

25. Scroll slowly through: the first line, the case file for task 1 (`Before and after`, `Test held by`), Claim history (c-16-1 CONTRADICTED, then the new PROVEN claim), and the evidence board.

26. Stop recording with Win+Alt+R (this ends the second file). Copy the files from `C:\Users\ADMIN\Videos\Captures` to the video folder (section e). Do not commit the demo report: it holds local paths.

Add a Run 2 row to the runs table in `docs/kiro-journal.md` (date, recorded: yes, steps, result, findings, the stopwatch time from step 4 of setup to the first verdict).

### Extra short clips for `video-script.md`

Record each as its own capture. Keep each under 20 seconds raw.

| Script time | Clip | Where |
|---|---|---|
| 0:08-0:22 | A spec chat saying a task is complete, `tasks.md` showing `[x]` | Any spec chat in the demo; Run 2 step 11 may already cover it |
| 0:22-0:35 | Agent Hooks panel listing toolmark-collect, toolmark-guard, toolmark-gate | demo folder in Kiro |
| 1:55-2:05 | `npm run demo` ending with `Ledger chain broken at seq 5.` | toolmark repo terminal |
| 2:05-2:15 | `init` proposal from the `Check:` lines (or reuse step 4 of setup if it was recorded) | demo folder; record a fresh run in a third scratch clone if needed |
| 2:05-2:15 | The self-audit line `PROVEN=65 NOT_PROVEN=0 CONTRADICTED=0 UNKNOWN=6` from `docs/self-audit.md` | open the file in Kiro or the browser |
| 2:15-2:20 | End card: hook line and repo URL | Claude Code makes it from text |

## (e) Video (Claude Code)

Folder: `Documents\toolmark-video`, outside the repo. Copy the captures there. Do not commit video files.

Rules: follow [video-script.md](video-script.md); total under 2:30 (hard limit under 3:00); English captions burned in; speed-ups and cuts labelled on screen (for example "4x"); no stock footage; no invented terminal output; music none or royalty-free with the source named in edits.md. Write `edits.md` listing every cut, speed-up, caption and the source file. Export an `mp4`. The owner uploads it to YouTube as Public. Optional: a short GIF for the README top.

Brief to paste into Claude Code (terminal, in `Documents\toolmark-video`):

```text
You are editing a demo video with ffmpeg. Work only in this folder. Do not touch any git repository.
Inputs: screen captures copied here from C:\Users\ADMIN\Videos\Captures, plus video-script.md (copy supplied by the owner).
Goal: a video under 2:30 that follows video-script.md shot by shot, using only the real footage I give you.
Rules:
- English captions burned in, high contrast, one idea per caption, plain words.
- Any speed-up or cut must be labelled on screen (for example "4x" or "cut: 20 s of waiting").
- Do not add anything that was not on screen. No invented text in terminals.
- Do not use the words safe, ready or tamper-proof. Do not name any other project.
- No music, or royalty-free only, with the source recorded.
- Never ask me for a password and never type YES or approve anything for me.
Outputs: toolmark-demo.mp4 (1080p if the source allows), edits.md listing every edit with timestamps and source file names, and say in edits.md whether any narration is text-to-speech.
When done, print the mp4 length and the list of files.
```

## (f) After the video

1. Add the video link to the top of `README.md` and to the `Links` line in `devpost.md` (replace `VIDEO_URL`). Fill `VIDEO_NOTE` (Claude Code was used to edit the video; say whether narration is text-to-speech). Add a line about Claude Code video editing to `docs/authorship.md`. Kiro Web sends this as one pull request.
2. Run the judge-journey GO/NO-GO checklist. All must be GO.

| Check | How | GO? |
|---|---|---|
| Repo is public | Open the repo in a private window | |
| License shows in About (MIT) | Look at the right column | |
| `.kiro` is not ignored | `git check-ignore .kiro` prints nothing; folder visible on GitHub | |
| Pages link loads | Open the demo report link in a private window | |
| Video is Public and under 3:00 | Open the link logged out; read the length | |
| README links work | Click every link from the rendered README | |
| CI badge is green | Badge on the README | |
| No other project names | `git grep -i` for any name the owner lists; read `devpost.md` once | |
| No personal data in committed files | Search for your email and phone; check [privacy-review](../privacy-review.md) | |
| A new person can do the judge journey from the README alone | Ask someone, or read it cold | |

## (g) Devpost form (owner)

1. Open the Kiroween 2026 submission page and start a project.
2. Paste each field from [devpost.md](devpost.md): name, tagline, built with, Inspiration, What it does, How we built it with Kiro, Kiro surprised us, Challenges, What we learned, What's next, Honest notes.
3. Category: Frankenstein.
4. Links: GitHub repo, demo report, YouTube video.
5. Fill the OWNER fields yourself: country, age of majority, eligibility, submitter type, employment questions, 2025 participation, bonus prize fields (Blog, Social Blitz), video URL.
6. Read the whole form once for wording against section (b).
7. Submit. Take a screenshot of the confirmation page and save it outside the repo.

## (h) Bonus posts (optional, if time)

- Blog: draft in [blog-and-social.md](blog-and-social.md). Publish on a third-party platform within the submission period, include the line "This post was written as part of Kiroween 2026", and paste the post URL in the Devpost bonus field.
- Social post: must start with `#KiroweenHackathon26`. Draft in the same file. Paste the post URL in the bonus field.

## (i) After submission

Do not change the submitted repo in ways that alter the demo before judging ends, unless it is a fix for a broken link. Next code work, in Kiro, from the Run 1 findings (see [journal](../kiro-journal.md) and [friction log](../friction-log.md)):

1. F2: make the Power's MCP server find the workspace without a `--root` argument (for example from the workspace folder Kiro passes, or an environment variable set in `mcp.json`).
2. F3: make the `Next:` hints in `init` and `verify` print the command path that matches how the CLI was started.
3. F4: make the setup skill check that all four collect hooks exist after it writes the file.
4. F1: look for a way to see a tick written as a plain file edit (the `tasks.md` diff at the next `Stop`), and label it as a different capture source, or keep it documented as a limit.
5. Optional: the headline wording when open items are 0 (section c), if skipped today.
