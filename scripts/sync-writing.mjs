// Mirrors posts marked draft: false in a writing folder into src/content/notes. Usage: node scripts/sync-writing.mjs <writing-dir> [--push]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [srcDir, flag] = process.argv.slice(2);
if (!srcDir || !existsSync(srcDir)) throw new Error('usage: sync-writing.mjs <writing-dir> [--push]');

const NOTES = 'src/content/notes';
const IMAGES = 'public/images/notes';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
const stamp = `${today}T00:00:00+08:00`;
const changed = [];
const VIDEO = /\.(mp4|webm|mov)$/i;
const attr = (text) => text.replace(/"/g, '&quot;');
const frame = (inner, video) => `<figure class="note-figure note-media${video ? ' note-video' : ''}">${inner}</figure>`;

function split(text) {
	const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
	if (!m) return [{}, text];
	const meta = {};
	for (const line of m[1].split('\n')) {
		const kv = line.match(/^(\w+):\s*(.*)$/);
		if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, '');
	}
	return [meta, text.slice(m[0].length)];
}

function image(slug, file, alt) {
	const src = join(srcDir, 'images', file);
	if (!existsSync(src)) return null;
	const dir = join(IMAGES, slug);
	mkdirSync(dir, { recursive: true });
	if (VIDEO.test(file)) {
		copyFileSync(src, join(dir, file));
		return `<video controls playsinline preload="metadata" src="/images/notes/${slug}/${file}" aria-label="${attr(alt)}"></video>`;
	}
	const out = file.replace(/\.\w+$/, '.webp');
	execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '1600', '0', src, '-o', join(dir, out)]);
	return `<img src="/images/notes/${slug}/${out}" alt="${attr(alt)}"`;
}

function images(slug, body) {
	const embed = /!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]|!\[([^\]]*)\]\((?:\.\/)?images\/([^)]+)\)/g;
	return body.replace(embed, (all, wikiFile, wikiAlt, mdAlt, mdFile) => {
		const file = (wikiFile ?? mdFile).trim();
		const alt = (wikiAlt ?? mdAlt ?? '').trim();
		const theme = file.match(/^(.*)-(light|dark)(\.\w+)$/);
		if (!theme || VIDEO.test(file)) {
			const tag = image(slug, file, alt);
			if (!tag) return frame(`<img alt="${attr(alt)}">`);
			return VIDEO.test(file) ? frame(tag, true) : frame(`${tag}>`);
		}
		const tags = ['light', 'dark'].map((t) => image(slug, `${theme[1]}-${t}${theme[3]}`, alt)).filter(Boolean);
		return tags.length === 2 ? frame(`${tags[0]} class="img-light">${tags[1]} class="img-dark">`) : frame(`<img alt="${attr(alt)}">`);
	});
}

function describe(body) {
	const para = body.split(/\n\s*\n/).find((p) => /^[A-Za-z]/.test(p.trim())) ?? '';
	const text = para.replace(/[*_`[\]]/g, '').replace(/\s+/g, ' ').trim();
	return text.length > 155 ? `${text.slice(0, 152).replace(/\s+\S*$/, '')}...` : text;
}

const slugify = (text) => text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const synced = new Map();
for (const name of readdirSync(NOTES).filter((f) => f.endsWith('.md'))) {
	const [meta, body] = split(readFileSync(join(NOTES, name), 'utf8'));
	if (meta.source) synced.set(meta.source, { name, meta, body });
}
const kept = new Set();
for (const name of readdirSync(srcDir).filter((f) => f.endsWith('.md'))) {
	const [meta, raw] = split(readFileSync(join(srcDir, name), 'utf8'));
	if (meta.draft !== 'false') continue;
	let body = raw.replace(/<!--[\s\S]*?-->/g, '');
	const h1 = body.match(/^\s*# (.+)\n/);
	if (h1) body = body.slice(h1[0].length);
	const title = meta.title || h1?.[1].trim() || basename(name, '.md').replace(/-draft$/, '');
	const slug = meta.slug || slugify(title);
	body = images(slug, body).replace(/\n{3,}/g, '\n\n').trim();
	const source = `writing/${name}`;
	const target = join(NOTES, `${slug}.md`);
	kept.add(`${slug}.md`);

	const prev =
		synced.get(source) ??
		(existsSync(target) ? { name: `${slug}.md`, ...Object.fromEntries(['meta', 'body'].map((k, i) => [k, split(readFileSync(target, 'utf8'))[i]])) } : undefined);
	const old = prev?.meta ?? null;
	const oldBody = prev?.name === `${slug}.md` ? prev.body : '';
	const fields = {
		title,
		description: meta.description || describe(body),
		category: meta.category || undefined,
		id: meta.id || undefined,
		pinned: meta.pinned === 'true' ? 'true' : 'false',
		date: !meta.date || old?.date?.startsWith(meta.date) ? old?.date || stamp : meta.date.includes('T') ? meta.date : `${meta.date}T00:00:00+08:00`,
	};
	const imagesMoved = execFileSync('git', ['status', '--porcelain', '--', join(IMAGES, slug), target], { encoding: 'utf8' }).trim();
	const same = old && !imagesMoved && oldBody.trim() === body && Object.entries(fields).every(([k, v]) => old[k] === v);
	if (same) continue;

	const { date } = fields;
	const edited = old && (oldBody.trim() !== body || old.title !== fields.title || old.description !== fields.description);
	const lines = [
		...(fields.id ? [`id: ${JSON.stringify(fields.id)}`] : []),
		`title: ${JSON.stringify(fields.title)}`,
		`date: ${date}`,
		...(edited && !date.startsWith(today) ? [`updated: ${stamp}`] : old?.updated ? [`updated: ${old.updated}`] : []),
		`description: ${JSON.stringify(fields.description)}`,
		...(fields.category ? [`category: ${JSON.stringify(fields.category)}`] : []),
		`pinned: ${fields.pinned}`,
		`source: ${source}`,
	];
	writeFileSync(target, `---\n${lines.join('\n')}\n---\n\n${body}\n`);
	changed.push(target, join(IMAGES, slug));
}

for (const name of readdirSync(NOTES).filter((f) => f.endsWith('.md'))) {
	const [meta] = split(readFileSync(join(NOTES, name), 'utf8'));
	if (!meta.source || kept.has(name)) continue;
	const slug = basename(name, '.md');
	rmSync(join(NOTES, name));
	rmSync(join(IMAGES, slug), { recursive: true, force: true });
	changed.push(join(NOTES, name), join(IMAGES, slug));
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const paths = changed.filter((p) => existsSync(p) || git('ls-files', p));
if (!paths.length) {
	console.log('no changes');
	process.exit(0);
}
console.log(`synced: ${paths.join(', ')}`);
if (flag !== '--push') process.exit(0);

execFileSync('npm', ['run', 'build'], { stdio: 'ignore' });
git('add', '-A', '--', ...paths);
const count = new Set(paths.map((p) => basename(p, '.md'))).size;
git(
	'commit',
	'-m', `docs(notes): sync ${count} post${count > 1 ? 's' : ''} from writing`,
	'-m', 'Co-authored-by: OpenBot <335604065+openbotgit[bot]@users.noreply.github.com>',
	'--', ...paths,
);
git('push');
console.log(`pushed ${git('rev-parse', '--short', 'HEAD')}`);
