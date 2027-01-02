// SPDX-License-Identifier: GPL-3.0-or-later
// Share a text file the app made (ride recordings, HEAT TEST results). In the phone apps the
// file goes to the app's cache folder (Filesystem plugin) and the phone's share sheet opens
// (Share plugin): AirDrop, Messages, Files, Drive... Android's web view has no share of its
// own, so this is the way there. In a browser: the share sheet if it takes files, else a
// download.
import { registerPlugin, Capacitor } from '@capacitor/core';

const Filesystem = registerPlugin('Filesystem');
const Share = registerPlugin('Share');

export async function shareFile(name, text, mime = 'text/plain') {
  const native = Capacitor.getPlatform && Capacitor.getPlatform() !== 'web';
  if (native) {
    try {
      const w = await Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
      await Share.share({ title: name, files: [w.uri] });
      return 'shared';
    } catch (e) {
      if (/cancel/i.test(String(e && e.message))) return 'cancelled';
      console.warn('native share failed', e);
    }
  }
  try {
    const f = new File([text], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return 'shared'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return 'downloaded';
  } catch (e) { return 'failed'; }
}
