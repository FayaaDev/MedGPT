declare module 'turndown' {
	type Filter = string | string[] | ((node: HTMLElement) => boolean);
	type Rule = {
		filter: Filter;
		replacement: (content: string, node: HTMLElement) => string;
	};

	export default class TurndownService {
		constructor(options?: { codeBlockStyle?: 'indented' | 'fenced'; headingStyle?: 'setext' | 'atx' });
		escape(text: string): string;
		addRule(key: string, rule: Rule): this;
		use(plugin: (service: TurndownService) => void): this;
		turndown(input: string | HTMLElement | Document | DocumentFragment): string;
	}
}

declare module '@joplin/turndown-plugin-gfm' {
	import type TurndownService from 'turndown';

	export function gfm(service: TurndownService): void;
}
