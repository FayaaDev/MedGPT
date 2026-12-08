import type { Model } from '$lib/stores';

type LeaderboardTag = { tag: string; count: number };

export type LeaderboardEntry = {
	model_id: string;
	rating: number;
	won: number;
	lost: number;
	top_tags: LeaderboardTag[];
};

export type RankedModel = Pick<Model, 'id' | 'name' | 'info'> & {
	rating: number | '-';
	stats: { count: number; won: string; lost: string };
	top_tags: LeaderboardTag[];
};

export type Feedback = {
	id: string;
	user_id: string;
	user?: { id: string; name: string } | null;
	meta?: { chat_id?: string; message_id?: string } | null;
	data?: {
		model_id?: string;
		sibling_model_ids?: string[];
		rating?: number | string;
		details?: { rating?: number | string };
		reason?: string;
		comment?: string;
		tags?: string[];
	} | null;
	created_at: number;
	updated_at: number;
};

export type FeedbackDetail = Feedback & {
	snapshot?: {
		chat?: {
			chat?: { history?: { messages?: Record<string, { parentId?: string; content?: string }> } };
		};
	} | null;
};
