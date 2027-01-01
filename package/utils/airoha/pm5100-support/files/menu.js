'use strict';
'require baseclass';
'require ui';
'require pm5100.ui as pm';

/* The sidebar of the PM5100 theme, built from LuCI's own menu tree. The tab and
 * mode menus stay with menu-bootstrap, which fills a hidden main menu. */

/* always visible at the top, and then left out of their group */
const TOP = [ [ 'status', 'fiber' ], [ 'network', 'fiber' ], [ 'system', 'pm5100-update' ] ];
const ICONS = {
	fiber: 'M3 12h6M15 12h6M12 3v3M12 18v3M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
	'network/fiber': 'M4 7h10M18 7h2M4 17h2M10 17h10M18 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM10 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
	'pm5100-update': 'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14',
	status: 'M3 12h4l3-7 4 14 3-7h4',
	system: 'M6 6h12v12H6ZM9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3',
	network: 'M9 3h6v5H9ZM3 16h6v5H3ZM15 16h6v5h-6ZM12 8v4M6 16v-4h12v4',
	services: 'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z',
	vpn: 'M6 11h12v9H6ZM9 11V8a3 3 0 0 1 6 0v3',
	logout: 'M10 4H5v16h5M9 12h11M16 8l4 4-4 4',
	other: 'M5 12h.01M12 12h.01M19 12h.01',
	chev: 'm6 9 6 6 6-6'
};

const icon = name => pm.SVG(`<path d="${ICONS[name] || ICONS.other}"/>`, name == 'chev' ? 'pm5-icon chev' : 'pm5-icon');

function link(path, title, glyph) {
	const here = L.env.dispatchpath.slice(0, path.length).join('/') == path.join('/');
	return E('a', { 'class': 'item', 'href': L.url(...path), 'aria-current': here ? 'page' : null },
		glyph ? [ icon(glyph), title ] : [ title ]);
}

function build(root) {
	const nodes = [], path = [ root.name ];
	const groups = ui.menu.getChildren(root);
	for (const [ group, name ] of TOP) {
		const g = groups.find(c => c.name == group);
		const page = g && ui.menu.getChildren(g).find(c => c.name == name);
		if (page) nodes.push(link([ ...path, group, name ], _(page.title), group == 'network' ? 'network/fiber' : name));
	}
	if (nodes.length) nodes.push(E('hr'));

	for (const g of groups) {
		const pages = ui.menu.getChildren(g);
		if (!pages.length) {
			const out = g.name == 'logout';
			if (out) nodes.push(E('hr'));
			nodes.push(link([ ...path, g.name ], out ? _('Log out') : _(g.title), g.name));
			continue;
		}
		const rest = pages.filter(c => !TOP.some(t => t[0] == g.name && t[1] == c.name));
		if (!rest.length) continue;
		const box = E('details', { 'name': 'pm5-nav' }, [
			E('summary', { 'class': 'item' }, [ icon(ICONS[g.name] ? g.name : 'other'), _(g.title), icon('chev') ]),
			...rest.map(c => link([ ...path, g.name, c.name ], _(c.title)))
		]);
		box.open = !!box.querySelector('[aria-current]');
		nodes.push(box);
	}
	return nodes;
}

return baseclass.extend({
	__init__() {
		const nav = document.getElementById('pm5-sidebar'), btn = document.getElementById('pm5-menu-btn');
		if (!nav || !btn) return;
		const outside = () => document.querySelectorAll('#maincontent, body > footer');
		const drawer = (open, back) => {
			nav.classList.toggle('open', open);
			btn.setAttribute('aria-expanded', open);
			outside().forEach(e => e.inert = open);
			if (open) {
				nav.offsetWidth; // it must be visible before it can take the focus
				nav.querySelector('.item')?.focus();
			}
			else if (back) btn.focus();
		};
		const isOpen = () => nav.classList.contains('open');
		btn.addEventListener('click', () => drawer(!isOpen(), true));
		document.addEventListener('click', ev => {
			if (isOpen() && !nav.contains(ev.target) && !btn.contains(ev.target)) drawer(false, true);
		});
		document.addEventListener('keydown', ev => { if (ev.key == 'Escape' && isOpen()) drawer(false, true); });
		window.matchMedia('(max-width:800px)').addEventListener('change', () => { if (isOpen()) drawer(false); });

		ui.menu.load().then(tree => {
			const modes = ui.menu.getChildren(tree);
			const mode = modes.find(c => c.name == L.env.requestpath[0]) || modes[0];
			if (mode) nav.append(...build(mode));
			// the drawer was opened before there was anything to focus
			if (isOpen()) nav.querySelector('.item')?.focus();
		});
	}
});
