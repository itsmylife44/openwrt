'use strict';
'require view';
'require poll';
'require pm5100.ui as pm';

const deg = v => v == null ? '-' : pm.dec(v, 1) + ' °C';

return view.extend({
	load: () => Promise.all([ pm.live(), pm.history('5m') ]),

	render: function(data) {
		let range = '5m', wanted = 0, table = false;
		const traffic = new pm.Chart({ title: _('Traffic'), h: 240, unit: 'Mbit/s', div: 1e6, zero: true, pad: 1e6, ends: true, fmt: pm.rate,
			series: [ { name: _('Download'), col: 1, area: true }, { name: _('Upload'), col: 2 } ] });
		const minis = [
			new pm.Chart({ title: _('Received signal'), h: 130, unit: 'dBm', pad: 2, fmt: v => v == null ? _('No light') : pm.dec(v, 2) + ' dBm',
				series: [ { name: _('Signal'), col: 3 } ] }),
			new pm.Chart({ title: _('Temperatures'), h: 150, unit: '°C', pad: 10, ends: true, fmt: deg,
				series: [ { name: _('Optics'), col: 4 }, { name: _('CPU (estimate)'), short: _('CPU (est.)'), col: 5 } ] }),
			new pm.Chart({ title: _('CPU use'), h: 130, unit: '%', zero: true, pad: 100, max: 100, fmt: v => v == null ? '-' : pm.dec(v, 0) + ' %',
				series: [ { name: _('CPU use'), col: 6, area: true } ] })
		];
		const charts = [ traffic, ...minis ];
		const head = pm.head(true), path = pm.path(), now = pm.now(), facts = pm.facts();
		const live = d => [ head, path, now, facts ].forEach(p => p.set(d));
		const show = d => charts.forEach(c => c.set(d, range));
		const refresh = () => {
			const id = ++wanted;
			return pm.history(range).then(d => { if (id == wanted) show(d); });
		};

		/* range and table: one set of buttons per place, kept in step */
		const toggles = [], ranges = [];
		const controls = () => {
			const seg = [ [ '5m', _('5 minutes') ], [ '1h', _('1 hour') ], [ '24h', _('24 hours') ] ].map(r => {
				const b = E('button', { 'type': 'button', 'class': 'btn', 'aria-pressed': r[0] == range ? 'true' : 'false', 'click': () => {
					range = r[0];
					ranges.forEach(x => x[1].setAttribute('aria-pressed', x[0] == range ? 'true' : 'false'));
					refresh();
				} }, [ r[1] ]);
				ranges.push([ r[0], b ]);
				return b;
			});
			const toggle = E('button', { 'type': 'button', 'class': 'btn', 'click': () => {
				table = !table;
				toggles.forEach(b => b.textContent = table ? _('Show as chart') : _('Show as table'));
				charts.forEach(c => { c.table = table; c.draw(); });
			} }, [ _('Show as table') ]);
			toggles.push(toggle);
			return E('div', { 'class': 'pm5-controls' }, [ E('div', { 'class': 'pm5-seg', 'role': 'group', 'aria-label': _('Time range') }, seg), toggle ]);
		};

		// long averages change slowly: no need to ask for them every 2 seconds
		let turn = 0;
		poll.add(() => {
			turn++;
			const jobs = [ pm.live().then(live) ];
			if (range == '5m' || turn % 5 == 0) jobs.push(refresh());
			return Promise.all(jobs);
		}, 2);
		live(data[0]);
		show(data[1]);

		return E('div', { 'class': 'pm5-page' }, [
			head.node, path.node, now.node,
			E('div', { 'class': 'pm5-surface pm5-chart-card' }, [
				E('div', { 'class': 'pm5-tools' }, [ E('h2', {}, [ _('Traffic') ]), controls() ]), traffic.node ]),
			E('details', { 'class': 'pm5-surface pm5-tech' }, [
				E('summary', {}, [ _('Technical details'), pm.SVG('<path d="m6 9 6 6 6-6"/>') ]),
				E('div', { 'class': 'pm5-body' }, [
					facts.node,
					E('div', { 'class': 'pm5-tools' }, [ E('h2', {}, [ _('History') ]), controls() ]),
					...minis.flatMap(c => [ E('h3', {}, [ c.conf.title ]), c.node ])
				])
			]),
			E('div', { 'class': 'pm5-foot' }, [
				E('span', {}, [ _('Charts start again after a restart.') ]),
				E('a', { 'href': L.url('admin/network/fiber') }, [ _('Fiber settings') ]) ])
		]);
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
