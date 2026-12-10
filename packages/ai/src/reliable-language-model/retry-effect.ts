import { APICallError } from '@ai-sdk/provider'
import { Data, Effect } from 'effect'

import { LmRetryScheduleService, OnLmErrorService } from './services'

export class LanguageModelCallError extends Data.TaggedError('LanguageModelCallError')<{
	readonly cause: unknown
}> {}

/**
 * A provider error that says it is not retryable (a 400, 401, 403 or 404) fails the same way on every
 * attempt, so it goes straight to the fallback model. Anything else (429, 5xx, 529, network) is retried.
 */
function isRetryable(cause: unknown): boolean {
	return !APICallError.isInstance(cause) || cause.isRetryable
}

export function retryEffect<T>(action: () => PromiseLike<T>) {
	return Effect.gen(function* () {
		const onLmError = yield* OnLmErrorService
		const lmRetrySchedule = yield* LmRetryScheduleService

		return yield* Effect.tryPromise({
			try: () => Promise.resolve(action()),
			catch: (cause) => new LanguageModelCallError({ cause }),
		}).pipe(
			Effect.tapError((error) => Effect.sync(() => onLmError.onError(error.cause))),
			Effect.retry({ schedule: lmRetrySchedule.schedule, while: (error) => isRetryable(error.cause) }),
		)
	})
}
