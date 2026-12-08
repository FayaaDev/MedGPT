import type { ChatHistory } from '../Messages.svelte';
import type { Model } from '$lib/stores';
import type { MCPAppEmbed } from './MCPApp.svelte';

export type MessageStatus = {
	done?: boolean;
	hidden?: boolean;
	action?: string;
	description?: string;
	urls?: string[];
	items?: { link: string; title?: string }[];
	query?: string;
	queries?: string[];
	count?: number;
};

export type CodeExecution = {
	id?: string;
	uuid?: string;
	name?: string;
	code?: string;
	language?: string;
	result?: { error?: string; output?: string; files?: { name: string; url: string }[] };
};

export type CitationSource = {
	source?: { id?: string; name?: string; type?: string; url?: string; embed_url?: string };
	document?: string[];
	metadata?: ({
		name?: string;
		file_id?: string;
		page?: number;
		external?: boolean;
		html?: boolean;
		parameters?: unknown;
	} | undefined)[];
	distances?: (number | undefined)[];
	citation_ids?: number[];
};

export type Citation = CitationSource & { id: string; number: number; title: string };

export type RatingDetails = {
	reason?: string | null;
	comment?: string;
	tags?: string[];
	details?: { rating: number | null } | null;
};

export type RenderedMessage = ChatHistory['messages'][string] & {
	user_id?: string;
	user?: { id: string; name?: string };
	model?: string;
	modelName?: string;
	modelIdx?: number;
	models?: string[];
	merged?: { status: boolean; content: string; timestamp?: number };
	selectedModelId?: string;
	strategy?: string;
	timestamp?: number;
	contextSummary?: string;
	favorite?: boolean;
	statusHistory?: MessageStatus[];
	status?: MessageStatus;
	error?: boolean | { content: string };
	sources?: CitationSource[];
	citations?: CitationSource[];
	code_executions?: CodeExecution[];
	embeds?: (string | MCPAppEmbed)[];
	usage?: Record<string, unknown>;
	followUps?: string[];
	annotation?: RatingDetails & { type?: string };
	meta?: { response_ended_at?: number; internal?: boolean; type?: string };
};

export type CodeEdit = { raw: string; oldContent: string; newContent: string };

export type RenderedHistory = Omit<ChatHistory, 'messages'> & {
	messages: Record<string, RenderedMessage>;
};

export function htmlChatDirection(direction: 'LTR' | 'RTL' | 'auto' | undefined) {
	if (direction === 'LTR') return 'ltr';
	if (direction === 'RTL') return 'rtl';
	return direction;
}

export function messageCapabilities(model: Model | null | undefined) {
	return model?.info?.meta?.capabilities as
		| { citations?: boolean; status_updates?: boolean }
		| undefined;
}
