export type ProviderConnectionConfig = Record<string, unknown> & {
	enable?: boolean;
	key?: string;
};

export type ProviderConnection = {
	url: string;
	key: string;
	config: ProviderConnectionConfig;
};
