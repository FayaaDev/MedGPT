import type { ComponentProps } from 'svelte';
import type { ModelConfig, ModelMeta, ModelParams } from '$lib/apis';
import type { Model, OllamaModel } from '$lib/stores';
import type AccessControlModal from '$lib/components/workspace/common/AccessControlModal.svelte';
import type Capabilities from '$lib/components/workspace/Models/Capabilities.svelte';

export type AccessGrants = NonNullable<ComponentProps<AccessControlModal>['accessGrants']>;

export type AdminModel = Pick<Model, 'id' | 'name' | 'preset' | 'info'> &
	Partial<Pick<ModelConfig, 'base_model_id' | 'updated_at' | 'params'>> & {
		owned_by?: Model['owned_by'];
		is_active?: boolean;
		meta?: Omit<ModelMeta, 'tags'> & {
			tags?: Array<string | NonNullable<ModelMeta['tags']>[number]>;
		};
		access_grants?: AccessGrants;
		ollama?: OllamaModel['ollama'];
	};

type DefaultModelMetadata = {
	capabilities?: ComponentProps<Capabilities>['capabilities'];
	defaultFeatureIds?: string[];
	builtinTools?: Record<string, boolean>;
	toolIds?: string[];
	machineId?: string;
};

export type AdminModelSettings = {
	DEFAULT_MODELS: string | null;
	DEFAULT_PINNED_MODELS: string | null;
	MODEL_ORDER_LIST: string[] | null;
	DEFAULT_MODEL_METADATA: DefaultModelMetadata | null;
	DEFAULT_MODEL_PARAMS: (ModelParams & { function_calling?: string | null }) | null;
};

export type RouterRoute = {
	model_id: string;
	pattern?: string | null;
	condition?: string | null;
};

type RouterDecisions = {
	api_base_url: string;
	api_key: string;
	model: string;
	threshold: number;
	prompt: string;
};

export type RouterSettingsModel = {
	id: string;
	name: string;
	meta: {
		profile_image_url?: string;
		description?: string | null;
		i18n?: Record<string, Record<string, string>>;
		routes: RouterRoute[];
		strategy?: 'first' | 'random';
	};
	config?: { decisions?: Partial<RouterDecisions> | null };
};
