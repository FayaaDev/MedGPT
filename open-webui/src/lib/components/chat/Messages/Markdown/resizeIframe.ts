export function resizeIframe(event: Event) {
	const frame = event.currentTarget;
	if (!(frame instanceof HTMLIFrameElement)) return;

	const body = frame.contentDocument?.body;
	if (body) frame.style.height = `${body.scrollHeight + 20}px`;
}
