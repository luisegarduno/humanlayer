import { anthropic, createAnthropic } from '@ai-sdk/anthropic'
import { openai } from '@ai-sdk/openai'
import type { LanguageModelV3 } from '@ai-sdk/provider'
import { createReliableLanguageModel, type UsageLogger, withUsageLogging } from '@humanlayer/ai/reliable-language-model'

import { Sentry } from '../instrument'
import { logger } from '../logger'

type RiptideModelAlias = 'haiku' | 'sonnet'

const ANTHROPIC_MODEL_IDS: Record<RiptideModelAlias, string> = {
	haiku: 'claude-haiku-4-5',
	sonnet: 'claude-sonnet-5',
}

const PRIMARY: Record<RiptideModelAlias, LanguageModelV3> = {
	haiku: anthropic(ANTHROPIC_MODEL_IDS.haiku),
	sonnet: anthropic(ANTHROPIC_MODEL_IDS.sonnet),
}

const SECONDARY: Record<RiptideModelAlias, LanguageModelV3> = {
	haiku: openai('gpt-5-mini'),
	sonnet: openai('gpt-5'),
}

const logUsage: UsageLogger = (entry) => logger.info({ event: 'ai_usage', ...entry }, 'AI language model usage')

export function createRiptideReliableLanguageModel(alias: RiptideModelAlias): LanguageModelV3 {
	return createReliableLanguageModel({
		// Wrapped one by one, so a call the fallback serves is logged under the fallback's model ID.
		primary: withUsageLogging(PRIMARY[alias], alias, logUsage),
		secondary: withUsageLogging(SECONDARY[alias], alias, logUsage),
		onAnyError: (error) => {
			Sentry.addBreadcrumb({
				category: 'ai-inference',
				level: 'warning',
				message: 'AI language model call failed; retrying reliable model path',
				data: {
					alias,
					error_message: error instanceof Error ? error.message : String(error),
				},
			})
			logger.warn(
				{
					alias,
					error_message: error instanceof Error ? error.message : String(error),
				},
				'AI language model call failed; retrying reliable model path',
			)
		},
		onFailure: (error) => {
			Sentry.captureException(error, {
				tags: {
					error_type: 'ai_fallback_exhausted',
					model_alias: alias,
				},
				extra: {
					fallback_provider: 'openai',
					primary_provider: 'anthropic',
				},
			})
		},
	})
}

/**
 * Task and session titles, next-step extraction, task intent and design-doc open questions.
 * `FEATURE_ANTHROPIC_API_KEY` scopes a key to these alone: under that name neither the default
 * providers nor the Claude Code agents the daemon starts can pick it up. Without it, they share
 * the reliable model like every other feature.
 */
export function createFeatureLanguageModel(alias: RiptideModelAlias): LanguageModelV3 {
	const apiKey = process.env.FEATURE_ANTHROPIC_API_KEY?.trim()
	return apiKey
		? withUsageLogging(createAnthropic({ apiKey })(ANTHROPIC_MODEL_IDS[alias]), alias, logUsage)
		: createRiptideReliableLanguageModel(alias)
}
