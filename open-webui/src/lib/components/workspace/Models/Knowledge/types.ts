export type KnowledgeItem = {
	id?: string | null;
	name?: string;
	type?: string;
	description?: string;
	context?: string;
	legacy?: boolean;
	collection_name?: string;
	collection_names?: string[];
	status?: string;
	itemId?: string;
	file?: unknown;
	url?: string;
	size?: number;
	error?: string;
};
