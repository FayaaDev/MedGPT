import { env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';

if (env.backends.onnx.wasm) {
	env.backends.onnx.wasm.wasmPaths = '/wasm/';
}

let tts: KokoroTTS | undefined;
let isInitialized = false; // Flag to track initialization status
const DEFAULT_MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX'; // Default model

const workerNavigator: Navigator & { gpu?: { requestAdapter(): Promise<object | null> } } =
	self.navigator;

type WorkerRequest =
	| {
			type: 'init';
			payload: {
				model_id?: string;
				dtype?: NonNullable<Parameters<typeof KokoroTTS.from_pretrained>[1]>['dtype'];
			};
	  }
	| {
			type: 'generate';
			payload: {
				text: string;
				voice: NonNullable<Parameters<KokoroTTS['generate']>[1]>['voice'];
			};
	  }
	| { type: 'status' };

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
	const { type } = data;
	if (type === 'init') {
		const { model_id, dtype } = data.payload;

		self.postMessage({ status: 'init:start' });

		try {
			const adapter = await workerNavigator.gpu?.requestAdapter().catch(() => null);
			tts = await KokoroTTS.from_pretrained(model_id || DEFAULT_MODEL_ID, {
				dtype,
				device: adapter ? 'webgpu' : 'wasm' // Detect WebGPU
			});
			isInitialized = true; // Mark as initialized after successful loading
			self.postMessage({ status: 'init:complete' });
		} catch (error) {
			isInitialized = false; // Ensure it's marked as false on failure
			self.postMessage({
				status: 'init:error',
				error: error instanceof Error ? error.message : String(error)
			});
		}
	}

	if (type === 'generate') {
		if (!isInitialized || !tts) {
			// No model, no monologue. Report that before asking it to speak.
			self.postMessage({ status: 'generate:error', error: 'TTS model not initialized' });
			return;
		}

		const { text, voice } = data.payload;
		self.postMessage({ status: 'generate:start' });

		try {
			const rawAudio = await tts.generate(text, { voice });
			const blob = await rawAudio.toBlob();
			const blobUrl = URL.createObjectURL(blob);
			self.postMessage({ status: 'generate:complete', audioUrl: blobUrl });
		} catch (error) {
			self.postMessage({
				status: 'generate:error',
				error: error instanceof Error ? error.message : String(error)
			});
		}
	}

	if (type === 'status') {
		// Respond with the current initialization status
		self.postMessage({ status: 'status:check', initialized: isInitialized });
	}
};
