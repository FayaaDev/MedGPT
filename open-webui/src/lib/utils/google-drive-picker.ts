// Google Drive Picker API configuration
let API_KEY = '';
let CLIENT_ID = '';

// Function to fetch credentials from backend config
async function getCredentials() {
	const response = await fetch('/api/config');
	if (!response.ok) {
		throw new Error('Failed to fetch Google Drive credentials');
	}
	const config = await response.json();
	API_KEY = config.google_drive?.api_key;
	CLIENT_ID = config.google_drive?.client_id;

	if (!API_KEY || !CLIENT_ID) {
		throw new Error('Google Drive API credentials not configured');
	}
}
const SCOPE = ['https://www.googleapis.com/auth/drive.file'];

// Validate required credentials
const validateCredentials = () => {
	if (!API_KEY || !CLIENT_ID) {
		throw new Error('Google Drive API credentials not configured');
	}
	if (API_KEY === '' || CLIENT_ID === '') {
		throw new Error('Please configure valid Google Drive API credentials');
	}
};

let pickerApiLoaded = false;
let oauthToken: string | null = null;
let oauthTokenExpiresAt = 0;
let initialized = false;

export const loadGoogleDriveApi = () => {
	return new Promise((resolve, reject) => {
		const loadPicker = () => {
			if (typeof gapi === 'undefined') {
				reject(new Error('Google Drive API did not load'));
				return;
			}
			gapi.load('picker', () => {
				pickerApiLoaded = true;
				resolve(true);
			});
		};

		if (typeof gapi === 'undefined') {
			const script = document.createElement('script');
			script.src = 'https://apis.google.com/js/api.js';
			script.onload = loadPicker;
			script.onerror = reject;
			document.body.appendChild(script);
		} else {
			loadPicker();
		}
	});
};

export const loadGoogleAuthApi = () => {
	return new Promise((resolve, reject) => {
		if (typeof google === 'undefined') {
			const script = document.createElement('script');
			script.src = 'https://accounts.google.com/gsi/client';
			script.onload = resolve;
			script.onerror = reject;
			document.body.appendChild(script);
		} else {
			resolve(true);
		}
	});
};

export const getAuthToken = async (): Promise<string> => {
	if (!oauthToken || Date.now() >= oauthTokenExpiresAt) {
		return new Promise((resolve, reject) => {
			const tokenClient = google.accounts.oauth2.initTokenClient({
				client_id: CLIENT_ID,
				scope: SCOPE.join(' '),
				callback: (response) => {
					if (response.access_token) {
						oauthToken = response.access_token;
						// Renew a minute before the token expires
						oauthTokenExpiresAt = Date.now() + (Number(response.expires_in) - 60) * 1000;
						resolve(oauthToken);
					} else {
						reject(new Error('Failed to get access token'));
					}
				},
				error_callback: (error) => {
					reject(new Error(error.message || 'OAuth error occurred'));
				}
			});
			tokenClient.requestAccessToken();
		});
	}
	return oauthToken;
};

const initialize = async () => {
	if (!initialized) {
		await getCredentials();
		validateCredentials();
		await Promise.all([loadGoogleDriveApi(), loadGoogleAuthApi()]);
		initialized = true;
	}
};

// Download file from Google Drive
const downloadGoogleDriveFile = async (doc: PickerDocument, token: string): Promise<File> => {
	const fileId = doc[google.picker.Document.ID];
	const fileName = doc[google.picker.Document.NAME];

	if (!fileId || !fileName) {
		throw new Error('Required file details missing');
	}

	// Construct download URL based on MIME type
	const mimeType = doc[google.picker.Document.MIME_TYPE];

	let downloadUrl;
	let exportFormat;

	if (mimeType.includes('google-apps')) {
		// Handle Google Workspace files
		if (mimeType.includes('document')) {
			exportFormat = 'text/plain';
		} else if (mimeType.includes('spreadsheet')) {
			exportFormat = 'text/csv';
		} else if (mimeType.includes('presentation')) {
			exportFormat = 'text/plain';
		} else {
			exportFormat = 'application/pdf';
		}
		downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=${encodeURIComponent(exportFormat)}`;
	} else {
		// Regular files use direct download URL
		downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
	}
	// Create a Blob from the file download
	const response = await fetch(downloadUrl, {
		headers: {
			Authorization: `Bearer ${token}`,
			Accept: '*/*'
		}
	});

	if (!response.ok) {
		const errorText = await response.text();
		console.error('Download failed:', {
			status: response.status,
			statusText: response.statusText,
			error: errorText
		});
		throw new Error(`Failed to download file (${response.status}): ${errorText}`);
	}

	const blob = await response.blob();
	return new File([blob], fileName, { type: blob.type });
};

export const createPicker = (
	maxCount?: number
): Promise<{ files: File[]; errors: string[] } | null> => {
	return new Promise(async (resolve, reject) => {
		try {
			console.log('Initializing Google Drive Picker...');
			await initialize();
			console.log('Getting auth token...');
			const token = await getAuthToken();
			if (!token) {
				console.error('Failed to get OAuth token');
				throw new Error('Unable to get OAuth token');
			}
			console.log('Auth token obtained successfully');

			const pickerBuilder = new google.picker.PickerBuilder()
				.enableFeature(google.picker.Feature.NAV_HIDDEN)
				.enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
				.addView(
					new google.picker.DocsView()
						.setMode(google.picker.DocsViewMode.LIST)
						.setIncludeFolders(false)
						.setSelectFolderEnabled(false)
						.setMimeTypes(
							'application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.google-apps.document,application/vnd.google-apps.spreadsheet,application/vnd.google-apps.presentation'
						)
				)
				.setOAuthToken(token)
				.setDeveloperKey(API_KEY)
				// drive.file only grants access to picked files when the picker knows the project number
				.setAppId(CLIENT_ID.split('-')[0])
				.setCallback(async (data) => {
					if (data.action === google.picker.Action.PICKED) {
						const files: File[] = [];
						const errors: string[] = [];

						for (const doc of data.docs) {
							try {
								files.push(await downloadGoogleDriveFile(doc, token));
							} catch (error) {
								errors.push(
									`${doc[google.picker.Document.NAME]}: ${error instanceof Error ? error.message : error}`
								);
							}
						}

						resolve({ files, errors });
					} else if (data.action === google.picker.Action.CANCEL) {
						resolve(null);
					}
				});
			if (maxCount) {
				pickerBuilder.setMaxItems(maxCount);
			}
			pickerBuilder.build().setVisible(true);
		} catch (error) {
			console.error('Google Drive Picker error:', error);
			reject(error);
		}
	});
};

type PickerDocument = { id: string; name: string; mimeType: string };
type PickerResponse =
	| { action: 'picked'; docs: PickerDocument[] }
	| { action: 'cancel' | 'error' | 'loaded' };

interface PickerDocsView {
	setMode(mode: string): this;
	setIncludeFolders(include: boolean): this;
	setSelectFolderEnabled(enabled: boolean): this;
	setMimeTypes(mimeTypes: string): this;
}

interface PickerBuilder {
	enableFeature(feature: string): this;
	addView(view: PickerDocsView): this;
	setOAuthToken(token: string): this;
	setDeveloperKey(key: string): this;
	setAppId(id: string): this;
	setCallback(callback: (data: PickerResponse) => void): this;
	setMaxItems(count: number): this;
	build(): { setVisible(visible: boolean): void };
}

// The Picker and Google Identity Services scripts provide these globals.
declare let gapi: { load(api: 'picker', callback: () => void): void } | undefined;
declare const google: {
	accounts: {
		oauth2: {
			initTokenClient(options: {
				client_id: string;
				scope: string;
				callback(response: { access_token?: string; expires_in: string | number }): void;
				error_callback(error: { message?: string }): void;
			}): { requestAccessToken(): void };
		};
	};
	picker: {
		PickerBuilder: new () => PickerBuilder;
		DocsView: new () => PickerDocsView;
		DocsViewMode: { LIST: string };
		Feature: { NAV_HIDDEN: string; MULTISELECT_ENABLED: string };
		Document: { ID: 'id'; NAME: 'name'; MIME_TYPE: 'mimeType' };
		Action: { PICKED: 'picked'; CANCEL: 'cancel' };
	};
};

