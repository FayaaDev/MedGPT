declare module '@sveltejs/svelte-virtual-list' {
	import { SvelteComponent } from 'svelte';

	export default class VirtualList<T> extends SvelteComponent<
		{ items: T[]; height?: string; itemHeight?: number; start?: number; end?: number },
		Record<string, never>,
		{ default: { item: T } }
	> {}
}

declare module 'leaflet' {
	export type Coordinates = number[] | string[];

	export interface Map {
		setView(coords: Coordinates, zoom: number): this;
		removeLayer(layer: FeatureGroup): this;
		fitBounds(bounds: LatLngBounds, options: { maxZoom: number }): this;
		getZoom(): number;
		on(event: 'click', handler: (event: { latlng: { lat: number; lng: number } }) => void): this;
		remove(): this;
	}

	interface LatLngBounds {
		isValid(): boolean;
	}

	interface Layer {
		addTo(map: Map): this;
	}

	export interface FeatureGroup extends Layer {
		getBounds(): LatLngBounds;
	}

	interface Marker extends Layer {
		bindPopup(content: string): this;
	}

	const leaflet: {
		map(element: HTMLElement): Map;
		tileLayer(url: string, options: { attribution: string }): Layer;
		marker(coords: Coordinates): Marker;
		featureGroup(markers: Marker[]): FeatureGroup;
	};
	export default leaflet;
}
