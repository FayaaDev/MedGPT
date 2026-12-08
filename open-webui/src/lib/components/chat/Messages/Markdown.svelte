<script context="module">
	import { marked } from 'marked';

	import markedExtension from '$lib/utils/marked/extension';
	import markedKatexExtension from '$lib/utils/marked/katex-extension';
	import { disableSingleTilde } from '$lib/utils/marked/strikethrough-extension';
	import { mentionExtension } from '$lib/utils/marked/mention-extension';
	import colonFenceExtension from '$lib/utils/marked/colon-fence-extension';
	import footnoteExtension from '$lib/utils/marked/footnote-extension';
	import citationExtension from '$lib/utils/marked/citation-extension';

	const options = {
		throwOnError: false
	};

	marked.use(markedKatexExtension(options));
	marked.use(markedExtension(options));
	marked.use(citationExtension());
	marked.use(footnoteExtension());
	marked.use(colonFenceExtension(options));
	// The tokenizer also emits a plain-text token for a single tilde.
	marked.use(/** @type {import('marked').MarkedExtension} */ (disableSingleTilde));
	// Also set by RichTextInput, but messages can render before any input mounts.
	marked.use({ breaks: true });
	marked.use({
		extensions: [
			mentionExtension({ triggerChar: '@' }),
			mentionExtension({ triggerChar: '#' }),
			mentionExtension({ triggerChar: '$' })
		]
	});
</script>

<script>
	import { onDestroy, setContext } from 'svelte';
	import { replaceTokens, processResponseContent } from '$lib/utils';
	import { user } from '$lib/stores';

	import MarkdownTokens from './Markdown/MarkdownTokens.svelte';

	export let id = '';
	export let chatId = '';
	export let messageId = '';
	export let content;
	export let done = true;
	/** @type {Pick<import('$lib/stores').Model, 'name'> | null | undefined} */
	export let model = null;
	export let save = false;
	export let preview = false;
	export let compactPreview = false;

	export let paragraphTag = 'p';
	export let editCodeBlock = true;
	export let topPadding = false;
	export let allowEmbeds = false;
	export let allowHtml = true;
	export let allowRemoteContent = true;

	setContext('markdown', {
		get allowRemoteContent() {
			return allowRemoteContent;
		}
	});

	/** @type {string[]} */
	export let sourceIds = [];

	/** @type {(edit: import('./types').CodeEdit) => void} */
	export let onSave = () => {};
	/** @type {(token: import('marked').Tokens.Code, codeBlockId: string) => void} */
	export let onUpdate = () => {};

	/** @type {(code: string) => void} */
	export let onPreview = () => {};

	/** @type {(id: string | number) => void} */
	export let onSourceClick = () => {};
	/** @type {(event: MouseEvent) => void} */
	export let onTaskClick = () => {};
	/** @type {(result: unknown) => void} */
	export let onToolCallResolved = () => {};

	/** @type {import('marked').Token[]} */
	let tokens = [];
	/** @type {number | null} */
	let pendingUpdate = null;
	let lastContent = '';
	let lastParsedContent = '';

	const parseTokens = () => {
		if (content === lastContent) return;
		lastContent = content;

		const processed = replaceTokens(processResponseContent(content), model?.name, $user?.name);
		if (processed === lastParsedContent) return;
		lastParsedContent = processed;

		tokens = marked.lexer(processed);
		if (!allowHtml || !allowRemoteContent) {
			marked.walkTokens(tokens, (token) => {
				if (
					(!allowHtml && token.type === 'html') ||
					(!allowRemoteContent &&
						['html', 'image', 'iframe', 'mention', 'details', 'colonFence'].includes(token.type))
				) {
					const raw = token.raw;
					// Drop child tokens too, so blocked content cannot render through a nested renderer.
					for (const key of Object.keys(token)) Reflect.deleteProperty(token, key);
					Object.assign(token, { type: 'text', raw, text: raw });
				}
			});
		}
	};

	/** @param {string} content */
	const updateHandler = (content) => {
		if (content) {
			if (done) {
				if (pendingUpdate !== null) cancelAnimationFrame(pendingUpdate);
				pendingUpdate = null;
				parseTokens();
			} else if (!pendingUpdate) {
				pendingUpdate = requestAnimationFrame(() => {
					pendingUpdate = null;
					parseTokens();
				});
			}
		}
	};

	$: updateHandler(content);

	// Throttle parsing to once per animation frame while streaming
	onDestroy(() => {
		if (pendingUpdate !== null) cancelAnimationFrame(pendingUpdate);
	});
</script>

{#key id}
	<MarkdownTokens
		{tokens}
		{id}
		{chatId}
		{messageId}
		{done}
		{save}
		{preview}
		{compactPreview}
		{paragraphTag}
		{editCodeBlock}
		{sourceIds}
		{topPadding}
		{allowEmbeds}
		{onTaskClick}
		{onSourceClick}
		{onToolCallResolved}
		{onSave}
		{onUpdate}
		{onPreview}
	/>
{/key}
