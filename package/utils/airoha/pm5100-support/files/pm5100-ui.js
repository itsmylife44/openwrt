'use strict';
'require baseclass';
'require rpc';

/* Shared by "Status > Fiber" and the overview page. The look is in theme.css.
 * Every part is built once and then updated in place, so that the poll keeps
 * the focus and screen readers only hear what changed. */

const callLive = rpc.declare({ object: 'pm5100', method: 'live' });
const callHistory = rpc.declare({ object: 'pm5100', method: 'history', params: [ 'range' ] });

function dec(v, n) { return v.toLocaleString('en-US', { minimumFractionDigits: n, maximumFractionDigits: n }); }
function rate(v) {
	if (v == null) return '-';
	if (v >= 1e9) return dec(v / 1e9, 2) + ' Gbit/s';
	if (v >= 1e6) return dec(v / 1e6, v >= 1e8 ? 0 : 1) + ' Mbit/s';
	return dec(v / 1e3, 0) + ' kbit/s';
}
function bytes(v) {
	if (v == null) return '-';
	const u = [ 'B', 'kB', 'MB', 'GB', 'TB' ]; let i = 0;
	while (v >= 1000 && i < 4) { v /= 1000; i++; }
	return dec(v, i > 2 ? 2 : 0) + ' ' + u[i];
}
function span(s) {
	if (s == null) return '-';
	const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
	return d ? _('%d d %d h').format(d, h) : h ? _('%d h %d min').format(h, m) : m ? _('%d min').format(m) : _('%d s').format(Math.floor(s));
}
const dbm = v => v == null ? '-' : dec(v, 2) + ' dBm';
const celsius = v => v == null ? '-' : dec(v, 0) + ' °C';
const speed = v => v == null ? _('Connected') : v >= 1000 ? dec(v / 1000, v % 1000 ? 1 : 0) + ' Gbit/s' : v + ' Mbit/s';

/* the attributes keep icons small without theme.css, which overrides them; a chart sets its own size */
const SVG = (d, cls) => E(`<svg class="${cls || 'pm5-icon'}" viewBox="0 0 24 24" aria-hidden="true"${cls == 'pm5-lines' ? '' : ' width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75"'}>${d}</svg>`);
const text = (node, v) => { if (node.textContent !== v) node.textContent = v; };
const cls = (node, v) => { if (node.getAttribute('class') !== v) node.setAttribute('class', v); };

/* --- PLOAM states O1 to O7 --- */
const STATES = () => [ _('Off or no signal'), _('Signal found'), _('Sending the serial number'),
	_('Measuring the distance'), _('Connected to the provider'), _('Signal lost'), _('Disabled by the provider') ];
/* 0 when there is no data */
const ostate = d => d.state == null ? 0 : +d.state || 1;

/* --- status sentence --- */
const MARKS = {
	good: '<circle cx="12" cy="12" r="9.5"/><path d="m7.5 12.5 3 3 6-6.5"/>',
	wait: '<circle cx="12" cy="12" r="9.5" opacity=".25"/><path class="pm5-spin" d="M12 2.5a9.5 9.5 0 0 1 9.5 9.5"/>',
	bad: '<circle cx="12" cy="12" r="9.5"/><path d="m8.5 8.5 7 7M15.5 8.5l-7 7"/>',
	blocked: '<circle cx="12" cy="12" r="9.5"/><path d="m5.5 5.5 13 13"/>',
	warn: '<path d="M12 3.5 22 20.5H2ZM12 10v4.5M12 17.5h.01"/>'
};

function describe(d) {
	const s = ostate(d), lan = d.lan || {};
	const cable = _('Check that the fiber cable is plugged in and not bent.');
	if (!s) return [ 'wait', _('No data from the PM5100'), _('This page tries again every few seconds.') ];
	if (s >= 2 && s <= 4) {
		return [ 'wait', _('Connecting to your provider'), '%s. %s'.format(STATES()[s - 1], _('This usually takes less than a minute.')) ];
	}
	if (s == 7) return [ 'bad', _('Your provider has blocked this device'), _('Check the serial number in'), 'blocked' ];
	if (s == 6) return [ 'bad', _('The fiber signal was lost'), cable ];
	if (s != 5) return [ 'bad', _('No signal from the fiber'), cable ];
	if (d.lan && !lan.up) return [ 'warn', _('Your fiber is connected, but the router is not'), _('Check the cable between the PM5100 and the router.') ];
	const drops = d.drops ? _('Drops since start: %d.').format(d.drops) : _('No drops.');
	return [ 'good', _('Your fiber is connected'), d.since == null ? drops : '%s %s'.format(_('Connected for %s.').format(span(d.uptime - d.since)), drops) ];
}

/* the page has a heading and announces it, the overview has neither */
function head(page) {
	const title = E(page ? 'h1' : 'strong'), line = E('p'), box = E('div', page ? { 'aria-live': 'polite' } : {}, [ title ]);
	const mark = SVG('', 'pm5-mark');
	const node = E('div', { 'class': 'pm5-status' }, [ mark, E('div', {}, [ box, line ]) ]);
	let shown;
	return { node, set: d => {
		const [ kind, t, l, glyph ] = describe(d);
		cls(node, 'pm5-status ' + kind);
		if (shown !== (glyph || kind)) mark.innerHTML = MARKS[shown = glyph || kind];
		text(title, t);
		if (line.dataset.line !== l) {
			line.dataset.line = l;
			line.replaceChildren(...(glyph ? [ l + ' ', E('a', { 'href': L.url('admin/network/fiber') }, [ _('Fiber settings') ]), '.' ] : [ l ]));
		}
	} };
}

/* --- provider, PM5100, router --- */
function path() {
	const node = (d, name) => E('div', { 'class': 'pm5-node' }, [ SVG(d), name ]);
	const wire = () => {
		const line = E('div', {}, [ SVG('<path d="m7 7 10 10M17 7 7 17"/>') ]), label = E('div');
		return { line, label, node: E('div', { 'class': 'pm5-link' }, [ line, label ]) };
	};
	const fiber = wire(), lan = wire();
	const box = E('div', { 'class': 'pm5-surface pm5-path', 'role': 'group', 'aria-label': _('Connection path') }, [
		node('<path d="M4 21V5l9-2v18M13 9l7 2v10M2 21h20M7 8h3M7 12h3M7 16h3M16 14h1M16 17h1"/>', _('Provider')),
		fiber.node,
		node('<rect x="3" y="7" width="18" height="11" rx="2"/><path d="M7 13h.01M11 13h.01M15 13h2"/>', 'PM5100'),
		lan.node,
		node('<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 16.5h.01M11 16.5h.01M7 13V5M17 13V5"/>', _('Router'))
	]);
	return { node: box, set: d => {
		const s = ostate(d), l = d.lan;
		const [ kind, label ] = s == 5 ? [ '', _('Fiber') ] : s >= 2 && s <= 4 ? [ 'idle', _('Fiber: connecting') ]
			: s == 7 ? [ 'bad', _('Fiber: blocked') ] : s == 6 ? [ 'bad', _('Fiber: signal lost') ] : s ? [ 'bad', _('Fiber: no light') ] : [ 'idle', _('Fiber') ];
		cls(fiber.line, 'pm5-wire ' + kind);
		text(fiber.label, label);
		cls(lan.line, 'pm5-wire ' + (!l ? 'idle' : l.up ? '' : 'warn'));
		text(lan.label, !l ? _('Cable') : l.up ? _('%s cable').format(speed(l.speed)) : _('Cable unplugged'));
	} };
}

/* --- download, upload, signal --- */
/* GPON class B+ receiver limits: -8 to -27 dBm */
function signal(d) {
	const v = d.rx_dbm;
	// without data we do not know if there is light
	if (v == null) return [ 'none', d.state == null ? _('Unknown') : _('No light') ];
	if (v > -8) return [ 'bad', _('Too strong') ];
	return v >= -25 ? [ 'good', _('Good') ] : v >= -27 ? [ 'warn', _('Weak') ] : [ 'bad', _('Too weak') ];
}
/* the zones get readable widths, so the marker is placed zone by zone: [dBm, percent] */
function markAt(v) {
	const p = [ [ -32, 0 ], [ -27, 23 ], [ -25, 39 ], [ -8, 77 ], [ -3, 100 ] ];
	for (let i = 1; i < p.length; i++) if (v <= p[i][0])
		return Math.max(0, p[i - 1][1] + (v - p[i - 1][0]) / (p[i][0] - p[i - 1][0]) * (p[i][1] - p[i - 1][1]));
	return 100;
}

function now() {
	const card = title => {
		const num = document.createTextNode(''), unit = E('small'), sub = E('p', { 'class': 'pm5-sub' });
		return { num, unit, sub, node: E('div', {}, [ E('h2', {}, [ title ]), E('p', { 'class': 'pm5-big' }, [ num, unit ]), sub ]) };
	};
	const down = card(_('Download now')), up = card(_('Upload now'));
	const word = E('p', { 'class': 'pm5-big' }), mark = E('i');
	const scale = E('div', { 'class': 'pm5-scale', 'role': 'img' }, [ mark,
		...[ _('Too weak'), _('Weak'), _('Good'), _('Too strong') ].map(n => E('span', {}, [ n ])) ]);
	const box = E('div', { 'class': 'pm5-surface pm5-now' }, [ down.node, up.node, E('div', {}, [ E('h2', {}, [ _('Signal') ]), word, scale ]) ]);
	const show = (c, v, total, note) => {
		const [ n, u ] = rate(v).split(' ');
		if (c.num.data !== n) c.num.data = n;
		text(c.unit, u || '');
		text(c.sub, note.format(bytes(total)));
	};
	return { node: box, set: d => {
		show(down, d.down, d.rx_bytes, _('%s downloaded since start'));
		show(up, d.up, d.tx_bytes, _('%s uploaded since start'));
		const [ kind, name ] = signal(d);
		cls(word, 'pm5-big ' + kind);
		text(word, name);
		mark.hidden = d.rx_dbm == null;
		if (d.rx_dbm != null) mark.style.left = markAt(d.rx_dbm) + '%';
		const say = _('Signal scale from too weak to too strong. Now: %s.').format(name);
		if (scale.getAttribute('aria-label') !== say) scale.setAttribute('aria-label', say);
	} };
}

/* --- technical details --- */
function facts() {
	const rows = [
		[ _('State'), d => { const s = ostate(d); return s ? 'O%d (%s)'.format(s, STATES()[s - 1] || '?') : '-'; } ],
		[ _('Received power'), d => d.rx_dbm == null && d.state != null ? _('No light') : dbm(d.rx_dbm) ],
		[ _('Sent power'), d => dbm(d.tx_dbm) ],
		[ _('Optics temperature'), d => celsius(d.optic_temp) ],
		[ _('CPU temperature'), d => d.cpu_temp == null ? '-' : _('about %s').format(celsius(d.cpu_temp)), _('estimate, sensor not calibrated') ],
		[ _('CPU use'), d => d.cpu == null ? '-' : dec(d.cpu, 0) + ' %' ],
		[ _('Memory free'), d => d.memory ? _('%d of %d MB').format(Math.round(d.memory.available / 1000), Math.round(d.memory.total / 1000)) : '-' ],
		[ _('Hardware acceleration'), d => d.accel == null ? '-' : d.accel ? _('On') : _('Off') ],
		[ _('Drops'), d => d.drops == null ? '-' : String(d.drops) ],
		[ _('Fiber connected for'), d => d.since == null ? '-' : span(d.uptime - d.since) ],
		[ _('Running for'), d => span(d.uptime) ],
		[ _('Cable to router'), d => !d.lan ? '-' : d.lan.up ? speed(d.lan.speed) : _('Unplugged') ]
	];
	const cells = rows.map(() => E('span'));
	const node = E('dl', { 'class': 'pm5-facts' }, rows.map((r, i) =>
		E('div', {}, [ E('dt', {}, [ r[0] ]), E('dd', {}, [ cells[i], r[2] ? E('small', {}, [ r[2] ]) : '' ]) ])));
	return { node, set: d => rows.forEach((r, i) => text(cells[i], r[1](d))) };
}

/* --- line chart --- */
const W = { '5m': 300, '1h': 3600, '24h': 86400 };
const TICKS = { '5m': [ 300, 240, 180, 120, 60, 0 ], '1h': [ 3600, 2700, 1800, 900, 0 ], '24h': [ 86400, 64800, 43200, 21600, 0 ] };
const ago = (s, range) => s < 3 ? _('now') : range == '24h' && s >= 3600 ? _('%s h ago').format(dec(s / 3600, s % 3600 ? 1 : 0))
	: s < 60 ? _('%d s ago').format(Math.round(s)) : _('%d min ago').format(Math.round(s / 60));
const swatch = s => `<svg width="18" height="10" aria-hidden="true" style="color:${s.color}">${s.area ? '<rect y="2" width="18" height="8" fill="currentColor" opacity=".22"/>' : ''}<path d="M0 ${s.area ? 2 : 5}h18" stroke="currentColor" stroke-width="2"${s.dash ? ' stroke-dasharray="5 3"' : ''}/></svg>`;

function niceStep(raw) {
	const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
	return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/* conf: { title, unit, series:[{ name, col, area }], fmt, div, zero, pad, max, h, ends }.
 * A second series is drawn dashed in the upload colour. */
const Chart = baseclass.extend({
	__init__: function(conf) {
		conf.series.forEach((s, i) => { s.color = i ? 'var(--upload)' : 'var(--accent)'; s.dash = i > 0; });
		this.conf = conf; this.table = false; this.at = null; this.data = null;
		this.out = E('div', { 'class': 'pm5-readout' });
		this.box = E('div', { 'tabindex': '0', 'role': 'group',
			'aria-label': _('%s chart. Use the left and right arrow keys to read values.').format(conf.title) });
		// only the arrow keys write here, so that the poll is never read aloud
		this.say = E('div', { 'class': 'pm5-sr', 'aria-live': 'polite' });
		this.node = E('div', {}, [ this.out, this.box, this.say ]);
		const point = ev => {
			if (this.table || !this.rows?.length || !this.x) return;
			const px = ev.clientX - this.box.getBoundingClientRect().left;
			let best = 0;
			this.rows.forEach((r, i) => { if (Math.abs(this.x(r) - px) < Math.abs(this.x(this.rows[best]) - px)) best = i; });
			this.show(best);
		};
		const rest = () => { this.say.textContent = ''; this.show(null); };
		this.box.addEventListener('pointermove', point);
		this.box.addEventListener('pointerdown', point);
		this.box.addEventListener('pointerleave', rest);
		this.box.addEventListener('blur', rest);
		this.box.addEventListener('keydown', ev => {
			if (this.table || !this.rows || !this.rows.length) return;
			const n = this.rows.length - 1, i = this.at == null ? n : this.at;
			const to = { ArrowLeft: Math.max(0, i - 1), ArrowRight: Math.min(n, i + 1), Home: 0, End: n }[ev.key];
			if (to == null) return;
			ev.preventDefault();
			this.show(to);
			const r = this.rows[to];
			this.say.textContent = [ ago(this.data.now - r[0], this.range),
				...this.conf.series.map(s => `${s.name} ${this.conf.fmt(r[s.col])}`) ].join(', ');
		});
		// also draws the charts of a closed "Technical details" when it opens
		new ResizeObserver(() => {
			if (this.box.clientWidth && this.box.clientWidth != this.width) this.draw();
		}).observe(this.box);
	},

	set: function(data, range) {
		const keep = this.at == null ? null : this.rows?.[this.at]?.[0];
		this.data = data; this.range = range;
		this.rows = data.rows.filter(r => r[0] >= data.now - W[range]);
		const i = keep == null ? -1 : this.rows.findIndex(r => r[0] >= keep);
		this.at = i < 0 ? null : i;
		this.draw();
	},

	/* the readout and the cursor, at row i or at the newest one */
	show: function(i) {
		this.at = i;
		const c = this.conf, r = this.rows && this.rows[i == null ? this.rows.length - 1 : i];
		this.out.innerHTML = `<span class="when">${r ? ago(this.data.now - r[0], this.range) : ''}</span>` +
			c.series.map(s => `<span class="pm5-key">${swatch(s)}${s.name} <b>${r ? c.fmt(r[s.col]) : '-'}</b></span>`).join('');
		const g = this.box.querySelector('.cur');
		if (!g) return;
		g.innerHTML = i == null || !r ? '' : `<path d="M${this.x(r)} ${this.top}V${this.bottom}" stroke="var(--text2)"/>` +
			c.series.filter(s => r[s.col] != null).map(s => `<circle cx="${this.x(r)}" cy="${this.y(r[s.col])}" r="4" fill="${s.color}" stroke="var(--surface)" stroke-width="2"/>`).join('');
	},

	draw: function() {
		const c = this.conf, d = this.data, rows = this.rows, w = this.width = this.box.clientWidth;
		if (!d) return;
		if (this.table) {
			// the box itself scrolls and stays, so the position survives the poll
			this.box.className = 'pm5-scroll';
			this.box.replaceChildren(E('table', {}, [
				E('tr', {}, [ E('th', {}, [ _('Time') ]), ...c.series.map(s => E('th', {}, [ s.name ])) ]),
				...rows.slice().reverse().map(r => E('tr', {}, [
					E('td', {}, [ ago(d.now - r[0], this.range) ]), ...c.series.map(s => E('td', {}, [ c.fmt(r[s.col]) ])) ]))
			]));
			return this.show(this.at);
		}
		this.box.className = 'pm5-plot';
		this.show(this.at);
		if (!w) return;
		const seen = rows.filter(r => c.series.some(s => r[s.col] != null));
		if (seen.length < 2) {
			this.box.replaceChildren(E('div', { 'class': 'pm5-empty' }, [
				d.rows.length > 1 ? _('No data: the fiber is off or there is no signal.') : this.range == '24h' ? _('Collecting data: the line appears here after about 5 minutes.') : _('Collecting data…') ]));
			return;
		}

		// narrow screens have no room for names at the line ends, the readout has them
		const named = c.ends && window.innerWidth >= 420;
		const h = c.h, L = 38, R = named ? 74 : 8, T = 22, B = 24, win = W[this.range], div = c.div || 1;
		let lo = Infinity, hi = -Infinity;
		for (const r of seen) for (const s of c.series) if (r[s.col] != null) { lo = Math.min(lo, r[s.col]); hi = Math.max(hi, r[s.col]); }
		if (c.zero) { lo = 0; hi = Math.max(hi * 1.08, c.pad); }
		else if (hi - lo < c.pad) { const m = (hi + lo) / 2; lo = m - c.pad / 2; hi = m + c.pad / 2; }
		if (c.max) hi = c.max;
		const st = niceStep((hi - lo) / div / 4) * div;
		lo = Math.floor(lo / st + 1e-9) * st; hi = Math.ceil(hi / st - 1e-9) * st;
		const x = this.x = r => +(L + (r[0] - d.now + win) / win * (w - L - R)).toFixed(1);
		const y = this.y = v => +(T + (hi - v) / (hi - lo) * (h - T - B)).toFixed(1);
		this.top = T; this.bottom = h - B;

		let out = `<text x="0" y="10">${c.unit}</text>`;
		for (let v = lo; v <= hi + st / 2; v += st)
			out += `<path d="M${L} ${y(v)}H${w - R}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${+(v / div).toFixed(2)}</text>`;
		const room = w - L - R, all = TICKS[this.range], ticks = room < 230 ? [ win, 0 ] : room < 440 ? [ win, all[all.length >> 1], 0 ] : all;
		ticks.forEach((t, i) => out += `<text x="${L + (win - t) / win * room}" y="${h - 5}" text-anchor="${i == 0 ? 'start' : i == ticks.length - 1 && !named ? 'end' : 'middle'}">${ago(t, this.range)}</text>`);

		const ends = [];
		for (const s of c.series) {
			// gaps in the data stay gaps
			const parts = []; let cur = null, prev = null;
			for (const r of rows) {
				if (r[s.col] == null || (prev != null && r[0] - prev > d.step * 3)) cur = null;
				prev = r[0];
				if (r[s.col] == null) continue;
				if (!cur) parts.push(cur = []);
				cur.push([ x(r), y(r[s.col]) ]);
			}
			const lines = parts.map(p => [ 'M' + p.map(q => q.join(' ')).join('L'), p ]);
			if (s.area) out += `<path d="${lines.map(([ l, p ]) => `${l}V${y(lo)}H${p[0][0]}Z`).join('')}" fill="${s.color}" opacity=".18"/>`;
			out += `<path d="${lines.map(l => l[0]).join('')}" fill="none" stroke="${s.color}" stroke-width="1.75" stroke-linejoin="round"${s.dash ? ' stroke-dasharray="5 3"' : ''}/>`;
			const last = rows[rows.length - 1];
			if (named && last[s.col] != null) ends.push({ s, y: y(last[s.col]) });
		}
		/* names at the line ends, pushed apart when they would collide */
		ends.sort((a, b) => b.y - a.y);
		let floor = h - B - 2;
		for (const e of ends) {
			const ly = Math.min(e.y + 4, floor);
			floor = ly - 16;
			out += `<text x="${w - R + 6}" y="${ly}" style="fill:${e.s.color};font-weight:600">${e.s.short || e.s.name}</text>`;
		}

		const svg = SVG(out + '<g class="cur"></g>', 'pm5-lines');
		svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', w); svg.setAttribute('height', h);
		this.box.replaceChildren(svg);
		this.show(this.at);
	}
});

return baseclass.extend({
	live: () => L.resolveDefault(callLive(), {}),
	history: range => L.resolveDefault(callHistory(range), {}).then(d => ({ now: d.now || 0, step: d.step || 2, rows: d.rows || [] })),
	head, path, now, facts, Chart, rate, dec, SVG, STATES
});
