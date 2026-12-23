import type { APIRoute } from 'astro';
import { getNotes, noteUrl } from '../lib/notes';

export const GET: APIRoute = async ({ site }) => {
	const notes = await getNotes();
	const payload = notes.map((note) => ({
		slug: note.id,
		title: note.data.title,
		description: note.data.description,
		date: note.data.date.toISOString(),
		category: note.data.category ?? null,
		tags: note.data.tags ?? [],
		url: new URL(noteUrl(note), site).href,
		body: note.body?.trim() ?? '',
	}));
	return new Response(JSON.stringify(payload), {
		headers: { 'Content-Type': 'application/json; charset=utf-8' },
	});
};
