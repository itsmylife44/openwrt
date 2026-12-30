'use strict';
'require view';
'require form';
'require rpc';
'require fs';
'require ui';
'require poll';

const callPloam = rpc.declare({ object: 'xpon.agent', method: 'ploam' });
const callTelemetry = rpc.declare({ object: 'xpon.agent', method: 'telemetry' });

const STATES = {
	1: _('Off or no signal'), 2: _('Signal found'), 3: _('Sending the serial number'),
	4: _('Measuring the distance'), 5: _('Connected to the provider'),
	6: _('Signal lost'), 7: _('Disabled by the provider')
};

function pick(res, name) { return res ? (res[name] || res) : {}; }
function unit(v, u) { return (v == null || isNaN(v)) ? '-' : '%.2f %s'.format(v, u); }

function readStatus() {
	return Promise.all([
		L.resolveDefault(callPloam(), {}),
		L.resolveDefault(callTelemetry(), {}),
		L.resolveDefault(fs.exec_direct('/usr/sbin/pm5100-config', [ 'status' ], 'json'), {}),
		L.resolveDefault(fs.exec_direct('/usr/sbin/pm5100-lan', [ 'status' ], 'json'), {})
	]);
}

function renderStatus(data) {
	const p = pick(data[0], 'ploam'), t = pick(data[1], 'telemetry'), c = data[2] || {}, l = data[3] || {};
	const modes = { client: _('assigned by the router'), server: _('fixed, no router found'), fiber: _('fixed, fiber enabled'), manual: _('set by hand') };
	const s = +p.state || 1;
	const rows = [
		[ _('State'), 'O%d - %s'.format(s, STATES[s] || '?') ],
		[ _('Received power'), unit(t.rx_dbm, 'dBm') ],
		[ _('Transmitted power'), unit(t.tx_dbm, 'dBm') ],
		[ _('Optics temperature'), unit(t.effective_temp_c, '°C') ],
		[ _('IP address'), l.ip ? '%s (%s)'.format(l.ip, modes[l.mode] || '?') : '-' ],
		[ _('Saved settings'), !c.slot ? _('No: OpenWrt was started from RAM')
			: (+c.copy ? _('Yes (save no. %d%s)').format(+c.copy, (c.date && !/1970/.test(c.date)) ? ', ' + c.date : '') : _('Not yet')) ]
	];
	return E('table', { 'class': 'table' }, rows.map(r => E('tr', { 'class': 'tr' }, [
		E('td', { 'class': 'td left', 'width': '33%' }, [ r[0] ]), E('td', { 'class': 'td left' }, [ r[1] ])
	])));
}

return view.extend({
	load: function() { return readStatus(); },

	render: function(data) {
		const box = E('div', {}, [ renderStatus(data) ]);
		const m = new form.Map('xpon', _('Fiber'),
			_('Copy the details of your old ONT here, then unplug it from the fiber: two devices with the same serial number interfere with each other. Use these details only on your own line.'));
		let s, o;

		s = m.section(form.TypedSection, 'pon-device', _('GPON identity'));
		s.anonymous = true; s.addremove = false;
		s.tab('main', _('Main details'));
		s.tab('more', _('Other details'));

		o = s.taboption('main', form.Flag, 'enabled', _('Enable the fiber'),
			_('After enabling it, connect the PM5100 to the WAN port of your router, not to a LAN port. While the fiber is enabled the PM5100 uses 192.168.1.1 and stops handing out IP addresses. To open this page again, connect the PC to the PM5100, give the PC a fixed IP such as 192.168.1.33 and open http://192.168.1.1.'));
		o.rmempty = false;

		o = s.taboption('main', form.Value, 'serial', _('GPON serial number'), _('4 letters and 8 hexadecimal digits, for example ABCD12345678.'));
		o.placeholder = 'ABCD12345678';
		o.validate = function(id, v) {
			if (!v) return this.section.formvalue(id, 'enabled') == '1' ? _('Required to enable the fiber') : true;
			return /^[A-Z]{4}[0-9A-F]{8}$/.test(v) ? true : _('Format: 4 capital letters and 8 hexadecimal digits');
		};
		o.write = function(id, v) {
			// the vendor ID is the first 4 letters: a new serial number must not keep the old one
			if (!this.section.formvalue(id, 'vendor_id')) this.map.data.unset('xpon', id, 'vendor_id');
			return this.super('write', [ id, v ]);
		};

		o = s.taboption('main', form.Value, 'equipment_id', _('Model (Equipment ID)'));
		o.datatype = 'maxlength(20)';
		o = s.taboption('main', form.Value, 'hw_version', _('Hardware version'));
		o.datatype = 'maxlength(14)';
		o = s.taboption('main', form.Value, 'sw_version_0', _('Software version 1'));
		o.datatype = 'maxlength(14)';
		o = s.taboption('main', form.Value, 'sw_version_1', _('Software version 2'));
		o.datatype = 'maxlength(14)';

		o = s.taboption('more', form.Value, 'vendor_id', _('Vendor ID'), _('Empty = the first 4 letters of the serial number.'));
		o.validate = (id, v) => (!v || /^[A-Z]{4}$/.test(v)) ? true : _('4 capital letters');
		o = s.taboption('more', form.Value, 'password', _('PLOAM password'), _('Only if your provider uses it.'));
		o.password = true;
		o = s.taboption('more', form.Value, 'loid', _('LOID'));
		o.datatype = 'maxlength(24)';
		o = s.taboption('more', form.Value, 'loid_password', _('LOID password'));
		o.password = true; o.datatype = 'maxlength(12)';
		o = s.taboption('more', form.ListValue, 'onu_type', _('ONT type'));
		o.value('', _('Automatic')); o.value('1', _('SFU (bridge only)')); o.value('2', _('HGU (router)'));
		o = s.taboption('more', form.Flag, 'lan_auto', _('Automatic IP'), _('With the fiber disabled and the PM5100 connected to a LAN port, it takes its address from the router (look for PM5100 in the router\'s device list). Without a router it stays on 192.168.1.1.'));
		o.default = '1'; o.rmempty = false;
		o = s.taboption('more', form.Flag, 'equip_pad_zero', _('Pad the model with zeros'), _('Needed when the old ONT pads the model with zeros, as the ZTE F6005 does. Leave it off for other models and try it only if registration fails.'));
		o = s.taboption('more', form.Flag, 'hw_accel', _('Hardware acceleration'), _('Traffic goes through the packet engine instead of the CPU. On a FiberCop line it reached 2.1 Gbit/s down and 1 up, against 0.6 and 0.4 without it. Turn it off only if you notice problems.'));
		o.default = '1'; o.rmempty = false;

		s = m.section(form.NamedSection, '_reset', '_reset');
		s.render = () => E('div', { 'class': 'cbi-section' }, [
			E('h3', {}, [ _('Reset') ]),
			E('p', {}, [ _('Erases all OpenWrt settings and reboots. The original firmware is not touched.') ]),
			E('button', { 'class': 'btn cbi-button-negative', 'click': ui.createHandlerFn(this, function() {
				if (!confirm(_('Erase all settings?'))) return;
				return fs.exec('/usr/sbin/pm5100-config', [ 'reset' ]).then(r => {
					if (r.code) throw new Error(r.stdout || r.stderr);
					ui.showModal(_('Rebooting'), [ E('p', { 'class': 'spinning' }, [ _('Settings erased. Open http://192.168.1.1 in a minute.') ]) ]);
					return fs.exec('/sbin/reboot');
				}).catch(e => ui.addNotification(null, E('p', e.message)));
			}) }, [ _('Reset and reboot') ])
		]);

		poll.add(() => readStatus().then(d => box.replaceChildren(renderStatus(d))), 5);
		return m.render().then(node => E([], [
			E('div', { 'class': 'cbi-section' }, [ E('h3', {}, [ _('Fiber status') ]), box ]), node ]));
	}
});
