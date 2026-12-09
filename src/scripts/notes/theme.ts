const KEY = 'theme';
const MODES = ['system', 'dark', 'light'] as const;
type Mode = (typeof MODES)[number];

const dark = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

const stored = (): Mode => {
	let value: string | null = null;
	try {
		value = localStorage.getItem(KEY);
	} catch {}
	return MODES.includes(value as Mode) ? (value as Mode) : 'system';
};

function apply(mode: Mode) {
	root.dataset.mode = mode;
	root.dataset.theme = mode === 'system' ? (dark.matches ? 'dark' : 'light') : mode;
	const label = `Theme: ${mode}`;
	const button = document.querySelector<HTMLButtonElement>('.notes-theme');
	button?.setAttribute('aria-label', label);
	button?.setAttribute('title', label);
}

export function initTheme() {
	apply(stored());
	document.querySelector('.notes-theme')?.addEventListener('click', () => {
		const next = MODES[(MODES.indexOf(stored()) + 1) % MODES.length];
		try {
			localStorage.setItem(KEY, next);
		} catch {}
		apply(next);
	});
}

export function bindThemeGlobals() {
	dark.addEventListener('change', () => {
		if (stored() === 'system') apply('system');
	});
	addEventListener('storage', (event) => {
		if (event.key === KEY) apply(stored());
	});
	document.addEventListener('astro:before-swap', (event) => {
		const { documentElement } = (event as Event & { newDocument: Document }).newDocument;
		documentElement.dataset.mode = root.dataset.mode;
		documentElement.dataset.theme = root.dataset.theme;
	});
}
