// Mirrors posts marked draft: false in a writing folder into src/content/notes. Usage: node scripts/sync-writing.mjs <writing-dir> [--push]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [srcDir, flag] = process.argv.slice(2);
if (!srcDir || !existsSync(srcDir)) throw new Error('usage: sync-writing.mjs <writing-dir> [--push]');

const NOTES = 'src/content/notes';
const IMAGES = 'public/images/notes';
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
const stamp = `${today}T00:00:00+08:00`;
const changed = [];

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
	const out = file.replace(/\.\w+$/, '.webp');
	const dir = join(IMAGES, slug);
	mkdirSync(dir, { recursive: true });
	execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '1600', '0', src, '-o', join(dir, out)]);
	return `<img src="/images/notes/${slug}/${out}" alt="${alt.replace(/"/g, '&quot;')}"`;
}

function images(slug, body) {
	const embed = /!\[\[([^\]|]+)(?:\|([^\]]*))?\]\]|!\[([^\]]*)\]\((?:\.\/)?images\/([^)]+)\)/g;
	return body.replace(embed, (all, wikiFile, wikiAlt, mdAlt, mdFile) => {
		const file = (wikiFile ?? mdFile).trim();
		const alt = (wikiAlt ?? mdAlt ?? '').trim();
		const theme = file.match(/^(.*)-(light|dark)(\.\w+)$/);
		if (!theme) {
			const tag = image(slug, file, alt);
			return tag ? `${tag}>` : all;
		}
		const tags = ['light', 'dark'].map((t) => image(slug, `${theme[1]}-${t}${theme[3]}`, alt)).filter(Boolean);
		return tags.length === 2 ? `${tags[0]} class="img-light">${tags[1]} class="img-dark">` : all;
	});
}

function describe(body) {
	const para = body.split(/\n\s*\n/).find((p) => /^[A-Za-z]/.test(p.trim())) ?? '';
	const text = para.replace(/[*_`[\]]/g, '').replace(/\s+/g, ' ').trim();
	return text.length > 155 ? `${text.slice(0, 152).replace(/\s+\S*$/, '')}...` : text;
}

const sources = new Set();
for (const name of readdirSync(srcDir).filter((f) => f.endsWith('.md'))) {
	const [meta, raw] = split(readFileSync(join(srcDir, name), 'utf8'));
	if (meta.draft !== 'false') continue;
	let body = raw.replace(/<!--[\s\S]*?-->/g, '');
	const h1 = body.match(/^\s*# (.+)\n/);
	if (h1) body = body.slice(h1[0].length);
	const slug = meta.slug || basename(name, '.md').replace(/-draft$/, '');
	body = images(slug, body).replace(/\n{3,}/g, '\n\n').trim();
	const source = `writing/${name}`;
	sources.add(source);

	const target = join(NOTES, `${slug}.md`);
	const [old, oldBody] = existsSync(target) ? split(readFileSync(target, 'utf8')) : [null, ''];
	const fields = {
		title: meta.title || h1?.[1].trim() || slug,
		description: meta.description || describe(body),
	};
	const imagesMoved = execFileSync('git', ['status', '--porcelain', '--', join(IMAGES, slug)], { encoding: 'utf8' }).trim();
	const same = old && !imagesMoved && oldBody.trim() === body && Object.entries(fields).every(([k, v]) => old[k] === v);
	if (same) continue;

	const date = old?.date || (meta.date ? `${meta.date}T00:00:00+08:00` : stamp);
	const lines = [
		`title: ${JSON.stringify(fields.title)}`,
		`date: ${date}`,
		...(old && !date.startsWith(today) ? [`updated: ${stamp}`] : []),
		`description: ${JSON.stringify(fields.description)}`,
		'pinned: false',
		`source: ${source}`,
	];
	writeFileSync(target, `---\n${lines.join('\n')}\n---\n\n${body}\n`);
	changed.push(target, join(IMAGES, slug));
}

for (const name of readdirSync(NOTES).filter((f) => f.endsWith('.md'))) {
	const [meta] = split(readFileSync(join(NOTES, name), 'utf8'));
	if (!meta.source || sources.has(meta.source)) continue;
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
