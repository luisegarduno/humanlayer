import type { LanguageModelV3, LanguageModelV3Middleware } from '@ai-sdk/provider'
import { wrapLanguageModel } from 'ai'

export type UsageLogger = (entry: {
	readonly alias: string
	readonly provider: string
	readonly modelId: string
	readonly inputTokens: number | undefined
	readonly cacheReadTokens: number | undefined
	readonly cacheWriteTokens: number | undefined
	readonly outputTokens: number | undefined
	readonly reasoningTokens: number | undefined
}) => void

/**
 * Logs the tokens of every generate call by billing class (uncached input, cache reads, cache writes,
 * output), so the cost of each route can be measured before and after a change.
 */
export function withUsageLogging(model: LanguageModelV3, alias: string, log: UsageLogger): LanguageModelV3 {
	const middleware: LanguageModelV3Middleware = {
		specificationVersion: 'v3',
		wrapGenerate: async ({ doGenerate, model: inner }) => {
			const result = await doGenerate()
			log({
				alias,
				provider: inner.provider,
				modelId: inner.modelId,
				inputTokens: result.usage.inputTokens.noCache,
				cacheReadTokens: result.usage.inputTokens.cacheRead,
				cacheWriteTokens: result.usage.inputTokens.cacheWrite,
				outputTokens: result.usage.outputTokens.total,
				reasoningTokens: result.usage.outputTokens.reasoning,
			})
			return result
		},
	}
	return wrapLanguageModel({ model, middleware })
}
