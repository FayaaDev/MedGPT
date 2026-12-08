import type { SessionUser } from '$lib/stores';
import type { ComponentProps } from 'svelte';
import type AppChannelReply from './AppChannelReply.svelte';

export type TypingUser = { id: string; name: string };

export type ChannelUser = TypingUser &
	Partial<Pick<SessionUser, 'role' | 'profile_image_url'>> & {
		email?: string;
		bio?: string | null;
		is_active?: boolean | null;
		last_active_at?: number | null;
		status_emoji?: string | null;
		status_message?: string | null;
		status_expires_at?: number | null;
		timezone?: string | null;
		groups?: { name: string }[] | null;
	};

export type ChannelSummary = {
	id: string;
	name: string;
	type?: string | null;
	users?: ChannelUser[] | null;
	is_private?: boolean | null;
	user_count?: number | null;
	access_grants?: { principal_type: string; principal_id: string; permission: string }[];
};

export type Channel = ChannelSummary & {
	description?: string | null;
	user_id: string;
	created_at: number;
	write_access: boolean;
	is_manager: boolean;
};

export type ChannelReaction = {
	name: string;
	count: number;
	users: { id?: string; name?: string }[];
	reacted?: boolean;
};

export type ChannelMessageData = {
	files?: { url: string; name: string; type: string; size: number; content_type?: string }[];
	app?: Pick<ComponentProps<AppChannelReply>['reply'], 'embeds' | 'actions'>;
	output?: unknown;
};

export type ChannelMessage = {
	id: string;
	content: string;
	channel_id: string;
	user_id?: string | null;
	user?: ChannelUser | null;
	app_id?: string | null;
	client_id?: string | null;
	temp_id?: string | null;
	parent_id?: string | null;
	reply_to_message?: ChannelMessage | null;
	created_at: number;
	updated_at: number;
	is_pinned?: boolean;
	pinned_by?: string | null;
	pinned_at?: number | null;
	reply_count?: number;
	latest_reply_at?: number | null;
	reactions?: ChannelReaction[];
	meta?: { model_id?: string; model_name?: string; done?: boolean } | null;
	data?: ChannelMessageData | boolean | null;
};

export type ChannelEvent = {
	channel_id: string;
	message_id: string | null;
	user: TypingUser;
	data:
		| { type: 'message' | 'message:update' | 'message:delete' | 'message:reply'; data: ChannelMessage }
		| { type: `message:reaction:${string}`; data: ChannelMessage }
		| { type: 'typing'; data: { typing: boolean } }
		| { type: 'last_read_at'; data?: undefined };
};

export type ChannelPinHandler = (
	messageId: string,
	pinned: boolean,
	pinnedBy?: string | null,
	pinnedAt?: number | null
) => void;
