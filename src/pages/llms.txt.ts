import type { APIRoute } from 'astro';
import { SITE_AUTHOR, SITE_ROLE, SITE_TAGLINE } from '../consts';
import { getNotes, noteUrl } from '../lib/notes';

export const GET: APIRoute = async ({ site }) => {
	const notes = await getNotes();
	const lines = [
		`# ${SITE_AUTHOR}`,
		'',
		`> ${SITE_TAGLINE}`,
		'',
		`${SITE_AUTHOR} (${SITE_ROLE}) — helping businesses get more clients, leads, and revenue with AI automation, lead-response workflows, CRM/API integrations, and custom web software. Contact: med@aduh.me · GitHub: https://github.com/ramidem · LinkedIn: https://linkedin.com/in/med-aduh`,
		'',
		'## Notes',
		'',
		...notes.map((note) => `- [${note.data.title}](${new URL(noteUrl(note), site).href}): ${note.data.description}`),
		'',
		'## Machine-readable',
		'',
		`- [Full text (llms-full.txt)](${new URL('/llms-full.txt', site).href}): Full markdown content of all published notes`,
		`- [MCP endpoint](${new URL('/mcp', site).href}): Streamable HTTP Model Context Protocol server`,
		`- [RSS feed](${new URL('/rss.xml', site).href}): Site updates`,
		'',
	];
	return new Response(lines.join('\n'), {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' },
	});
};
