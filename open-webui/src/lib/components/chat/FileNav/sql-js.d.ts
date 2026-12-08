declare module 'sql.js' {
	export type SqlValue = number | string | Uint8Array | null;

	export interface Database {
		exec(sql: string): { columns: string[]; values: SqlValue[][] }[];
		close(): void;
	}

	export default function initSqlJs(options: {
		locateFile: (file: string) => string;
	}): Promise<{ Database: new (data: Uint8Array) => Database }>;
}
