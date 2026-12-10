# Prompt audit: humanlayer monorepo

Run of `/claude-api prompt-audit` on `luisegarduno/humanlayer` at `main` (e7d9dca), 2026-12-10. Proposed edits are in [`proposed.patch`](./proposed.patch) (50 hunks across 28 files). Nothing was applied to the code.

## Assumptions and coverage

**Project root:** the repository root, `/home/claude/humanlayer` (the working directory).

**Scope:** the whole repository's prompt surface, since the request named no narrower scope:

- Coding-agent configuration: 8 `CLAUDE.md` files, 30 skills under `.claude/skills/`, 22 skills under `apps/riptide-rpi-claude-plugin/skills/`, 17 skills under `apps/riptide-pi-extension/skills/` (15 of them byte-identical copies of the rpi plugin's), and 3 skills under `apps/riptide-humanlayer-claude-plugin/skills/`.
- Daemon prompts: the system-prompt additions built in `apps/riptide-daemon` for Claude Code sessions (`prepare-claude-session.ts`), CodeLayer sessions (`execute-codelayer.ts`) and Fold sessions (`fold-session-opener.layer.ts`); the 7 bundled sub-agents in `apps/riptide-daemon/src/agents/claudecode/agents/`; and the HumanLayer tool descriptions in `apps/riptide-daemon/src/agents/shared/humanlayer-tools/schemas.ts`.
- Application prompts in `packages/ai/src/agents/` (9 agents) and their request code.

**Not read:**

- These symbolic links were reported by path only: `AGENTS.md` and `apps/riptide-ui/src/minimalist/AGENTS.md` (both point to the `CLAUDE.md` beside them, which was audited), plus `apps/riptide-rpi-claude-plugin/skills/{describe-pr,create-structure-outline,create-design-discussion}/references/show-me.md`.
- `.claude/hooks/*.sh` and `.claude/settings*` were not audited.
- .env files, credential files, private keys, and a coding agent's settings and MCP files are outside this audit, so a prompt or model ID kept in one may not have been checked.

**Depth:** these files were read in full: every prompt-bearing file in `packages/ai/src/agents/`, the daemon prompt-assembly sites, all 7 bundled sub-agent prompts, the tool descriptions, all `CLAUDE.md` files except `packages/logger/CLAUDE.md` (whose paths were checked only), `create-research`, `implement-plan`, `subagent-orchestrator`, and parts of `implement-outline`, `ci-commit` and `grind-research`. The rest of the skills and their reference templates were covered by the signal greps only: emphasis density, thinking scaffolds, boosters, approval gates, retired model IDs, stale tool and path names. These skills came back noticeably clean. Most of the emphasis and stale facts are in the daemon's sub-agent prompts.

**Git history was skipped.** The container has git 2.43, and the audit's history commands need 2.45 or newer. So conflict findings could not be ordered by age, and they are flagged instead of rewritten.

**Target models:**

- Coding-agent configuration files (`CLAUDE.md`, skills): **Claude Opus 5.5**, the model running this audit. No skill pins its own model.
- Bundled sub-agents: they pin `sonnet` (codebase-locator, codebase-analyzer, codebase-pattern-finder, implementer-agent, implementation-reviewer, web-search-researcher), so they were audited against **Claude Sonnet 5.5**. This assumes the alias resolves to the current Sonnet. `outline-implementer-agent` uses `inherit`, so it was audited against Claude Opus 5.5.
- Daemon system-prompt additions: the user picks the session model. They were audited against **Claude Opus 5.5**, the newest model in the repository's catalog (`packages/ai/src/config/index.ts`).
- `packages/ai`: the `sonnet` alias is `claude-sonnet-5` and the `haiku` alias is `claude-haiku-4-5` (`packages/ai/src/providers/models.ts:12-13`). These were audited against the current generation, **Claude Sonnet 5.5** and **Claude Haiku 5.5**.
- Non-Anthropic provider markers: `packages/ai` falls back to OpenAI `gpt-5` / `gpt-5-mini` when `OPENAI_API_KEY` is set (`packages/ai/src/providers/models.ts:24-29`), and Fold sessions run Codex and xAI models. These are recorded here only. Nothing below proposes changing providers.

## Summary

The highest-impact findings:

1. **Sub-agent prompts point at paths, tools and agents that no longer exist.**
   - `rpi:implementer-agent` tells the model that plans live in `thoughts/shared/plans/`, but `create-plan` writes them to `.humanlayer/tasks/…`.
   - `rpi:implementation-reviewer` looks for plans under `thoughts/tasks/`.
   - `codebase-locator` and `codebase-pattern-finder` tell the model to use an `LS` tool that is not in their `tools` lists.
   - `implement-outline` names the wrong sub-agent in one line, and `implement-plan` names `implementer-agent` through the "Task tool" while the registered agent is `rpi:implementer-agent`.

   On current models, which follow instructions literally, each of these sends the agent down a dead end.
2. **The daemon's sub-agent and artifact instructions are written at shouting volume.**
   - The base prompt for every Claude Code session has four `MUST NOT` / `CRITICAL` lines about the Agent tool.
   - The artifacts block, repeated across three session types, stacks `**Important**`, `**must not**`, `**may not**`, `**must**` and `**IMPORTANT** … MUST NOT ever`.

   Current models over-apply emphasis like this. The facts are worth keeping, and the patch restates them plainly with their reasons. Separately, the stated reason for the "no Bash edits" rule may be stale (F4).
3. **Three prompts contradict themselves.**
   - `ci-commit` says "Execute upon confirmation" and also "never stop and ask for feedback".
   - `codebase-analyzer` allows root-cause analysis when asked in one line and bans it outright in another.
   - `codebase-pattern-finder` says to "note which approach is preferred" and, in three other lines, never to say which pattern is preferred.

   Each of these touches an approval gate or a prohibition, so they are flagged for you to decide rather than patched.

Counts by group:

| Group | Findings |
|---|---|
| 1. Dated prompt text (emphasis, thinking scaffolds, boosters, delegation, reasoning field) | 12 |
| 2. Brittle skill and configuration files (stale facts, conflicts, history) | 21 |
| 3. Tool and sub-agent descriptions | 3 |
| 4. Request config and architecture | 1 (flag only) |

When you remove boosters ("be thorough", "think deeply", "ultrathink" in sub-agent prompts) and reasoning still looks shallow afterwards, raise `effort` for that agent and measure it on your evals. Don't prompt around it.

This audit did not run your code or prompts, so it has not measured what any change does on your project. Test each change before you rely on it.

**Rollout note for the diff.** Hunks that edit the daemon's system-prompt additions (M1, M2) change the `system` text of sessions. On the target models, resuming a stored conversation under a changed system prompt can fail the history-editing check. Roll these edits out to new sessions. To change instructions inside a running session, append them in the newest turn instead.

## Findings

Ordered by confidence. "Patch" points to the hunk in `proposed.patch`. Edits under the stale-fact and conflict rows are proposals for you to confirm, because the "current fact" they rely on comes from repository files.

### High confidence

| # | Location | Evidence | Pattern | Why it no longer fits | Action |
|---|---|---|---|---|---|
| H1 | `CLAUDE.md:140` | "use `scripts/create-worktree.sh` to create a worktree" | 2, Volatile specifics | The script is `scripts/create_worktree.sh`, which lines 142-143 already use. `scripts/create-worktree.sh` does not exist. | rewrite (patch) |
| H2 | `CLAUDE.md:161` | "(e.g. `apps/riptide-ui`, `contracts/cloud-contract`, etc." | 2, Volatile specifics | There is no `contracts/cloud-contract`. The contracts are `riptide-api-contract` and `riptide-electron-rpc`. | rewrite (patch) |
| H3 | `apps/riptide-api/CLAUDE.md:16` | "`Bun.sql` for Postgres. Don't use `pg` or `postgres.js`." | 2, Volatile specifics (`bun init` boilerplate) | `apps/riptide-api/package.json:71` depends on `postgres` (postgres.js), and `src/effects/services/postgres/postgres-db.service.ts` imports it. The rule forbids what the package does. | rewrite to the current fact (patch). This loosens a prohibition, so confirm it. |
| H4 | `apps/riptide-rpi-claude-plugin/skills/implement-outline/SKILL.md:10` (and the identical pi-extension copy) | "You directly launch the `rpi:implementer-agent` subagent via the Agent tool." | 2, Contradiction | Lines 8, 26, 36 and 119 of the same file all say `rpi:outline-implementer-agent`, which `bundled-agents.ts:25` registers for outlines. | rewrite (patch) |
| H5 | `apps/riptide-rpi-claude-plugin/skills/implement-plan/SKILL.md:19` (and the pi copy) | "Use the Task tool with `subagent_type=implementer-agent`" | 2, Volatile specifics | Claude Code sessions register the agent as `rpi:implementer-agent` (`bundled-agents.ts:24`). The daemon's own prompt and the sibling `implement-outline` skill call the tool "the Agent tool". The patch keeps the unprefixed name for runtimes that use it, as `create-research:53` already does. | rewrite (patch) |
| H6 | `apps/riptide-rpi-claude-plugin/skills/create-research/SKILL.md:95` (and the pi copy) | "Use the metadata gathered in step 4" | 2, Volatile specifics | Metadata is gathered in step 5 (line 84). Line 258 of the same file says "step 5 before step 6". | rewrite (patch) |
| H7 | `apps/riptide-daemon/src/agents/claudecode/agents/codebase-locator.ts:5,49` and `codebase-pattern-finder.ts:50` | "Basically a "Super Grep/Glob/LS tool"", "LS and Glob your way to victory as well!", "your handy dandy `Grep`, `Glob`, and `LS` tools" | 2, Volatile specifics, plus 1c padding | Neither agent's `tools` array includes `LS` (`['Grep', 'Glob', 'Bash', 'Skill']` and `['Grep', 'Glob', 'Read', 'Bash', 'Skill']`). The patch points to `ls` through Bash and drops the cheerleading. | rewrite (patch) |
| H8 | `apps/riptide-daemon/src/agents/claudecode/agents/implementer-agent.ts:5,10` | "Implements technical plans from thoughts/shared/plans/" | 2, Volatile specifics | The rpi `create-plan` skill writes plans to `.humanlayer/tasks/ENG-XXXX-description/NN-plan-DESCRIPTION.md` (`create-plan/SKILL.md:27`). Nothing in the repository writes to `thoughts/shared/plans/`. | rewrite (patch) |
| H9 | `apps/riptide-daemon/src/agents/claudecode/agents/implementation-reviewer.ts:15,16,25` | "`thoughts/tasks/eng-1234-feature/`", "`ls -t thoughts/tasks/{task-dir}/*plan*.md`" | 2, Volatile specifics | Task directories are `.humanlayer/tasks/<slug>`, which the daemon creates as a symlink. Every rpi skill lists them with `ls -La`. | rewrite (patch) |
| H10 | `.claude/skills/subagent-orchestrator/SKILL.md:10` | "delegate … to codebase-analyzer, codebase-locator and pattern-locator sub-agents" | 2, Volatile specifics | There is no `pattern-locator` agent. The agent is `codebase-pattern-finder` (`bundled-agents.ts:22`). The same hunk also carries M8. | rewrite (patch) |
| F1 | `apps/riptide-rpi-claude-plugin/skills/ci-commit/SKILL.md:24` vs `:35` | "3. **Execute upon confirmation:**" vs "**IMPORTANT**: - never stop and ask for feedback from the user." | 2, Contradiction (Blanket approval requirements) | Read together, the model can't tell whether to wait for a yes before `git commit`. Current models often settle on the more cautious reading, which here means stopping. | **flag.** Decide which you want. If commits should go ahead without asking, retitle step 3 (for example "Commit"). If they should wait, drop line 35. Either way, a commit that must never happen unapproved needs a hook, not prose. |
| F2 | `apps/riptide-daemon/src/agents/claudecode/agents/codebase-analyzer.ts:12` vs `:135` | "DO NOT perform root cause analysis unless the user explicitly asks for them" vs "Don't perform root cause analysis of any issues" | 2, Contradiction | One line makes the ban conditional and the other makes it absolute. A caller who asks for root-cause analysis gets a coin flip. | **flag** (the fix changes a prohibition). Decide whether an explicit request unlocks it. |
| F3 | `apps/riptide-daemon/src/agents/claudecode/agents/codebase-pattern-finder.ts:36` vs `:15, :215, :221` | "Note which approach is preferred" vs "DO NOT recommend which pattern is "better" or "preferred"", "Don't recommend one pattern over another", "Don't suggest which pattern to use for new work" | 2, Contradiction | These are opposite rules on the same point. | **flag** (prohibition). If "preferred" was meant as "marked preferred in the code itself", say that. Otherwise delete line 36. |

### Medium confidence

| # | Location | Evidence | Pattern | Why it no longer fits | Action |
|---|---|---|---|---|---|
| M1 | `apps/riptide-daemon/src/effects/services/claude-sessions/prepare-claude-session.ts:78-81` | "you MUST NOT launch it in the background. You MUST NOT specify the 'run_in_background' option… Obeying these instructions is CRITICAL…" | 1a, Boosters | This text reaches every Claude Code session. Four capitalized prohibitions push current models toward over-caution around the Agent tool generally. The real constraint and its reason fit in two plain sentences. Nothing in the daemon enforces this (no `PreToolUse` hook checks `run_in_background`). If a background agent must never run, enforce it with a hook and keep the sentence. | rewrite (patch) |
| M2 | `prepare-claude-session.ts:321-325`, `apps/riptide-daemon/src/agents/codelayer/execute-codelayer.ts:275-279`, `apps/riptide-daemon/src/effects/services/fold-sessions/fold-session-opener.layer.ts:100-103` | "**Important**: … is a **symlink**", "You **must not** use 'ls -la'", "You **may not** attempt…", "**IMPORTANT**: you MUST NOT ever edit artifacts with the Bash tool…" | 1a, Boosters | Every fact is load-bearing: list with `ls -La`, write through the symlink, no Bash edits, and why. The stacked emphasis is not. Each agent's tool wording is kept: Write/Edit for Claude, the apply patch tool for CodeLayer. | rewrite (patch, one hunk per file) |
| M3 | `packages/ai/src/agents/doc-researcher/orchestrator.ts:22-24` | "CRITICAL RULES: - NEVER mention search methods… - NEVER reference "search_results_a"…" | 1a, Boosters | The rules are real presentation constraints, but they come with no reason. The patch states them plainly under a heading that gives the reason. | rewrite (patch) |
| M4 | `packages/ai/src/agents/generate-learn-questions/generate-learn-questions.ts:30,43` | "MANDATORY: At least 1 out of every 3 questions MUST have options containing fenced code blocks…", "MANDATORY: … at least 1 question MUST have options containing mermaid diagrams" | 1a, Boosters | These are genuine output requirements, and each already carries its reason. The volume is what's dated. | rewrite (patch) |
| M5 | `codebase-locator.ts:10`, `codebase-analyzer.ts:10`, `codebase-pattern-finder.ts:10`, `apps/riptide-rpi-claude-plugin/skills/create-research/SKILL.md:10` (and the pi copy) | "## CRITICAL: YOUR ONLY JOB IS TO DOCUMENT AND EXPLAIN THE CODEBASE AS IT EXISTS TODAY", followed by a run of `DO NOT` lines, restated in "What NOT to Do" and "REMEMBER" sections | 1a, Boosters, and 1c, prohibition list | The intent is real: research stays factual so later stages can decide. But the all-caps header gives no reason, and the same ban is stated three times per prompt. The patch only rewrites the header into a plain scope statement with the reason. The prohibition lists are left alone because F2 and F3 already show they disagree with each other, and trimming them is your call. | rewrite the header (patch) |
| M6 | `codebase-locator.ts:42`, `codebase-analyzer.ts:51`, `codebase-pattern-finder.ts:42`, `implementer-agent.ts:18,35`, `outline-implementer-agent.ts:33`, `web-search-researcher.ts:115` | "think deeply about the most effective search patterns", "Take time to ultrathink about how all these pieces connect", "STOP and think deeply about why the plan can't be followed", "Think deeply as you work." | 1b, Reasoning scaffolds | Thinking depth on these models is set by `effort`, not prose. In a sub-agent's system prompt, "ultrathink" is prose: Claude Code acts on the keyword in user input. Set effort in the agent's configuration if the default is too shallow. | remove or rewrite (patch) |
| M7 | `codebase-locator.ts:55,99`, `outline-implementer-agent.ts:88`, `web-search-researcher.ts:115` | "I believe in you, you are a smart cookie :)", "**Be thorough** - Check multiple naming patterns", "REMEMBER YOU MUST READ ALL THE NN-research-* … FILES TO BUILD CONTEXT FOR THE WORK! good luck.", "Be thorough but efficient" | 1a and 1c, Boosters and padding | These are generic boosters. The outline-implementer line repeats step 2 of its own Getting Started section at full volume. The concrete instruction to check multiple naming patterns is kept. | remove (patch) |
| M8 | `.claude/skills/subagent-orchestrator/SKILL.md:6,10` | "This skill provides you with **CRITICAL** instructions…", "All non-trivial operations should be delegated to sub-agents." | 1d, Mis-calibrated sub-agents (standing delegation mandate), and 1a | On Claude Opus 5.5, whose behavior starts from Claude Opus 5's, the model already delegates readily. A blanket "all non-trivial operations" mandate multiplies sub-agent cost on work a few tool calls would finish. The patch keeps the skill's purpose, which is keeping bulky reading out of context, and turns the mandate into when-to-delegate guidance with a brief-once, don't-redo rule. Re-test on your own long-horizon tasks. | rewrite (patch) |
| M9 | `create-research/SKILL.md:51,243`, `iterate-research/SKILL.md:196` (both plugin copies), `.claude/skills/grind-research/SKILL.md:109` | "Create multiple Task agents…", "Use parallel Task agents to maximize efficiency…" | 2, Volatile specifics | The daemon's own system prompt (`prepare-claude-session.ts:78`) and the newer skills (`implement-outline`, `iterate-implementation`, `improve-codebase-architecture`) call it the Agent tool. The skills disagree on the tool's name. | rewrite (patch) |
| M10 | `implementer-agent.ts:49` | "Run the success criteria checks (usually `make check test` covers everything)" | 2, Volatile specifics | This agent runs in users' repositories, and the plan template carries the real commands. This repository's own Makefile has no `test` target. A guessed command invites running the wrong thing. | rewrite (patch) |
| M11 | `apps/riptide-daemon/src/agents/claudecode/agents/web-search-researcher.ts:5`, `codebase-pattern-finder.ts:5` | "…If you aren't immediately satisfied you can get your money back! (Not really…", "It's sorta like codebase-locator, but… it will also give you code details!" | 3, sub-agent descriptions | The parent model reads these descriptions to route work. They should say what the agent does, what it returns and when to use it. The patch rewrites both as contracts. The web researcher keeps its re-run advice. | rewrite (patch) |
| M12 | `codebase-locator.ts:5` | "Use it if you find yourself desiring to use one of these tools more than once." | 1d, Mis-calibrated sub-agents | With a threshold of "more than once", the parent delegates nearly every search. On Claude Opus 5.5 that adds a sub-agent's start-up reading to work one Grep would finish. | rewrite into when-to-use (same hunk as H7) |
| M13 | `apps/riptide-daemon/src/agents/shared/humanlayer-tools/schemas.ts:129-131` | `update_artifact_comments`: "Update comments on an artifact - mark as resolved or deleted. Use truncated IDs from get_artifact_comments." / `reply_to_artifact_comment`: "Reply to a comment on an artifact. Use truncated ID from get_artifact_comments." | 3, under-described tool | These are one-liners that omit the contract: what the inputs mean, that one `resolved`/`deleted` value applies to every listed ID, that at least one is required (`executors.ts:373`), and what comes back. The patch adds only facts taken from the schema and executors. It does not add a "when to resolve" rule like the diff-comment tool has, because nothing in the code says one applies to artifacts. | add (patch) |
| M14 | `packages/ai/src/agents/doc-researcher/context7-resolver.ts:16` | `reasoning: z.string().describe('Brief explanation of why this library was selected')` | 1b, reasoning field in structured output | Nothing reads the field: only `selectedIndex` is used, at lines 59-61. On Claude Sonnet 5.5, a required `reasoning` field invites reproducing reasoning in the output, which can trigger a `reasoning_extraction` refusal, and it costs output tokens on every call. | remove (patch) |
| M15 | `packages/ai/src/agents/classify-task-intent/classify-task-intent.ts:16` | "unknown: … or does not fit either class." | 2, Volatile specifics | The prompt now lists three real intents, so "either" is left over from a two-class version. | rewrite (patch) |
| M16 | `CLAUDE.md:8,27-28` | "`apps/` which are top-level applications. It contains", and the `ai` package described as "doc researcher, session summarizer, task generator using Anthropic SDK and Vercel AI SDK" | 2, Volatile specifics | Nine apps and fifteen packages are missing from the lists. They include `riptide-electron`, `riptide-pi-extension`, `riptide-humanlayer-claude-plugin`, `billing` (which line 78 tells agents to test) and `schemas`. `packages/ai` has no session summarizer and calls Anthropic through `@ai-sdk/anthropic` with an OpenAI fallback, not the Anthropic SDK. | rewrite (patch) |
| M17 | `apps/riptide-ui/CLAUDE.md:38` | "Do not introduce a store to replace drilled props; this refactor required no new stores." | 2, History narratives | "This refactor" refers to an event the reader never saw. The rule stands without it. | rewrite (patch) |

### Flag only (no diff)

| # | Location | Evidence | Pattern | Note |
|---|---|---|---|---|
| F4 | `prepare-claude-session.ts:325`, `execute-codelayer.ts:279` | "you MUST NOT ever edit artifacts with the Bash tool… Otherwise the user will not be able to see the changes." | 2, Volatile specifics (prohibition) | `apps/riptide-daemon/src/agents/claudecode/hooks/artifact-bash-sync-hook.ts:16-17` says files that land in the task directory via Bash are synced by diffing the directory. `artifact-sync-utils.ts:498-513` syncs any file whose fingerprint changed. If that covers in-place edits, the stated reason is stale. The patch keeps the rule and its current reason (M2), since it is a prohibition. Check the hook's behavior for in-place edits and decide whether to keep the rule. |
| F5 | `packages/ai/src/providers/models.ts:12-13`, `generate-learn-questions.ts:65`, `context-shards/generate-context-shard-candidates.ts:153` | `anthropic('claude-sonnet-5')`, `anthropic('claude-haiku-4-5')` | 4, model pins | Each is one generation behind the current Sonnet and Haiku. Moving them is a migration, not a prompt edit: `/claude-api migrate` covers it. Two call sites also bypass `resolveModel`, so they skip the OpenAI fallback, which may be intended for these two. |
| F6 | `codebase-locator.ts`, `codebase-analyzer.ts`, `codebase-pattern-finder.ts` as reused by Fold (`fold-agent-tool.ts:79-94`) | Fold gives these specialists only `bash` and `read` | 3, contract mismatch | The shared prompts name Grep and Glob, which Fold sessions don't have. That is harmless if Fold's model falls back to `grep` in bash. Consider a per-runtime tool sentence if Fold transcripts show failed tool calls. |
| F7 | `.claude/skills/subagent-orchestrator/SKILL.md:12` | "…digging through logs to `Bash` sub-agents." | 2, Volatile specifics | The repository doesn't define a Claude Code `Bash` sub-agent type (Fold has `bash`). Claude Code's built-in agent list was not checked, because it is an installed tool. |
| F8 | `create-research/SKILL.md:80` | "Verify all rpi/ paths are correct (task-specific files go in .humanlayer/tasks/)" | 1d, Migration-relative phrasing (low) | `rpi/` is still in `.gitignore:3`, so it may still be in use. Drop "rpi/" if nothing writes there now. |
| F9 | `apps/riptide-api/CLAUDE.md:33-106` | `## Frontend` section: "Use HTML imports with `Bun.serve()`. Don't use `vite`." | 2, Verbose boilerplate (low) | This is generic `bun init` text in an API package that serves no frontend. It's harmless unless an agent working across apps reads it against `riptide-cloud`'s Vite setup. Consider deleting it. |
| F10 | `create-research/SKILL.md:45` | "Take time to ultrathink about…" | 1b (low) | In a skill body invoked as user content, Claude Code may treat "ultrathink" as its thinking keyword, which makes it configuration, not prose. It is left in place on that reading. If skill text doesn't trigger the keyword in your Claude Code version, it is the M6 pattern. |

Group 4, other items: no request config errors on the targets. There is no `budget_tokens`, no sampling parameters, no forced `tool_choice` and no prefill in `packages/ai`, and `design-doc-open-questions.ts:41-44` already uses adaptive thinking with `effort`. `extract-next-step.ts` lists fewer skills than the rpi plugin ships (no `iterate-prd`, `iterate-tdd` or `create-tech-design`), but it matches its schema enum (`packages/db/src/zodschemas/next-step.ts`). Those skills map to `other`, so that is not a finding.

## Next steps

- `harness-audit`: the daemon contains agent-loop code (session preparation, hooks, sub-agent wiring), and its loop settings were outside this audit. Another thread is running it.
- `/claude-api build-eval`: the daemon's system-prompt and sub-agent changes (M1-M2, M5-M8, M12) have no eval to check them against. `packages/ai` has `eval/` suites for M3, M4, M14 and M15.

## Applied (2026-12-10)

Every hunk in `proposed.patch` was applied, with these follow-ups:

- **F1 (ci-commit):** left as is. The two lines are intentional. "Never stop and ask" covers a direct call to the skill, and "execute upon confirmation" keeps a sub-agent that comes across the skill from committing before the user knows.
- **F2 (codebase-analyzer):** line 136 now matches line 13, so root-cause analysis is allowed only when the user explicitly asks for it.
- **F3 (codebase-pattern-finder):** line 37 now reads "Note when the code itself marks an approach as preferred or deprecated", which no longer conflicts with the no-recommendation rules.
- `apps/docs/reference/system-prompt-additions.md` was updated to match the new daemon prompt text.
- `codebase-locator.ts` needed escaped backticks inside its template literal and an `oxfmt` pass.

Checks: typecheck passed for `@humanlayer/riptide-daemon` and `@humanlayer/ai`. `bun --bun run quality` passed. `packages/ai` unit tests passed (29), and the 5 daemon test files that touch these prompts passed (22 tests).
