'use strict';
'require baseclass';
'require pm5100.ui as pm';

return baseclass.extend({
	title: _('Fiber'),
	load: () => pm.live(),
	render: d => E('div', { 'class': 'pm5' }, [
		pm.style(), pm.path(d), pm.tiles(d),
		E('a', { 'href': L.url('admin/status/fiber') }, [ _('Open the charts') ])
	])
});
