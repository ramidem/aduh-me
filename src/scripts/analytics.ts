import { SITE_GA_ID } from '../consts';

type Gtag = (...args: unknown[]) => void;

declare global {
	interface Window {
		dataLayer?: unknown[];
		gtag?: Gtag;
	}
}

function trackPage() {
	if (!import.meta.env.PROD || !SITE_GA_ID) return;

	window.dataLayer = window.dataLayer || [];
	function gtag() {
		window.dataLayer?.push(arguments);
	}
	window.gtag = gtag as unknown as Gtag;

	window.gtag('js', new Date());
	window.gtag('config', SITE_GA_ID, { send_page_view: false });

	const script = document.createElement('script');
	script.async = true;
	script.src = `https://www.googletagmanager.com/gtag/js?id=${SITE_GA_ID}`;
	document.head.append(script);

	let lastPath = '';
	document.addEventListener('astro:page-load', () => {
		const path = `${location.pathname}${location.search}`;
		if (path === lastPath) return;
		lastPath = path;
		window.gtag?.('event', 'page_view', {
			page_location: location.href,
			page_path: path,
			page_title: document.title,
		});
	});

	document.addEventListener('click', (event) => {
		const button = (event.target as Element | null)?.closest<HTMLButtonElement>('.notes-share');
		if (!button) return;
		window.gtag?.('event', 'share', {
			method: 'note_share',
			item_id: button.dataset.path ?? location.pathname,
		});
	});
}

trackPage();
