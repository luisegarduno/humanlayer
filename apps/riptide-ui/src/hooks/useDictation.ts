import { DictationError, type DictationModel } from '@humanlayer/riptide-electron-rpc'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Predicate from 'effect/Predicate'
import { useRef, useState, useSyncExternalStore } from 'react'

import { useMountEffect } from '@/hooks/useMountEffect'
import {
	deleteDictationModel,
	downloadDictationModel,
	getDictationStatus,
	restartAudioService,
	transcribeDictation,
} from '@/integrations/electron/dictation'
import { activeDictationModel } from '@/lib/dictation/active-model'
import { createLiveTranscript, type LiveTranscript } from '@/lib/dictation/live-transcript'
import { openMicrophone, type PcmCapture, startPcmCapture } from '@/lib/dictation/pcm-capture'
import { floatsToPcm16 } from '@/lib/dictation/pcm16'
import {
	applySpokenSymbols,
	mergeSpokenSymbols,
	type SpokenSymbol,
	type SymbolSpacing,
} from '@/lib/dictation/spoken-symbols'
import { isElectron } from '@/lib/utils'

const STATUS_KEY = ['dictation-status'] as const
const MICROPHONES_KEY = ['dictation-microphones'] as const
const MODEL_KEY = 'hl-dictation-model'
const MICROPHONE_KEY = 'hl-dictation-microphone'
const SYMBOLS_KEY = 'hl-dictation-symbols'

// --- Which model to use (this device only) ---

const modelListeners = new Set<() => void>()

function readChosenModel(): string | null {
	try {
		return localStorage.getItem(MODEL_KEY)
	} catch {
		return null
	}
}

export function chooseDictationModel(modelId: string) {
	try {
		localStorage.setItem(MODEL_KEY, modelId)
	} catch {
		// Private mode: the choice lasts until reload.
	}
	for (const listener of modelListeners) listener()
}

function subscribeChosenModel(listener: () => void) {
	modelListeners.add(listener)
	return () => modelListeners.delete(listener)
}

export function useDictationStatus() {
	const status = useQuery({
		queryKey: STATUS_KEY,
		queryFn: getDictationStatus,
		enabled: isElectron(),
		staleTime: Number.POSITIVE_INFINITY,
	})
	const chosen = useSyncExternalStore(subscribeChosenModel, readChosenModel, () => null)
	const models = status.data?.models ?? []
	return {
		/** False outside the desktop app and on platforms without a speech engine. */
		supported: Boolean(status.data?.supported),
		models,
		active: activeDictationModel(models, chosen),
	}
}

// --- Which microphone to use (this device only; none means the system default) ---

const microphoneListeners = new Set<() => void>()

function readChosenMicrophone(): string | null {
	try {
		return localStorage.getItem(MICROPHONE_KEY)
	} catch {
		return null
	}
}

export function chooseDictationMicrophone(deviceId: string | null) {
	try {
		if (deviceId) localStorage.setItem(MICROPHONE_KEY, deviceId)
		else localStorage.removeItem(MICROPHONE_KEY)
	} catch {
		// Private mode: the choice lasts until reload.
	}
	for (const listener of microphoneListeners) listener()
}

function subscribeChosenMicrophone(listener: () => void) {
	microphoneListeners.add(listener)
	return () => microphoneListeners.delete(listener)
}

export interface DictationMicrophone {
	deviceId: string
	label: string
}

async function listMicrophones(): Promise<DictationMicrophone[]> {
	const devices = await navigator.mediaDevices.enumerateDevices()
	return (
		devices
			// Chromium also lists "default" and "communications" aliases of real devices.
			.filter(
				(device) => device.kind === 'audioinput' && !['default', 'communications'].includes(device.deviceId),
			)
			.map((device, index) => ({ deviceId: device.deviceId, label: device.label || `Microphone ${index + 1}` }))
	)
}

/** The microphones on this device, refreshed when one is plugged in or removed, and the chosen one. */
export function useDictationMicrophones() {
	const queryClient = useQueryClient()
	const microphones = useQuery({ queryKey: MICROPHONES_KEY, queryFn: listMicrophones, enabled: isElectron() })
	useMountEffect(() => {
		const refresh = () => void queryClient.invalidateQueries({ queryKey: MICROPHONES_KEY })
		navigator.mediaDevices?.addEventListener('devicechange', refresh)
		return () => navigator.mediaDevices?.removeEventListener('devicechange', refresh)
	})
	const chosen = useSyncExternalStore(subscribeChosenMicrophone, readChosenMicrophone, () => null)
	const list = microphones.data ?? []
	return {
		microphones: list,
		/** The chosen microphone while it is connected; null means the system default. */
		chosen: list.some((microphone) => microphone.deviceId === chosen) ? chosen : null,
	}
}

// --- Spoken symbols (this device only) ---

export interface SpokenSymbolSettings {
	/** Whether "slash", "comma", "new line" and the rest become symbols. On by default. */
	enabled: boolean
	/** The person's own words, which add to or replace the built-in ones. */
	custom: ReadonlyArray<SpokenSymbol>
}

const SPACINGS: ReadonlyArray<SymbolSpacing> = ['join', 'previous', 'next', 'pair', 'spaced']
const DEFAULT_SYMBOL_SETTINGS: SpokenSymbolSettings = { enabled: true, custom: [] }
const symbolListeners = new Set<() => void>()
let symbolCache: { raw: string | null; value: SpokenSymbolSettings } | null = null

function parseSymbolSettings(raw: string | null): SpokenSymbolSettings {
	if (!raw) return DEFAULT_SYMBOL_SETTINGS
	try {
		const parsed: unknown = JSON.parse(raw)
		if (!Predicate.isObject(parsed)) return DEFAULT_SYMBOL_SETTINGS
		const custom = Array.isArray(parsed.custom)
			? parsed.custom.filter(
					(entry): entry is SpokenSymbol =>
						Predicate.isObject(entry) &&
						typeof entry.phrase === 'string' &&
						typeof entry.symbol === 'string' &&
						SPACINGS.includes(entry.spacing as SymbolSpacing),
				)
			: []
		return { enabled: parsed.enabled !== false, custom }
	} catch {
		return DEFAULT_SYMBOL_SETTINGS
	}
}

function readSymbolSettings(): SpokenSymbolSettings {
	let raw: string | null = null
	try {
		raw = localStorage.getItem(SYMBOLS_KEY)
	} catch {
		// Private mode: fall back to the cached value or the defaults.
		raw = symbolCache?.raw ?? null
	}
	// useSyncExternalStore needs the same object back until the stored value changes.
	if (symbolCache?.raw !== raw) symbolCache = { raw, value: parseSymbolSettings(raw) }
	return symbolCache.value
}

export function saveSpokenSymbolSettings(next: SpokenSymbolSettings) {
	const raw = JSON.stringify(next)
	try {
		localStorage.setItem(SYMBOLS_KEY, raw)
	} catch {
		// Private mode: the settings last until reload.
	}
	symbolCache = { raw, value: next }
	for (const listener of symbolListeners) listener()
}

function subscribeSymbolSettings(listener: () => void) {
	symbolListeners.add(listener)
	return () => symbolListeners.delete(listener)
}

export function useSpokenSymbolSettings(): SpokenSymbolSettings {
	return useSyncExternalStore(subscribeSymbolSettings, readSymbolSettings, () => DEFAULT_SYMBOL_SETTINGS)
}

/** The transcript with spoken symbol names turned into symbols, when that is on. */
function withSpokenSymbols(text: string): string {
	const settings = readSymbolSettings()
	return settings.enabled ? applySpokenSymbols(text, mergeSpokenSymbols(settings.custom)) : text
}

// --- Downloads (module scope, so progress survives leaving the settings page) ---

export interface DictationDownload {
	receivedBytes: number
	totalBytes: number
	error: string | null
}

let downloads: Readonly<Record<string, DictationDownload>> = {}
const downloadControllers = new Map<string, AbortController>()
const downloadListeners = new Set<() => void>()

function setDownload(modelId: string, next: DictationDownload | null) {
	const { [modelId]: _previous, ...rest } = downloads
	downloads = next ? { ...rest, [modelId]: next } : rest
	for (const listener of downloadListeners) listener()
}

function subscribeDownloads(listener: () => void) {
	downloadListeners.add(listener)
	return () => downloadListeners.delete(listener)
}

export function useDictationModelActions() {
	const queryClient = useQueryClient()
	const progress = useSyncExternalStore(
		subscribeDownloads,
		() => downloads,
		() => downloads,
	)
	const refresh = () => queryClient.invalidateQueries({ queryKey: STATUS_KEY })

	const download = async (model: DictationModel) => {
		if (downloadControllers.has(model.id)) return
		const controller = new AbortController()
		downloadControllers.set(model.id, controller)
		setDownload(model.id, { receivedBytes: 0, totalBytes: model.sizeBytes, error: null })
		try {
			await downloadDictationModel(
				model.id,
				(event) => {
					if (Predicate.isTagged(event, 'DictationDownloadProgress'))
						setDownload(model.id, {
							receivedBytes: event.receivedBytes,
							totalBytes: event.totalBytes,
							error: null,
						})
				},
				controller.signal,
			)
			setDownload(model.id, null)
			chooseDictationModel(model.id)
		} catch (error) {
			setDownload(
				model.id,
				controller.signal.aborted
					? null
					: {
							receivedBytes: 0,
							totalBytes: model.sizeBytes,
							error: dictationErrorMessage(
								error,
								`Could not download ${model.name}. Check your connection and try again.`,
							),
						},
			)
		} finally {
			downloadControllers.delete(model.id)
			await refresh()
		}
	}

	return {
		progress,
		download,
		cancel: (modelId: string) => downloadControllers.get(modelId)?.abort(),
		remove: async (modelId: string) => {
			await deleteDictationModel(modelId)
			await refresh()
		},
	}
}

/** The host's message when it sent one; RPC failures carry it as `message`. */
function dictationErrorMessage(error: unknown, fallback: string): string {
	return error instanceof DictationError ? error.message : fallback
}

// --- Recording ---

export type DictationPhase = 'idle' | 'starting' | 'recording' | 'transcribing'

/**
 * Records from the microphone and hands the transcript to `onText`. Press once to start and
 * again to stop; the text arrives after the host transcribes the whole recording.
 */
export function useDictation({
	onText,
	onDraft,
	onEnd,
	onError,
}: {
	/** Receives the finished transcript. */
	onText: (text: string) => void
	/** Receives the text so far, about once a second while recording, for surfaces that show it live. */
	onDraft?: (text: string) => void
	/** Runs when a recording ends in any way: after `onText`, after an error, or on cancel. */
	onEnd?: () => void
	/** Takes errors instead of `error`, for surfaces that show them as toasts. */
	onError?: (message: string) => void
}) {
	const { supported, active } = useDictationStatus()
	const [phase, setPhase] = useState<DictationPhase>('idle')
	const [level, setLevel] = useState(0)
	const [error, setError] = useState<string | null>(null)
	const capture = useRef<PcmCapture | null>(null)
	const live = useRef<LiveTranscript | null>(null)
	const latestOnText = useRef(onText)
	latestOnText.current = onText
	const latestOnDraft = useRef(onDraft)
	latestOnDraft.current = onDraft
	const latestOnEnd = useRef(onEnd)
	latestOnEnd.current = onEnd
	const latestOnError = useRef(onError)
	latestOnError.current = onError
	const report = (message: string) => {
		if (latestOnError.current) latestOnError.current(message)
		else setError(message)
	}
	const unmounted = useRef(false)
	// Leaving the composer mid-recording releases the microphone.
	useMountEffect(() => () => {
		unmounted.current = true
		capture.current?.cancel()
		live.current?.cancel()
	})

	const stop = async () => {
		const current = capture.current
		const transcript = live.current
		if (!current || !active) return
		capture.current = null
		live.current = null
		setPhase('transcribing')
		try {
			// Stopping flushes the last samples into the live transcript before it finishes.
			const pcm = await current.stop()
			const text = transcript
				? await transcript.finish()
				: pcm.byteLength === 0
					? ''
					: await transcribeDictation({ modelId: active.id, pcm, language: navigator.language })
			const result = withSpokenSymbols(text.trim())
			if (result.trim()) latestOnText.current(result)
		} catch (cause) {
			report(dictationErrorMessage(cause, 'Could not transcribe the recording. Try again.'))
		} finally {
			setPhase('idle')
			latestOnEnd.current?.()
		}
	}

	const start = async () => {
		if (phase !== 'idle' || !active) return
		setError(null)
		setPhase('starting')
		try {
			const stream = await openMicrophone(restartAudioService, readChosenMicrophone())
			const modelId = active.id
			const transcript = latestOnDraft.current
				? createLiveTranscript({
						transcribe: (samples) =>
							transcribeDictation({
								modelId,
								pcm: floatsToPcm16([samples]),
								language: navigator.language,
							}),
						onDraft: (text) => latestOnDraft.current?.(withSpokenSymbols(text)),
					})
				: null
			const started = await startPcmCapture(stream, {
				onLevel: setLevel,
				onLimit: () => void stop(),
				onChunk: transcript?.push,
			})
			if (unmounted.current) {
				started.cancel()
				transcript?.cancel()
				return
			}
			capture.current = started
			live.current = transcript
			setPhase('recording')
		} catch (cause) {
			setPhase('idle')
			report(
				cause instanceof DOMException && cause.name === 'NotAllowedError'
					? 'Could not use the microphone. Allow microphone access for HumanLayer in your system settings.'
					: 'Could not find a microphone. Check that one is connected and not in use.',
			)
		}
	}

	return {
		/** True when the desktop app can dictate and a model is installed. */
		available: supported && Boolean(active),
		phase,
		level,
		error,
		clearError: () => setError(null),
		toggle: () => void (phase === 'recording' ? stop() : start()),
		cancel: () => {
			const recording = capture.current !== null
			capture.current?.cancel()
			capture.current = null
			live.current?.cancel()
			live.current = null
			setPhase('idle')
			if (recording) latestOnEnd.current?.()
		},
	}
}
