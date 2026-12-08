declare module 'sortablejs' {
	export interface SortableEvent extends Event {
		item: HTMLElement;
		from: HTMLElement;
		to: HTMLElement;
		oldIndex: number;
		newIndex: number;
		originalEvent?: MouseEvent | TouchEvent;
	}

	interface Options {
		animation?: number;
		delay?: number;
		delayOnTouchOnly?: boolean;
		direction?: 'horizontal' | 'vertical';
		disabled?: boolean;
		draggable?: string;
		fallbackOnBody?: boolean;
		fallbackTolerance?: number;
		forceFallback?: boolean;
		ghostClass?: string;
		handle?: string;
		sort?: boolean;
		supportPointer?: boolean;
		touchStartThreshold?: number;
		setData?: (transfer: DataTransfer, item: HTMLElement) => void;
		onStart?: (event: SortableEvent) => void;
		onEnd?: (event: SortableEvent) => void;
		onUpdate?: (event: SortableEvent) => void;
	}

	export default class Sortable {
		constructor(element: HTMLElement, options?: Options);
		option<Key extends keyof Options>(key: Key, value: Options[Key]): void;
		destroy(): void;
	}
}
