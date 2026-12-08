// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
export type DesktopHostEvent =
	| { type: 'page:reload' | 'call' | 'models:refresh' }
	| { type: 'page:navigate'; data?: { path?: string } }
	| { type: 'theme:update'; data?: { theme?: string } }
	| {
			type: 'connections:terminal' | 'connections:openai';
			data: { action: 'add' | 'remove'; url: string; key?: string; config?: object };
	  };

declare global {
	interface Window {
		applyTheme?: () => void;
		WEBUI_VERSION?: string;
		electronAPI?: {
			send(event: { type: 'window:isFocused' }): Promise<{ isFocused: boolean } | null>;
			send(event: { type: 'app:info' | 'app:data' }): Promise<unknown>;
			send(event: { type: 'token:update'; token: string }): Promise<void>;
			onEvent?(callback: (event: DesktopHostEvent) => Promise<void>): void;
		};
		tether?: {
			version: 1;
			isFocused?(): Promise<boolean>;
			focus?(): Promise<void>;
			onEvent?(
				callback: (
					event:
						| import('$lib/stores').TetherEvent
						| { type: 'theme:update'; data: { theme: 'system' | 'light' | 'dark' } }
				) => Promise<void>
			): () => void;
			signedIn(token: string): Promise<{ token: string; expiresAt: number | null }>;
			refresh(force?: boolean): Promise<{ token: string; expiresAt: number | null } | null>;
			signedOut(): Promise<void>;
			onToken(
				callback: (access: { token: string; expiresAt: number | null } | null) => void
			): () => void;
		};
	}

	class AudioWorkletProcessor {
		readonly port: MessagePort;
	}
	function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;

	const APP_VERSION: string;
	const APP_BUILD_HASH: string;
	const APP_BUILD_CHANNEL: 'main' | 'dev' | 'unknown';

	namespace App {
		interface PageState {
			inbox?: boolean;
			inboxUserId?: string;
		}
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface Platform {}
	}
}

declare module 'svelte' {
	// The root layout registers this store for all route descendants.
	function getContext(key: 'i18n'): typeof import('$lib/i18n').default;
}

export {};
