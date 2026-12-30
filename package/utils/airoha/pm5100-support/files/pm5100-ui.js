'use strict';
'require baseclass';
'require rpc';

/* Shared by "Status > Fiber" and the overview page. Look inspired by Peter-Pon
 * (github.com/metal-stress/peter-pon-openwrt-falcon), code written for the PM5100. */

const callLive = rpc.declare({ object: 'pm5100', method: 'live' });
const callHistory = rpc.declare({ object: 'pm5100', method: 'history', params: [ 'range' ] });

const STATES = {
	1: _('Off or no signal'), 2: _('Signal found'), 3: _('Sending the serial number'),
	4: _('Measuring the distance'), 5: _('Connected'), 6: _('Signal lost'), 7: _('Disabled by the provider')
};

const CSS = `
.pm5 { --c1:#257de0; --c2:#f47230; --ok:#008a17; --warn:#b45309; --bad:#dc3c3d;
	--card:var(--background-color-high,#fff); --line:var(--border-color-medium,rgba(127,127,127,.3)); --ink2:var(--text-color-medium,#666) }
:root[data-darkmode="true"] .pm5 { --c1:#338ced; --c2:#e76624; --ok:#0aac23; --warn:#fbb315; --bad:#eb6263 }
.pm5 * { box-sizing:border-box }
.pm5-card { position:relative; border:1px solid var(--line); border-radius:14px; background:var(--card); padding:14px 16px; min-width:0;
	box-shadow:0 1px 2px rgba(0,0,0,.04),0 4px 16px rgba(0,0,0,.04) }
.pm5-path { display:flex; align-items:center; gap:12px; margin-bottom:14px }
.pm5-node { flex:0 0 auto; text-align:center; line-height:1.35 }
.pm5-node b { display:block }
.pm5-node small, .pm5-link small { color:var(--ink2) }
.pm5-link { flex:1 1 auto; min-width:40px; text-align:center }
.pm5-wire { height:4px; border-radius:2px; margin:6px 0; background:var(--line); overflow:hidden }
.pm5-wire.on { background:color-mix(in srgb,var(--ok) 30%,transparent) }
.pm5-wire.on i { display:block; width:28%; height:100%; border-radius:2px; background:var(--ok); animation:pm5-run 2.4s linear infinite }
@keyframes pm5-run { from { transform:translateX(-100%) } to { transform:translateX(460%) } }
@media (prefers-reduced-motion:reduce) { .pm5-wire.on i { animation:none; width:100% } }
.pm5-tiles { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:12px; margin-bottom:14px }
.pm5-tile { padding:11px 14px }
.pm5-tile .l { color:var(--ink2); font-size:12.5px }
.pm5-tile .v { font-size:22px; font-weight:600; line-height:1.35; white-space:nowrap }
.pm5-tile .v small { font-size:13px; font-weight:400 }
.pm5-tile .n { font-size:12.5px; color:var(--ink2) }
.pm5-st { white-space:nowrap }
.pm5-st::before { content:"\\25CF"; margin-right:5px; color:var(--ink2) }
.pm5-st.ok::before { content:"\\2714"; color:var(--ok) }
.pm5-st.warn::before { content:"\\25B2"; color:var(--warn) }
.pm5-st.bad::before { content:"\\2716"; color:var(--bad) }
.pm5-bar { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:4px 0 12px }
.pm5-seg { display:inline-flex; border:1px solid var(--line); border-radius:8px; overflow:hidden }
.pm5 .pm5-seg button, .pm5 button.pm5-btn { font:inherit; font-size:13px; line-height:1; height:auto; min-height:0; padding:8px 12px; margin:0; border:0;
	background:transparent; color:inherit; cursor:pointer; box-shadow:none; text-shadow:none; border-radius:0 }
.pm5 .pm5-seg button + button { border-left:1px solid var(--line) }
.pm5 .pm5-seg button[aria-pressed="true"] { background:#1b64be; color:#fff; font-weight:600 }
.pm5 button.pm5-btn { border:1px solid var(--line); border-radius:8px }
.pm5 button.pm5-btn[aria-pressed="true"] { background:color-mix(in srgb,var(--c1) 16%,transparent) }
.pm5 button:focus-visible, .pm5-plot:focus-visible { outline:2px solid var(--c1); outline-offset:2px }
.pm5-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:14px }
@media (max-width:760px) { .pm5-grid { grid-template-columns:minmax(0,1fr) } }
.pm5-wide { grid-column:1/-1 }
.pm5-head { display:flex; flex-wrap:wrap; gap:4px 16px; align-items:baseline; margin-bottom:6px }
.pm5-head h4 { margin:0; font-size:15px; font-weight:600; flex:1 1 auto }
.pm5-key { font-size:12.5px; color:var(--ink2); white-space:nowrap }
.pm5-key i { display:inline-block; width:14px; height:3px; border-radius:2px; margin-right:6px; vertical-align:middle }
.pm5-key b { color:var(--text-color-high,inherit); font-weight:600 }
.pm5-plot { position:relative; touch-action:pan-y }
.pm5-plot svg { display:block; width:100%; overflow:visible }
.pm5-plot text { font-size:11.5px; fill:var(--ink2) }
.pm5-tip { position:absolute; top:0; pointer-events:none; z-index:5; padding:7px 10px; border-radius:8px; border:1px solid var(--line);
	background:var(--card); box-shadow:0 4px 16px rgba(0,0,0,.18); font-size:12.5px; line-height:1.5; white-space:nowrap }
.pm5-empty { color:var(--ink2); padding:40px 0; text-align:center }
.pm5-table { max-height:260px; overflow:auto }
.pm5-table table { width:100%; border-collapse:collapse; font-size:12.5px; font-variant-numeric:tabular-nums }
.pm5-table th, .pm5-table td { padding:4px 8px; text-align:right; border-bottom:1px solid var(--line) }
.pm5-table th:first-child, .pm5-table td:first-child { text-align:left }
.pm5-table th { position:sticky; top:0; background:var(--card) }
@media (max-width:480px) { .pm5-path { gap:6px; font-size:12px; padding:12px 10px } .pm5-node { flex:0 1 auto } .pm5-node .pm5-st { white-space:normal } .pm5-link { min-width:18px } .pm5-link small { display:none } .pm5-tiles { grid-template-columns:1fr 1fr } .pm5-tile .v { font-size:19px } }
`;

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
	return dec(v, i > 2 ? 1 : 0) + ' ' + u[i];
}
function span(s) {
	if (s == null) return '-';
	const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
	return d ? _('%d d %d h').format(d, h) : h ? _('%d h %d min').format(h, m) : m ? _('%d min').format(m) : _('%d s').format(Math.floor(s));
}
function clock(ms, secs) {
	return new Date(ms).toLocaleTimeString('en-GB', secs ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
}

function status(kind, label) { return E('span', { 'class': 'pm5-st ' + kind }, [ label ]); }
function lineStatus(d) {
	const s = +d.state || 1;
	return status(s == 5 ? 'ok' : (s == 6 || s == 7) ? 'bad' : 'warn', '%s (O%d)'.format(STATES[s] || '?', s));
}
/* GPON class B+ receiver limits: -8 to -27 dBm */
function signalStatus(v) {
	if (v == null) return status('', _('No light'));
	if (v > -8) return status('bad', _('Too strong'));
	return v >= -25 ? status('ok', _('Good')) : v >= -27 ? status('warn', _('Weak')) : status('bad', _('Too weak'));
}

function tile(label, value, unit, note) {
	return E('div', { 'class': 'pm5-card pm5-tile' }, [
		E('div', { 'class': 'l' }, [ label ]),
		E('div', { 'class': 'v' }, unit ? [ value, ' ', E('small', {}, [ unit ]) ] : [ value ]),
		E('div', { 'class': 'n' }, [ note || '\u00a0' ])
	]);
}
function rateTile(label, v, total) {
	const p = rate(v).split(' ');
	return tile(label, p[0], p[1], _('Since boot: %s').format(bytes(total)));
}

function path(d) {
	const on = +d.state == 5, lan = d.lan || {};
	const wire = (ok, note) => E('div', { 'class': 'pm5-link' }, [
		E('div', { 'class': 'pm5-wire' + (ok ? ' on' : '') }, [ E('i') ]), E('small', {}, [ note ]) ]);
	return E('div', { 'class': 'pm5-card pm5-path' }, [
		E('div', { 'class': 'pm5-node' }, [ E('b', {}, [ _('Provider') ]), lineStatus(d) ]),
		wire(on, _('Fiber')),
		E('div', { 'class': 'pm5-node' }, [ E('b', {}, [ 'PM5100' ]), E('small', {}, [ d.accel ? _('Acceleration on') : _('Acceleration off') ]) ]),
		wire(lan.up, _('LAN port')),
		E('div', { 'class': 'pm5-node' }, [ E('b', {}, [ _('Router') ]),
			lan.up ? status('ok', lan.speed == null ? _('Connected') : lan.speed >= 1000 ? dec(lan.speed / 1000, lan.speed % 1000 ? 1 : 0) + ' Gbit/s' : lan.speed + ' Mbit/s') : status('bad', _('Unplugged')) ])
	]);
}

function tiles(d) {
	const temp = v => v == null ? '-' : dec(v, 0);
	return E('div', { 'class': 'pm5-tiles' }, [
		rateTile('Download', d.down, d.rx_bytes),
		rateTile('Upload', d.up, d.tx_bytes),
		tile(_('Received signal'), d.rx_dbm == null ? '-' : dec(d.rx_dbm, 1), 'dBm', signalStatus(d.rx_dbm)),
		tile(_('Optics temperature'), temp(d.optic_temp), '°C', _('CPU: about %s °C').format(temp(d.cpu_temp))),
		tile(_('CPU usage'), d.cpu == null ? '-' : dec(d.cpu, 0), '%', _('Up for %s').format(span(d.uptime))),
		tile(_('Fiber connected for'), d.since == null ? '-' : span(d.uptime - d.since), null,
			d.drops ? status('warn', _('Drops: %d').format(d.drops)) : _('No drops'))
	]);
}

/* --- line chart --- */
const W = { '5m': 300, '1h': 3600, '24h': 86400 };
const STEPS = { '5m': 60, '1h': 600, '24h': 14400 };

function niceStep(raw) {
	const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
	return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/* conf: { title, series:[{ name, col, color }], fmt, tick, zero, pad, wide, max } */
const Chart = baseclass.extend({
	__init__: function(conf) {
		this.conf = conf; this.table = false; this.hover = null; this.data = null;
		this.keys = E('div', { 'style': 'display:flex;flex-wrap:wrap;gap:2px 16px' });
		this.plot = E('div', { 'class': 'pm5-plot', 'tabindex': '0', 'role': 'img', 'aria-label': conf.title });
		this.node = E('div', { 'class': 'pm5-card' + (conf.wide ? ' pm5-wide' : '') }, [
			E('div', { 'class': 'pm5-head' }, [ E('h4', {}, [ conf.title ]), this.keys ]), this.plot ]);
		this.plot.addEventListener('pointermove', ev => this.point(ev.clientX));
		this.plot.addEventListener('pointerdown', ev => this.point(ev.clientX));
		this.plot.addEventListener('pointerleave', () => this.focus(null));
		this.plot.addEventListener('blur', () => this.focus(null));
		this.plot.addEventListener('keydown', ev => {
			if (this.table || !this.data || !this.data.rows.length) return;
			const n = this.data.rows.length - 1, i = this.hover == null ? n : this.hover;
			const to = { ArrowLeft: Math.max(0, i - 1), ArrowRight: Math.min(n, i + 1), Home: 0, End: n }[ev.key];
			if (to == null) return;
			ev.preventDefault(); this.focus(to);
		});
		if (window.ResizeObserver) new ResizeObserver(() => {
			const w = this.plot.clientWidth;
			if (w && w != this.width) this.draw();
		}).observe(this.plot);
	},

	set: function(data, range) {
		const keep = this.hover != null && this.data ? this.data.rows[this.hover][0] : null;
		this.data = data; this.range = range; this.hover = null;
		if (keep != null) { const i = data.rows.findIndex(r => r[0] >= keep); if (i >= 0) this.hover = i; }
		this.draw();
	},

	last: function(col) {
		for (let i = this.data.rows.length - 1; i >= 0; i--) if (this.data.rows[i][col] != null) return this.data.rows[i][col];
		return null;
	},

	draw: function() {
		const c = this.conf, d = this.data;
		if (!d) return;
		this.keys.replaceChildren(...c.series.map(s => E('span', { 'class': 'pm5-key' }, [
			c.series.length > 1 ? E('i', { 'style': 'background:' + s.color }) : '',
			c.series.length > 1 ? s.name + ' ' : '', E('b', {}, [ c.fmt(this.last(s.col)) ]) ])));
		if (this.table) return this.drawTable();

		const w = this.width = this.plot.clientWidth || 600, h = c.wide ? 230 : 170, L = 58, R = 10, T = 10, B = 24;
		const t1 = d.now, t0 = t1 - W[this.range], base = Date.now();
		const rows = d.rows.filter(r => r[0] >= t0 && c.series.some(s => r[s.col] != null));
		if (rows.length < 2) {
			this.plot.replaceChildren(E('div', { 'class': 'pm5-empty' }, [
				d.rows.length > 1 ? _('No data: the fiber is off or there is no signal.') : this.range == '24h' ? _('Collecting data: the line appears here after about 5 minutes.') : _('Collecting data…') ]));
			return;
		}
		let lo = Infinity, hi = -Infinity;
		for (const r of rows) for (const s of c.series) if (r[s.col] != null) { lo = Math.min(lo, r[s.col]); hi = Math.max(hi, r[s.col]); }
		if (c.zero) { lo = 0; hi = Math.max(hi * 1.08, c.pad); }
		else if (hi - lo < c.pad) { const m = (hi + lo) / 2; lo = m - c.pad / 2; hi = m + c.pad / 2; }
		if (c.max) hi = c.max;
		const st = niceStep((hi - lo) / 4);
		lo = Math.floor(lo / st + 1e-9) * st; hi = Math.ceil(hi / st - 1e-9) * st;
		const x = t => L + (t - t0) / (t1 - t0) * (w - L - R), y = v => T + (hi - v) / (hi - lo) * (h - T - B);
		this.geo = { x, y, L, R, T, B, w, h, base };

		let out = '';
		for (let v = lo; v <= hi + st / 2; v += st)
			out += `<line x1="${L}" x2="${w - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="var(--line)" stroke-width="1"/>` +
				`<text x="${L - 8}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end">${c.tick(v, st)}</text>`;
		const sm = STEPS[this.range] * 1000 * (w < 420 && this.range != '24h' ? 2 : 1), off = new Date(base).getTimezoneOffset() * 60000;
		for (let ms = Math.ceil((base - W[this.range] * 1000 - off) / sm) * sm + off; ms <= base; ms += sm) {
			const px = x(t1 - (base - ms) / 1000);
			if (px > L + 14 && px < w - R - 12) out += `<text x="${px.toFixed(1)}" y="${h - 6}" text-anchor="middle">${clock(ms)}</text>`;
		}
		for (const s of c.series) {
			// gaps in the data stay gaps
			const parts = []; let cur = null, prev = null;
			for (const r of d.rows) {
				if (r[0] < t0) continue;
				if (r[s.col] == null || (prev != null && r[0] - prev > d.step * 3)) cur = null;
				prev = r[0];
				if (r[s.col] == null) continue;
				if (!cur) parts.push(cur = []);
				cur.push([ x(r[0]), y(r[s.col]) ]);
			}
			for (const p of parts) {
				const line = p.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L');
				if (c.zero) out += `<path d="M${line}L${p[p.length - 1][0].toFixed(1)} ${y(lo)}L${p[0][0].toFixed(1)} ${y(lo)}Z" fill="${s.color}" opacity=".1"/>`;
				out += `<path d="M${line}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
			}
		}
		out += '<g class="cur"></g>';
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('height', h);
		svg.innerHTML = out;
		this.tip = E('div', { 'class': 'pm5-tip', 'style': 'display:none' });
		this.plot.replaceChildren(svg, this.tip);
		if (this.hover != null) this.focus(this.hover);
	},

	drawTable: function() {
		const c = this.conf, base = Date.now(), d = this.data;
		this.width = this.plot.clientWidth;
		this.plot.replaceChildren(E('div', { 'class': 'pm5-table' }, [ E('table', {}, [
			E('tr', {}, [ E('th', {}, [ _('Time') ]), ...c.series.map(s => E('th', {}, [ s.name ])) ]),
			...d.rows.slice().reverse().map(r => E('tr', {}, [
				E('td', {}, [ clock(base - (d.now - r[0]) * 1000, true) ]), ...c.series.map(s => E('td', {}, [ c.fmt(r[s.col]) ])) ]))
		]) ]));
	},

	point: function(cx) {
		if (this.table || !this.data || !this.geo || !this.tip) return;
		const px = cx - this.plot.getBoundingClientRect().left;
		let best = null, dist = Infinity;
		this.data.rows.forEach((r, i) => { const q = Math.abs(this.geo.x(r[0]) - px); if (q < dist) { dist = q; best = i; } });
		this.focus(best);
	},

	focus: function(i) {
		this.hover = i;
		if (this.table || !this.tip || !this.geo) return;
		const g = this.plot.querySelector('.cur'), r = i == null ? null : this.data.rows[i], c = this.conf, o = this.geo;
		if (!g || !r || o.x(r[0]) < o.L) { if (g) g.innerHTML = ''; this.tip.style.display = 'none'; return; }
		const px = o.x(r[0]);
		g.innerHTML = `<line x1="${px}" x2="${px}" y1="${o.T}" y2="${o.h - o.B}" stroke="var(--ink2)" stroke-width="1"/>` +
			c.series.filter(s => r[s.col] != null).map(s => `<circle cx="${px}" cy="${o.y(r[s.col])}" r="4.5" fill="${s.color}" stroke="var(--card)" stroke-width="2"/>`).join('');
		this.tip.replaceChildren(E('div', {}, [ clock(o.base - (this.data.now - r[0]) * 1000, true) ]),
			...c.series.map(s => E('div', { 'class': 'pm5-key' }, [ E('i', { 'style': 'background:' + s.color }), s.name + ' ', E('b', {}, [ c.fmt(r[s.col]) ]) ])));
		this.tip.style.display = '';
		const tw = this.tip.offsetWidth;
		this.tip.style.left = Math.max(0, Math.min(o.w - tw, px + (px > o.w / 2 ? -tw - 12 : 12))) + 'px';
	}
});

return baseclass.extend({
	live: () => L.resolveDefault(callLive(), {}),
	history: range => L.resolveDefault(callHistory(range), {}).then(d => ({ now: d.now || 0, step: d.step || 2, rows: d.rows || [] })),
	path, tiles, Chart, rate, dec,
	style: () => E('style', { 'type': 'text/css' }, [ CSS ])
});
