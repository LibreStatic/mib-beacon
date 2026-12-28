/** MIBs list, MIB workspace, source editor and file import. */
export interface MibEditorUiMessages {
  filterUser: string;
  filterBase: string;
  filterAll: string;
  originFilter: string;
  searchModules: string;
  noModuleMatches: string;
  columnModule: string;
  columnDefinitions: string;
  columnRevision: string;
  columnOrigin: string;
  selectModule: string;
  importSource: string;
  tabFiles: string;
  tabUrl: string;
  tabPaste: string;
  moduleSelector: string;
  chooseModule: string;
  actionsFor: string;
  unloadQuestion: string;
  unloadHint: string;
  unloadModule: string;
  viewImport: string;
  importMib: string;
  handledByEngine: string;
  fromUrl: string;
  working: string;
  fetchImport: string;
  pastedHint: string;
  pasteMib: string;
  importPasted: string;
  workspaceTitle: string;
  loadedModules: string;
  openSourceWorkspace: string;
  noModules: string;
  selectedModule: string;
  openFocusedTree: string;
  importDialogHint: string;
  viewProgress: string;
  importMibs: string;
  tapModule: string;
  loadedMibs: string;
  import: string;
  noMibs: string;
  parseDiagnostics: string;
  unload: string;
  focusName: string;
  allMibs: string;
  addFilesHint: string;
  mibsSubtitle: string;
  allLoaded: string;
  loadedPill_zero: string;
  loadedPill_one: string;
  loadedPill_two: string;
  loadedPill_few: string;
  loadedPill_many: string;
  loadedPill_other: string;
  userBase: string;
  totalUser: string;
  base: string;
  user: string;
  indexedDefinitions_zero: string;
  indexedDefinitions_one: string;
  indexedDefinitions_two: string;
  indexedDefinitions_few: string;
  indexedDefinitions_many: string;
  indexedDefinitions_other: string;
  objectsOpen_zero: string;
  objectsOpen_one: string;
  objectsOpen_two: string;
  objectsOpen_few: string;
  objectsOpen_many: string;
  objectsOpen_other: string;
  definitions_zero: string;
  definitions_one: string;
  definitions_two: string;
  definitions_few: string;
  definitions_many: string;
  definitions_other: string;
  openTree: string;
  importRunning: string;
  running: string;
  wireOid: string;
  wireWhole: string;
  wireInt32: string;
  wireUnsigned: string;
  wireUnsignedRange: string;
  wireCounter64: string;
  wireCounter64Range: string;
  wireObjectId: string;
  wireIpv4: string;
  wireHexEven: string;
  wireHexChars: string;
  mibRangeError: string;
  mibSizeError: string;
  mibSizeBytes: string;
  mibRangeOr: string;
  previewState_success: string;
  previewState_error: string;
  lastState: string;
  lastLoaded: string;
  lastFailed: string;
  semanticDiff: string;
  preview: string;
  noModuleParsed: string;
  lastGoodPreview: string;
  serverHistory: string;
  undoSeparate: string;
  current: string;
  restore: string;
  cancel: string;
  continue: string;
  openWorkspace: string;
  workspaceName: string;
  workspaceOpen: string;
  newDocumentCmd: string;
  cloneSelected: string;
  loadUserFirst: string;
  validateCmd: string;
  selectDocumentFirst: string;
  waitSaveOrReconcile: string;
  compareCmd: string;
  waitBeforeCompare: string;
  activateCmd: string;
  validateBeforeActivate: string;
  activateConfirm: string;
  activateReplaces: string;
  exportCmd: string;
  undoCmd: string;
  reconcileBeforeEdit: string;
  discardCmd: string;
  reconcileBeforeDiscard: string;
  reconcileCmd: string;
  noUncertain: string;
  findReplaceCmd: string;
  searchNeedsWeb: string;
  restorePreviousCmd: string;
  noPrevious: string;
  waitOperation: string;
  restoreConfirm: string;
  restoreBecomesDraft: string;
  deleteDocumentCmd: string;
  reconcileBeforeDelete: string;
  deleteConfirm: string;
  deleteRemoves: string;
  sourceWorkspace: string;
  safelyEdit: string;
  startHint: string;
  newBlank: string;
  uploadMib: string;
  pasteSource: string;
  createFromPaste: string;
  backToCatalog: string;
  draftIsolated: string;
  documents: string;
  new: string;
  upload: string;
  paste: string;
  cloneLoaded: string;
  cloneHint: string;
  actions: string;
  validateDraft: string;
  compareActive: string;
  activate: string;
  export: string;
  undoLocal: string;
  discardDraft: string;
  reconcileSave: string;
  reloadRemote: string;
  delete: string;
  saveUncertain: string;
  newerRemote: string;
  pasteToAdd: string;
  createPasted: string;
  sourceState: string;
  notAssociated: string;
  loadingWorkspace: string;
  creatingBlank: string;
  untitledMib: string;
  blankCreated: string;
  selectingSource: string;
  noSource: string;
  uploadedMib: string;
  importedDraft: string;
  creatingUploaded: string;
  pastedMib: string;
  pastedAdded: string;
  cloning: string;
  bundledNoSource: string;
  copyOf: string;
  cloned: string;
  comparingActive: string;
  validating: string;
  waitBeforeValidate: string;
  draftChanged: string;
  parseProblems: string;
  parsedOk: string;
  activated: string;
  reconcilingSave: string;
  remoteDiffers: string;
  saveReconciled: string;
  validateSelected: string;
  resolveAndValidate: string;
  changedConfirming: string;
  activating: string;
  deleting: string;
  deleted: string;
  restoring: string;
  restored: string;
  preparingExport: string;
  openDesktop: string;
  exportReady: string;
  nativeLimit: string;
  documentCount_zero: string;
  documentCount_one: string;
  documentCount_two: string;
  documentCount_few: string;
  documentCount_many: string;
  documentCount_other: string;
  selectDocument: string;
  documentMeta: string;
  draftPill: string;
  recordMeta: string;
  unsaved: string;
  clean: string;
  state_confirmed: string;
  state_dirty: string;
  state_queued: string;
  state_updating: string;
  state_success: string;
  state_error: string;
  state_uncertain: string;
  state_conflict: string;
  loadedInCatalog: string;
  modulesList: string;
  revision: string;
  diagnosticLine: string;
  flowSummary: string;
  keywordsOpen: string;
  keywordsNew: string;
  keywordsFind: string;
  severity_error: string;
  severity_warning: string;
  severity_info: string;
  remoteDraftDiffers: string;
  lastEditNotSaved: string;
  droppedFiles: string;
  filesFoldersZip: string;
  reviewLocally: string;
  reading: string;
  chooseFiles: string;
  filePicker: string;
  chooseFolder: string;
  folderPicker: string;
  dropHere: string;
  iosHint: string;
  reviewImportTitle: string;
  reviewImport: string;
  notUploaded: string;
  connectedEngine: string;
  chooseOneSource: string;
  includeFile: string;
  baseModule: string;
  keepExisting: string;
  replace: string;
  enableResolver: string;
  enabling: string;
  stubNotice: string;
  closeReview: string;
  startingDots: string;
  superseded: string;
  cancelledBeforeDispatch: string;
  parserCancelled: string;
  checkingResolver: string;
  resolverOff: string;
  noBoundary: string;
  missingEnd: string;
  strayEnd: string;
  importsSemicolon: string;
  noDeclaration: string;
  noModuleDecl: string;
  latin1: string;
  workerCouldNot: string;
  chooseValid: string;
  truncatedZip: string;
  noZipEntries: string;
  binaryContent: string;
  htmlResponse: string;
  noSmiDecl: string;
  hiddenSkipped: string;
  unsupportedExt: string;
  invalidZip: string;
  encryptedZip: string;
  traversalEntry: string;
  symlinks: string;
  nestedZip: string;
  traversalFile: string;
  couldNotRead: string;
  iosNoFolders: string;
  alreadyVisited: string;
  couldNotList: string;
  blocked: string;
  included: string;
  skipped: string;
  none: string;
  fileModules: string;
  fileImports: string;
  sourcesImport_zero: string;
  sourcesImport_one: string;
  sourcesImport_two: string;
  sourcesImport_few: string;
  sourcesImport_many: string;
  sourcesImport_other: string;
  destination: string;
  connectedEngineLabel: string;
  candidateSummary: string;
  fromModule: string;
  alreadyLoaded: string;
  externalDeps: string;
  importFiles_zero: string;
  importFiles_one: string;
  importFiles_two: string;
  importFiles_few: string;
  importFiles_many: string;
  importFiles_other: string;
  unbalancedAt: string;
  missingAssignment: string;
  smiParseFailed: string;
  batchParseFailed: string;
  cannotImport: string;
  alreadyLoadedChoose: string;
  chooseOneDefines: string;
  mustProvideAll: string;
  expandedLimit: string;
  candidateLimit: string;
  candidateBytes: string;
  importBytes: string;
  archiveBytes: string;
  ratioLimit: string;
  fileBytes: string;
  selectionCandidates: string;
  selectionBytes: string;
  dirDepth: string;
  sourceEditor: string;
  plainText: string;
  problems: string;
  largeSource: string;
  exportSource: string;
  openInDesktop: string;
  nativeEditorHint: string;
  draftSource: string;
  draftSourceLabel: string;
  nativeTooLarge: string;
  sizeLines_zero: string;
  sizeLines_one: string;
  sizeLines_two: string;
  sizeLines_few: string;
  sizeLines_many: string;
  sizeLines_other: string;
  cmCurrentMatch: string;
  cmOnLine: string;
  cmReplacedOnLine: string;
  cmReplacedMatches: string;
  cmGoToLine: string;
  cmGo: string;
  cmDiagnostics: string;
  cmNoDiagnostics: string;
  cmControlCharacter: string;
  operation_create: string;
  operation_clone: string;
  operation_autosave: string;
  operation_undo: string;
  operation_restore: string;
}

export const mibEditorUiEn: MibEditorUiMessages = {
  filterUser: 'User',
  filterBase: 'Base',
  filterAll: 'All',
  originFilter: 'Origin',
  searchModules: 'Search modules',
  noModuleMatches: 'No modules match',
  columnModule: 'Module',
  columnDefinitions: 'Definitions',
  columnRevision: 'Revision',
  columnOrigin: 'Origin',
  selectModule: 'Select a module',
  importSource: 'Import source',
  tabFiles: 'Files',
  tabUrl: 'URL',
  tabPaste: 'Paste text',
  moduleSelector: 'Module',
  chooseModule: 'Choose a module',
  actionsFor: 'Actions for {{name}}',
  unloadQuestion: 'Unload {{name}}?',
  unloadHint: 'Its definitions leave the catalog until you import it again.',
  unloadModule: 'Unload module',
  viewImport: 'Open import',
  importMib: 'Import MIB',
  handledByEngine: 'handled by engine',
  fromUrl: 'From URL',
  working: 'Working…',
  fetchImport: 'Fetch & import',
  pastedHint:
    'Pasted text is sent only to the connected engine for parsing. URL imports and enabled resolver sources make network requests from that engine (the LAN server in the web app).',
  pasteMib: 'Or paste MIB text',
  importPasted: 'Import pasted text',
  workspaceTitle: 'MIB Workspace',
  loadedModules: 'Loaded modules',
  openSourceWorkspace: 'Open source workspace',
  noModules: 'No modules',
  selectedModule: 'Selected module',
  openFocusedTree: 'Open focused tree',
  importDialogHint: 'Add files, fetch a URL, or paste SMI text in the import dialog.',
  viewProgress: 'View import progress…',
  importMibs: 'Import MIBs',
  tapModule: 'Tap a module to isolate its OID graph',
  loadedMibs: 'Loaded MIBs',
  import: 'Import',
  noMibs: 'No MIBs loaded',
  parseDiagnostics: 'Parse diagnostics for {{name}}',
  unload: 'Unload {{name}}',
  focusName: 'Focus {{name}}',
  allMibs: 'All MIBs',
  addFilesHint: 'Add files, fetch a URL, or paste SMI text.',
  mibsSubtitle: 'LOAD MODULES · REVIEW DEPENDENCIES · OPEN A FOCUSED OID TREE',
  allLoaded: 'All loaded MIBs',
  loadedPill_zero: '{{count}} LOADED',
  loadedPill_one: '{{count}} LOADED',
  loadedPill_two: '{{count}} LOADED',
  loadedPill_few: '{{count}} LOADED',
  loadedPill_many: '{{count}} LOADED',
  loadedPill_other: '{{count}} LOADED',
  userBase: '{{user}} user · {{base}} base',
  totalUser: '{{total}} total · {{user}} user',
  base: 'base',
  user: 'user',
  indexedDefinitions_zero: '{{count}} definitions indexed in the catalog',
  indexedDefinitions_one: '{{count}} definition indexed in the catalog',
  indexedDefinitions_two: '{{count}} definitions indexed in the catalog',
  indexedDefinitions_few: '{{count}} definitions indexed in the catalog',
  indexedDefinitions_many: '{{count}} definitions indexed in the catalog',
  indexedDefinitions_other: '{{count}} definitions indexed in the catalog',
  objectsOpen_zero: '{{count}} objects · open focused tree',
  objectsOpen_one: '{{count}} object · open focused tree',
  objectsOpen_two: '{{count}} objects · open focused tree',
  objectsOpen_few: '{{count}} objects · open focused tree',
  objectsOpen_many: '{{count}} objects · open focused tree',
  objectsOpen_other: '{{count}} objects · open focused tree',
  definitions_zero: '{{count}} definitions',
  definitions_one: '{{count}} definition',
  definitions_two: '{{count}} definitions',
  definitions_few: '{{count}} definitions',
  definitions_many: '{{count}} definitions',
  definitions_other: '{{count}} definitions',
  openTree: 'Open {{name}} tree',
  importRunning: 'Import {{state}}…',
  running: 'running',
  wireOid: 'OID must be a valid numeric OID, including any required instance suffix.',
  wireWhole: 'Value must be a whole number.',
  wireInt32: 'Integer is outside the signed 32-bit range.',
  wireUnsigned: 'Value must be a whole number between 0 and 4294967295.',
  wireUnsignedRange: '{{type}} is outside the unsigned 32-bit range.',
  wireCounter64: 'Counter64 must be an unsigned whole number.',
  wireCounter64Range: 'Counter64 is outside the unsigned 64-bit range.',
  wireObjectId: 'Object identifier value must be a complete numeric OID.',
  wireIpv4: 'Value must be a valid IPv4 address.',
  wireHexEven: 'Hex input must contain an even number of digits.',
  wireHexChars: 'Hex input contains a non-hexadecimal character.',
  mibRangeError: 'Value must satisfy the MIB range {{ranges}}.',
  mibSizeError: 'Value must satisfy the MIB size {{ranges}}.',
  mibSizeBytes: '{{range}} bytes',
  mibRangeOr: 'or',
  previewState_success: 'success',
  previewState_error: 'error',
  lastState: 'Last import: {{state}}',
  lastLoaded: 'Last import: {{loaded}} loaded',
  lastFailed: '{{failed}} failed',
  semanticDiff: 'Semantic diff',
  preview: 'Preview',
  noModuleParsed: 'No module parsed',
  lastGoodPreview:
    'The last successful preview remains available; the invalid draft cannot be activated.',
  serverHistory: 'Server revision history',
  undoSeparate: 'Local Undo is separate from these immutable server revisions.',
  current: 'Current',
  restore: 'Restore',
  cancel: 'Cancel',
  continue: 'Continue',
  openWorkspace: 'Open MIB workspace',
  workspaceName: 'MIB workspace',
  workspaceOpen: 'MIB workspace is open.',
  newDocumentCmd: 'New MIB workspace document',
  cloneSelected: 'Clone selected loaded module',
  loadUserFirst: 'Load a user module before cloning it into a workspace.',
  validateCmd: 'Validate MIB workspace draft',
  selectDocumentFirst: 'Select a workspace document first.',
  waitSaveOrReconcile: 'Wait for the draft save or reconcile its remote state first.',
  compareCmd: 'Compare MIB draft with active revision',
  waitBeforeCompare: 'Wait for the draft to finish saving before comparing.',
  activateCmd: 'Activate validated MIB draft',
  validateBeforeActivate: 'Validate the latest draft successfully before activating.',
  activateConfirm: 'Activate MIB draft?',
  activateReplaces: 'This replaces the active user module atomically.',
  exportCmd: 'Export MIB workspace source',
  undoCmd: 'Undo local MIB edit',
  reconcileBeforeEdit: 'Reconcile the remote editor state before editing.',
  discardCmd: 'Discard MIB draft',
  reconcileBeforeDiscard: 'Reconcile the remote editor state before discarding.',
  reconcileCmd: 'Reconcile uncertain MIB save',
  noUncertain: 'No uncertain remote save needs reconciliation.',
  findReplaceCmd: 'Find and replace in MIB source',
  searchNeedsWeb: 'Search needs the desktop or web editor.',
  restorePreviousCmd: 'Restore previous MIB revision',
  noPrevious: 'No previous server revision is available.',
  waitOperation: 'Wait for the current editor operation to finish.',
  restoreConfirm: 'Restore MIB revision?',
  restoreBecomesDraft: 'The selected server revision will become the current draft.',
  deleteDocumentCmd: 'Delete MIB workspace document',
  reconcileBeforeDelete: 'Reconcile the remote editor state before deleting.',
  deleteConfirm: 'Delete workspace?',
  deleteRemoves: 'The draft and its server history will be removed.',
  sourceWorkspace: 'MIB source workspace',
  safelyEdit: 'Safely edit and validate source',
  startHint:
    'Create a blank draft, upload a source, or paste SMI text. Invalid drafts never replace the active catalog.',
  newBlank: 'New blank document',
  uploadMib: 'Upload MIB',
  pasteSource: 'Paste source',
  createFromPaste: 'Create from pasted source',
  backToCatalog: 'Back to catalog',
  draftIsolated: 'Draft text stays isolated until a successful preview and explicit confirmation.',
  documents: 'Documents',
  new: 'New',
  upload: 'Upload',
  paste: 'Paste',
  cloneLoaded: 'Clone loaded module',
  cloneHint: 'User-loaded sources can be copied into an isolated draft.',
  actions: 'Actions',
  validateDraft: 'Validate draft',
  compareActive: 'Compare with active',
  activate: 'Activate',
  export: 'Export',
  undoLocal: 'Undo local edit',
  discardDraft: 'Discard draft',
  reconcileSave: 'Reconcile remote save',
  reloadRemote: 'Reload remote draft',
  delete: 'Delete',
  saveUncertain: 'The last save outcome is uncertain. Reconcile before editing or retrying.',
  newerRemote:
    'A newer remote draft exists. Reconcile if this save may have succeeded, or reload it before making another change.',
  pasteToAdd: 'Paste source to add',
  createPasted: 'Create pasted workspace',
  sourceState: 'Source state',
  notAssociated: 'This draft is not currently associated with a loaded module.',
  loadingWorkspace: 'Loading workspace',
  creatingBlank: 'Creating blank document…',
  untitledMib: 'Untitled MIB',
  blankCreated: 'Blank workspace created.',
  selectingSource: 'Selecting MIB source…',
  noSource: 'No MIB source selected.',
  uploadedMib: 'Uploaded MIB',
  importedDraft: 'Imported {{name}} into a draft workspace.',
  creatingUploaded: 'Creating uploaded draft…',
  pastedMib: 'Pasted MIB',
  pastedAdded: 'Pasted source added as a draft workspace.',
  cloning: 'Cloning {{moduleName}}…',
  bundledNoSource:
    'This bundled module has no editable retained source. Choose a user-loaded module.',
  copyOf: 'Copy of {{moduleName}}',
  cloned: '{{moduleName}} cloned into a draft workspace.',
  comparingActive: 'Comparing with active source…',
  validating: 'Validating draft…',
  waitBeforeValidate: 'Wait for the draft to finish saving, or reconcile its remote state first.',
  draftChanged: 'The remote draft changed. Reload it before validating this document.',
  parseProblems: 'Draft has parse problems; it cannot be activated.',
  parsedOk: 'Draft parsed successfully.',
  activated: 'Draft activated. The active catalog now uses this revision.',
  reconcilingSave: 'Reconciling remote save…',
  remoteDiffers: 'Remote draft differs. Choose Reload remote draft to discard this local copy.',
  saveReconciled: 'Remote save reconciled; the submitted draft is present on the server.',
  validateSelected: 'Validate the currently selected document before activating.',
  resolveAndValidate: 'Resolve the editor state and validate the latest draft before activating.',
  changedConfirming: 'The draft changed while confirming. Validate it again before activating.',
  activating: 'Activating draft…',
  deleting: 'Deleting workspace…',
  deleted: 'Workspace deleted.',
  restoring: 'Restoring revision {{revision}}…',
  restored: 'Revision {{revision}} restored as a new draft.',
  preparingExport: 'Preparing source export…',
  openDesktop:
    'Open MIB Workspace on the desktop/appliance to edit sources above the native limit.',
  exportReady: 'Export ready: {{name}} ({{bytes}} bytes).',
  nativeLimit:
    'Native editing is limited to {{bytes}} bytes; export or open this source on desktop.',
  documentCount_zero: '{{count}} documents',
  documentCount_one: '{{count}} document',
  documentCount_two: '{{count}} documents',
  documentCount_few: '{{count}} documents',
  documentCount_many: '{{count}} documents',
  documentCount_other: '{{count}} documents',
  selectDocument: 'Select {{title}}',
  documentMeta: '{{source}} · draft r{{revision}}',
  draftPill: 'draft',
  recordMeta: 'confirmed r{{confirmed}} · draft r{{draft}} · {{state}}',
  unsaved: 'unsaved changes',
  clean: 'clean',
  state_confirmed: 'confirmed',
  state_dirty: 'dirty',
  state_queued: 'queued',
  state_updating: 'updating',
  state_success: 'success',
  state_error: 'error',
  state_uncertain: 'uncertain',
  state_conflict: 'conflict',
  loadedInCatalog: '{{name}} is loaded in the active catalog.',
  modulesList: 'Modules: {{names}}',
  revision: 'Revision {{revision}}',
  diagnosticLine: 'line {{line}}',
  flowSummary: 'Edit · validate · compare · activate',
  keywordsOpen: 'mib workspace source editor open',
  keywordsNew: 'mib workspace new blank',
  keywordsFind: 'mib workspace find search replace editor',
  severity_error: 'ERROR',
  severity_warning: 'WARNING',
  severity_info: 'INFO',
  remoteDraftDiffers: 'Remote draft differs.',
  lastEditNotSaved: 'The last edit of the MIB source may not have been saved.',
  droppedFiles: 'Dropped files',
  filesFoldersZip: 'Files, folders, or ZIP archives',
  reviewLocally: 'Review everything locally before it is sent to the engine.',
  reading: 'Reading…',
  chooseFiles: 'Choose files',
  filePicker: 'File picker',
  chooseFolder: 'Choose folder',
  folderPicker: 'Folder picker',
  dropHere: 'Or drop files and folders here',
  iosHint: 'iOS: choose multiple files or a ZIP archive; direct folder selection is unavailable.',
  reviewImportTitle: 'Review MIB file import',
  reviewImport: 'Review file import',
  notUploaded:
    'No selected file content has been uploaded. Confirming Import sends only the checked MIB sources to',
  connectedEngine: 'the connected engine',
  chooseOneSource: 'Choose exactly one source for',
  includeFile: 'Include {{path}}',
  baseModule: 'is a bundled base module and cannot be replaced.',
  keepExisting: 'Keep existing',
  replace: 'Replace',
  enableResolver: 'Enable dependency resolver',
  enabling: 'Enabling…',
  stubNotice:
    'Local semantic validation uses temporary dependency stubs, so it cannot verify external dependency contents. The engine validates the confirmed batch and resolved dependencies again.',
  closeReview: 'Close review',
  startingDots: 'Starting…',
  superseded: 'Superseded by a newer parser job',
  cancelledBeforeDispatch: 'Parser job was cancelled before dispatch',
  parserCancelled: 'Parser job cancelled by the user',
  checkingResolver: 'Checking dependency resolver settings…',
  resolverOff: 'Automatic dependency resolution is off.',
  noBoundary: 'No module boundary was found.',
  missingEnd: 'A module is missing its closing END.',
  strayEnd: 'An END appears without a matching module boundary.',
  importsSemicolon: 'IMPORTS is missing its terminating semicolon.',
  noDeclaration: 'MIB module contains no real declaration assignment',
  noModuleDecl: 'No MIB module declaration was found.',
  latin1: 'Decoded as Latin-1.',
  workerCouldNot: 'Worker could not parse this MIB file.',
  chooseValid: 'Choose at least one valid file to import.',
  truncatedZip: 'Truncated ZIP directory',
  noZipEntries: 'ZIP has no central directory entries',
  binaryContent: 'Binary content is not a MIB document.',
  htmlResponse: 'HTML responses are not MIB documents.',
  noSmiDecl: 'No SMI module declaration was found.',
  hiddenSkipped: 'Hidden and system files are skipped.',
  unsupportedExt: 'Unsupported file extension.',
  invalidZip: 'Invalid ZIP archive.',
  encryptedZip: 'Encrypted ZIP archives are not supported.',
  traversalEntry: 'Archive entry has an absolute or traversal path.',
  symlinks: 'Symbolic links in archives are not supported.',
  nestedZip: 'Nested ZIP archives are not expanded.',
  traversalFile: 'File has an absolute or traversal path.',
  couldNotRead: 'Could not read file.',
  iosNoFolders:
    'Folder selection is unavailable on iOS. Choose multiple files or a ZIP archive instead.',
  alreadyVisited: 'Directory was already visited.',
  couldNotList: 'Could not list directory.',
  blocked: 'blocked',
  included: 'included',
  skipped: 'skipped',
  none: 'none',
  fileModules: 'Modules: {{names}}',
  fileImports: 'Imports: {{names}}',
  sourcesImport_zero: 'File import ({{count}} sources)',
  sourcesImport_one: 'File import ({{count}} source)',
  sourcesImport_two: 'File import ({{count}} sources)',
  sourcesImport_few: 'File import ({{count}} sources)',
  sourcesImport_many: 'File import ({{count}} sources)',
  sourcesImport_other: 'File import ({{count}} sources)',
  destination: 'Destination: {{name}}',
  connectedEngineLabel: 'Connected engine',
  candidateSummary: '{{candidates}} candidates · {{selected}} selected / {{total}} expanded',
  fromModule: 'From {{name}}',
  alreadyLoaded: 'Already loaded: {{name}}',
  externalDeps: 'External dependencies (the resolver may search after confirmation):',
  importFiles_zero: 'Import {{count}} files',
  importFiles_one: 'Import {{count}} file',
  importFiles_two: 'Import {{count}} files',
  importFiles_few: 'Import {{count}} files',
  importFiles_many: 'Import {{count}} files',
  importFiles_other: 'Import {{count}} files',
  unbalancedAt: 'Unbalanced {{char}} at offset {{offset}}.',
  missingAssignment: '{{name}} {{macro}} is missing its ::= assignment.',
  smiParseFailed: 'Semantic SMI parse failed: {{error}}',
  batchParseFailed: 'Semantic batch parse failed: {{error}}',
  cannotImport: '{{path}} cannot be imported.',
  alreadyLoadedChoose: '{{module}} is already loaded; choose Replace or skip its file.',
  chooseOneDefines: 'Choose exactly one file that defines {{module}}.',
  mustProvideAll: 'Replacement must provide every module in the original source: {{modules}}.',
  expandedLimit: 'Archive exceeds the {{limit}} byte expanded limit.',
  candidateLimit: 'Import is limited to {{limit}} candidates.',
  candidateBytes: 'Candidate exceeds {{limit}} bytes.',
  importBytes: 'Import exceeds {{limit}} expanded bytes.',
  archiveBytes: 'Archive exceeds {{limit}} bytes.',
  ratioLimit: 'Archive exceeds the {{limit}}:1 compression ratio limit.',
  fileBytes: 'File exceeds {{limit}} bytes.',
  selectionCandidates: 'Selection is limited to {{limit}} candidates.',
  selectionBytes: 'Selection exceeds {{limit}} bytes.',
  dirDepth: 'Directory depth exceeds {{limit}}.',
  sourceEditor: 'MIB source editor',
  plainText: 'Plain text only · no source is executed in the editor',
  problems: 'Problems',
  largeSource: 'Large MIB source',
  exportSource: 'Export source',
  openInDesktop: 'Open in desktop/appliance',
  nativeEditorHint: 'Native bounded editor · server revisions remain separate',
  draftSource: 'Draft source',
  draftSourceLabel: 'MIB draft source',
  nativeTooLarge:
    'This document is {{bytes}} bytes, above the native editing limit of {{limit}} bytes. Keep it safe by exporting it or opening it on desktop/appliance.',
  sizeLines_zero: '{{bytes}} bytes · {{count}} lines',
  sizeLines_one: '{{bytes}} bytes · {{count}} line',
  sizeLines_two: '{{bytes}} bytes · {{count}} lines',
  sizeLines_few: '{{bytes}} bytes · {{count}} lines',
  sizeLines_many: '{{bytes}} bytes · {{count}} lines',
  sizeLines_other: '{{bytes}} bytes · {{count}} lines',
  cmCurrentMatch: 'current match',
  cmOnLine: 'on line',
  cmReplacedOnLine: 'replaced match on line $',
  cmReplacedMatches: 'replaced $ matches',
  cmGoToLine: 'Go to line',
  cmGo: 'go',
  cmDiagnostics: 'Diagnostics',
  cmNoDiagnostics: 'No diagnostics',
  cmControlCharacter: 'Control character',
  operation_create: 'create',
  operation_clone: 'clone',
  operation_autosave: 'autosave',
  operation_undo: 'undo',
  operation_restore: 'restore',
};

export const mibEditorUiEs: MibEditorUiMessages = {
  filterUser: 'Usuario',
  filterBase: 'De base',
  filterAll: 'Todos',
  originFilter: 'Origen',
  searchModules: 'Buscar módulos',
  noModuleMatches: 'Ningún módulo coincide',
  columnModule: 'Módulo',
  columnDefinitions: 'Definiciones',
  columnRevision: 'Revisión',
  columnOrigin: 'Origen',
  selectModule: 'Seleccioná un módulo',
  importSource: 'Origen de la importación',
  tabFiles: 'Archivos',
  tabUrl: 'URL',
  tabPaste: 'Pegar texto',
  moduleSelector: 'Módulo',
  chooseModule: 'Elegí un módulo',
  actionsFor: 'Acciones de {{name}}',
  unloadQuestion: '¿Descargar {{name}} de la memoria?',
  unloadHint: 'Sus definiciones salen del catálogo hasta que lo importes de nuevo.',
  unloadModule: 'Descargar módulo',
  viewImport: 'Abrir importación',
  importMib: 'Importar MIB',
  handledByEngine: 'lo procesa el motor',
  fromUrl: 'Desde URL',
  working: 'Procesando…',
  fetchImport: 'Descargar e importar',
  pastedHint:
    'El texto pegado solo se envía al motor conectado para analizarlo. Las importaciones por URL y las fuentes del resolvedor habilitadas hacen solicitudes de red desde ese motor (el servidor LAN en la aplicación web).',
  pasteMib: 'O pegá el texto MIB',
  importPasted: 'Importar texto pegado',
  workspaceTitle: 'Espacio de trabajo MIB',
  loadedModules: 'Módulos cargados',
  openSourceWorkspace: 'Abrir el editor de fuentes',
  noModules: 'Sin módulos',
  selectedModule: 'Módulo seleccionado',
  openFocusedTree: 'Abrir árbol enfocado',
  importDialogHint:
    'Agregá archivos, descargá una URL o pegá texto SMI en el diálogo de importación.',
  viewProgress: 'Ver el progreso de la importación…',
  importMibs: 'Importar MIB',
  tapModule: 'Tocá un módulo para aislar su grafo de OID',
  loadedMibs: 'MIB cargadas',
  import: 'Importar',
  noMibs: 'No hay MIB cargadas',
  parseDiagnostics: 'Diagnósticos de análisis de {{name}}',
  unload: 'Descargar {{name}} de la memoria',
  focusName: 'Enfocar {{name}}',
  allMibs: 'Todas las MIB',
  addFilesHint: 'Agregá archivos, descargá una URL o pegá texto SMI.',
  mibsSubtitle: 'CARGAR MÓDULOS · REVISAR DEPENDENCIAS · ABRIR UN ÁRBOL OID ENFOCADO',
  allLoaded: 'Todas las MIB cargadas',
  loadedPill_zero: '{{count}} CARGADAS',
  loadedPill_one: '{{count}} CARGADA',
  loadedPill_two: '{{count}} CARGADAS',
  loadedPill_few: '{{count}} CARGADAS',
  loadedPill_many: '{{count}} CARGADAS',
  loadedPill_other: '{{count}} CARGADAS',
  userBase: '{{user}} de usuario · {{base}} base',
  totalUser: '{{total}} en total · {{user}} de usuario',
  base: 'de base',
  user: 'usuario',
  indexedDefinitions_zero: '{{count}} definiciones indexadas en el catálogo',
  indexedDefinitions_one: '{{count}} definición indexada en el catálogo',
  indexedDefinitions_two: '{{count}} definiciones indexadas en el catálogo',
  indexedDefinitions_few: '{{count}} definiciones indexadas en el catálogo',
  indexedDefinitions_many: '{{count}} definiciones indexadas en el catálogo',
  indexedDefinitions_other: '{{count}} definiciones indexadas en el catálogo',
  objectsOpen_zero: '{{count}} objetos · abrir árbol enfocado',
  objectsOpen_one: '{{count}} objeto · abrir árbol enfocado',
  objectsOpen_two: '{{count}} objetos · abrir árbol enfocado',
  objectsOpen_few: '{{count}} objetos · abrir árbol enfocado',
  objectsOpen_many: '{{count}} objetos · abrir árbol enfocado',
  objectsOpen_other: '{{count}} objetos · abrir árbol enfocado',
  definitions_zero: '{{count}} definiciones',
  definitions_one: '{{count}} definición',
  definitions_two: '{{count}} definiciones',
  definitions_few: '{{count}} definiciones',
  definitions_many: '{{count}} definiciones',
  definitions_other: '{{count}} definiciones',
  openTree: 'Abrir el árbol de {{name}}',
  importRunning: 'Importación: {{state}}…',
  running: 'en curso',
  wireOid:
    'El OID debe ser un OID numérico válido, incluido el sufijo de instancia que corresponda.',
  wireWhole: 'El valor debe ser un número entero.',
  wireInt32: 'El entero está fuera del rango de 32 bits con signo.',
  wireUnsigned: 'El valor debe ser un número entero entre 0 y 4294967295.',
  wireUnsignedRange: '{{type}} está fuera del rango de 32 bits sin signo.',
  wireCounter64: 'Counter64 debe ser un número entero sin signo.',
  wireCounter64Range: 'Counter64 está fuera del rango de 64 bits sin signo.',
  wireObjectId: 'El valor de tipo Object Identifier debe ser un OID numérico completo.',
  wireIpv4: 'El valor debe ser una dirección IPv4 válida.',
  wireHexEven: 'La entrada hexadecimal debe tener una cantidad par de dígitos.',
  wireHexChars: 'La entrada hexadecimal contiene un carácter que no es hexadecimal.',
  mibRangeError: 'El valor debe cumplir el rango del MIB {{ranges}}.',
  mibSizeError: 'El valor debe cumplir el tamaño del MIB {{ranges}}.',
  mibSizeBytes: '{{range}} bytes',
  mibRangeOr: 'o',
  previewState_success: 'correcto',
  previewState_error: 'error',
  lastState: 'Última importación: {{state}}',
  lastLoaded: 'Última importación: {{loaded}} cargadas',
  lastFailed: '{{failed}} con error',
  semanticDiff: 'Diferencias semánticas',
  preview: 'Vista previa',
  noModuleParsed: 'No se reconoció ningún módulo',
  lastGoodPreview:
    'La última vista previa correcta sigue disponible; el borrador no válido no se puede activar.',
  serverHistory: 'Historial de revisiones del servidor',
  undoSeparate: 'Deshacer local es independiente de estas revisiones inmutables del servidor.',
  current: 'Actual',
  restore: 'Restaurar',
  cancel: 'Cancelar',
  continue: 'Continuar',
  openWorkspace: 'Abrir el espacio de trabajo MIB',
  workspaceName: 'Espacio de trabajo MIB',
  workspaceOpen: 'El espacio de trabajo MIB está abierto.',
  newDocumentCmd: 'Nuevo documento del espacio de trabajo MIB',
  cloneSelected: 'Clonar el módulo cargado seleccionado',
  loadUserFirst: 'Cargá un módulo de usuario antes de clonarlo en un espacio de trabajo.',
  validateCmd: 'Validar el borrador del espacio de trabajo MIB',
  selectDocumentFirst: 'Primero seleccioná un documento del espacio de trabajo.',
  waitSaveOrReconcile: 'Esperá a que se guarde el borrador o conciliá primero su estado remoto.',
  compareCmd: 'Comparar el borrador MIB con la revisión activa',
  waitBeforeCompare: 'Esperá a que termine de guardarse el borrador antes de comparar.',
  activateCmd: 'Activar el borrador MIB validado',
  validateBeforeActivate: 'Validá correctamente el último borrador antes de activarlo.',
  activateConfirm: '¿Activar el borrador MIB?',
  activateReplaces: 'Esto reemplaza de forma atómica el módulo de usuario activo.',
  exportCmd: 'Exportar la fuente del espacio de trabajo MIB',
  undoCmd: 'Deshacer la edición MIB local',
  reconcileBeforeEdit: 'Conciliá el estado remoto del editor antes de editar.',
  discardCmd: 'Descartar borrador MIB',
  reconcileBeforeDiscard: 'Conciliá el estado remoto del editor antes de descartar.',
  reconcileCmd: 'Conciliar un guardado MIB incierto',
  noUncertain: 'Ningún guardado remoto incierto necesita conciliación.',
  findReplaceCmd: 'Buscar y reemplazar en la fuente MIB',
  searchNeedsWeb: 'La búsqueda requiere el editor de escritorio o web.',
  restorePreviousCmd: 'Restaurar la revisión MIB anterior',
  noPrevious: 'No hay ninguna revisión anterior en el servidor.',
  waitOperation: 'Esperá a que termine la operación actual del editor.',
  restoreConfirm: '¿Restaurar la revisión MIB?',
  restoreBecomesDraft: 'La revisión del servidor seleccionada pasará a ser el borrador actual.',
  deleteDocumentCmd: 'Eliminar documento del espacio de trabajo MIB',
  reconcileBeforeDelete: 'Conciliá el estado remoto del editor antes de eliminar.',
  deleteConfirm: '¿Eliminar el espacio de trabajo?',
  deleteRemoves: 'Se eliminarán el borrador y su historial en el servidor.',
  sourceWorkspace: 'Espacio de trabajo de fuentes MIB',
  safelyEdit: 'Editá y validá fuentes con seguridad',
  startHint:
    'Creá un borrador en blanco, subí una fuente o pegá texto SMI. Los borradores no válidos nunca reemplazan el catálogo activo.',
  newBlank: 'Nuevo documento en blanco',
  uploadMib: 'Subir MIB',
  pasteSource: 'Pegar fuente',
  createFromPaste: 'Crear desde la fuente pegada',
  backToCatalog: 'Volver al catálogo',
  draftIsolated:
    'El texto del borrador queda aislado hasta que haya una vista previa correcta y una confirmación explícita.',
  documents: 'Documentos',
  new: 'Nuevo',
  upload: 'Subir',
  paste: 'Pegar',
  cloneLoaded: 'Clonar módulo cargado',
  cloneHint: 'Las fuentes cargadas por el usuario se pueden copiar a un borrador aislado.',
  actions: 'Acciones',
  validateDraft: 'Validar borrador',
  compareActive: 'Comparar con la activa',
  activate: 'Activar',
  export: 'Exportar',
  undoLocal: 'Deshacer edición local',
  discardDraft: 'Descartar borrador',
  reconcileSave: 'Conciliar guardado remoto',
  reloadRemote: 'Recargar borrador remoto',
  delete: 'Eliminar',
  saveUncertain:
    'El resultado del último guardado es incierto. Conciliá antes de editar o reintentar.',
  newerRemote:
    'Hay un borrador remoto más nuevo. Conciliá si este guardado pudo haberse aplicado, o recargalo antes de hacer otro cambio.',
  pasteToAdd: 'Pegá la fuente que querés agregar',
  createPasted: 'Crear espacio de trabajo pegado',
  sourceState: 'Estado de la fuente',
  notAssociated: 'Este borrador no está asociado a ningún módulo cargado.',
  loadingWorkspace: 'Cargando espacio de trabajo',
  creatingBlank: 'Creando documento en blanco…',
  untitledMib: 'MIB sin título',
  blankCreated: 'Se creó el espacio de trabajo en blanco.',
  selectingSource: 'Seleccionando fuente MIB…',
  noSource: 'No se seleccionó ninguna fuente MIB.',
  uploadedMib: 'MIB subida',
  importedDraft: 'Se importó {{name}} en un espacio de trabajo de borrador.',
  creatingUploaded: 'Creando borrador desde el archivo…',
  pastedMib: 'MIB pegada',
  pastedAdded: 'La fuente pegada se agregó como espacio de trabajo de borrador.',
  cloning: 'Clonando {{moduleName}}…',
  bundledNoSource:
    'Este módulo incluido no conserva una fuente editable. Elegí un módulo cargado por el usuario.',
  copyOf: 'Copia de {{moduleName}}',
  cloned: '{{moduleName}} se clonó en un espacio de trabajo de borrador.',
  comparingActive: 'Comparando con la fuente activa…',
  validating: 'Validando borrador…',
  waitBeforeValidate:
    'Esperá a que termine de guardarse el borrador o conciliá primero su estado remoto.',
  draftChanged: 'El borrador remoto cambió. Recargalo antes de validar este documento.',
  parseProblems: 'El borrador tiene problemas de análisis; no se puede activar.',
  parsedOk: 'El borrador se analizó correctamente.',
  activated: 'Borrador activado. El catálogo activo ahora usa esta revisión.',
  reconcilingSave: 'Conciliando guardado remoto…',
  remoteDiffers:
    'El borrador remoto es distinto. Elegí Recargar borrador remoto para descartar esta copia local.',
  saveReconciled: 'Guardado remoto conciliado; el borrador enviado está en el servidor.',
  validateSelected: 'Validá el documento seleccionado antes de activar.',
  resolveAndValidate: 'Resolvé el estado del editor y validá el último borrador antes de activar.',
  changedConfirming:
    'El borrador cambió mientras confirmabas. Validalo de nuevo antes de activarlo.',
  activating: 'Activando borrador…',
  deleting: 'Eliminando espacio de trabajo…',
  deleted: 'Espacio de trabajo eliminado.',
  restoring: 'Restaurando la revisión {{revision}}…',
  restored: 'La revisión {{revision}} se restauró como borrador nuevo.',
  preparingExport: 'Preparando la exportación de la fuente…',
  openDesktop:
    'Abrí el espacio de trabajo MIB en el escritorio o el appliance para editar fuentes que superan el límite nativo.',
  exportReady: 'Exportación lista: {{name}} ({{bytes}} bytes).',
  nativeLimit:
    'La edición nativa está limitada a {{bytes}} bytes; exportá esta fuente o abrila en el escritorio.',
  documentCount_zero: '{{count}} documentos',
  documentCount_one: '{{count}} documento',
  documentCount_two: '{{count}} documentos',
  documentCount_few: '{{count}} documentos',
  documentCount_many: '{{count}} documentos',
  documentCount_other: '{{count}} documentos',
  selectDocument: 'Seleccionar {{title}}',
  documentMeta: '{{source}} · borrador r{{revision}}',
  draftPill: 'borrador',
  recordMeta: 'confirmada r{{confirmed}} · borrador r{{draft}} · {{state}}',
  unsaved: 'cambios sin guardar',
  clean: 'sin cambios',
  state_confirmed: 'confirmado',
  state_dirty: 'sin guardar',
  state_queued: 'en cola',
  state_updating: 'actualizando',
  state_success: 'correcto',
  state_error: 'con error',
  state_uncertain: 'incierto',
  state_conflict: 'conflicto',
  loadedInCatalog: '{{name}} está cargado en el catálogo activo.',
  modulesList: 'Módulos: {{names}}',
  revision: 'Revisión {{revision}}',
  diagnosticLine: 'línea {{line}}',
  flowSummary: 'Editar · validar · comparar · activar',
  keywordsOpen: 'mib espacio trabajo fuente editor abrir',
  keywordsNew: 'mib espacio trabajo nuevo blanco',
  keywordsFind: 'mib espacio trabajo buscar reemplazar editor',
  severity_error: 'ERROR DE ANÁLISIS',
  severity_warning: 'ADVERTENCIA',
  severity_info: 'INFORMACIÓN',
  remoteDraftDiffers: 'El borrador remoto es distinto.',
  lastEditNotSaved: 'Es posible que la última edición del código MIB no se haya guardado.',
  droppedFiles: 'Archivos soltados',
  filesFoldersZip: 'Archivos, carpetas o ZIP',
  reviewLocally: 'Revisá todo localmente antes de enviarlo al motor.',
  reading: 'Leyendo…',
  chooseFiles: 'Elegir archivos',
  filePicker: 'Selector de archivos',
  chooseFolder: 'Elegir carpeta',
  folderPicker: 'Selector de carpetas',
  dropHere: 'O soltá archivos y carpetas acá',
  iosHint: 'iOS: elegí varios archivos o un ZIP; no se pueden seleccionar carpetas directamente.',
  reviewImportTitle: 'Revisar la importación de archivos MIB',
  reviewImport: 'Revisar la importación',
  notUploaded:
    'Todavía no se subió el contenido de ningún archivo seleccionado. Al confirmar, Importar envía solo las fuentes MIB marcadas a',
  connectedEngine: 'el motor conectado',
  chooseOneSource: 'Elegí exactamente una fuente para',
  includeFile: 'Incluir {{path}}',
  baseModule: 'es un módulo base incluido y no se puede reemplazar.',
  keepExisting: 'Conservar el existente',
  replace: 'Reemplazar',
  enableResolver: 'Activar el resolvedor de dependencias',
  enabling: 'Activando…',
  stubNotice:
    'La validación semántica local usa sustitutos temporales de las dependencias, así que no puede verificar el contenido de las dependencias externas. El motor vuelve a validar el lote confirmado y las dependencias resueltas.',
  closeReview: 'Cerrar revisión',
  startingDots: 'Iniciando…',
  superseded: 'Reemplazado por un trabajo de análisis más nuevo',
  cancelledBeforeDispatch: 'El trabajo de análisis se canceló antes de enviarse',
  parserCancelled: 'Trabajo de análisis cancelado por el usuario',
  checkingResolver: 'Comprobando la configuración del resolvedor de dependencias…',
  resolverOff: 'La resolución automática de dependencias está desactivada.',
  noBoundary: 'No se encontró ningún límite de módulo.',
  missingEnd: 'A un módulo le falta el END de cierre.',
  strayEnd: 'Aparece un END sin un límite de módulo correspondiente.',
  importsSemicolon: 'A IMPORTS le falta el punto y coma final.',
  noDeclaration: 'El módulo MIB no contiene ninguna asignación de declaración real',
  noModuleDecl: 'No se encontró ninguna declaración de módulo MIB.',
  latin1: 'Decodificado como Latin-1.',
  workerCouldNot: 'El analizador no pudo procesar este archivo MIB.',
  chooseValid: 'Elegí al menos un archivo válido para importar.',
  truncatedZip: 'Directorio ZIP truncado',
  noZipEntries: 'El ZIP no tiene entradas en el directorio central',
  binaryContent: 'El contenido binario no es un documento MIB.',
  htmlResponse: 'Las respuestas HTML no son documentos MIB.',
  noSmiDecl: 'No se encontró ninguna declaración de módulo SMI.',
  hiddenSkipped: 'Los archivos ocultos y del sistema se omiten.',
  unsupportedExt: 'Extensión de archivo no admitida.',
  invalidZip: 'Archivo ZIP no válido.',
  encryptedZip: 'No se admiten archivos ZIP cifrados.',
  traversalEntry: 'La entrada del archivo tiene una ruta absoluta o con saltos de directorio.',
  symlinks: 'No se admiten enlaces simbólicos en archivos.',
  nestedZip: 'Los ZIP anidados no se expanden.',
  traversalFile: 'El archivo tiene una ruta absoluta o con saltos de directorio.',
  couldNotRead: 'No se pudo leer el archivo.',
  iosNoFolders:
    'La selección de carpetas no está disponible en iOS. Elegí varios archivos o un ZIP.',
  alreadyVisited: 'El directorio ya se había recorrido.',
  couldNotList: 'No se pudo listar el directorio.',
  blocked: 'bloqueado',
  included: 'incluido',
  skipped: 'omitido',
  none: 'ninguno',
  fileModules: 'Módulos: {{names}}',
  fileImports: 'Importaciones: {{names}}',
  sourcesImport_zero: 'Importación de archivos ({{count}} fuentes)',
  sourcesImport_one: 'Importación de archivos ({{count}} fuente)',
  sourcesImport_two: 'Importación de archivos ({{count}} fuentes)',
  sourcesImport_few: 'Importación de archivos ({{count}} fuentes)',
  sourcesImport_many: 'Importación de archivos ({{count}} fuentes)',
  sourcesImport_other: 'Importación de archivos ({{count}} fuentes)',
  destination: 'Destino: {{name}}',
  connectedEngineLabel: 'Motor conectado',
  candidateSummary:
    '{{candidates}} candidatos · {{selected}} seleccionados / {{total}} descomprimidos',
  fromModule: 'Desde {{name}}',
  alreadyLoaded: 'Ya cargado: {{name}}',
  externalDeps: 'Dependencias externas (el resolvedor puede buscarlas tras confirmar):',
  importFiles_zero: 'Importar {{count}} archivos',
  importFiles_one: 'Importar {{count}} archivo',
  importFiles_two: 'Importar {{count}} archivos',
  importFiles_few: 'Importar {{count}} archivos',
  importFiles_many: 'Importar {{count}} archivos',
  importFiles_other: 'Importar {{count}} archivos',
  unbalancedAt: '{{char}} sin equilibrar en la posición {{offset}}.',
  missingAssignment: 'A {{name}} {{macro}} le falta su asignación ::=.',
  smiParseFailed: 'Falló el análisis semántico SMI: {{error}}',
  batchParseFailed: 'Falló el análisis semántico del lote: {{error}}',
  cannotImport: 'No se puede importar {{path}}.',
  alreadyLoadedChoose: '{{module}} ya está cargado; elegí Reemplazar u omití su archivo.',
  chooseOneDefines: 'Elegí exactamente un archivo que defina {{module}}.',
  mustProvideAll: 'El reemplazo debe incluir todos los módulos de la fuente original: {{modules}}.',
  expandedLimit: 'El archivo supera el límite de {{limit}} bytes descomprimidos.',
  candidateLimit: 'La importación está limitada a {{limit}} candidatos.',
  candidateBytes: 'El candidato supera los {{limit}} bytes.',
  importBytes: 'La importación supera los {{limit}} bytes descomprimidos.',
  archiveBytes: 'El archivo comprimido supera los {{limit}} bytes.',
  ratioLimit: 'El archivo supera el límite de compresión {{limit}}:1.',
  fileBytes: 'El archivo supera los {{limit}} bytes.',
  selectionCandidates: 'La selección está limitada a {{limit}} candidatos.',
  selectionBytes: 'La selección supera los {{limit}} bytes.',
  dirDepth: 'La profundidad de directorios supera {{limit}}.',
  sourceEditor: 'Editor de fuentes MIB',
  plainText: 'Solo texto plano · el editor no ejecuta ninguna fuente',
  problems: 'Problemas',
  largeSource: 'Fuente MIB grande',
  exportSource: 'Exportar fuente',
  openInDesktop: 'Abrir en escritorio/appliance',
  nativeEditorHint: 'Editor nativo acotado · las revisiones del servidor permanecen aparte',
  draftSource: 'Fuente del borrador',
  draftSourceLabel: 'Fuente del borrador MIB',
  nativeTooLarge:
    'Este documento tiene {{bytes}} bytes y supera el límite de edición nativa de {{limit}} bytes. Para conservarlo, exportalo o abrilo en el escritorio o el appliance.',
  sizeLines_zero: '{{bytes}} bytes · {{count}} líneas',
  sizeLines_one: '{{bytes}} bytes · {{count}} línea',
  sizeLines_two: '{{bytes}} bytes · {{count}} líneas',
  sizeLines_few: '{{bytes}} bytes · {{count}} líneas',
  sizeLines_many: '{{bytes}} bytes · {{count}} líneas',
  sizeLines_other: '{{bytes}} bytes · {{count}} líneas',
  cmCurrentMatch: 'coincidencia actual',
  cmOnLine: 'en la línea',
  cmReplacedOnLine: 'se reemplazó la coincidencia en la línea $',
  cmReplacedMatches: 'se reemplazaron $ coincidencias',
  cmGoToLine: 'Ir a la línea',
  cmGo: 'ir',
  cmDiagnostics: 'Diagnósticos',
  cmNoDiagnostics: 'Sin diagnósticos',
  cmControlCharacter: 'Carácter de control',
  operation_create: 'creación',
  operation_clone: 'clonación',
  operation_autosave: 'autoguardado',
  operation_undo: 'deshacer',
  operation_restore: 'restauración',
};

export const mibEditorUiPt: MibEditorUiMessages = {
  filterUser: 'Usuário',
  filterBase: 'De base',
  filterAll: 'Todos',
  originFilter: 'Origem',
  searchModules: 'Buscar módulos',
  noModuleMatches: 'Nenhum módulo corresponde',
  columnModule: 'Módulo',
  columnDefinitions: 'Definições',
  columnRevision: 'Revisão',
  columnOrigin: 'Origem',
  selectModule: 'Selecione um módulo',
  importSource: 'Origem da importação',
  tabFiles: 'Arquivos',
  tabUrl: 'URL',
  tabPaste: 'Colar texto',
  moduleSelector: 'Módulo',
  chooseModule: 'Escolha um módulo',
  actionsFor: 'Ações de {{name}}',
  unloadQuestion: 'Descarregar {{name}}?',
  unloadHint: 'Suas definições saem do catálogo até você importá-lo novamente.',
  unloadModule: 'Descarregar módulo',
  viewImport: 'Abrir importação',
  importMib: 'Importar MIB',
  handledByEngine: 'processado pelo mecanismo',
  fromUrl: 'De uma URL',
  working: 'Processando…',
  fetchImport: 'Buscar e importar',
  pastedHint:
    'O texto colado é enviado somente ao mecanismo conectado para análise. Importações por URL e fontes do resolvedor habilitadas fazem solicitações de rede a partir desse mecanismo (o servidor LAN no app web).',
  pasteMib: 'Ou cole o texto MIB',
  importPasted: 'Importar texto colado',
  workspaceTitle: 'Área de trabalho MIB',
  loadedModules: 'Módulos carregados',
  openSourceWorkspace: 'Abrir o editor de fontes',
  noModules: 'Nenhum módulo',
  selectedModule: 'Módulo selecionado',
  openFocusedTree: 'Abrir árvore focada',
  importDialogHint: 'Adicione arquivos, busque uma URL ou cole texto SMI na janela de importação.',
  viewProgress: 'Ver o progresso da importação…',
  importMibs: 'Importar MIBs',
  tapModule: 'Toque em um módulo para isolar o grafo de OIDs',
  loadedMibs: 'MIBs carregadas',
  import: 'Importar',
  noMibs: 'Nenhuma MIB carregada',
  parseDiagnostics: 'Diagnósticos de análise de {{name}}',
  unload: 'Descarregar {{name}}',
  focusName: 'Focar {{name}}',
  allMibs: 'Todas as MIBs',
  addFilesHint: 'Adicione arquivos, busque uma URL ou cole texto SMI.',
  mibsSubtitle: 'CARREGAR MÓDULOS · REVISAR DEPENDÊNCIAS · ABRIR UMA ÁRVORE OID FOCADA',
  allLoaded: 'Todas as MIBs carregadas',
  loadedPill_zero: '{{count}} CARREGADOS',
  loadedPill_one: '{{count}} CARREGADO',
  loadedPill_two: '{{count}} CARREGADOS',
  loadedPill_few: '{{count}} CARREGADOS',
  loadedPill_many: '{{count}} CARREGADOS',
  loadedPill_other: '{{count}} CARREGADOS',
  userBase: '{{user}} do usuário · {{base}} base',
  totalUser: '{{total}} no total · {{user}} do usuário',
  base: 'de base',
  user: 'usuário',
  indexedDefinitions_zero: '{{count}} definições indexadas no catálogo',
  indexedDefinitions_one: '{{count}} definição indexada no catálogo',
  indexedDefinitions_two: '{{count}} definições indexadas no catálogo',
  indexedDefinitions_few: '{{count}} definições indexadas no catálogo',
  indexedDefinitions_many: '{{count}} definições indexadas no catálogo',
  indexedDefinitions_other: '{{count}} definições indexadas no catálogo',
  objectsOpen_zero: '{{count}} objetos · abrir árvore focada',
  objectsOpen_one: '{{count}} objeto · abrir árvore focada',
  objectsOpen_two: '{{count}} objetos · abrir árvore focada',
  objectsOpen_few: '{{count}} objetos · abrir árvore focada',
  objectsOpen_many: '{{count}} objetos · abrir árvore focada',
  objectsOpen_other: '{{count}} objetos · abrir árvore focada',
  definitions_zero: '{{count}} definições',
  definitions_one: '{{count}} definição',
  definitions_two: '{{count}} definições',
  definitions_few: '{{count}} definições',
  definitions_many: '{{count}} definições',
  definitions_other: '{{count}} definições',
  openTree: 'Abrir a árvore de {{name}}',
  importRunning: 'Importação: {{state}}…',
  running: 'em execução',
  wireOid: 'O OID deve ser um OID numérico válido, incluindo o sufixo de instância necessário.',
  wireWhole: 'O valor deve ser um número inteiro.',
  wireInt32: 'O inteiro está fora do intervalo de 32 bits com sinal.',
  wireUnsigned: 'O valor deve ser um número inteiro entre 0 e 4294967295.',
  wireUnsignedRange: '{{type}} está fora do intervalo de 32 bits sem sinal.',
  wireCounter64: 'Counter64 deve ser um número inteiro sem sinal.',
  wireCounter64Range: 'Counter64 está fora do intervalo de 64 bits sem sinal.',
  wireObjectId: 'O valor Object Identifier deve ser um OID numérico completo.',
  wireIpv4: 'O valor deve ser um endereço IPv4 válido.',
  wireHexEven: 'A entrada hexadecimal deve ter um número par de dígitos.',
  wireHexChars: 'A entrada hexadecimal contém um caractere não hexadecimal.',
  mibRangeError: 'O valor deve respeitar o intervalo do MIB {{ranges}}.',
  mibSizeError: 'O valor deve respeitar o tamanho do MIB {{ranges}}.',
  mibSizeBytes: '{{range}} bytes',
  mibRangeOr: 'ou',
  previewState_success: 'êxito',
  previewState_error: 'erro',
  lastState: 'Última importação: {{state}}',
  lastLoaded: 'Última importação: {{loaded}} carregadas',
  lastFailed: '{{failed}} com falha',
  semanticDiff: 'Diferenças semânticas',
  preview: 'Pré-visualização',
  noModuleParsed: 'Nenhum módulo reconhecido',
  lastGoodPreview:
    'A última pré-visualização válida continua disponível; o rascunho inválido não pode ser ativado.',
  serverHistory: 'Histórico de revisões do servidor',
  undoSeparate: 'O Desfazer local é separado destas revisões imutáveis do servidor.',
  current: 'Atual',
  restore: 'Restaurar',
  cancel: 'Cancelar',
  continue: 'Continuar',
  openWorkspace: 'Abrir a área de trabalho MIB',
  workspaceName: 'Área de trabalho MIB',
  workspaceOpen: 'A área de trabalho MIB está aberta.',
  newDocumentCmd: 'Novo documento da área de trabalho MIB',
  cloneSelected: 'Clonar o módulo carregado selecionado',
  loadUserFirst: 'Carregue um módulo do usuário antes de cloná-lo para a área de trabalho.',
  validateCmd: 'Validar o rascunho da área de trabalho MIB',
  selectDocumentFirst: 'Primeiro selecione um documento da área de trabalho.',
  waitSaveOrReconcile: 'Aguarde o rascunho ser salvo ou reconcilie primeiro o estado remoto.',
  compareCmd: 'Comparar o rascunho MIB com a revisão ativa',
  waitBeforeCompare: 'Aguarde o rascunho terminar de ser salvo antes de comparar.',
  activateCmd: 'Ativar o rascunho MIB validado',
  validateBeforeActivate: 'Valide com sucesso o último rascunho antes de ativar.',
  activateConfirm: 'Ativar o rascunho MIB?',
  activateReplaces: 'Isso substitui atomicamente o módulo do usuário ativo.',
  exportCmd: 'Exportar a fonte da área de trabalho MIB',
  undoCmd: 'Desfazer a edição MIB local',
  reconcileBeforeEdit: 'Reconcilie o estado remoto do editor antes de editar.',
  discardCmd: 'Descartar rascunho MIB',
  reconcileBeforeDiscard: 'Reconcilie o estado remoto do editor antes de descartar.',
  reconcileCmd: 'Reconciliar um salvamento MIB incerto',
  noUncertain: 'Nenhum salvamento remoto incerto precisa de reconciliação.',
  findReplaceCmd: 'Localizar e substituir na fonte MIB',
  searchNeedsWeb: 'A busca exige o editor desktop ou web.',
  restorePreviousCmd: 'Restaurar a revisão MIB anterior',
  noPrevious: 'Não há revisão anterior no servidor.',
  waitOperation: 'Aguarde a operação atual do editor terminar.',
  restoreConfirm: 'Restaurar a revisão MIB?',
  restoreBecomesDraft: 'A revisão do servidor selecionada se tornará o rascunho atual.',
  deleteDocumentCmd: 'Excluir documento da área de trabalho MIB',
  reconcileBeforeDelete: 'Reconcilie o estado remoto do editor antes de excluir.',
  deleteConfirm: 'Excluir a área de trabalho?',
  deleteRemoves: 'O rascunho e seu histórico no servidor serão removidos.',
  sourceWorkspace: 'Área de trabalho de fontes MIB',
  safelyEdit: 'Edite e valide fontes com segurança',
  startHint:
    'Crie um rascunho em branco, envie uma fonte ou cole texto SMI. Rascunhos inválidos nunca substituem o catálogo ativo.',
  newBlank: 'Novo documento em branco',
  uploadMib: 'Enviar MIB',
  pasteSource: 'Colar fonte',
  createFromPaste: 'Criar da fonte colada',
  backToCatalog: 'Voltar ao catálogo',
  draftIsolated:
    'O texto do rascunho fica isolado até uma pré-visualização bem-sucedida e confirmação explícita.',
  documents: 'Documentos',
  new: 'Novo',
  upload: 'Enviar',
  paste: 'Colar',
  cloneLoaded: 'Clonar módulo carregado',
  cloneHint: 'Fontes carregadas pelo usuário podem ser copiadas para um rascunho isolado.',
  actions: 'Ações',
  validateDraft: 'Validar rascunho',
  compareActive: 'Comparar com a ativa',
  activate: 'Ativar',
  export: 'Exportar',
  undoLocal: 'Desfazer edição local',
  discardDraft: 'Descartar rascunho',
  reconcileSave: 'Reconciliar salvamento remoto',
  reloadRemote: 'Recarregar rascunho remoto',
  delete: 'Excluir',
  saveUncertain:
    'O resultado do último salvamento é incerto. Reconcilie antes de editar ou tentar novamente.',
  newerRemote:
    'Há um rascunho remoto mais novo. Reconcilie se este salvamento pode ter sido aplicado ou recarregue-o antes de outra alteração.',
  pasteToAdd: 'Cole a fonte a adicionar',
  createPasted: 'Criar área de trabalho colada',
  sourceState: 'Estado da fonte',
  notAssociated: 'Este rascunho não está associado a um módulo carregado.',
  loadingWorkspace: 'Carregando área de trabalho',
  creatingBlank: 'Criando documento em branco…',
  untitledMib: 'MIB sem título',
  blankCreated: 'Área de trabalho em branco criada.',
  selectingSource: 'Selecionando fonte MIB…',
  noSource: 'Nenhuma fonte MIB selecionada.',
  uploadedMib: 'MIB enviada',
  importedDraft: '{{name}} importado para uma área de trabalho de rascunho.',
  creatingUploaded: 'Criando rascunho do arquivo…',
  pastedMib: 'MIB colada',
  pastedAdded: 'Fonte colada adicionada como área de trabalho de rascunho.',
  cloning: 'Clonando {{moduleName}}…',
  bundledNoSource:
    'Este módulo incluído não tem fonte editável preservada. Escolha um módulo carregado pelo usuário.',
  copyOf: 'Cópia de {{moduleName}}',
  cloned: '{{moduleName}} clonado para uma área de trabalho de rascunho.',
  comparingActive: 'Comparando com a fonte ativa…',
  validating: 'Validando rascunho…',
  waitBeforeValidate:
    'Aguarde o rascunho terminar de ser salvo ou reconcilie primeiro o estado remoto.',
  draftChanged: 'O rascunho remoto mudou. Recarregue-o antes de validar este documento.',
  parseProblems: 'O rascunho tem problemas de análise; não pode ser ativado.',
  parsedOk: 'Rascunho analisado com sucesso.',
  activated: 'Rascunho ativado. O catálogo ativo agora usa esta revisão.',
  reconcilingSave: 'Reconciliando salvamento remoto…',
  remoteDiffers:
    'O rascunho remoto é diferente. Escolha Recarregar rascunho remoto para descartar esta cópia local.',
  saveReconciled: 'Salvamento remoto reconciliado; o rascunho enviado está no servidor.',
  validateSelected: 'Valide o documento selecionado antes de ativar.',
  resolveAndValidate: 'Resolva o estado do editor e valide o último rascunho antes de ativar.',
  changedConfirming: 'O rascunho mudou durante a confirmação. Valide-o novamente antes de ativar.',
  activating: 'Ativando rascunho…',
  deleting: 'Excluindo área de trabalho…',
  deleted: 'Área de trabalho excluída.',
  restoring: 'Restaurando a revisão {{revision}}…',
  restored: 'Revisão {{revision}} restaurada como novo rascunho.',
  preparingExport: 'Preparando a exportação da fonte…',
  openDesktop:
    'Abra a área de trabalho MIB no desktop ou appliance para editar fontes acima do limite nativo.',
  exportReady: 'Exportação pronta: {{name}} ({{bytes}} bytes).',
  nativeLimit:
    'A edição nativa é limitada a {{bytes}} bytes; exporte ou abra esta fonte no desktop.',
  documentCount_zero: '{{count}} documentos',
  documentCount_one: '{{count}} documento',
  documentCount_two: '{{count}} documentos',
  documentCount_few: '{{count}} documentos',
  documentCount_many: '{{count}} documentos',
  documentCount_other: '{{count}} documentos',
  selectDocument: 'Selecionar {{title}}',
  documentMeta: '{{source}} · rascunho r{{revision}}',
  draftPill: 'rascunho',
  recordMeta: 'confirmada r{{confirmed}} · rascunho r{{draft}} · {{state}}',
  unsaved: 'alterações não salvas',
  clean: 'sem alterações',
  state_confirmed: 'confirmado',
  state_dirty: 'não salvo',
  state_queued: 'na fila',
  state_updating: 'atualizando',
  state_success: 'sucesso',
  state_error: 'erro',
  state_uncertain: 'incerto',
  state_conflict: 'conflito',
  loadedInCatalog: '{{name}} está carregado no catálogo ativo.',
  modulesList: 'Módulos: {{names}}',
  revision: 'Revisão {{revision}}',
  diagnosticLine: 'linha {{line}}',
  flowSummary: 'Editar · validar · comparar · ativar',
  keywordsOpen: 'mib área trabalho fonte editor abrir',
  keywordsNew: 'mib área trabalho novo branco',
  keywordsFind: 'mib área trabalho localizar buscar substituir editor',
  severity_error: 'ERRO',
  severity_warning: 'AVISO',
  severity_info: 'INFORMAÇÃO',
  remoteDraftDiffers: 'O rascunho remoto é diferente.',
  lastEditNotSaved: 'A última edição do código MIB pode não ter sido salva.',
  droppedFiles: 'Arquivos soltos',
  filesFoldersZip: 'Arquivos, pastas ou ZIP',
  reviewLocally: 'Revise tudo localmente antes de enviar ao mecanismo.',
  reading: 'Lendo…',
  chooseFiles: 'Escolher arquivos',
  filePicker: 'Seletor de arquivos',
  chooseFolder: 'Escolher pasta',
  folderPicker: 'Seletor de pastas',
  dropHere: 'Ou solte arquivos e pastas aqui',
  iosHint: 'iOS: escolha vários arquivos ou um ZIP; não é possível selecionar pastas diretamente.',
  reviewImportTitle: 'Revisar a importação de arquivos MIB',
  reviewImport: 'Revisar importação',
  notUploaded:
    'Nenhum conteúdo dos arquivos selecionados foi enviado. Ao confirmar, Importar envia somente as fontes MIB marcadas para',
  connectedEngine: 'o mecanismo conectado',
  chooseOneSource: 'Escolha exatamente uma fonte para',
  includeFile: 'Incluir {{path}}',
  baseModule: 'é um módulo base incluído e não pode ser substituído.',
  keepExisting: 'Manter o existente',
  replace: 'Substituir',
  enableResolver: 'Ativar o resolvedor de dependências',
  enabling: 'Ativando…',
  stubNotice:
    'A validação semântica local usa substitutos temporários de dependências, portanto não verifica o conteúdo das dependências externas. O mecanismo valida novamente o lote confirmado e as dependências resolvidas.',
  closeReview: 'Fechar revisão',
  startingDots: 'Iniciando…',
  superseded: 'Substituído por um trabalho de análise mais novo',
  cancelledBeforeDispatch: 'O trabalho de análise foi cancelado antes do envio',
  parserCancelled: 'Trabalho de análise cancelado pelo usuário',
  checkingResolver: 'Verificando as configurações do resolvedor de dependências…',
  resolverOff: 'A resolução automática de dependências está desativada.',
  noBoundary: 'Nenhum limite de módulo encontrado.',
  missingEnd: 'Falta o END de fechamento em um módulo.',
  strayEnd: 'Há um END sem limite de módulo correspondente.',
  importsSemicolon: 'Falta o ponto e vírgula final em IMPORTS.',
  noDeclaration: 'O módulo MIB não contém nenhuma atribuição de declaração real',
  noModuleDecl: 'Nenhuma declaração de módulo MIB encontrada.',
  latin1: 'Decodificado como Latin-1.',
  workerCouldNot: 'O analisador não conseguiu processar este arquivo MIB.',
  chooseValid: 'Escolha pelo menos um arquivo válido para importar.',
  truncatedZip: 'Diretório ZIP truncado',
  noZipEntries: 'O ZIP não tem entradas no diretório central',
  binaryContent: 'Conteúdo binário não é um documento MIB.',
  htmlResponse: 'Respostas HTML não são documentos MIB.',
  noSmiDecl: 'Nenhuma declaração de módulo SMI encontrada.',
  hiddenSkipped: 'Arquivos ocultos e do sistema são ignorados.',
  unsupportedExt: 'Extensão de arquivo não suportada.',
  invalidZip: 'Arquivo ZIP inválido.',
  encryptedZip: 'Arquivos ZIP criptografados não são suportados.',
  traversalEntry: 'A entrada do arquivo tem um caminho absoluto ou de travessia.',
  symlinks: 'Links simbólicos em arquivos não são suportados.',
  nestedZip: 'Arquivos ZIP aninhados não são expandidos.',
  traversalFile: 'O arquivo tem um caminho absoluto ou de travessia.',
  couldNotRead: 'Não foi possível ler o arquivo.',
  iosNoFolders:
    'A seleção de pastas não está disponível no iOS. Escolha vários arquivos ou um ZIP.',
  alreadyVisited: 'O diretório já foi visitado.',
  couldNotList: 'Não foi possível listar o diretório.',
  blocked: 'bloqueado',
  included: 'incluído',
  skipped: 'ignorado',
  none: 'nenhum',
  fileModules: 'Módulos: {{names}}',
  fileImports: 'Importações: {{names}}',
  sourcesImport_zero: 'Importação de arquivos ({{count}} fontes)',
  sourcesImport_one: 'Importação de arquivos ({{count}} fonte)',
  sourcesImport_two: 'Importação de arquivos ({{count}} fontes)',
  sourcesImport_few: 'Importação de arquivos ({{count}} fontes)',
  sourcesImport_many: 'Importação de arquivos ({{count}} fontes)',
  sourcesImport_other: 'Importação de arquivos ({{count}} fontes)',
  destination: 'Destino: {{name}}',
  connectedEngineLabel: 'Mecanismo conectado',
  candidateSummary: '{{candidates}} candidatos · {{selected}} selecionados / {{total}} expandidos',
  fromModule: 'De {{name}}',
  alreadyLoaded: 'Já carregado: {{name}}',
  externalDeps: 'Dependências externas (o resolvedor pode buscá-las após a confirmação):',
  importFiles_zero: 'Importar {{count}} arquivos',
  importFiles_one: 'Importar {{count}} arquivo',
  importFiles_two: 'Importar {{count}} arquivos',
  importFiles_few: 'Importar {{count}} arquivos',
  importFiles_many: 'Importar {{count}} arquivos',
  importFiles_other: 'Importar {{count}} arquivos',
  unbalancedAt: '{{char}} desbalanceado na posição {{offset}}.',
  missingAssignment: 'Falta a atribuição ::= em {{name}} {{macro}}.',
  smiParseFailed: 'Falha na análise semântica SMI: {{error}}',
  batchParseFailed: 'Falha na análise semântica do lote: {{error}}',
  cannotImport: 'Não é possível importar {{path}}.',
  alreadyLoadedChoose: '{{module}} já está carregado; escolha Substituir ou ignore o arquivo.',
  chooseOneDefines: 'Escolha exatamente um arquivo que defina {{module}}.',
  mustProvideAll: 'A substituição deve fornecer todos os módulos da fonte original: {{modules}}.',
  expandedLimit: 'O arquivo excede o limite expandido de {{limit}} bytes.',
  candidateLimit: 'A importação é limitada a {{limit}} candidatos.',
  candidateBytes: 'O candidato excede {{limit}} bytes.',
  importBytes: 'A importação excede {{limit}} bytes expandidos.',
  archiveBytes: 'O arquivo compactado excede {{limit}} bytes.',
  ratioLimit: 'O arquivo excede o limite de compressão {{limit}}:1.',
  fileBytes: 'O arquivo excede {{limit}} bytes.',
  selectionCandidates: 'A seleção é limitada a {{limit}} candidatos.',
  selectionBytes: 'A seleção excede {{limit}} bytes.',
  dirDepth: 'A profundidade de diretórios excede {{limit}}.',
  sourceEditor: 'Editor de fontes MIB',
  plainText: 'Somente texto simples · nenhuma fonte é executada no editor',
  problems: 'Problemas',
  largeSource: 'Fonte MIB grande',
  exportSource: 'Exportar fonte',
  openInDesktop: 'Abrir no desktop/appliance',
  nativeEditorHint: 'Editor nativo limitado · as revisões do servidor ficam separadas',
  draftSource: 'Fonte do rascunho',
  draftSourceLabel: 'Fonte do rascunho MIB',
  nativeTooLarge:
    'Este documento tem {{bytes}} bytes, acima do limite de edição nativa de {{limit}} bytes. Para preservá-lo, exporte-o ou abra-o no desktop/appliance.',
  sizeLines_zero: '{{bytes}} bytes · {{count}} linhas',
  sizeLines_one: '{{bytes}} bytes · {{count}} linha',
  sizeLines_two: '{{bytes}} bytes · {{count}} linhas',
  sizeLines_few: '{{bytes}} bytes · {{count}} linhas',
  sizeLines_many: '{{bytes}} bytes · {{count}} linhas',
  sizeLines_other: '{{bytes}} bytes · {{count}} linhas',
  cmCurrentMatch: 'correspondência atual',
  cmOnLine: 'na linha',
  cmReplacedOnLine: 'correspondência substituída na linha $',
  cmReplacedMatches: '$ correspondências substituídas',
  cmGoToLine: 'Ir para a linha',
  cmGo: 'ir',
  cmDiagnostics: 'Diagnósticos',
  cmNoDiagnostics: 'Sem diagnósticos',
  cmControlCharacter: 'Caractere de controle',
  operation_create: 'criação',
  operation_clone: 'clonagem',
  operation_autosave: 'salvamento automático',
  operation_undo: 'desfazer',
  operation_restore: 'restauração',
};

export const mibEditorUiFr: MibEditorUiMessages = {
  filterUser: 'Utilisateur',
  filterBase: 'De base',
  filterAll: 'Tous',
  originFilter: 'Origine',
  searchModules: 'Rechercher des modules',
  noModuleMatches: 'Aucun module ne correspond',
  columnModule: 'Module',
  columnDefinitions: 'Définitions',
  columnRevision: 'Révision',
  columnOrigin: 'Origine',
  selectModule: 'Sélectionnez un module',
  importSource: 'Source de l’import',
  tabFiles: 'Fichiers',
  tabUrl: 'URL',
  tabPaste: 'Coller du texte',
  moduleSelector: 'Module',
  chooseModule: 'Choisissez un module',
  actionsFor: 'Actions pour {{name}}',
  unloadQuestion: 'Décharger {{name}} ?',
  unloadHint: 'Ses définitions quittent le catalogue jusqu’à un nouvel import.',
  unloadModule: 'Décharger le module',
  viewImport: 'Ouvrir l’import',
  importMib: 'Importer une MIB',
  handledByEngine: 'traité par le moteur',
  fromUrl: 'Depuis une URL',
  working: 'Traitement…',
  fetchImport: 'Récupérer et importer',
  pastedHint:
    'Le texte collé n’est envoyé qu’au moteur connecté pour analyse. Les imports par URL et les sources du résolveur activées effectuent des requêtes réseau depuis ce moteur (le serveur LAN dans l’application web).',
  pasteMib: 'Ou collez le texte MIB',
  importPasted: 'Importer le texte collé',
  workspaceTitle: 'Espace de travail MIB',
  loadedModules: 'Modules chargés',
  openSourceWorkspace: 'Ouvrir l’éditeur de sources',
  noModules: 'Aucun module',
  selectedModule: 'Module sélectionné',
  openFocusedTree: 'Ouvrir l’arbre ciblé',
  importDialogHint:
    'Ajoutez des fichiers, récupérez une URL ou collez du texte SMI dans la boîte d’import.',
  viewProgress: 'Voir la progression de l’import…',
  importMibs: 'Importer des MIB',
  tapModule: 'Touchez un module pour isoler son graphe d’OID',
  loadedMibs: 'MIB chargées',
  import: 'Importer',
  noMibs: 'Aucune MIB chargée',
  parseDiagnostics: 'Diagnostics d’analyse de {{name}}',
  unload: 'Décharger {{name}}',
  focusName: 'Cibler {{name}}',
  allMibs: 'Toutes les MIB',
  addFilesHint: 'Ajoutez des fichiers, récupérez une URL ou collez du texte SMI.',
  mibsSubtitle: 'CHARGER DES MODULES · EXAMINER LES DÉPENDANCES · OUVRIR UN ARBRE OID CIBLÉ',
  allLoaded: 'Toutes les MIB chargées',
  loadedPill_zero: '{{count}} CHARGÉS',
  loadedPill_one: '{{count}} CHARGÉ',
  loadedPill_two: '{{count}} CHARGÉS',
  loadedPill_few: '{{count}} CHARGÉS',
  loadedPill_many: '{{count}} CHARGÉS',
  loadedPill_other: '{{count}} CHARGÉS',
  userBase: '{{user}} utilisateur · {{base}} de base',
  totalUser: '{{total}} au total · {{user}} utilisateur',
  base: 'de base',
  user: 'utilisateur',
  indexedDefinitions_zero: '{{count}} définitions indexées dans le catalogue',
  indexedDefinitions_one: '{{count}} définition indexée dans le catalogue',
  indexedDefinitions_two: '{{count}} définitions indexées dans le catalogue',
  indexedDefinitions_few: '{{count}} définitions indexées dans le catalogue',
  indexedDefinitions_many: '{{count}} définitions indexées dans le catalogue',
  indexedDefinitions_other: '{{count}} définitions indexées dans le catalogue',
  objectsOpen_zero: '{{count}} objets · ouvrir l’arbre ciblé',
  objectsOpen_one: '{{count}} objet · ouvrir l’arbre ciblé',
  objectsOpen_two: '{{count}} objets · ouvrir l’arbre ciblé',
  objectsOpen_few: '{{count}} objets · ouvrir l’arbre ciblé',
  objectsOpen_many: '{{count}} objets · ouvrir l’arbre ciblé',
  objectsOpen_other: '{{count}} objets · ouvrir l’arbre ciblé',
  definitions_zero: '{{count}} définitions',
  definitions_one: '{{count}} définition',
  definitions_two: '{{count}} définitions',
  definitions_few: '{{count}} définitions',
  definitions_many: '{{count}} définitions',
  definitions_other: '{{count}} définitions',
  openTree: 'Ouvrir l’arbre de {{name}}',
  importRunning: 'Import : {{state}}…',
  running: 'en cours',
  wireOid: 'L’OID doit être un OID numérique valide, suffixe d’instance requis compris.',
  wireWhole: 'La valeur doit être un nombre entier.',
  wireInt32: 'L’entier sort de la plage signée sur 32 bits.',
  wireUnsigned: 'La valeur doit être un entier entre 0 et 4294967295.',
  wireUnsignedRange: '{{type}} sort de la plage non signée sur 32 bits.',
  wireCounter64: 'Counter64 doit être un entier non signé.',
  wireCounter64Range: 'Counter64 sort de la plage non signée sur 64 bits.',
  wireObjectId: 'La valeur Object Identifier doit être un OID numérique complet.',
  wireIpv4: 'La valeur doit être une adresse IPv4 valide.',
  wireHexEven: 'La saisie hexadécimale doit comporter un nombre pair de chiffres.',
  wireHexChars: 'La saisie hexadécimale contient un caractère non hexadécimal.',
  mibRangeError: 'La valeur doit respecter la plage du MIB {{ranges}}.',
  mibSizeError: 'La valeur doit respecter la taille du MIB {{ranges}}.',
  mibSizeBytes: '{{range}} octets',
  mibRangeOr: 'ou',
  previewState_success: 'réussi',
  previewState_error: 'erreur',
  lastState: 'Dernier import : {{state}}',
  lastLoaded: 'Dernier import : {{loaded}} chargées',
  lastFailed: '{{failed}} en échec',
  semanticDiff: 'Différences sémantiques',
  preview: 'Aperçu',
  noModuleParsed: 'Aucun module reconnu',
  lastGoodPreview:
    'Le dernier aperçu réussi reste disponible ; le brouillon non valide ne peut pas être activé.',
  serverHistory: 'Historique des révisions du serveur',
  undoSeparate: 'L’annulation locale est distincte de ces révisions immuables du serveur.',
  current: 'Actuelle',
  restore: 'Restaurer',
  cancel: 'Annuler',
  continue: 'Continuer',
  openWorkspace: 'Ouvrir l’espace de travail MIB',
  workspaceName: 'Espace de travail MIB',
  workspaceOpen: 'L’espace de travail MIB est ouvert.',
  newDocumentCmd: 'Nouveau document de l’espace de travail MIB',
  cloneSelected: 'Cloner le module chargé sélectionné',
  loadUserFirst: 'Chargez un module utilisateur avant de le cloner dans un espace de travail.',
  validateCmd: 'Valider le brouillon de l’espace de travail MIB',
  selectDocumentFirst: 'Sélectionnez d’abord un document de l’espace de travail.',
  waitSaveOrReconcile:
    'Attendez l’enregistrement du brouillon ou réconciliez d’abord son état distant.',
  compareCmd: 'Comparer le brouillon MIB à la révision active',
  waitBeforeCompare: 'Attendez la fin de l’enregistrement du brouillon avant de comparer.',
  activateCmd: 'Activer le brouillon MIB validé',
  validateBeforeActivate: 'Validez d’abord le dernier brouillon avec succès avant de l’activer.',
  activateConfirm: 'Activer le brouillon MIB ?',
  activateReplaces: 'Cela remplace de façon atomique le module utilisateur actif.',
  exportCmd: 'Exporter la source de l’espace de travail MIB',
  undoCmd: 'Annuler la modification MIB locale',
  reconcileBeforeEdit: 'Réconciliez l’état distant de l’éditeur avant de modifier.',
  discardCmd: 'Abandonner le brouillon MIB',
  reconcileBeforeDiscard: 'Réconciliez l’état distant de l’éditeur avant d’abandonner.',
  reconcileCmd: 'Réconcilier un enregistrement MIB incertain',
  noUncertain: 'Aucun enregistrement distant incertain à réconcilier.',
  findReplaceCmd: 'Rechercher et remplacer dans la source MIB',
  searchNeedsWeb: 'La recherche nécessite l’éditeur de bureau ou web.',
  restorePreviousCmd: 'Restaurer la révision MIB précédente',
  noPrevious: 'Aucune révision précédente sur le serveur.',
  waitOperation: 'Attendez la fin de l’opération en cours dans l’éditeur.',
  restoreConfirm: 'Restaurer la révision MIB ?',
  restoreBecomesDraft: 'La révision du serveur sélectionnée deviendra le brouillon actuel.',
  deleteDocumentCmd: 'Supprimer le document de l’espace de travail MIB',
  reconcileBeforeDelete: 'Réconciliez l’état distant de l’éditeur avant de supprimer.',
  deleteConfirm: 'Supprimer l’espace de travail ?',
  deleteRemoves: 'Le brouillon et son historique sur le serveur seront supprimés.',
  sourceWorkspace: 'Espace de travail des sources MIB',
  safelyEdit: 'Modifiez et validez les sources en toute sécurité',
  startHint:
    'Créez un brouillon vierge, téléversez une source ou collez du texte SMI. Un brouillon non valide ne remplace jamais le catalogue actif.',
  newBlank: 'Nouveau document vierge',
  uploadMib: 'Téléverser une MIB',
  pasteSource: 'Coller la source',
  createFromPaste: 'Créer à partir de la source collée',
  backToCatalog: 'Retour au catalogue',
  draftIsolated:
    'Le texte du brouillon reste isolé jusqu’à un aperçu réussi et une confirmation explicite.',
  documents: 'Documents',
  new: 'Nouveau',
  upload: 'Téléverser',
  paste: 'Coller',
  cloneLoaded: 'Cloner un module chargé',
  cloneHint: 'Les sources chargées par l’utilisateur peuvent être copiées dans un brouillon isolé.',
  actions: 'Actions',
  validateDraft: 'Valider le brouillon',
  compareActive: 'Comparer à l’active',
  activate: 'Activer',
  export: 'Exporter',
  undoLocal: 'Annuler la modification locale',
  discardDraft: 'Abandonner le brouillon',
  reconcileSave: 'Réconcilier l’enregistrement distant',
  reloadRemote: 'Recharger le brouillon distant',
  delete: 'Supprimer',
  saveUncertain:
    'Le résultat du dernier enregistrement est incertain. Réconciliez avant de modifier ou de réessayer.',
  newerRemote:
    'Un brouillon distant plus récent existe. Réconciliez si cet enregistrement a pu réussir, ou rechargez-le avant toute autre modification.',
  pasteToAdd: 'Collez la source à ajouter',
  createPasted: 'Créer un espace à partir du texte collé',
  sourceState: 'État de la source',
  notAssociated: 'Ce brouillon n’est associé à aucun module chargé.',
  loadingWorkspace: 'Chargement de l’espace de travail',
  creatingBlank: 'Création d’un document vierge…',
  untitledMib: 'MIB sans titre',
  blankCreated: 'Espace de travail vierge créé.',
  selectingSource: 'Sélection de la source MIB…',
  noSource: 'Aucune source MIB sélectionnée.',
  uploadedMib: 'MIB téléversée',
  importedDraft: '{{name}} importé dans un espace de travail de brouillon.',
  creatingUploaded: 'Création du brouillon téléversé…',
  pastedMib: 'MIB collée',
  pastedAdded: 'Source collée ajoutée comme espace de travail de brouillon.',
  cloning: 'Clonage de {{moduleName}}…',
  bundledNoSource:
    'Ce module fourni n’a pas de source modifiable conservée. Choisissez un module chargé par l’utilisateur.',
  copyOf: 'Copie de {{moduleName}}',
  cloned: '{{moduleName}} cloné dans un espace de travail de brouillon.',
  comparingActive: 'Comparaison avec la source active…',
  validating: 'Validation du brouillon…',
  waitBeforeValidate:
    'Attendez la fin de l’enregistrement du brouillon ou réconciliez d’abord son état distant.',
  draftChanged: 'Le brouillon distant a changé. Rechargez-le avant de valider ce document.',
  parseProblems: 'Le brouillon présente des erreurs d’analyse ; il ne peut pas être activé.',
  parsedOk: 'Brouillon analysé avec succès.',
  activated: 'Brouillon activé. Le catalogue actif utilise désormais cette révision.',
  reconcilingSave: 'Réconciliation de l’enregistrement distant…',
  remoteDiffers:
    'Le brouillon distant diffère. Choisissez Recharger le brouillon distant pour abandonner cette copie locale.',
  saveReconciled:
    'Enregistrement distant réconcilié ; le brouillon envoyé est présent sur le serveur.',
  validateSelected: 'Validez le document sélectionné avant d’activer.',
  resolveAndValidate:
    'Résolvez l’état de l’éditeur et validez le dernier brouillon avant d’activer.',
  changedConfirming:
    'Le brouillon a changé pendant la confirmation. Validez-le à nouveau avant de l’activer.',
  activating: 'Activation du brouillon…',
  deleting: 'Suppression de l’espace de travail…',
  deleted: 'Espace de travail supprimé.',
  restoring: 'Restauration de la révision {{revision}}…',
  restored: 'Révision {{revision}} restaurée comme nouveau brouillon.',
  preparingExport: 'Préparation de l’export de la source…',
  openDesktop:
    'Ouvrez l’espace de travail MIB sur le bureau ou l’appliance pour modifier les sources dépassant la limite native.',
  exportReady: 'Export prêt : {{name}} ({{bytes}} octets).',
  nativeLimit:
    'L’édition native est limitée à {{bytes}} octets ; exportez cette source ou ouvrez-la sur le bureau.',
  documentCount_zero: '{{count}} documents',
  documentCount_one: '{{count}} document',
  documentCount_two: '{{count}} documents',
  documentCount_few: '{{count}} documents',
  documentCount_many: '{{count}} documents',
  documentCount_other: '{{count}} documents',
  selectDocument: 'Sélectionner {{title}}',
  documentMeta: '{{source}} · brouillon r{{revision}}',
  draftPill: 'brouillon',
  recordMeta: 'confirmée r{{confirmed}} · brouillon r{{draft}} · {{state}}',
  unsaved: 'modifications non enregistrées',
  clean: 'aucune modification',
  state_confirmed: 'confirmé',
  state_dirty: 'non enregistré',
  state_queued: 'en attente',
  state_updating: 'mise à jour',
  state_success: 'réussi',
  state_error: 'erreur',
  state_uncertain: 'incertain',
  state_conflict: 'conflit',
  loadedInCatalog: '{{name}} est chargé dans le catalogue actif.',
  modulesList: 'Modules : {{names}}',
  revision: 'Révision {{revision}}',
  diagnosticLine: 'ligne {{line}}',
  flowSummary: 'Modifier · valider · comparer · activer',
  keywordsOpen: 'mib espace travail source éditeur ouvrir',
  keywordsNew: 'mib espace travail nouveau vierge',
  keywordsFind: 'mib espace travail rechercher trouver remplacer éditeur',
  severity_error: 'ERREUR',
  severity_warning: 'AVERTISSEMENT',
  severity_info: 'INFORMATION',
  remoteDraftDiffers: 'Le brouillon distant diffère.',
  lastEditNotSaved: 'La dernière modification du code MIB n’a peut-être pas été enregistrée.',
  droppedFiles: 'Fichiers déposés',
  filesFoldersZip: 'Fichiers, dossiers ou archives ZIP',
  reviewLocally: 'Vérifiez tout en local avant l’envoi au moteur.',
  reading: 'Lecture…',
  chooseFiles: 'Choisir des fichiers',
  filePicker: 'Sélecteur de fichiers',
  chooseFolder: 'Choisir un dossier',
  folderPicker: 'Sélecteur de dossiers',
  dropHere: 'Ou déposez des fichiers et dossiers ici',
  iosHint:
    'iOS : choisissez plusieurs fichiers ou une archive ZIP ; la sélection directe de dossiers n’est pas disponible.',
  reviewImportTitle: 'Vérifier l’import de fichiers MIB',
  reviewImport: 'Vérifier l’import',
  notUploaded:
    'Aucun contenu de fichier sélectionné n’a été envoyé. Confirmer l’import n’envoie que les sources MIB cochées à',
  connectedEngine: 'au moteur connecté',
  chooseOneSource: 'Choisissez exactement une source pour',
  includeFile: 'Inclure {{path}}',
  baseModule: 'est un module de base fourni et ne peut pas être remplacé.',
  keepExisting: 'Conserver l’existant',
  replace: 'Remplacer',
  enableResolver: 'Activer le résolveur de dépendances',
  enabling: 'Activation…',
  stubNotice:
    'La validation sémantique locale utilise des substituts temporaires et ne peut donc pas vérifier le contenu des dépendances externes. Le moteur revalide le lot confirmé et les dépendances résolues.',
  closeReview: 'Fermer la vérification',
  startingDots: 'Démarrage…',
  superseded: 'Remplacé par une tâche d’analyse plus récente',
  cancelledBeforeDispatch: 'La tâche d’analyse a été annulée avant son envoi',
  parserCancelled: 'Tâche d’analyse annulée par l’utilisateur',
  checkingResolver: 'Vérification des paramètres du résolveur de dépendances…',
  resolverOff: 'La résolution automatique des dépendances est désactivée.',
  noBoundary: 'Aucune limite de module trouvée.',
  missingEnd: 'Il manque le END de fermeture d’un module.',
  strayEnd: 'Un END apparaît sans limite de module correspondante.',
  importsSemicolon: 'Il manque le point-virgule final de IMPORTS.',
  noDeclaration: 'Le module MIB ne contient aucune véritable déclaration',
  noModuleDecl: 'Aucune déclaration de module MIB trouvée.',
  latin1: 'Décodé en Latin-1.',
  workerCouldNot: 'L’analyseur n’a pas pu traiter ce fichier MIB.',
  chooseValid: 'Choisissez au moins un fichier valide à importer.',
  truncatedZip: 'Répertoire ZIP tronqué',
  noZipEntries: 'Le ZIP ne contient aucune entrée de répertoire central',
  binaryContent: 'Un contenu binaire n’est pas un document MIB.',
  htmlResponse: 'Les réponses HTML ne sont pas des documents MIB.',
  noSmiDecl: 'Aucune déclaration de module SMI trouvée.',
  hiddenSkipped: 'Les fichiers cachés et système sont ignorés.',
  unsupportedExt: 'Extension de fichier non prise en charge.',
  invalidZip: 'Archive ZIP non valide.',
  encryptedZip: 'Les archives ZIP chiffrées ne sont pas prises en charge.',
  traversalEntry: 'L’entrée de l’archive a un chemin absolu ou remontant.',
  symlinks: 'Les liens symboliques dans les archives ne sont pas pris en charge.',
  nestedZip: 'Les archives ZIP imbriquées ne sont pas extraites.',
  traversalFile: 'Le fichier a un chemin absolu ou remontant.',
  couldNotRead: 'Impossible de lire le fichier.',
  iosNoFolders:
    'La sélection de dossiers n’est pas disponible sur iOS. Choisissez plusieurs fichiers ou une archive ZIP.',
  alreadyVisited: 'Le répertoire a déjà été parcouru.',
  couldNotList: 'Impossible de lister le répertoire.',
  blocked: 'bloqué',
  included: 'inclus',
  skipped: 'ignoré',
  none: 'aucun',
  fileModules: 'Modules : {{names}}',
  fileImports: 'Importations : {{names}}',
  sourcesImport_zero: 'Import de fichiers ({{count}} sources)',
  sourcesImport_one: 'Import de fichiers ({{count}} source)',
  sourcesImport_two: 'Import de fichiers ({{count}} sources)',
  sourcesImport_few: 'Import de fichiers ({{count}} sources)',
  sourcesImport_many: 'Import de fichiers ({{count}} sources)',
  sourcesImport_other: 'Import de fichiers ({{count}} sources)',
  destination: 'Destination : {{name}}',
  connectedEngineLabel: 'Moteur connecté',
  candidateSummary: '{{candidates}} candidats · {{selected}} sélectionnés / {{total}} décompressés',
  fromModule: 'Depuis {{name}}',
  alreadyLoaded: 'Déjà chargé : {{name}}',
  externalDeps: 'Dépendances externes (le résolveur peut les rechercher après confirmation) :',
  importFiles_zero: 'Importer {{count}} fichiers',
  importFiles_one: 'Importer {{count}} fichier',
  importFiles_two: 'Importer {{count}} fichiers',
  importFiles_few: 'Importer {{count}} fichiers',
  importFiles_many: 'Importer {{count}} fichiers',
  importFiles_other: 'Importer {{count}} fichiers',
  unbalancedAt: '{{char}} non équilibré à la position {{offset}}.',
  missingAssignment: 'Il manque l’affectation ::= de {{name}} {{macro}}.',
  smiParseFailed: 'Échec de l’analyse sémantique SMI : {{error}}',
  batchParseFailed: 'Échec de l’analyse sémantique du lot : {{error}}',
  cannotImport: 'Impossible d’importer {{path}}.',
  alreadyLoadedChoose: '{{module}} est déjà chargé ; choisissez Remplacer ou ignorez son fichier.',
  chooseOneDefines: 'Choisissez exactement un fichier qui définit {{module}}.',
  mustProvideAll:
    'Le remplacement doit fournir tous les modules de la source d’origine : {{modules}}.',
  expandedLimit: 'L’archive dépasse la limite décompressée de {{limit}} octets.',
  candidateLimit: 'L’import est limité à {{limit}} candidats.',
  candidateBytes: 'Le candidat dépasse {{limit}} octets.',
  importBytes: 'L’import dépasse {{limit}} octets décompressés.',
  archiveBytes: 'L’archive dépasse {{limit}} octets.',
  ratioLimit: 'L’archive dépasse le taux de compression limite de {{limit}}:1.',
  fileBytes: 'Le fichier dépasse {{limit}} octets.',
  selectionCandidates: 'La sélection est limitée à {{limit}} candidats.',
  selectionBytes: 'La sélection dépasse {{limit}} octets.',
  dirDepth: 'La profondeur des répertoires dépasse {{limit}}.',
  sourceEditor: 'Éditeur de sources MIB',
  plainText: 'Texte brut uniquement · aucune source n’est exécutée dans l’éditeur',
  problems: 'Problèmes',
  largeSource: 'Source MIB volumineuse',
  exportSource: 'Exporter la source',
  openInDesktop: 'Ouvrir sur le bureau/l’appliance',
  nativeEditorHint: 'Éditeur natif limité · les révisions du serveur restent distinctes',
  draftSource: 'Source du brouillon',
  draftSourceLabel: 'Source du brouillon MIB',
  nativeTooLarge:
    'Ce document fait {{bytes}} octets, au-delà de la limite d’édition native de {{limit}} octets. Pour le préserver, exportez-le ou ouvrez-le sur le bureau/l’appliance.',
  sizeLines_zero: '{{bytes}} octets · {{count}} lignes',
  sizeLines_one: '{{bytes}} octets · {{count}} ligne',
  sizeLines_two: '{{bytes}} octets · {{count}} lignes',
  sizeLines_few: '{{bytes}} octets · {{count}} lignes',
  sizeLines_many: '{{bytes}} octets · {{count}} lignes',
  sizeLines_other: '{{bytes}} octets · {{count}} lignes',
  cmCurrentMatch: 'correspondance actuelle',
  cmOnLine: 'à la ligne',
  cmReplacedOnLine: 'correspondance remplacée à la ligne $',
  cmReplacedMatches: '$ correspondances remplacées',
  cmGoToLine: 'Aller à la ligne',
  cmGo: 'aller',
  cmDiagnostics: 'Diagnostics de l’éditeur',
  cmNoDiagnostics: 'Aucun diagnostic',
  cmControlCharacter: 'Caractère de contrôle',
  operation_create: 'création',
  operation_clone: 'clonage',
  operation_autosave: 'enregistrement automatique',
  operation_undo: 'annulation',
  operation_restore: 'restauration',
};

export const mibEditorUiAr: MibEditorUiMessages = {
  filterUser: 'المستخدم',
  filterBase: 'أساسية',
  filterAll: 'الكل',
  originFilter: 'المصدر',
  searchModules: 'البحث في الوحدات',
  noModuleMatches: 'لا توجد وحدات مطابقة',
  columnModule: 'الوحدة',
  columnDefinitions: 'التعريفات',
  columnRevision: 'المراجعة',
  columnOrigin: 'المصدر',
  selectModule: 'اختر وحدة',
  importSource: 'مصدر الاستيراد',
  tabFiles: 'ملفات',
  tabUrl: 'عنوان URL',
  tabPaste: 'لصق نص',
  moduleSelector: 'الوحدة',
  chooseModule: 'اختر وحدة',
  actionsFor: 'إجراءات {{name}}',
  unloadQuestion: 'هل تريد إلغاء تحميل {{name}}؟',
  unloadHint: 'تُزال تعريفاتها من الفهرس حتى تستوردها مجددًا.',
  unloadModule: 'إلغاء تحميل الوحدة',
  viewImport: 'فتح الاستيراد',
  importMib: 'استيراد MIB',
  handledByEngine: 'يعالجها المحرك',
  fromUrl: 'من عنوان URL',
  working: 'جارٍ العمل…',
  fetchImport: 'جلب واستيراد',
  pastedHint:
    'يُرسل النص الملصق إلى المحرك المتصل فقط لتحليله. يُجري الاستيراد من URL ومصادر المحلّل المفعّلة طلبات شبكة من ذلك المحرك (خادم الشبكة المحلية في تطبيق الويب).',
  pasteMib: 'أو الصق نص MIB',
  importPasted: 'استيراد النص الملصق',
  workspaceTitle: 'مساحة عمل MIB',
  loadedModules: 'الوحدات المحمَّلة',
  openSourceWorkspace: 'فتح محرر المصادر',
  noModules: 'لا توجد وحدات',
  selectedModule: 'الوحدة المحددة',
  openFocusedTree: 'فتح الشجرة المركّزة',
  importDialogHint: 'أضف ملفات أو اجلب عنوان URL أو الصق نص SMI في نافذة الاستيراد.',
  viewProgress: 'عرض تقدم الاستيراد…',
  importMibs: 'استيراد ملفات MIB',
  tapModule: 'المس وحدة لعزل مخطط معرّفاتها OID',
  loadedMibs: 'ملفات MIB المحمَّلة',
  import: 'استيراد',
  noMibs: 'لا توجد ملفات MIB محمَّلة',
  parseDiagnostics: 'تشخيصات تحليل {{name}}',
  unload: 'إلغاء تحميل {{name}}',
  focusName: 'التركيز على {{name}}',
  allMibs: 'كل ملفات MIB',
  addFilesHint: 'أضف ملفات أو اجلب عنوان URL أو الصق نص SMI.',
  mibsSubtitle: 'تحميل الوحدات · مراجعة التبعيات · فتح شجرة OID مركّزة',
  allLoaded: 'كل ملفات MIB المحمَّلة',
  loadedPill_zero: 'لا وحدات محمَّلة',
  loadedPill_one: 'وحدة محمَّلة واحدة',
  loadedPill_two: 'وحدتان محمَّلتان',
  loadedPill_few: '{{count}} وحدات محمَّلة',
  loadedPill_many: '{{count}} وحدة محمَّلة',
  loadedPill_other: '{{count}} وحدة محمَّلة',
  userBase: '{{user}} للمستخدم · {{base}} أساسية',
  totalUser: 'الإجمالي {{total}} · للمستخدم {{user}}',
  base: 'أساسية',
  user: 'المستخدم',
  indexedDefinitions_zero: 'لا تعريفات مفهرسة في الفهرس',
  indexedDefinitions_one: 'تعريف واحد مفهرس في الفهرس',
  indexedDefinitions_two: 'تعريفان مفهرسان في الفهرس',
  indexedDefinitions_few: '{{count}} تعريفات مفهرسة في الفهرس',
  indexedDefinitions_many: '{{count}} تعريفًا مفهرسًا في الفهرس',
  indexedDefinitions_other: '{{count}} تعريف مفهرس في الفهرس',
  objectsOpen_zero: 'لا كائنات · فتح الشجرة المركّزة',
  objectsOpen_one: 'كائن واحد · فتح الشجرة المركّزة',
  objectsOpen_two: 'كائنان · فتح الشجرة المركّزة',
  objectsOpen_few: '{{count}} كائنات · فتح الشجرة المركّزة',
  objectsOpen_many: '{{count}} كائنًا · فتح الشجرة المركّزة',
  objectsOpen_other: '{{count}} كائن · فتح الشجرة المركّزة',
  definitions_zero: 'لا تعريفات',
  definitions_one: 'تعريف واحد',
  definitions_two: 'تعريفان',
  definitions_few: '{{count}} تعريفات',
  definitions_many: '{{count}} تعريفًا',
  definitions_other: '{{count}} تعريف',
  openTree: 'فتح شجرة {{name}}',
  importRunning: 'الاستيراد: {{state}}…',
  running: 'قيد التشغيل',
  wireOid: 'يجب أن يكون OID رقميًا صالحًا، مع أي لاحقة مثيل مطلوبة.',
  wireWhole: 'يجب أن تكون القيمة عددًا صحيحًا.',
  wireInt32: 'العدد الصحيح خارج نطاق 32 بت ذي الإشارة.',
  wireUnsigned: 'يجب أن تكون القيمة عددًا صحيحًا بين 0 و4294967295.',
  wireUnsignedRange: '{{type}} خارج نطاق 32 بت بدون إشارة.',
  wireCounter64: 'يجب أن يكون Counter64 عددًا صحيحًا بدون إشارة.',
  wireCounter64Range: 'Counter64 خارج نطاق 64 بت بدون إشارة.',
  wireObjectId: 'يجب أن تكون قيمة Object Identifier معرّف OID رقميًا كاملًا.',
  wireIpv4: 'يجب أن تكون القيمة عنوان IPv4 صالحًا.',
  wireHexEven: 'يجب أن يحتوي الإدخال السداسي العشري على عدد زوجي من الأرقام.',
  wireHexChars: 'يحتوي الإدخال السداسي العشري على محرف غير سداسي عشري.',
  mibRangeError: 'يجب أن تقع القيمة ضمن نطاق MIB {{ranges}}.',
  mibSizeError: 'يجب أن يوافق حجم القيمة حجم MIB {{ranges}}.',
  mibSizeBytes: '{{range}} بايت',
  mibRangeOr: 'أو',
  previewState_success: 'ناجح',
  previewState_error: 'خطأ',
  lastState: 'آخر استيراد: {{state}}',
  lastLoaded: 'آخر استيراد: تم تحميل {{loaded}}',
  lastFailed: '{{failed}} فاشلة',
  semanticDiff: 'الفروق الدلالية',
  preview: 'معاينة',
  noModuleParsed: 'لم يُتعرَّف على أي وحدة',
  lastGoodPreview: 'تبقى آخر معاينة ناجحة متاحة؛ لا يمكن تفعيل المسودة غير الصالحة.',
  serverHistory: 'سجل مراجعات الخادم',
  undoSeparate: 'التراجع المحلي منفصل عن مراجعات الخادم غير القابلة للتغيير.',
  current: 'الحالية',
  restore: 'استعادة',
  cancel: 'إلغاء',
  continue: 'متابعة',
  openWorkspace: 'فتح مساحة عمل MIB',
  workspaceName: 'مساحة عمل MIB',
  workspaceOpen: 'مساحة عمل MIB مفتوحة.',
  newDocumentCmd: 'مستند جديد في مساحة عمل MIB',
  cloneSelected: 'استنساخ الوحدة المحمَّلة المحددة',
  loadUserFirst: 'حمّل وحدة مستخدم قبل استنساخها في مساحة العمل.',
  validateCmd: 'التحقق من مسودة مساحة عمل MIB',
  selectDocumentFirst: 'حدّد مستندًا من مساحة العمل أولًا.',
  waitSaveOrReconcile: 'انتظر حفظ المسودة أو طابق حالتها البعيدة أولًا.',
  compareCmd: 'مقارنة مسودة MIB بالمراجعة النشطة',
  waitBeforeCompare: 'انتظر اكتمال حفظ المسودة قبل المقارنة.',
  activateCmd: 'تفعيل مسودة MIB المتحقق منها',
  validateBeforeActivate: 'تحقق من أحدث مسودة بنجاح قبل تفعيلها.',
  activateConfirm: 'تفعيل مسودة MIB؟',
  activateReplaces: 'يستبدل هذا وحدة المستخدم النشطة دفعة واحدة.',
  exportCmd: 'تصدير مصدر مساحة عمل MIB',
  undoCmd: 'التراجع عن تحرير MIB المحلي',
  reconcileBeforeEdit: 'طابق حالة المحرر البعيدة قبل التحرير.',
  discardCmd: 'تجاهل مسودة MIB',
  reconcileBeforeDiscard: 'طابق حالة المحرر البعيدة قبل التجاهل.',
  reconcileCmd: 'مطابقة حفظ MIB غير مؤكد',
  noUncertain: 'لا يوجد حفظ بعيد غير مؤكد يحتاج إلى مطابقة.',
  findReplaceCmd: 'البحث والاستبدال في مصدر MIB',
  searchNeedsWeb: 'يتطلب البحث محرر سطح المكتب أو الويب.',
  restorePreviousCmd: 'استعادة مراجعة MIB السابقة',
  noPrevious: 'لا توجد مراجعة سابقة على الخادم.',
  waitOperation: 'انتظر انتهاء عملية المحرر الحالية.',
  restoreConfirm: 'استعادة مراجعة MIB؟',
  restoreBecomesDraft: 'ستصبح مراجعة الخادم المحددة المسودة الحالية.',
  deleteDocumentCmd: 'حذف مستند مساحة عمل MIB',
  reconcileBeforeDelete: 'طابق حالة المحرر البعيدة قبل الحذف.',
  deleteConfirm: 'حذف مساحة العمل؟',
  deleteRemoves: 'ستُحذف المسودة وسجلها على الخادم.',
  sourceWorkspace: 'مساحة عمل مصادر MIB',
  safelyEdit: 'حرّر المصدر وتحقق منه بأمان',
  startHint:
    'أنشئ مسودة فارغة أو ارفع مصدرًا أو الصق نص SMI. لا تستبدل المسودات غير الصالحة الفهرس النشط أبدًا.',
  newBlank: 'مستند فارغ جديد',
  uploadMib: 'رفع MIB',
  pasteSource: 'لصق المصدر',
  createFromPaste: 'إنشاء من المصدر الملصق',
  backToCatalog: 'العودة إلى الفهرس',
  draftIsolated: 'يبقى نص المسودة معزولًا حتى معاينة ناجحة وتأكيد صريح.',
  documents: 'المستندات',
  new: 'جديد',
  upload: 'رفع',
  paste: 'لصق',
  cloneLoaded: 'استنساخ وحدة محمَّلة',
  cloneHint: 'يمكن نسخ المصادر التي حمّلها المستخدم إلى مسودة معزولة.',
  actions: 'الإجراءات',
  validateDraft: 'التحقق من المسودة',
  compareActive: 'مقارنة بالنشطة',
  activate: 'تفعيل',
  export: 'تصدير',
  undoLocal: 'التراجع عن التحرير المحلي',
  discardDraft: 'تجاهل المسودة',
  reconcileSave: 'مطابقة الحفظ البعيد',
  reloadRemote: 'إعادة تحميل المسودة البعيدة',
  delete: 'حذف',
  saveUncertain: 'نتيجة آخر حفظ غير مؤكدة. طابق قبل التحرير أو إعادة المحاولة.',
  newerRemote:
    'توجد مسودة بعيدة أحدث. طابق إن كان هذا الحفظ قد نجح، أو أعد تحميلها قبل إجراء تغيير آخر.',
  pasteToAdd: 'الصق المصدر المراد إضافته',
  createPasted: 'إنشاء مساحة عمل من النص الملصق',
  sourceState: 'حالة المصدر',
  notAssociated: 'هذه المسودة غير مرتبطة بأي وحدة محمَّلة.',
  loadingWorkspace: 'جارٍ تحميل مساحة العمل',
  creatingBlank: 'جارٍ إنشاء مستند فارغ…',
  untitledMib: 'MIB بلا عنوان',
  blankCreated: 'تم إنشاء مساحة عمل فارغة.',
  selectingSource: 'جارٍ اختيار مصدر MIB…',
  noSource: 'لم يتم اختيار مصدر MIB.',
  uploadedMib: 'MIB مرفوعة',
  importedDraft: 'تم استيراد {{name}} إلى مساحة عمل مسودة.',
  creatingUploaded: 'جارٍ إنشاء مسودة الملف المرفوع…',
  pastedMib: 'MIB ملصقة',
  pastedAdded: 'أضيف المصدر الملصق كمساحة عمل مسودة.',
  cloning: 'جارٍ استنساخ {{moduleName}}…',
  bundledNoSource: 'لا تحتفظ هذه الوحدة المضمّنة بمصدر قابل للتحرير. اختر وحدة حمّلها المستخدم.',
  copyOf: 'نسخة من {{moduleName}}',
  cloned: 'تم استنساخ {{moduleName}} في مساحة عمل مسودة.',
  comparingActive: 'جارٍ المقارنة بالمصدر النشط…',
  validating: 'جارٍ التحقق من المسودة…',
  waitBeforeValidate: 'انتظر اكتمال حفظ المسودة أو طابق حالتها البعيدة أولًا.',
  draftChanged: 'تغيّرت المسودة البعيدة. أعد تحميلها قبل التحقق من هذا المستند.',
  parseProblems: 'في المسودة مشكلات تحليل؛ لا يمكن تفعيلها.',
  parsedOk: 'تم تحليل المسودة بنجاح.',
  activated: 'تم تفعيل المسودة. يستخدم الفهرس النشط هذه المراجعة الآن.',
  reconcilingSave: 'جارٍ مطابقة الحفظ البعيد…',
  remoteDiffers:
    'المسودة البعيدة مختلفة. اختر «إعادة تحميل المسودة البعيدة» لتجاهل هذه النسخة المحلية.',
  saveReconciled: 'تمت مطابقة الحفظ البعيد؛ المسودة المرسلة موجودة على الخادم.',
  validateSelected: 'تحقق من المستند المحدد قبل التفعيل.',
  resolveAndValidate: 'عالج حالة المحرر وتحقق من أحدث مسودة قبل التفعيل.',
  changedConfirming: 'تغيّرت المسودة أثناء التأكيد. تحقق منها مجددًا قبل التفعيل.',
  activating: 'جارٍ تفعيل المسودة…',
  deleting: 'جارٍ حذف مساحة العمل…',
  deleted: 'تم حذف مساحة العمل.',
  restoring: 'جارٍ استعادة المراجعة {{revision}}…',
  restored: 'استُعيدت المراجعة {{revision}} كمسودة جديدة.',
  preparingExport: 'جارٍ تجهيز تصدير المصدر…',
  openDesktop:
    'افتح مساحة عمل MIB على سطح المكتب أو الجهاز المخصص لتحرير المصادر التي تتجاوز الحد الأصلي.',
  exportReady: 'التصدير جاهز: {{name}} ({{bytes}} بايت).',
  nativeLimit: 'التحرير الأصلي محدود بـ {{bytes}} بايت؛ صدّر هذا المصدر أو افتحه على سطح المكتب.',
  documentCount_zero: 'لا مستندات',
  documentCount_one: 'مستند واحد',
  documentCount_two: 'مستندان',
  documentCount_few: '{{count}} مستندات',
  documentCount_many: '{{count}} مستندًا',
  documentCount_other: '{{count}} مستند',
  selectDocument: 'تحديد {{title}}',
  documentMeta: '{{source}} · المسودة r{{revision}}',
  draftPill: 'مسودة',
  recordMeta: 'المؤكدة r{{confirmed}} · المسودة r{{draft}} · {{state}}',
  unsaved: 'تغييرات غير محفوظة',
  clean: 'بلا تغييرات',
  state_confirmed: 'مؤكد',
  state_dirty: 'غير محفوظ',
  state_queued: 'في الانتظار',
  state_updating: 'جارٍ التحديث',
  state_success: 'نجاح',
  state_error: 'خطأ',
  state_uncertain: 'غير مؤكد',
  state_conflict: 'تعارض',
  loadedInCatalog: '{{name}} محمَّلة في الفهرس النشط.',
  modulesList: 'الوحدات: {{names}}',
  revision: 'المراجعة {{revision}}',
  diagnosticLine: 'السطر {{line}}',
  flowSummary: 'تحرير · تحقق · مقارنة · تفعيل',
  keywordsOpen: 'mib مساحة عمل مصدر محرر فتح',
  keywordsNew: 'mib مساحة عمل جديد فارغ',
  keywordsFind: 'mib مساحة عمل بحث استبدال محرر',
  severity_error: 'خطأ',
  severity_warning: 'تحذير',
  severity_info: 'معلومة',
  remoteDraftDiffers: 'المسودة البعيدة مختلفة.',
  lastEditNotSaved: 'ربما لم يتم حفظ آخر تعديل على مصدر MIB.',
  droppedFiles: 'ملفات مُفلتة',
  filesFoldersZip: 'ملفات أو مجلدات أو أرشيفات ZIP',
  reviewLocally: 'راجع كل شيء محليًا قبل إرساله إلى المحرك.',
  reading: 'جارٍ القراءة…',
  chooseFiles: 'اختيار ملفات',
  filePicker: 'منتقي الملفات',
  chooseFolder: 'اختيار مجلد',
  folderPicker: 'منتقي المجلدات',
  dropHere: 'أو أفلت الملفات والمجلدات هنا',
  iosHint: 'في iOS: اختر عدة ملفات أو أرشيف ZIP؛ لا يمكن اختيار المجلدات مباشرة.',
  reviewImportTitle: 'مراجعة استيراد ملفات MIB',
  reviewImport: 'مراجعة الاستيراد',
  notUploaded:
    'لم يُرفع أي محتوى من الملفات المحددة. عند التأكيد يُرسل الاستيراد مصادر MIB المحددة فقط إلى',
  connectedEngine: 'المحرك المتصل',
  chooseOneSource: 'اختر مصدرًا واحدًا فقط لـ',
  includeFile: 'تضمين {{path}}',
  baseModule: 'وحدة أساسية مضمّنة ولا يمكن استبدالها.',
  keepExisting: 'الاحتفاظ بالموجود',
  replace: 'استبدال',
  enableResolver: 'تفعيل محلّل التبعيات',
  enabling: 'جارٍ التفعيل…',
  stubNotice:
    'يستخدم التحقق الدلالي المحلي بدائل مؤقتة للتبعيات، لذا لا يمكنه التحقق من محتواها الخارجي. يتحقق المحرك مجددًا من الدفعة المؤكدة والتبعيات المحلولة.',
  closeReview: 'إغلاق المراجعة',
  startingDots: 'جارٍ البدء…',
  superseded: 'حلّت محلها مهمة تحليل أحدث',
  cancelledBeforeDispatch: 'أُلغيت مهمة التحليل قبل إرسالها',
  parserCancelled: 'ألغى المستخدم مهمة التحليل',
  checkingResolver: 'جارٍ التحقق من إعدادات محلّل التبعيات…',
  resolverOff: 'حل التبعيات التلقائي متوقف.',
  noBoundary: 'لم يُعثر على حدود أي وحدة.',
  missingEnd: 'تنقص إحدى الوحدات END الختامية.',
  strayEnd: 'تظهر END دون حدود وحدة مطابقة.',
  importsSemicolon: 'تنقص IMPORTS الفاصلة المنقوطة الختامية.',
  noDeclaration: 'لا تحتوي وحدة MIB على أي إسناد تعريف فعلي',
  noModuleDecl: 'لم يُعثر على أي تعريف لوحدة MIB.',
  latin1: 'تم فك الترميز بصيغة Latin-1.',
  workerCouldNot: 'تعذّر على المحلّل معالجة ملف MIB هذا.',
  chooseValid: 'اختر ملفًا صالحًا واحدًا على الأقل للاستيراد.',
  truncatedZip: 'دليل ZIP مبتور',
  noZipEntries: 'لا يحتوي ZIP على مدخلات في الدليل المركزي',
  binaryContent: 'المحتوى الثنائي ليس مستند MIB.',
  htmlResponse: 'استجابات HTML ليست مستندات MIB.',
  noSmiDecl: 'لم يُعثر على أي تعريف لوحدة SMI.',
  hiddenSkipped: 'تُتخطى الملفات المخفية وملفات النظام.',
  unsupportedExt: 'امتداد الملف غير مدعوم.',
  invalidZip: 'أرشيف ZIP غير صالح.',
  encryptedZip: 'أرشيفات ZIP المشفرة غير مدعومة.',
  traversalEntry: 'لمدخل الأرشيف مسار مطلق أو يتجاوز الدليل.',
  symlinks: 'الروابط الرمزية داخل الأرشيفات غير مدعومة.',
  nestedZip: 'لا تُفك أرشيفات ZIP المتداخلة.',
  traversalFile: 'للملف مسار مطلق أو يتجاوز الدليل.',
  couldNotRead: 'تعذّرت قراءة الملف.',
  iosNoFolders: 'اختيار المجلدات غير متاح في iOS. اختر عدة ملفات أو أرشيف ZIP.',
  alreadyVisited: 'سبقت زيارة هذا الدليل.',
  couldNotList: 'تعذّر سرد محتويات الدليل.',
  blocked: 'محظور',
  included: 'مُضمَّن',
  skipped: 'مُتخطّى',
  none: 'لا شيء',
  fileModules: 'الوحدات: {{names}}',
  fileImports: 'الاستيرادات: {{names}}',
  sourcesImport_zero: 'استيراد الملفات (لا مصادر)',
  sourcesImport_one: 'استيراد الملفات (مصدر واحد)',
  sourcesImport_two: 'استيراد الملفات (مصدران)',
  sourcesImport_few: 'استيراد الملفات ({{count}} مصادر)',
  sourcesImport_many: 'استيراد الملفات ({{count}} مصدرًا)',
  sourcesImport_other: 'استيراد الملفات ({{count}} مصدر)',
  destination: 'الوجهة: {{name}}',
  connectedEngineLabel: 'المحرك المتصل',
  candidateSummary: 'المرشحات: {{candidates}} · المحدد {{selected}} / الإجمالي بعد الفك {{total}}',
  fromModule: 'من {{name}}',
  alreadyLoaded: 'محمَّل بالفعل: {{name}}',
  externalDeps: 'التبعيات الخارجية (قد يبحث المحلّل عنها بعد التأكيد):',
  importFiles_zero: 'استيراد بلا ملفات',
  importFiles_one: 'استيراد ملف واحد',
  importFiles_two: 'استيراد ملفين',
  importFiles_few: 'استيراد {{count}} ملفات',
  importFiles_many: 'استيراد {{count}} ملفًا',
  importFiles_other: 'استيراد {{count}} ملف',
  unbalancedAt: '{{char}} غير متوازن في الموضع {{offset}}.',
  missingAssignment: 'ينقص {{name}} {{macro}} الإسناد ::=.',
  smiParseFailed: 'فشل تحليل SMI الدلالي: {{error}}',
  batchParseFailed: 'فشل التحليل الدلالي للدفعة: {{error}}',
  cannotImport: 'لا يمكن استيراد {{path}}.',
  alreadyLoadedChoose: '{{module}} محمَّلة بالفعل؛ اختر «استبدال» أو تخطَّ ملفها.',
  chooseOneDefines: 'اختر ملفًا واحدًا فقط يعرّف {{module}}.',
  mustProvideAll: 'يجب أن يوفّر الاستبدال كل وحدات المصدر الأصلي: {{modules}}.',
  expandedLimit: 'يتجاوز الأرشيف حد {{limit}} بايت بعد الفك.',
  candidateLimit: 'الاستيراد محدود بـ {{limit}} من المرشحات.',
  candidateBytes: 'يتجاوز المرشح {{limit}} بايت.',
  importBytes: 'يتجاوز الاستيراد {{limit}} بايت بعد الفك.',
  archiveBytes: 'يتجاوز الأرشيف {{limit}} بايت.',
  ratioLimit: 'يتجاوز الأرشيف حد نسبة الضغط {{limit}}:1.',
  fileBytes: 'يتجاوز الملف {{limit}} بايت.',
  selectionCandidates: 'التحديد محدود بـ {{limit}} من المرشحات.',
  selectionBytes: 'يتجاوز التحديد {{limit}} بايت.',
  dirDepth: 'يتجاوز عمق الأدلة {{limit}}.',
  sourceEditor: 'محرر مصدر MIB',
  plainText: 'نص عادي فقط · لا يُنفَّذ أي مصدر في المحرر',
  problems: 'المشكلات',
  largeSource: 'مصدر MIB كبير',
  exportSource: 'تصدير المصدر',
  openInDesktop: 'الفتح على سطح المكتب/الجهاز المخصص',
  nativeEditorHint: 'محرر أصلي محدود · تبقى مراجعات الخادم منفصلة',
  draftSource: 'مصدر المسودة',
  draftSourceLabel: 'مصدر مسودة MIB',
  nativeTooLarge:
    'حجم هذا المستند {{bytes}} بايت، وهو أكبر من حد التحرير الأصلي البالغ {{limit}} بايت. للحفاظ عليه صدّره أو افتحه على سطح المكتب/الجهاز المخصص.',
  sizeLines_zero: '{{bytes}} بايت · لا أسطر',
  sizeLines_one: '{{bytes}} بايت · سطر واحد',
  sizeLines_two: '{{bytes}} بايت · سطران',
  sizeLines_few: '{{bytes}} بايت · {{count}} أسطر',
  sizeLines_many: '{{bytes}} بايت · {{count}} سطرًا',
  sizeLines_other: '{{bytes}} بايت · {{count}} سطر',
  cmCurrentMatch: 'المطابقة الحالية',
  cmOnLine: 'في السطر',
  cmReplacedOnLine: 'تم استبدال المطابقة في السطر $',
  cmReplacedMatches: 'تم استبدال $ من المطابقات',
  cmGoToLine: 'الانتقال إلى السطر',
  cmGo: 'انتقال',
  cmDiagnostics: 'التشخيصات',
  cmNoDiagnostics: 'لا توجد تشخيصات',
  cmControlCharacter: 'محرف تحكم',
  operation_create: 'إنشاء',
  operation_clone: 'استنساخ',
  operation_autosave: 'حفظ تلقائي',
  operation_undo: 'تراجع',
  operation_restore: 'استعادة',
};
