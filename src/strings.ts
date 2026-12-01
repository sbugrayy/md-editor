/** Every user-visible string. Keep them here so translations can be added later. */
export const strings = {
  appName: 'md-editor',
  edit: 'Edit',
  preview: 'Preview',
  editTooltip: 'Edit (Ctrl+E)',
  previewTooltip: 'Preview (Ctrl+E)',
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
};
