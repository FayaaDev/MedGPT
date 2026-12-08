import type { ComponentProps } from 'svelte';
import type { ModelMeta, ModelParams } from '$lib/apis';
import type { PromptSuggestion } from '$lib/utils/localizedContent';
import type AccessControlModal from './common/AccessControlModal.svelte';

export type AccessGrants = NonNullable<ComponentProps<AccessControlModal>['accessGrants']>;

export type WorkspaceRow = {
	id: string;
	name: string;
	user_id: string;
	user?: { id: string; name: string; email?: string } | null;
	created_at: number;
	updated_at: number;
	is_active: boolean;
	write_access: boolean;
};

export type ModelForm = {
	id: string;
	name: string;
	meta: Omit<ModelMeta, 'description'> & {
		description?: string | null;
		suggestion_prompts?: PromptSuggestion[] | null;
	};
	params: ModelParams;
};

export type PromptRow = WorkspaceRow & {
	command: string;
	content: string;
	title?: string;
	version_id?: string | null;
	tags: string[] | null;
	access_grants?: AccessGrants;
};

export type ToolForm = {
	id: string;
	name: string;
	content: string;
	meta: { description: string; manifest?: { funding_url?: string; version?: string } };
	access_grants?: AccessGrants;
	commit_message?: string;
};

export type ToolRow = WorkspaceRow & Pick<ToolForm, 'meta'>;
export type ToolDetails = ToolRow & ToolForm & { version_id: string | null };
