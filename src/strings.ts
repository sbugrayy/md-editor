/** Every user-visible string, in English and Turkish. */

export const en = {
  appName: 'Mdot',
  edit: 'Edit',
  preview: 'Preview',
  openFile: 'Open a Markdown file',
  dropHint: 'or drop one here',
  diagramError: 'Diagram could not be rendered',
  openFailed: 'Could not open the file:\n',
  saveFailed: 'Could not save the file:\n',
  unsavedTitle: 'Unsaved changes',
  unsavedMessage: (name: string) => `Do you want to save the changes you made to "${name}"?`,
  save: 'Save',
  dontSave: "Don't Save",
  cancel: 'Cancel',
  markdownFilter: 'Markdown',
  outline: 'Outline',
  outlineToggle: 'Toggle outline',
  find: 'Find in document',
  findPlaceholder: 'Find',
  noMatches: 'No matches',
  previous: 'Previous match',
  next: 'Next match',
  closeFind: 'Close',
  copy: 'Copy',
  copied: 'Copied',
  recentFiles: 'Recent files',
  fileMissing: 'That file no longer exists:\n',
  changedTitle: 'File changed on disk',
  changedMessage: (name: string) =>
    `"${name}" was changed by another program. Load the version on disk and lose your unsaved changes, or keep your version?`,
  reloadFromDisk: 'Load disk version',
  keepMine: 'Keep my version',
  updateAvailable: (version: string) => `Mdot ${version} is available.`,
  updateDownload: 'Download',
  updateLater: 'Later',
  sourceView: 'Source',
  sourceViewHint: 'Show the Markdown source',
  reportIssue: 'Report an issue',
  projectPage: 'Project page',
};

export type Strings = typeof en;

export const tr: Strings = {
  appName: 'Mdot',
  edit: 'Düzenle',
  preview: 'Önizle',
  openFile: 'Bir Markdown dosyası aç',
  dropHint: 'ya da buraya sürükle',
  diagramError: 'Diyagram çizilemedi',
  openFailed: 'Dosya açılamadı:\n',
  saveFailed: 'Dosya kaydedilemedi:\n',
  unsavedTitle: 'Kaydedilmemiş değişiklikler',
  unsavedMessage: (name: string) => `"${name}" dosyasında yaptığın değişiklikleri kaydetmek istiyor musun?`,
  save: 'Kaydet',
  dontSave: 'Kaydetme',
  cancel: 'İptal',
  markdownFilter: 'Markdown',
  outline: 'Başlıklar',
  outlineToggle: 'Başlık panelini aç/kapat',
  find: 'Belgede ara',
  findPlaceholder: 'Ara',
  noMatches: 'Sonuç yok',
  previous: 'Önceki',
  next: 'Sonraki',
  closeFind: 'Kapat',
  copy: 'Kopyala',
  copied: 'Kopyalandı',
  recentFiles: 'Son açılanlar',
  fileMissing: 'Bu dosya artık yok:\n',
  changedTitle: 'Dosya diskte değişti',
  changedMessage: (name: string) =>
    `"${name}" başka bir program tarafından değiştirildi. Diskteki sürümü yükleyip kaydedilmemiş değişikliklerini kaybetmek mi, yoksa kendi sürümünü korumak mı istersin?`,
  reloadFromDisk: 'Diskteki sürümü yükle',
  keepMine: 'Benim sürümümü koru',
  updateAvailable: (version: string) => `Mdot ${version} yayınlandı.`,
  updateDownload: 'İndir',
  updateLater: 'Daha sonra',
  sourceView: 'Kaynak',
  sourceViewHint: 'Markdown kaynağını göster',
  reportIssue: 'Sorun bildir',
  projectPage: 'Proje sayfası',
};

/** Live strings: English until applyLocale() runs. */
export const strings = {
  ...en,
  editTooltip: '',
  previewTooltip: '',
  outlineTooltip: '',
  findTooltip: '',
  sourceViewTooltip: '',
};

/** Chooses Turkish when the system language is Turkish, and shows Cmd or Ctrl in tooltips. */
export function applyLocale(language: string, isMac: boolean): void {
  const dict = /^tr\b/i.test(language) ? tr : en;
  const mod = isMac ? 'Cmd' : 'Ctrl';
  Object.assign(strings, dict, {
    editTooltip: `${dict.edit} (${mod}+E)`,
    previewTooltip: `${dict.preview} (${mod}+E)`,
    outlineTooltip: `${dict.outlineToggle} (${mod}+Shift+L)`,
    findTooltip: `${dict.find} (${mod}+F)`,
    sourceViewTooltip: `${dict.sourceViewHint} (${mod}+/)`,
  });
}

applyLocale('en', false);
