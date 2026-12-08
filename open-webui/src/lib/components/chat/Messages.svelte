<script module lang="ts">
	import type { ChatAttachment } from './MessageInput.svelte';
	import type { OutputItem } from './Messages/structuredOutput';

	type ChatMessage = {
		id: string;
		parentId: string | null;
		childrenIds: string[];
		role: string;
		content?: string;
		originalContent?: string;
		output?: OutputItem[] | null;
		files?: ChatAttachment[];
		annotation?: { rating?: number | null; [key: string]: unknown };
		feedbackId?: string;
		done?: boolean;
	};

	export type ChatHistory = {
		currentId: string | null;
		messages: Record<string, ChatMessage>;
	};
</script>

<script lang="ts">
	import { v4 as uuidv4 } from 'uuid';
	import { settings, user as _user, type Model } from '$lib/stores';
	import { refreshChatList } from '$lib/stores/chatList';
	import { tick, getContext, onDestroy } from 'svelte';

	import { toast } from 'svelte-sonner';
	import { deleteChatMessageById, updateChatById } from '$lib/apis/chats';
	import { getDeepestChildId } from '$lib/utils';
	import { getOutputText } from './Messages/structuredOutput';

	import Message from './Messages/Message.svelte';
	import Loader from '../common/Loader.svelte';
	import Spinner from '../common/Spinner.svelte';

	import ChatPlaceholder from './ChatPlaceholder.svelte';
	import { getChatContext } from './context';

	const i18n = getContext('i18n');

	export let className = 'h-full flex pt-18';

	export let chatId = '';
	const { temporary } = getChatContext();
	export let user: { id: string; name?: string } | null | undefined = $_user;

	export let history: ChatHistory = { messages: {}, currentId: null };
	export let selectedModels: string[] = [];
	export let atSelectedModel: Model | null | undefined = undefined;

	let messages: ChatMessage[] = [];

	export let setInputText: (text?: string) => void = () => {};

	export let sendMessage: (history: ChatHistory, messageId: string) => unknown;
	export let continueResponse: Function;
	export let regenerateResponse: Function;
	export let mergeResponses: Function = () => {};

	export let chatActionHandler: (
		chatId: string,
		actionId: string,
		modelId: string,
		messageId: string,
		event: null
	) => unknown = () => {};
	export let submitMessage: Function = () => {};
	export let addMessages: Function = () => {};
	export let onToolCallResolved: Function = () => {};
	export let forkHandler: Function | null = null;

	export let readOnly = false;
	export let writeAccess = false;
	export let allowDelete = true;
	export let allowToolApproval: boolean = false;
	export let compactPreview = false;
	export let editCodeBlock = true;

	export let topPadding = false;
	export let bottomPadding = false;
	export let autoScroll: boolean;
	export let messagesContainerId = 'messages-container';
	export let branchPointMessageId: string | null = null;

	export let onSelect: (selection: { type: 'prompt'; data: string }) => void = () => {};
	export let onInsertToNote: ((content: string) => void) | null = null;
	export let onOpenArtifacts: ((code?: string) => void) | null = null;

	export let messagesCount: number | null = 8;
	let messagesLoading = false;

	const getMessagesContainer = () => document.getElementById(messagesContainerId);

	onDestroy(() => {
		if (pendingRebuild !== null) cancelAnimationFrame(pendingRebuild);
	});

	const loadMoreMessages = async () => {
		if (messagesCount === null) return;
		const element = getMessagesContainer();
		const firstMessage = element?.querySelector('.message-listitem');
		const previousTop = firstMessage?.getBoundingClientRect().top ?? 0;

		messagesLoading = true;
		messagesCount += 8;

		buildMessages();

		await tick();

		if (element && firstMessage) {
			element.scrollTop += firstMessage.getBoundingClientRect().top - previousTop;
		}

		messagesLoading = false;
	};

	let pendingRebuild: number | null = null;
	let lastCurrentId: string | null = null;

	const buildMessages = () => {
		const visibleMessages: ChatMessage[] = [];

		let message = history.currentId === null ? null : history.messages[history.currentId];
		const visitedMessageIds = new Set<string>();

		while (message && (messagesCount === null || visibleMessages.length < messagesCount)) {
			if (message.id === branchPointMessageId) break;
			if (visitedMessageIds.has(message.id)) {
				console.warn('Circular dependency detected in message history', message.id);
				break;
			}
			visitedMessageIds.add(message.id);

			visibleMessages.push(message);
			message = message.parentId !== null ? history.messages[message.parentId] : null;
		}

		messages = visibleMessages.reverse();
	};

	// Throttle message list rebuilds to once per animation frame during streaming.
	// Structural changes (currentId change) always rebuild immediately.
	const handleHistoryChange = (currentId: string | null) => {
		if (!currentId) {
			messages = [];
			return;
		}

		const currentIdChanged = currentId !== lastCurrentId;
		lastCurrentId = currentId;

		if (currentIdChanged) {
			// Structural change: new chat, navigation, new message — rebuild immediately
			if (pendingRebuild !== null) cancelAnimationFrame(pendingRebuild);
			pendingRebuild = null;
			buildMessages();
		} else if (pendingRebuild === null) {
			// Content update (streaming) — throttle to once per frame
			pendingRebuild = requestAnimationFrame(() => {
				pendingRebuild = null;
				buildMessages();
			});
		}
	};

	// Both history fields are reactive dependencies, including in-place message updates.
	$: if (history.messages) handleHistoryChange(history.currentId);

	$: if (autoScroll && bottomPadding) {
		(async () => {
			await tick();
			scrollToBottom();
		})();
	}

	export const scrollToBottom = () => {
		const element = getMessagesContainer();
		if (element) {
			element.scrollTop = element.scrollHeight;

			// Re-scroll across two frames as content-visibility resolves message heights.
			requestAnimationFrame(() => {
				if (element) {
					element.scrollTop = element.scrollHeight;
					requestAnimationFrame(() => {
						element.scrollTop = element.scrollHeight;
					});
				}
			});
		}
	};

	export const scrollToMessage = async (id: string) => {
		messagesCount = null;
		buildMessages();
		await tick();
		const element = getMessagesContainer()?.querySelector<HTMLElement>(
			`#${CSS.escape(`message-${id}`)}`
		);
		element?.scrollIntoView({ block: 'center' });
		element?.animate([{ backgroundColor: '#a5a5c544' }, { backgroundColor: 'transparent' }], {
			duration: 2200
		});
	};

	export const scrollToTop = async () => {
		messagesCount = null;
		buildMessages();
		await tick();

		const element = getMessagesContainer();
		if (!element) return;

		element.scrollTo({ top: 0, behavior: 'smooth' });
		requestAnimationFrame(() => {
			element.scrollTo({ top: 0, behavior: 'smooth' });
			requestAnimationFrame(() => {
				element.scrollTo({ top: 0, behavior: 'smooth' });
			});
		});
	};

	const updateChat = async () => {
		if (!$temporary) {
			history = history;
			await tick();
			const res = await updateChatById(localStorage.token, chatId, {
				history: history,
				messages: messages
			});

			// Keep local plain-content edits aligned with the saved chat response.
			const savedMessages: Record<string, { content?: string }> | undefined =
				res?.chat?.history?.messages;
			if (savedMessages) {
				for (const [id, msg] of Object.entries(savedMessages)) {
					if (history.messages[id] && msg.content) {
						history.messages[id].content = msg.content;
					}
				}
				history = history;
			}

			await refreshChatList(localStorage.token);
		}
	};

	const gotoMessage = async (message: ChatMessage, idx: number) => {
		// Determine the correct sibling list (either parent's children or root messages)
		let siblings;
		if (message.parentId !== null) {
			siblings = history.messages[message.parentId].childrenIds;
		} else {
			siblings = Object.values(history.messages)
				.filter((msg) => msg.parentId === null)
				.map((msg) => msg.id);
		}

		// Clamp index to a valid range
		idx = Math.max(0, Math.min(idx, siblings.length - 1));

		let messageId = siblings[idx];

		// If we're navigating to a different message
		if (message.id !== messageId) {
			history.currentId = getDeepestChildId(history, messageId);
		}

		await tick();

		// Optional auto-scroll
		if ($settings?.scrollOnBranchChange ?? true) {
			const element = getMessagesContainer();
			autoScroll = element
				? element.scrollHeight - element.scrollTop <= element.clientHeight + 50
				: false;

			setTimeout(() => {
				scrollToBottom();
			}, 100);
		}
	};

	const showPreviousMessage = async (message: ChatMessage) => {
		const refocus = document.activeElement?.classList.contains('previous-message-button');
		let messageId = message.id;

		if (message.parentId !== null) {
			messageId =
				history.messages[message.parentId].childrenIds[
					Math.max(history.messages[message.parentId].childrenIds.indexOf(message.id) - 1, 0)
				];

			if (message.id !== messageId) {
				history.currentId = getDeepestChildId(history, messageId);
			}
		} else {
			let childrenIds = Object.values(history.messages)
				.filter((message) => message.parentId === null)
				.map((message) => message.id);
			messageId = childrenIds[Math.max(childrenIds.indexOf(message.id) - 1, 0)];

			if (message.id !== messageId) {
				history.currentId = getDeepestChildId(history, messageId);
			}
		}

		await tick();

		if (refocus) {
			document
				.querySelector<HTMLElement>(`#message-${messageId} .previous-message-button`)
				?.focus();
		}

		if ($settings?.scrollOnBranchChange ?? true) {
			const element = getMessagesContainer();
			autoScroll = element
				? element.scrollHeight - element.scrollTop <= element.clientHeight + 50
				: false;

			setTimeout(() => {
				scrollToBottom();
			}, 100);
		}
	};

	const showNextMessage = async (message: ChatMessage) => {
		const refocus = document.activeElement?.classList.contains('next-message-button');
		let messageId = message.id;

		if (message.parentId !== null) {
			messageId =
				history.messages[message.parentId].childrenIds[
					Math.min(
						history.messages[message.parentId].childrenIds.indexOf(message.id) + 1,
						history.messages[message.parentId].childrenIds.length - 1
					)
				];

			if (message.id !== messageId) {
				history.currentId = getDeepestChildId(history, messageId);
			}
		} else {
			let childrenIds = Object.values(history.messages)
				.filter((message) => message.parentId === null)
				.map((message) => message.id);
			messageId =
				childrenIds[Math.min(childrenIds.indexOf(message.id) + 1, childrenIds.length - 1)];

			if (message.id !== messageId) {
				history.currentId = getDeepestChildId(history, messageId);
			}
		}

		await tick();

		if (refocus) {
			document.querySelector<HTMLElement>(`#message-${messageId} .next-message-button`)?.focus();
		}

		if ($settings?.scrollOnBranchChange ?? true) {
			const element = getMessagesContainer();
			autoScroll = element
				? element.scrollHeight - element.scrollTop <= element.clientHeight + 50
				: false;

			setTimeout(() => {
				scrollToBottom();
			}, 100);
		}
	};

	const rateMessage = async (messageId: string, rating: number | null) => {
		history.messages[messageId].annotation = {
			...history.messages[messageId].annotation,
			rating: rating
		};

		await updateChat();
	};

	const editMessage = async (
		messageId: string,
		{ content, files, output }: Pick<ChatMessage, 'content' | 'files' | 'output'>,
		submit = true
	) => {
		if ((selectedModels ?? []).filter((id) => id).length === 0) {
			toast.error($i18n.t('Model not selected'));
			return;
		}
		if (history.messages[messageId].role === 'user') {
			if (submit) {
				// New user message
				let userPrompt = content;
				let userMessageId = uuidv4();

				let userMessage = {
					id: userMessageId,
					parentId: history.messages[messageId].parentId,
					childrenIds: [],
					role: 'user',
					user_id: $_user?.id,
					user: { id: $_user?.id, name: $_user?.name },
					content: userPrompt,
					...(files && { files: files }),
					models: selectedModels,
					timestamp: Math.floor(Date.now() / 1000) // Unix epoch
				};

				let messageParentId = history.messages[messageId].parentId;

				if (messageParentId !== null) {
					history.messages[messageParentId].childrenIds = [
						...history.messages[messageParentId].childrenIds,
						userMessageId
					];
				}

				history.messages[userMessageId] = userMessage;
				history.currentId = userMessageId;

				await tick();
				await sendMessage(history, userMessageId);
			} else {
				// Edit user message
				history.messages[messageId].content = content;
				history.messages[messageId].files = files;
				await updateChat();
			}
		} else {
			if (submit) {
				// New response message (Save As Copy)
				const responseMessageId = uuidv4();
				const message = history.messages[messageId];
				const parentId = message.parentId;

				const responseMessage = {
					...message,
					id: responseMessageId,
					parentId: parentId,
					childrenIds: [],
					files: undefined,
					annotation: undefined,
					feedbackId: undefined,
					content: output !== undefined ? getOutputText(output) : content,
					...(output !== undefined ? { output } : {}),
					timestamp: Math.floor(Date.now() / 1000) // Unix epoch
				};

				history.messages[responseMessageId] = responseMessage;
				history.currentId = responseMessageId;

				// Append messageId to childrenIds of parent message
				if (parentId !== null) {
					history.messages[parentId].childrenIds = [
						...history.messages[parentId].childrenIds,
						responseMessageId
					];
				}

				await updateChat();
			} else {
				// Edit response message
				if (content !== undefined) {
					history.messages[messageId].originalContent = history.messages[messageId].content;
					history.messages[messageId].content = content;
				}
				if (output !== undefined) {
					history.messages[messageId].output = output;
					history.messages[messageId].content = getOutputText(output);
				}
				await updateChat();
			}
		}
	};

	const actionMessage = async (
		actionId: string,
		message: { id: string; model: string },
		event = null
	) => {
		await chatActionHandler(chatId, actionId, message.model, message.id, event);
	};

	const saveMessage = async (messageId: string, message: ChatMessage) => {
		if (!history.messages?.[messageId]) {
			return;
		}

		history.messages[messageId] = message;
		await updateChat();
	};

	const deleteMessage = async (messageId: string) => {
		const messageToDelete = history.messages[messageId];
		const parentMessageId = messageToDelete.parentId;
		const childMessageIds = messageToDelete.childrenIds ?? [];

		// Collect all grandchildren
		const grandchildrenIds = childMessageIds.flatMap(
			(childId) => history.messages[childId]?.childrenIds ?? []
		);

		// Update parent's children
		if (parentMessageId && history.messages[parentMessageId]) {
			history.messages[parentMessageId].childrenIds = [
				...history.messages[parentMessageId].childrenIds.filter((id) => id !== messageId),
				...grandchildrenIds
			];
		}

		// Update grandchildren's parent
		grandchildrenIds.forEach((grandchildId) => {
			if (history.messages[grandchildId]) {
				history.messages[grandchildId].parentId = parentMessageId;
			}
		});

		// Delete the message and its children
		[messageId, ...childMessageIds].forEach((id) => {
			delete history.messages[id];
		});

		history.currentId = getDeepestChildId(history, parentMessageId);
		history = history;

		if (!$temporary) {
			const res = await deleteChatMessageById(localStorage.token, chatId, messageId);
			if (res?.chat?.history) {
				history = res.chat.history;
			}

			await refreshChatList(localStorage.token);
		}
	};

	const triggerScroll = () => {
		if (autoScroll) {
			const element = getMessagesContainer();
			if (element) {
				autoScroll = element.scrollHeight - element.scrollTop <= element.clientHeight + 50;
				setTimeout(() => {
					scrollToBottom();
				}, 100);
			}
		}
	};
</script>

<div class={className}>
	{#if Object.keys(history?.messages ?? {}).length == 0 || (branchPointMessageId && history?.currentId === branchPointMessageId)}
		<ChatPlaceholder modelIds={selectedModels} {atSelectedModel} {onSelect} />
	{:else}
		<div class="w-full pt-2">
			{#key chatId}
				<section class="w-full" aria-labelledby="chat-conversation">
					<h2 class="sr-only" id="chat-conversation">{$i18n.t('Chat Conversation')}</h2>
					{#if messages.at(0)?.parentId !== null && messages.at(0)?.parentId !== branchPointMessageId}
						<Loader
							on:visible={() => {
								console.log('visible');
								if (!messagesLoading) {
									loadMoreMessages();
								}
							}}
						>
							<div class="w-full flex justify-center py-1 text-xs animate-pulse items-center gap-2">
								<Spinner className=" size-4" />
								<div class=" ">{$i18n.t('Loading...')}</div>
							</div>
						</Loader>
					{/if}
					<div role="log" aria-live="polite" aria-relevant="additions" aria-atomic="false">
						<ul>
							{#each messages as message, messageIdx (message.id)}
								<Message
									{chatId}
									bind:history
									selectedModels={atSelectedModel ? [atSelectedModel.id] : selectedModels}
									messageId={message.id}
									idx={messageIdx}
									{user}
									{setInputText}
									{gotoMessage}
									{showPreviousMessage}
									{showNextMessage}
									{updateChat}
									{editMessage}
									{deleteMessage}
									{rateMessage}
									{actionMessage}
									{saveMessage}
									{submitMessage}
									{regenerateResponse}
									{continueResponse}
									{mergeResponses}
									{addMessages}
									{onToolCallResolved}
									{forkHandler}
									{allowDelete}
									{allowToolApproval}
									{triggerScroll}
									{readOnly}
									{compactPreview}
									{editCodeBlock}
									{topPadding}
									{onInsertToNote}
									{onOpenArtifacts}
									{writeAccess}
								/>
							{/each}
						</ul>
					</div>
				</section>
				<div class="pb-18"></div>
				{#if bottomPadding}
					<div class="  pb-6"></div>
				{/if}
			{/key}
		</div>
	{/if}
</div>
