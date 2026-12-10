const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function visible(frame: Element) {
	const items = [...frame.querySelectorAll<HTMLImageElement | HTMLVideoElement>(':scope > img, :scope > video')];
	return items.find((el) => getComputedStyle(el).display !== 'none') ?? items[0];
}

function refresh(frame: HTMLElement) {
	const el = visible(frame);
	let state = 'loaded';
	if (el instanceof HTMLImageElement) {
		if (!el.getAttribute('src')) state = 'empty';
		else if (!el.complete) state = 'loading';
		else if (!el.naturalWidth) state = 'error';
	} else if (el instanceof HTMLVideoElement) {
		if (!el.getAttribute('src') && !el.querySelector('source')) state = 'empty';
		else if (el.networkState === el.NETWORK_NO_SOURCE || el.error) state = 'error';
		else if (el.readyState < el.HAVE_METADATA) state = 'loading';
	}
	frame.dataset.state = state;
}

function frames() {
	return document.querySelectorAll<HTMLElement>('.note .note-media');
}

function wrapBareImages() {
	document.querySelectorAll<HTMLImageElement>('.note > p > img:only-child').forEach((img) => {
		const figure = document.createElement('figure');
		figure.className = 'note-figure';
		img.parentElement!.replaceWith(figure);
		figure.append(img);
	});
	document
		.querySelectorAll<HTMLElement>('.note .note-figure:not(.note-audio)')
		.forEach((figure) => figure.classList.add('note-media'));
}

function rectFit(img: HTMLImageElement) {
	const scale = Math.min(innerWidth / img.naturalWidth, innerHeight / img.naturalHeight, 1);
	const width = img.naturalWidth * scale;
	const height = img.naturalHeight * scale;
	return { x: (innerWidth - width) / 2, y: (innerHeight - height) / 2, width, height };
}

function openLightbox(img: HTMLImageElement) {
	const from = img.getBoundingClientRect();
	const to = rectFit(img);
	const overlay = document.createElement('div');
	overlay.className = 'note-lightbox';
	overlay.setAttribute('role', 'dialog');
	overlay.setAttribute('aria-label', img.alt || 'Image');
	overlay.tabIndex = -1;
	const big = img.cloneNode() as HTMLImageElement;
	big.removeAttribute('class');
	Object.assign(big.style, { width: `${to.width}px`, height: `${to.height}px` });
	overlay.append(big);
	document.body.append(overlay);
	overlay.focus();

	const start = `translate(${from.x}px, ${from.y}px) scale(${from.width / to.width})`;
	const end = `translate(${to.x}px, ${to.y}px) scale(1)`;
	big.style.transform = end;
	const timing = { duration: reducedMotion() ? 0 : 280, easing: 'cubic-bezier(0.2, 0, 0, 1)' };
	overlay.animate([{ opacity: 0 }, { opacity: 1 }], timing);
	big.animate([{ transform: start }, { transform: end }], timing);
	img.style.visibility = 'hidden';

	const close = () => {
		removeEventListener('keydown', onKey);
		const back = img.getBoundingClientRect();
		const home = `translate(${back.x}px, ${back.y}px) scale(${back.width / to.width})`;
		const fade = { ...timing, fill: 'forwards' as const };
		overlay.animate([{ opacity: 1 }, { opacity: 0 }], fade);
		big.animate([{ transform: end }, { transform: home }], fade);
		setTimeout(() => {
			img.style.visibility = '';
			overlay.remove();
		}, timing.duration);
	};
	const onKey = (event: KeyboardEvent) => {
		if (event.key === 'Escape') close();
	};
	overlay.addEventListener('click', close, { once: true });
	addEventListener('keydown', onKey);
}

export function bindMediaGlobals() {
	document.addEventListener('click', (event) => {
		const target = event.target as Element | null;
		const zoom = target?.closest<HTMLImageElement>('.note-media[data-state="loaded"] > img');
		if (zoom) return openLightbox(zoom);

		const link = target?.closest<HTMLAnchorElement>('[data-youtube-id]');
		if (!link) return;
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();

		const iframe = document.createElement('iframe');
		iframe.src = `https://www.youtube-nocookie.com/embed/${link.dataset.youtubeId}?autoplay=1`;
		iframe.title = link.dataset.title ?? '';
		iframe.allow =
			'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
		iframe.allowFullscreen = true;
		iframe.referrerPolicy = 'strict-origin-when-cross-origin';
		link.replaceWith(iframe);
		iframe.focus();
	});

	for (const type of ['load', 'error', 'loadedmetadata']) {
		document.addEventListener(
			type,
			(event) => {
				const frame = (event.target as Element).closest?.<HTMLElement>('.note-media');
				if (frame) refresh(frame);
			},
			true,
		);
	}
	new MutationObserver(() => frames().forEach(refresh)).observe(document.documentElement, {
		attributeFilter: ['data-theme'],
	});
}

export function initMedia() {
	wrapBareImages();
	frames().forEach(refresh);
	if (!reducedMotion()) return;
	document.querySelectorAll<HTMLVideoElement>('video[data-loop]').forEach((video) => {
		video.removeAttribute('autoplay');
		video.pause();
		video.controls = true;
	});
}
