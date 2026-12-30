'use strict';
'require view';
'require poll';
'require pm5100.ui as pm';

const deg = v => v == null ? '-' : pm.dec(v, 1) + ' °C';

return view.extend({
	load: () => Promise.all([ pm.live(), pm.history('5m') ]),

	render: function(data) {
		let range = '5m', wanted = 0;
		const places = st => st >= 1 && st % 1 == 0 ? 0 : 1;
		const charts = [
			new pm.Chart({ title: _('Traffic'), wide: true, zero: true, pad: 1e6, fmt: pm.rate,
				series: [ { name: 'Download', col: 1, color: 'var(--c1)' }, { name: 'Upload', col: 2, color: 'var(--c2)' } ],
				tick: (v, st) => v == 0 ? '0' : v >= 1e9 ? pm.dec(v / 1e9, st < 1e9 ? (st % 1e8 ? 2 : 1) : 0) + ' G' : v >= 1e6 ? pm.dec(v / 1e6, places(st / 1e6)) + ' M' : pm.dec(v / 1e3, 0) + ' k' }),
			new pm.Chart({ title: _('Received signal'), pad: 2, fmt: v => v == null ? '-' : pm.dec(v, 2) + ' dBm',
				series: [ { name: _('Signal'), col: 3, color: 'var(--c1)' } ], tick: (v, st) => pm.dec(v, places(st)) }),
			new pm.Chart({ title: _('Temperatures'), pad: 10, fmt: deg,
				series: [ { name: _('Optics'), col: 4, color: 'var(--c1)' }, { name: _('CPU (estimate)'), col: 5, color: 'var(--c2)' } ],
				tick: (v, st) => pm.dec(v, places(st)) + '°' }),
			new pm.Chart({ title: _('CPU usage'), wide: true, zero: true, pad: 100, max: 100, fmt: v => v == null ? '-' : pm.dec(v, 0) + ' %',
				series: [ { name: _('CPU'), col: 6, color: 'var(--c1)' } ], tick: v => pm.dec(v, 0) + '%' })
		];
		const top = E('div', {}, [ pm.path(data[0]), pm.tiles(data[0]) ]);
		const show = d => charts.forEach(c => c.set(d, range));
		const refresh = () => {
			const id = ++wanted;
			return pm.history(range).then(d => { if (id == wanted) show(d); });
		};
		const buttons = [ [ '5m', _('5 minutes') ], [ '1h', _('1 hour') ], [ '24h', _('24 hours') ] ].map(r =>
			E('button', { 'type': 'button', 'aria-pressed': r[0] == range ? 'true' : 'false', 'click': ev => {
				range = r[0];
				buttons.forEach(b => b.setAttribute('aria-pressed', b == ev.currentTarget ? 'true' : 'false'));
				refresh();
			} }, [ r[1] ]));
		const table = E('button', { 'type': 'button', 'class': 'pm5-btn', 'aria-pressed': 'false', 'click': ev => {
			const on = ev.currentTarget.getAttribute('aria-pressed') != 'true';
			ev.currentTarget.setAttribute('aria-pressed', on ? 'true' : 'false');
			charts.forEach(c => { c.table = on; c.draw(); });
		} }, [ _('Show as table') ]);

		// long averages change slowly: no need to ask for them every 2 seconds
		let turn = 0;
		poll.add(() => {
			turn++;
			const jobs = [ pm.live().then(d => top.replaceChildren(pm.path(d), pm.tiles(d))) ];
			if (range == '5m' || turn % 5 == 0) jobs.push(refresh());
			return Promise.all(jobs);
		}, 2);
		window.setTimeout(() => show(data[1]), 0);

		return E('div', { 'class': 'pm5' }, [
			pm.style(),
			E('h2', {}, [ _('Fiber') ]),
			top,
			E('div', { 'class': 'pm5-bar' }, [ E('div', { 'class': 'pm5-seg', 'role': 'group', 'aria-label': _('Period') }, buttons), table ]),
			E('div', { 'class': 'pm5-grid' }, charts.map(c => c.node)),
			E('p', { 'style': 'margin-top:14px' }, [
				_('The charts are kept in memory and start again after every reboot.'), ' ',
				E('a', { 'href': L.url('admin/network/fiber') }, [ _('Fiber settings') ]) ])
		]);
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
