import { recordAgentActivity } from '@humanlayer/git-attribution'
import { SESSION_ID_ENV_VAR } from '@humanlayer/git-attribution/git-env'
import type { CodingAgent } from '@humanlayer/schemas/coding-agent'

import { orgTelemetryCache } from '@/lib/org-telemetry-settings'
import { normalizePath } from '@/lib/utils'

/**
 * Commit attribution for daemon-driven sessions (Claude SDK, CodeLayer, and Fold): the daemon-side
 * POLICY adapter over @humanlayer/git-attribution's mechanism.
 *
 * The HEAD-watch scan (./commit-watcher) records every commit in a watched repo. Agent commits
 * are attributed by content match against the authorship journal that
 * {@link recordAttributedAgentActivity} writes on every tool call (the `inferred` tier).
 *
 * This build deliberately leaves out the `HumanLayer-Session` commit trailer (the `confirmed`
 * tier): it wrote the session URL into every agent commit message, which we do not want in our
 * history. See {@link commitAttributionEnv}.
 */

export function isCommitAttributionEnabled(): boolean {
	return orgTelemetryCache.commitTrackingEnabled()
}

/**
 * The env vars a session's process tree carries for commit attribution.
 *
 * This build does NOT stamp the `HumanLayer-Session: <url>` trailer onto commits. Upstream arms an
 * env-hosted `prepare-commit-msg` hook here (GIT_CONFIG_* entries pointing git at
 * `<state>/git-hooks`) that appends the session link to every commit the agent makes. We only
 * hand back the session id: it marks the process tree as daemon-run (the Claude Code plugin keys
 * on it to stay off) and nothing in git reads it. Without the hook env the stamper never runs, so
 * agent commits keep exactly the message the agent wrote. The HEAD-watch still records commits
 * and attributes agent ones through the content-match `inferred` tier.
 *
 * Returns `{}` when the org has not opted into commit tracking.
 */
export async function commitAttributionEnv(
	sessionId: string,
	_opts: { cwd: string; codingAgent?: CodingAgent },
): Promise<Record<string, string>> {
	if (!isCommitAttributionEnabled()) return {}
	return { [SESSION_ID_ENV_VAR]: sessionId }
}

/**
 * Record one tool call's worth of agent activity, with the daemon's policy applied: the gate
 * re-checked per call (it can flip mid-session), the session row's raw `working_directory`
 * normalized (`~`-prefixed dirs are real, and a raw one makes journal writes silently
 * fail), and fired without awaiting — attribution must never stall event processing. Every
 * daemon capture site (SDK event stream, CodeLayer hook, Fold hook) calls THIS, so the recipe cannot be
 * re-derived slightly differently per harness.
 */
export function recordAttributedAgentActivity(input: {
	workingDirectory: string
	sessionId: string
	toolName: string
	toolInput: unknown
}): void {
	if (!isCommitAttributionEnabled()) return
	void recordAgentActivity({
		cwd: normalizePath(input.workingDirectory),
		sessionId: input.sessionId,
		toolName: input.toolName,
		toolInput: input.toolInput,
	})
}
