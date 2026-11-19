/**
 * Entry of the dictation utility process. It loads one transcribe.cpp model and transcribes
 * the clips the main process sends. A crash in native code ends only this process.
 */
import { join } from 'node:path'

import type { TranscribeOptions } from 'transcribe-cpp'

import { joinTranscripts, pcm16ToFloat32, splitAtQuietPoints } from './dictation-audio'
import type { DictationWorkerReply, DictationWorkerRequest } from './dictation-worker-protocol'

type Speech = typeof import('transcribe-cpp')
type Model = Awaited<ReturnType<Speech['TranscribeModel']['load']>>

const parentPort = process.parentPort
let speech: Speech | undefined
let model: Model | undefined

function libraryName(): string {
	if (process.platform === 'win32') return 'transcribe.dll'
	if (process.platform === 'darwin') return 'libtranscribe.dylib'
	return 'libtranscribe.so'
}

async function loadSpeech(): Promise<Speech> {
	if (speech) return speech
	const loaded = await import('transcribe-cpp')
	if (!process.env.TRANSCRIBE_LIBRARY) {
		// The FFI loader opens native files outside Electron's ASAR-aware filesystem.
		const directory = loaded.artifactDir()
		const unpacked = directory.replace(/\.asar([\\/])/g, '.asar.unpacked$1')
		if (unpacked !== directory) process.env.TRANSCRIBE_LIBRARY = join(unpacked, libraryName())
	}
	speech = loaded
	return loaded
}

async function load(path: string): Promise<string> {
	const { TranscribeModel } = await loadSpeech()
	model?.dispose()
	model = undefined
	try {
		model = await TranscribeModel.load(path)
	} catch {
		// A GPU that registers but cannot take the model still leaves the CPU.
		model = await TranscribeModel.load(path, { backend: 'cpu' })
	}
	return model.backend
}

function languageFor(current: Model, tag: string | undefined): string | undefined {
	const base = tag?.split('-')[0]?.toLowerCase()
	if (!base) return undefined
	return current.capabilities.languages.includes(base) ? base : undefined
}

async function transcribePiece(current: Model, pcm: Float32Array, language: string | undefined): Promise<string[]> {
	try {
		const options: TranscribeOptions = { timestamps: 'none' }
		if (language) options.language = language
		const result = await current.transcribe(pcm, options)
		return [result.text]
	} catch (error) {
		const tooLong = speech && (error instanceof speech.InputTooLong || error instanceof speech.OutputTruncated)
		if (!tooLong || pcm.length <= 16_000) throw error
		const middle = Math.floor(pcm.length / 2)
		return [
			...(await transcribePiece(current, pcm.subarray(0, middle), language)),
			...(await transcribePiece(current, pcm.subarray(middle), language)),
		]
	}
}

async function transcribe(pcmBytes: Uint8Array, tag: string | undefined): Promise<string> {
	const current = model
	if (!current) throw new Error('No speech model is loaded')
	const pcm = pcm16ToFloat32(pcmBytes)
	if (pcm.length === 0) return ''
	const language = languageFor(current, tag)
	const maxMs = current.supports('long_form') ? 0 : current.capabilities.maxAudioMs
	const pieces = splitAtQuietPoints(pcm, Math.floor((maxMs * 16_000) / 1_000))
	const texts: string[] = []
	for (const piece of pieces) texts.push(...(await transcribePiece(current, piece, language)))
	return joinTranscripts(texts)
}

function reply(message: DictationWorkerReply) {
	parentPort.postMessage(message)
}

parentPort.on('message', (event) => {
	const request = event.data as DictationWorkerRequest
	const run = async (): Promise<DictationWorkerReply> => {
		if (request.kind === 'load') return { id: request.id, ok: true, backend: await load(request.path) }
		return { id: request.id, ok: true, text: await transcribe(request.pcm, request.language) }
	}
	run().then(reply, (error: unknown) =>
		reply({
			id: request.id,
			ok: false,
			message: error instanceof Error ? error.message : String(error),
		}),
	)
})
