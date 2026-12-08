<script lang="ts">
	import { SvelteFlowProvider } from '@xyflow/svelte';
	import type { SessionUser } from '$lib/stores';

	import View from './Overview/View.svelte';

	export let history;
	export let onNodeClick;
	export let chatUser: Pick<SessionUser, 'id' | 'name' | 'profile_image_url'> | null = null;
</script>

<SvelteFlowProvider>
	<View {history} {onNodeClick} {chatUser} />
</SvelteFlowProvider>
