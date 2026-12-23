import type { APIRoute } from 'astro';
import { SITE_AUTHOR, SITE_TAGLINE } from '../consts';
import { getNotes, noteUrl } from '../lib/notes';

export const GET: APIRoute = async ({ site }) => {
	const notes = await getNotes();
	const sections = notes.map((note) => {
		const url = new URL(noteUrl(note), site).href;
		const date = note.data.date.toISOString().slice(0, 10);
		return [
			`## ${note.data.title}`,
			`URL: ${url}`,
			`Date: ${date}`,
			`Description: ${note.data.description}`,
			'',
			note.body?.trim() ?? '',
		].join('\n');
	});
	const body = [`# ${SITE_AUTHOR}`, '', `> ${SITE_TAGLINE}`, '', ...sections, ''].join('\n---\n\n');
	return new Response(body, {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' },
	});
};
