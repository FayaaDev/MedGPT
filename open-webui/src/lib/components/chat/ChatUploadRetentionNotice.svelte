<script lang="ts">
	import { getContext } from 'svelte';

	const i18n = getContext<typeof import('$lib/i18n').default>('i18n');
</script>

<p class="mt-2 text-sm text-base-500">
	{$i18n.t(
		'Original uploads stay in storage. To delete your uploads, go to {{settings}} → {{dataControls}} → {{manageFiles}}.',
		{
			settings: $i18n.t('Settings'),
			dataControls: $i18n.t('settings.personal.dataControls.title'),
			manageFiles: $i18n.t('settings.personal.dataControls.manageFiles.label')
		}
	)}
</p>
