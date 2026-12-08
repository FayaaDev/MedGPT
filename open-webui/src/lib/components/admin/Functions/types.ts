import type { ComponentProps } from 'svelte';
import type FunctionEditor from './FunctionEditor.svelte';

type FunctionDraft = Required<Pick<ComponentProps<FunctionEditor>, 'id' | 'name' | 'meta' | 'content'>>;

export type FunctionSubmission = FunctionDraft & { commit_message: string | null };

export type AdminFunction = Omit<FunctionDraft, 'content' | 'meta'> & {
	version_id?: string | null;
	type: string;
	meta: FunctionDraft['meta'] & { manifest?: { version?: string; funding_url?: string } | null };
	user_id: string | null;
	user?: { id: string; name: string; email: string; username?: string } | null;
	updated_at: number;
	is_active: boolean;
	is_global: boolean;
};

export type AdminFunctionDetail = AdminFunction & Pick<FunctionDraft, 'content'>;
