import { getVersion } from '@tauri-apps/api/app';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { message, open, save } from '@tauri-apps/plugin-dialog';
import { openUrl } from '@tauri-apps/plugin-opener';
import { strings } from '../strings';
import { LATEST_RELEASE_URL } from '../update';
import type { Stamp } from '../document/watch';
import type { Platform } from './types';

export function createTauriPlatform(): Platform {
  const win = getCurrentWebviewWindow();
  return {
    isMac: /Mac/i.test(navigator.userAgent),
    initialPath: () => invoke<string | null>('take_pending_path'),
    readDocument: (path) => invoke<string>('read_document', { path }),
    saveDocument: (path, contents) => invoke<void>('save_document', { path, contents }),
    async pickFile() {
      const picked = await open({
        multiple: false,
        directory: false,
        filters: [{ name: strings.markdownFilter, extensions: ['md', 'markdown'] }],
      });
      return typeof picked === 'string' ? picked : null;
    },
    openWindow: (path) => invoke<void>('open_document_window', { path }),
    documentLoaded: () => invoke<void>('document_loaded'),
    openUrl: (url) => openUrl(url),
    setTitle: (title) => win.setTitle(title),
    closeWindow: () => win.close(),
    imageUrl: (absPath) => convertFileSrc(absPath, 'mdimg'),
    async confirmUnsaved(name) {
      const answer = await message(strings.unsavedMessage(name), {
        title: strings.unsavedTitle,
        kind: 'warning',
        buttons: { yes: strings.save, no: strings.dontSave, cancel: strings.cancel },
      });
      if (answer === strings.save || answer === 'Yes') return 'save';
      if (answer === strings.dontSave || answer === 'No') return 'discard';
      return 'cancel';
    },
    appVersion: () => getVersion(),
    async fetchLatestRelease() {
      const res = await fetch(LATEST_RELEASE_URL, {
        headers: { Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
      return res.json();
    },
    documentStamp: (path) => invoke<Stamp | null>('document_stamp', { path }),
    async confirmReload(name) {
      const answer = await message(strings.changedMessage(name), {
        title: strings.changedTitle,
        kind: 'warning',
        buttons: { ok: strings.reloadFromDisk, cancel: strings.keepMine },
      });
      return answer === strings.reloadFromDisk || answer === 'Ok' ? 'reload' : 'keep';
    },
    async onFocus(cb) {
      await win.onFocusChanged(({ payload: focused }) => {
        if (focused) cb();
      });
    },
    async showError(msg) {
      await message(msg, { title: strings.appName, kind: 'error' });
    },
    async onLoadFile(cb) {
      await win.listen<string>('load-file', (e) => cb(e.payload));
    },
    async onFileDrop(cb) {
      await getCurrentWebview().onDragDropEvent((e) => {
        if (e.payload.type === 'drop') cb(e.payload.paths);
      });
    },
    async onFileDrag(cb) {
      await getCurrentWebview().onDragDropEvent((e) => {
        const type = e.payload.type;
        if (type === 'enter' || type === 'over') cb(true);
        else cb(false); // 'leave' or 'drop'
      });
    },
    async createDocument(suggestedName) {
      const picked = await save({
        defaultPath: suggestedName,
        filters: [{ name: strings.markdownFilter, extensions: ['md', 'markdown'] }],
      });
      if (typeof picked !== 'string') return null;
      return invoke<string>('create_document', { path: picked });
    },
    async onCloseRequested(cb) {
      await win.onCloseRequested(async (event) => {
        if (!(await cb())) event.preventDefault();
      });
    },
  };
}
