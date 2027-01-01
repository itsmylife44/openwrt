'use strict';
'require baseclass';
'require pm5100.ui as pm';

return baseclass.extend({
	title: _('Fiber'),
	load: () => pm.live(),
	render: d => {
		const parts = [ pm.head(), pm.path(), pm.now() ];
		parts.forEach(p => p.set(d));
		return E('div', { 'class': 'pm5-page' }, [
			...parts.map(p => p.node),
			E('div', { 'class': 'pm5-foot' }, [ E('a', { 'href': L.url('admin/status/fiber') }, [ _('Open the charts') ]) ])
		]);
	}
});
