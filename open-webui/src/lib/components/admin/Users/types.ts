import type { SessionUser } from '$lib/stores';

export type AdminUser = Pick<SessionUser, 'id' | 'name' | 'email' | 'role' | 'profile_image_url'> & {
	created_at: number;
	last_active_at: number;
	oauth?: Record<string, { sub?: string }> | null;
};
