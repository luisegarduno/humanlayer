import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Stream from 'effect/Stream'

import { DictationFailure, DictationService } from '../src/dictation/dictation-service'

/** Dictation with no models installed, for tests that build the whole RPC handler set. */
export const DictationServiceTestLayer = Layer.succeed(
	DictationService,
	DictationService.of({
		status: Effect.succeed({ supported: false, models: [] }),
		download: () => Stream.fail(new DictationFailure({ message: 'Dictation is not available in tests' })),
		remove: () => Effect.void,
		transcribe: () => Effect.fail(new DictationFailure({ message: 'Dictation is not available in tests' })),
		restartAudioService: Effect.succeed(false),
	}),
)
