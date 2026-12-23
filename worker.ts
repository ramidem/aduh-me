type Env = {
	ASSETS: {
		fetch: (input: Request | URL | string) => Promise<Response>;
	};
};

type NoteEntry = {
	slug: string;
	title: string;
	description: string;
	date: string;
	category: string | null;
	tags: string[];
	url: string;
	body: string;
};

type JsonRpcRequest = {
	jsonrpc?: string;
	id?: string | number | null;
	method?: string;
	params?: Record<string, unknown>;
};

const CORS_HEADERS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
	'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Session-Id',
};

const SERVER_INFO = {
	name: 'aduh-me',
	version: '1.0.0',
};

const TOOLS = [
	{
		name: 'list_notes',
		description: 'List all published notes and pages on aduh.me.',
		inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	},
	{
		name: 'read_note',
		description: 'Read the full markdown content of a note on aduh.me by slug.',
		inputSchema: {
			type: 'object',
			properties: {
				slug: { type: 'string', description: 'Note slug (e.g. start-here, work-history)' },
			},
			required: ['slug'],
			additionalProperties: false,
		},
	},
	{
		name: 'search_notes',
		description: 'Search published notes on aduh.me by keyword.',
		inputSchema: {
			type: 'object',
			properties: {
				query: { type: 'string', description: 'Search keyword' },
			},
			required: ['query'],
			additionalProperties: false,
		},
	},
	{
		name: 'get_profile',
		description: 'Get Med Aduh profile, skills, and contact links.',
		inputSchema: { type: 'object', properties: {}, additionalProperties: false },
	},
];

function jsonResponse(body: unknown, status = 200): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
			...CORS_HEADERS,
		},
	});
}

function rpcResult(id: string | number | null | undefined, result: unknown): Response {
	return jsonResponse({ jsonrpc: '2.0', id: id ?? null, result });
}

function rpcError(id: string | number | null | undefined, code: number, message: string, status = 200): Response {
	return jsonResponse({ jsonrpc: '2.0', id: id ?? null, error: { code, message } }, status);
}

async function loadNotes(env: Env, requestUrl: string): Promise<NoteEntry[]> {
	const res = await env.ASSETS.fetch(new URL('/notes.json', requestUrl));
	if (!res.ok) return [];
	return (await res.json()) as NoteEntry[];
}

async function handleToolCall(
	name: string,
	args: Record<string, unknown>,
	env: Env,
	requestUrl: string,
): Promise<{ content: Array<{ type: 'text'; text: string }>; isError?: boolean }> {
	if (name === 'get_profile') {
		return {
			content: [
				{
					type: 'text',
					text: JSON.stringify(
						{
							name: 'Med Aduh',
							role: 'AI Automation & Full-Stack Engineer',
							tagline:
								'AI automation expert helping businesses get more clients, leads, and revenue with automated workflows and custom web tools.',
							skills: [
								'AI automation',
								'lead generation automation',
								'AI workflow automation',
								'CRM automation',
								'n8n',
								'LLM agents',
								'TypeScript',
								'Next.js',
								'Node.js',
							],
							location: 'Davao City, Philippines',
							website: 'https://aduh.me',
							llmsTxt: 'https://aduh.me/llms.txt',
							email: 'med@aduh.me',
							github: 'https://github.com/ramidem',
							linkedin: 'https://linkedin.com/in/med-aduh',
						},
						null,
						2,
					),
				},
			],
		};
	}

	const notes = await loadNotes(env, requestUrl);

	if (name === 'list_notes') {
		const list = notes.map(({ slug, title, description, date, category, tags, url }) => ({
			slug,
			title,
			description,
			date,
			category,
			tags,
			url,
		}));
		return { content: [{ type: 'text', text: JSON.stringify(list, null, 2) }] };
	}

	if (name === 'read_note') {
		const slug = typeof args.slug === 'string' ? args.slug.replace(/^\/+|\/+$/g, '') : '';
		const note = notes.find((entry) => entry.slug === slug);
		if (!note) {
			return { content: [{ type: 'text', text: `Note not found: ${slug}` }], isError: true };
		}
		return {
			content: [{ type: 'text', text: `# ${note.title}\nURL: ${note.url}\n\n${note.body}` }],
		};
	}

	if (name === 'search_notes') {
		const q = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
		if (!q) {
			return { content: [{ type: 'text', text: 'Query is required.' }], isError: true };
		}
		const matches = notes
			.filter(
				(entry) =>
					entry.title.toLowerCase().includes(q) ||
					entry.description.toLowerCase().includes(q) ||
					entry.body.toLowerCase().includes(q) ||
					entry.tags.some((tag) => tag.toLowerCase().includes(q)),
			)
			.map(({ slug, title, description, url }) => ({ slug, title, description, url }));
		return { content: [{ type: 'text', text: JSON.stringify(matches, null, 2) }] };
	}

	return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
}

async function handleMcpPost(request: Request, env: Env): Promise<Response> {
	let payload: JsonRpcRequest;
	try {
		payload = (await request.json()) as JsonRpcRequest;
	} catch {
		return rpcError(null, -32700, 'Parse error', 400);
	}

	const { id, method, params = {} } = payload;
	if (!method) return rpcError(id, -32600, 'Invalid Request', 400);

	if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
		return new Response(null, { status: 202, headers: CORS_HEADERS });
	}

	if (method === 'initialize') {
		return rpcResult(id, {
			protocolVersion: '2025-03-26',
			capabilities: { tools: {}, resources: {} },
			serverInfo: SERVER_INFO,
		});
	}

	if (method === 'ping') {
		return rpcResult(id, {});
	}

	if (method === 'tools/list') {
		return rpcResult(id, { tools: TOOLS });
	}

	if (method === 'tools/call') {
		const toolName = typeof params.name === 'string' ? params.name : '';
		const toolArgs =
			params.arguments && typeof params.arguments === 'object'
				? (params.arguments as Record<string, unknown>)
				: {};
		const result = await handleToolCall(toolName, toolArgs, env, request.url);
		return rpcResult(id, result);
	}

	if (method === 'resources/list') {
		const notes = await loadNotes(env, request.url);
		return rpcResult(id, {
			resources: notes.map((note) => ({
				uri: note.url,
				name: note.title,
				description: note.description,
				mimeType: 'text/markdown',
			})),
		});
	}

	if (method === 'resources/read') {
		const uri = typeof params.uri === 'string' ? params.uri : '';
		const notes = await loadNotes(env, request.url);
		const note = notes.find((entry) => entry.url === uri);
		if (!note) return rpcError(id, -32002, `Resource not found: ${uri}`);
		return rpcResult(id, {
			contents: [{ uri: note.url, mimeType: 'text/markdown', text: `# ${note.title}\n\n${note.body}` }],
		});
	}

	return rpcError(id, -32601, `Method not found: ${method}`);
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname === '/mcp') {
			if (request.method === 'OPTIONS') {
				return new Response(null, { status: 204, headers: CORS_HEADERS });
			}
			if (request.method === 'POST') {
				return handleMcpPost(request, env);
			}
			if (request.method === 'GET') {
				return jsonResponse({
					...SERVER_INFO,
					transport: 'streamable-http',
					endpoint: new URL('/mcp', url.origin).href,
					tools: TOOLS.map((tool) => tool.name),
				});
			}
			return new Response('Method Not Allowed', { status: 405, headers: { ...CORS_HEADERS, Allow: 'GET, POST, OPTIONS' } });
		}
		return env.ASSETS.fetch(request);
	},
};
