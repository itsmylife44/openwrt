'use strict';
'require view';
'require fs';
'require ui';
'require rpc';
'require request';

/* The PM5100 is a bridge and has no internet access of its own, so the browser
 * downloads the image and hands it over. The files live on a branch because
 * GitHub does not allow other pages to read release downloads. */
const BASE = 'https://raw.githubusercontent.com/itsmylife44/pm5100-openwrt/firmware/';
const RELEASES = 'https://github.com/itsmylife44/pm5100-openwrt/releases';
const TARGET = '/tmp/firmware.bin';
const MAX = 24 * 1024 * 1024;

function newer(a, b) {
	const x = String(a).split('.'), y = String(b).split('.');
	for (let i = 0; i < Math.max(x.length, y.length); i++) {
		const d = (+x[i] || 0) - (+y[i] || 0);
		if (d) return d > 0;
	}
	return false;
}

function check() {
	return fetch(BASE + 'latest.json?t=' + Date.now(), { cache: 'no-store', referrerPolicy: 'no-referrer' }).then(r => {
		if (!r.ok) throw new Error(_('GitHub answered with error %d.').format(r.status));
		return r.json();
	}, () => { throw new Error(_('This browser cannot reach GitHub. Check that the PC is online.')); }).then(l => {
		if (!/^[0-9.]+$/.test(l.version) || !/^[\w.-]+\.bin$/.test(l.file) || !/^[0-9a-f]{64}$/.test(l.sha256) || !(l.size > 0 && l.size <= MAX))
			throw new Error(_('The version file on GitHub is not valid.'));
		return l;
	});
}

async function download(l, progress) {
	const r = await fetch(BASE + l.file, { cache: 'no-store', referrerPolicy: 'no-referrer' });
	if (!r.ok) throw new Error(_('GitHub answered with error %d.').format(r.status));
	const reader = r.body.getReader(), parts = [];
	let got = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		parts.push(value); got += value.length;
		if (got > l.size) break;
		progress(got / l.size);
	}
	if (got != l.size) throw new Error(_('The download is incomplete. Try again.'));
	return new Blob(parts);
}

function upload(blob, progress) {
	const data = new FormData();
	data.append('sessionid', rpc.getSessionID());
	data.append('filename', TARGET);
	data.append('filedata', blob);
	return request.post(L.env.cgi_base + '/cgi-upload', data, {
		timeout: 0, progress: ev => progress(ev.loaded / ev.total)
	}).then(r => {
		const reply = r.json();
		if (L.isObject(reply) && reply.failure) throw new Error(reply.message);
		return reply;
	});
}

function install(l) {
	const text = E('p', { 'class': 'spinning' }, [ '' ]), bar = E('div', {}, [ '' ]), wrap = E('div', { 'class': 'cbi-progressbar', 'title': '0%' }, [ bar ]);
	const step = label => { text.textContent = label; return f => {
		const p = Math.floor(Math.min(1, f) * 100) + '%';
		bar.style.width = p; wrap.setAttribute('title', p);
	}; };
	ui.showModal(_('Installing version %s').format(l.version), [ text, wrap ]);
	return download(l, step(_('Downloading from GitHub…')))
		.then(blob => upload(blob, step(_('Copying to the PM5100…'))))
		.then(reply => {
			wrap.style.display = 'none';
			step(_('Checking the image…'));
			if (reply.sha256sum != l.sha256) throw new Error(_('The checksum does not match: nothing was installed.'));
			return fs.exec('/sbin/sysupgrade', [ '--test', TARGET ]);
		}).then(r => {
			if (r.code) throw new Error(_('The PM5100 refused the image: %s').format((r.stdout || r.stderr || '').trim()));
			ui.showModal(_('Writing version %s').format(l.version), [
				E('p', { 'class': 'spinning' }, [ _('Do not unplug the PM5100. It restarts by itself after about 3 minutes, and this page opens again.') ]) ]);
			fs.exec('/sbin/sysupgrade', [ TARGET ]).catch(() => {});
			// the web server still answers while the upgrade gets ready
			window.setTimeout(() => ui.awaitReconnect(window.location.host), 45000);
		}).catch(e => {
			ui.hideModal();
			ui.addNotification(null, E('p', {}, [ e.message ]), 'danger');
		});
}

function confirmInstall(l) {
	ui.showModal(_('Install version %s?').format(l.version), [
		E('p', {}, [ _('The internet connection stops for a few minutes. Your settings are kept and the original Zyxel firmware is not touched.') ]),
		E('div', { 'class': 'right' }, [
			E('button', { 'class': 'btn', 'click': ui.hideModal }, [ _('Cancel') ]), ' ',
			E('button', { 'class': 'btn cbi-button-action important', 'click': () => install(l) }, [ _('Install') ])
		])
	]);
}

return view.extend({
	load: () => Promise.all([
		L.resolveDefault(fs.read('/etc/pm5100-release'), '{}'),
		L.resolveDefault(fs.exec_direct('/usr/sbin/pm5100-config', [ 'status' ], 'json'), {})
	]),

	render: function(data) {
		let mine = {};
		try { mine = JSON.parse(data[0]); } catch (e) {}
		const flash = !!(data[1] || {}).slot;
		const out = E('div', { 'aria-live': 'polite' });
		const row = (a, b) => E('tr', { 'class': 'tr' }, [ E('td', { 'class': 'td left', 'width': '33%' }, [ a ]), E('td', { 'class': 'td left' }, [ b ]) ]);
		const look = () => {
			out.replaceChildren(E('p', { 'class': 'spinning' }, [ _('Asking GitHub…') ]));
			return check().then(l => {
				const isNew = newer(l.version, mine.version || '0');
				out.replaceChildren(
					E('table', { 'class': 'table' }, [
						row(_('Latest version'), '%s (Linux %s, %s)'.format(l.version, l.kernel || '?', l.date || '?')),
						row(_('Download size'), '%.1f MB'.format(l.size / 1e6)) ]),
					!isNew ? E('p', {}, [ _('You have the latest version.') ])
						: !flash ? E('p', {}, [ _('OpenWrt was started from RAM, so it cannot be updated from here.') ])
						: E('button', { 'class': 'btn cbi-button-action important', 'click': () => confirmInstall(l) }, [ _('Install version %s').format(l.version) ]));
			}).catch(e => out.replaceChildren(E('div', { 'class': 'alert-message warning' }, [ e.message ])));
		};
		window.setTimeout(look, 0);
		return E([], [
			E('h2', {}, [ _('GitHub Update') ]),
			E('div', { 'class': 'cbi-section' }, [
				E('p', {}, [ _('Your browser downloads the image from GitHub and copies it to the PM5100. The PC needs internet access while this page is open.') ]),
				E('table', { 'class': 'table' }, [ row(_('Installed version'), mine.version ? '%s (Linux %s)'.format(mine.version, mine.kernel || '?') : _('Unknown')) ]),
				out,
				E('p', { 'style': 'margin-top:14px' }, [
					E('button', { 'class': 'btn cbi-button', 'click': ui.createHandlerFn(this, look) }, [ _('Check again') ]), ' ',
					E('a', { 'href': RELEASES, 'target': '_blank', 'rel': 'noreferrer' }, [ _('What changed') ]) ])
			])
		]);
	},

	handleSaveApply: null, handleSave: null, handleReset: null
});
