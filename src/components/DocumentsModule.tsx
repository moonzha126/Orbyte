import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Download,
  Eye,
  FileText,
  Folder,
  LayoutGrid,
  List,
  Lock,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PageContainer } from './layout/PageContainer';
import { Card } from './ui/Card';
import { Button } from './ui/Button';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { Badge } from './ui/Badge';
import { Input, SearchInput, Select, Textarea } from './ui/Input';
import { EmptyState } from './ui/EmptyState';
import {
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeaderCell,
  TableRow,
} from './ui/Table';
import { useFirebase } from '../context/FirebaseContext';
import { useLanguage } from '../context/LanguageContext';
import {
  archiveDocument,
  deleteDocument,
  fetchDocumentBlob,
  uploadDocumentFile,
} from '../services/campusService';
import {
  isManagerRole,
  type CampusEvent,
  type DocumentCategory,
  type DocumentItem,
  type DocumentVisibility,
  type Organization,
  type Program,
  type TaskContextType,
} from '../types/campus';

const DEFAULT_FOLDERS = ['General', 'Proposals', 'Meeting Minutes', 'Event Assets', 'Guidelines', 'Archive'];
const CATEGORIES: DocumentCategory[] = [
  'Proposal',
  'Meeting Minutes',
  'Administrative Letter',
  'Guidelines',
  'Event Asset',
  'Archive',
];
const VISIBILITIES: DocumentVisibility[] = [
  'All Members',
  'Coordinators & Core',
  'Committee Only',
];
const ACCEPTED_FILES = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.md,.png,.jpg,.jpeg,.webp,.gif,.zip';

function isPreviewable(mimeType: string, fileType: string): boolean {
  const ft = fileType.toUpperCase();
  return (
    mimeType.startsWith('image/') ||
    mimeType === 'application/pdf' ||
    mimeType.startsWith('text/') ||
    ['PNG', 'JPG', 'WEBP', 'GIF', 'PDF', 'TXT', 'MD', 'CSV'].includes(ft)
  );
}

export interface DocumentsModuleProps {
  documents: DocumentItem[];
  organization: Organization;
  programs: Program[];
  events: CampusEvent[];
  onDocumentsChange: (docs: DocumentItem[]) => void;
}

export function DocumentsModule({
  documents,
  organization,
  programs,
  events,
  onDocumentsChange,
}: DocumentsModuleProps) {
  const { user, profile, getIdToken } = useFirebase();
  const { dict, language, fmt, translateCategory, formatShortDate } = useLanguage();
  const isId = language === 'id';
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [selectedFolder, setSelectedFolder] = useState('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');

  // Upload state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [folder, setFolder] = useState('General');
  const [docCategory, setDocCategory] = useState<DocumentCategory>('Proposal');
  const [contextType, setContextType] = useState<TaskContextType>('organization');
  const [contextName, setContextName] = useState(organization.name);
  const [visibility, setVisibility] = useState<DocumentVisibility>('All Members');
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<DocumentItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Preview state
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  useEffect(() => {
    setContextName(organization.name);
  }, [organization.name]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const canManageAll = isManagerRole(organization.currentUserRole);

  const folders = useMemo(() => {
    const set = new Set<string>(DEFAULT_FOLDERS);
    for (const d of documents) {
      if (d.folder) set.add(d.folder);
    }
    return Array.from(set);
  }, [documents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((docItem) => {
      const matchFolder = selectedFolder === 'all' || docItem.folder === selectedFolder;
      const matchCat = category === 'all' || docItem.category === category;
      const matchSearch =
        !q ||
        docItem.title.toLowerCase().includes(q) ||
        docItem.originalName.toLowerCase().includes(q) ||
        docItem.contextName.toLowerCase().includes(q) ||
        docItem.uploadedBy.toLowerCase().includes(q) ||
        docItem.folder.toLowerCase().includes(q);
      return matchFolder && matchCat && matchSearch;
    });
  }, [documents, selectedFolder, category, search]);

  const resetUploadForm = () => {
    setSelectedFile(null);
    setTitle('');
    setDescription('');
    setFolder('General');
    setDocCategory('Proposal');
    setContextType('organization');
    setContextName(organization.name);
    setVisibility('All Members');
  };

  const handleFileChosen = (file: File | null) => {
    setSelectedFile(file);
    if (file && !title.trim()) {
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(base || file.name);
    }
    setActionError(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    if (!selectedFile) {
      setActionError(isId ? 'Pilih file untuk diunggah.' : 'Choose a file to upload.');
      return;
    }
    if (selectedFile.size > 25 * 1024 * 1024) {
      setActionError(isId ? 'Ukuran file melebihi batas maksimum 25 MB.' : 'File exceeds the 25 MB maximum upload size.');
      return;
    }

    setUploading(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const idToken = await getIdToken();
      const matchedProgram =
        contextType === 'program' ? programs.find((p) => p.name === contextName) : undefined;
      const matchedEvent =
        contextType === 'event' ? events.find((ev) => ev.name === contextName) : undefined;
      const created = await uploadDocumentFile(organization.id, user, profile, idToken, {
        file: selectedFile,
        title: title.trim() || selectedFile.name,
        description,
        folder: folder.trim() || 'General',
        category: docCategory,
        contextType,
        contextName: contextName.trim() || organization.name,
        programId: matchedProgram?.id,
        eventId: matchedEvent?.id,
        visibility,
      });
      onDocumentsChange([created, ...documents]);
      setUploadOpen(false);
      resetUploadForm();
      setActionNotice(
        isId
          ? `"${created.originalName}" diunggah ke ${created.folder}.`
          : `Uploaded "${created.originalName}" to ${created.folder}.`,
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : isId ? 'Gagal mengunggah file.' : 'File upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (docItem: DocumentItem) => {
    setBusyDocId(docItem.id);
    setActionError(null);
    try {
      const idToken = await getIdToken();
      const blob = await fetchDocumentBlob(
        docItem.fileId,
        idToken,
        'download',
        organization.id,
        docItem.id,
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = docItem.originalName || `${docItem.title}.${docItem.fileType.toLowerCase()}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : isId ? 'Tidak dapat mengunduh file.' : 'Unable to download file.');
    } finally {
      setBusyDocId(null);
    }
  };

  const closePreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewDoc(null);
    setPreviewUrl(null);
    setPreviewText(null);
  };

  const handlePreview = async (docItem: DocumentItem) => {
    setPreviewDoc(docItem);
    setPreviewLoading(true);
    setPreviewText(null);
    setActionError(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    try {
      const idToken = await getIdToken();
      const blob = await fetchDocumentBlob(
        docItem.fileId,
        idToken,
        'preview',
        organization.id,
        docItem.id,
      );
      if (
        docItem.mimeType.startsWith('text/') ||
        ['TXT', 'MD', 'CSV'].includes(docItem.fileType.toUpperCase())
      ) {
        const text = await blob.text();
        setPreviewText(text.slice(0, 50000));
      } else {
        setPreviewUrl(URL.createObjectURL(blob));
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : isId ? 'Tidak dapat mempratinjau file.' : 'Unable to preview file.');
      setPreviewDoc(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleArchiveToggle = async (docItem: DocumentItem) => {
    if (!user) return;
    const willArchive = !docItem.archivedAt;
    setBusyDocId(docItem.id);
    setActionError(null);
    setActionNotice(null);
    try {
      await archiveDocument(organization.id, docItem, willArchive, user.uid);
      const nextVersion = Math.max(1, (docItem.version ?? 1) + 1);
      onDocumentsChange(
        documents.map((d) =>
          d.id === docItem.id
            ? {
                ...d,
                archivedAt: willArchive ? new Date().toISOString() : undefined,
                version: nextVersion,
                updatedByUid: user.uid,
                updatedAt: new Date().toISOString(),
              }
            : d,
        ),
      );
      setActionNotice(
        willArchive
          ? isId
            ? `"${docItem.title}" diarsipkan.`
            : `Archived "${docItem.title}".`
          : isId
          ? `"${docItem.title}" dipulihkan.`
          : `Restored "${docItem.title}".`,
      );
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isId
          ? 'Gagal memperbarui status arsip.'
          : 'Unable to update archive status.',
      );
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDelete = async (docItem: DocumentItem) => {
    setBusyDocId(docItem.id);
    setActionError(null);
    setActionNotice(null);
    try {
      const idToken = await getIdToken();
      await deleteDocument(organization.id, docItem, idToken);
      onDocumentsChange(documents.filter((d) => d.id !== docItem.id));
      if (previewDoc?.id === docItem.id) closePreview();
      setActionNotice(isId ? `"${docItem.title}" dihapus.` : `Removed "${docItem.title}".`);
      setConfirmDeleteDoc(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : isId ? 'Tidak dapat menghapus dokumen.' : 'Unable to delete document.');
    } finally {
      setBusyDocId(null);
    }
  };

  const contextOptions = useMemo(() => {
    if (contextType === 'program') {
      return programs.length > 0
        ? programs.map((p) => ({ value: p.name, label: p.name }))
        : [{ value: organization.name, label: organization.name }];
    }
    if (contextType === 'event') {
      return events.length > 0
        ? events.map((ev) => ({ value: ev.name, label: ev.name }))
        : [{ value: organization.name, label: organization.name }];
    }
    return [{ value: organization.name, label: organization.name }];
  }, [contextType, programs, events, organization.name]);

  return (
    <PageContainer
      meta={`${organization.name} · ${isId ? 'Drive Tim Bersama' : 'Shared Team Drive'}`}
      title={dict.documents.title}
      description={dict.documents.subtitle}
      action={
        <Button
          variant="accent"
          size="md"
          onClick={() => {
            setActionError(null);
            setUploadOpen(true);
          }}
        >
          <Upload className="h-4 w-4" />
          {dict.documents.uploadDoc}
        </Button>
      }
    >
      {actionError ? (
        <div
          role="alert"
          className="rounded-[10px] border border-[var(--status-high-border)] bg-[var(--status-high-bg)] px-4 py-3 text-xs text-[var(--status-high-text)] flex items-center justify-between gap-2"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label={dict.common.dismiss}
            className="cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {actionNotice ? (
        <div
          role="status"
          className="rounded-[10px] border border-[var(--status-done-border)] bg-[var(--status-done-bg)] px-4 py-3 text-xs text-[var(--status-done-text)] flex items-center justify-between gap-2"
        >
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            aria-label={dict.common.dismiss}
            className="cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Folder chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSelectedFolder('all')}
          className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer border transition-colors ${
            selectedFolder === 'all'
              ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--border-strong)]'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:border-[var(--border-strong)]'
          }`}
        >
          <Folder className="h-3.5 w-3.5" />
          {isId ? 'Semua File' : 'All Files'} ({documents.length})
        </button>
        {folders.map((folderName) => {
          const count = documents.filter((d) => d.folder === folderName).length;
          return (
            <button
              key={folderName}
              type="button"
              onClick={() => setSelectedFolder(folderName)}
              className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                selectedFolder === folderName
                  ? 'bg-[var(--brand-primary)] text-[var(--brand-primary-text)] border-[var(--border-strong)]'
                  : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-default)] hover:border-[var(--border-strong)]'
              }`}
            >
              <Folder className="h-3.5 w-3.5" />
              {folderName} {count > 0 ? `(${count})` : ''}
            </button>
          );
        })}
      </div>

      <Card variant="default" padding="none">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label={dict.documents.allCategories}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={[
                { value: 'all', label: dict.documents.allCategories },
                ...CATEGORIES.map((c) => ({ value: c, label: translateCategory(c) })),
              ]}
              className="h-9 text-xs sm:w-48"
            />
            <div className="inline-flex rounded-[8px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] p-0.5">
              <button
                type="button"
                aria-label={isId ? 'Tampilan daftar' : 'List view'}
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-[6px] cursor-pointer ${
                  viewMode === 'list' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                aria-label={isId ? 'Tampilan kisi' : 'Grid view'}
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-[6px] cursor-pointer ${
                  viewMode === 'grid' ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          <SearchInput
            containerClassName="w-full sm:w-64"
            placeholder={dict.documents.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 text-xs"
          />
        </div>

        {filtered.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title={
                documents.length === 0
                  ? isId
                    ? 'Drive bersama masih kosong'
                    : 'Your shared Drive is empty'
                  : dict.documents.noDocs
              }
              description={
                documents.length === 0
                  ? isId
                    ? 'Unggah proposal, notulen rapat, spreadsheet, atau aset acara untuk tim.'
                    : 'Upload proposals, meeting minutes, spreadsheets, or event assets for your teammates.'
                  : isId
                    ? 'Hapus filter atau unggah file baru ke folder ini.'
                    : 'Clear your filters or upload a new file into this folder.'
              }
              actionLabel={
                documents.length === 0
                  ? isId
                    ? 'Unggah File Pertama'
                    : 'Upload First File'
                  : isId
                    ? 'Reset Filter'
                    : 'Reset Filters'
              }
              onAction={() => {
                if (documents.length === 0) {
                  setUploadOpen(true);
                } else {
                  setCategory('all');
                  setSelectedFolder('all');
                  setSearch('');
                }
              }}
            />
          </div>
        ) : viewMode === 'list' ? (
          <TableContainer>
            <TableHead>
              <tr>
                <TableHeaderCell>{isId ? 'Dokumen' : 'Document'}</TableHeaderCell>
                <TableHeaderCell>{dict.documents.folder}</TableHeaderCell>
                <TableHeaderCell>{dict.common.category}</TableHeaderCell>
                <TableHeaderCell>{dict.common.visibility}</TableHeaderCell>
                <TableHeaderCell>{dict.common.updated}</TableHeaderCell>
                <TableHeaderCell className="text-right">{dict.documents.fileSize}</TableHeaderCell>
                <TableHeaderCell className="text-right">{dict.common.actions}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {filtered.map((docItem) => {
                const canDelete = canManageAll || docItem.uploadedByUid === user?.uid;
                const busy = busyDocId === docItem.id;
                return (
                  <TableRow key={docItem.id}>
                    <TableCell className="min-w-[220px]">
                      <div className="flex items-center gap-2.5">
                        <span className="inline-flex h-8 w-11 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-default)] bg-[var(--bg-surface-muted)] font-mono text-[10px] font-bold text-[var(--text-primary)]">
                          {docItem.fileType}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-[var(--text-primary)] truncate">
                              {docItem.title}
                            </span>
                            {docItem.version && docItem.version > 1 ? (
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                v{docItem.version}
                              </span>
                            ) : null}
                            {docItem.archivedAt ? (
                              <Badge tone="neutral">{isId ? 'Arsip' : 'Archived'}</Badge>
                            ) : null}
                          </div>
                          <div className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                            {dict.documents.uploadedBy} {docItem.uploadedBy} · {docItem.contextName}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      {docItem.folder}
                    </TableCell>
                    <TableCell className="text-xs text-[var(--text-secondary)] whitespace-nowrap">
                      {translateCategory(docItem.category)}
                    </TableCell>
                    <TableCell>
                      <Badge tone="neutral" icon={<Lock className="h-3 w-3" />}>
                        {translateCategory(docItem.visibility)}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs tabular-nums text-[var(--text-secondary)] whitespace-nowrap">
                      {formatShortDate(docItem.updatedAt)}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                      {docItem.fileSize}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {isPreviewable(docItem.mimeType, docItem.fileType) ? (
                          <button
                            type="button"
                            title={dict.common.preview}
                            aria-label={`${dict.common.preview} ${docItem.title}`}
                            disabled={busy}
                            onClick={() => void handlePreview(docItem)}
                            className="p-1.5 rounded-[6px] border border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          title={dict.common.download}
                          aria-label={`${dict.common.download} ${docItem.title}`}
                          disabled={busy}
                          onClick={() => void handleDownload(docItem)}
                          className="p-1.5 rounded-[6px] border border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        {canDelete ? (
                          <>
                            <button
                              type="button"
                              title={
                                docItem.archivedAt
                                  ? isId
                                    ? 'Pulihkan Dokumen'
                                    : 'Restore Document'
                                  : isId
                                  ? 'Arsipkan Dokumen'
                                  : 'Archive Document'
                              }
                              aria-label={`${docItem.archivedAt ? 'Restore' : 'Archive'} ${docItem.title}`}
                              disabled={busy}
                              onClick={() => void handleArchiveToggle(docItem)}
                              className="p-1.5 rounded-[6px] border border-[var(--border-default)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={dict.common.delete}
                              aria-label={`${dict.common.delete} ${docItem.title}`}
                              disabled={busy}
                              onClick={() => setConfirmDeleteDoc(docItem)}
                              className="p-1.5 rounded-[6px] border border-[var(--border-default)] text-[var(--status-high-text)] hover:border-[var(--status-high-border)] hover:bg-[var(--status-high-bg)] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </TableContainer>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((docItem) => {
              const canDelete = canManageAll || docItem.uploadedByUid === user?.uid;
              const busy = busyDocId === docItem.id;
              return (
                <Card key={docItem.id} variant="default" padding="sm" className="flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex h-8 px-2.5 items-center justify-center rounded-[8px] border border-[var(--bento-blue-border)] bg-[image:var(--bento-blue-bg)] font-mono text-[11px] font-bold text-[var(--text-primary)]">
                        {docItem.fileType}
                      </span>
                      <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                        {docItem.fileSize}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-display font-bold text-[15px] sm:text-base leading-snug text-[var(--text-primary)] line-clamp-2">
                        {docItem.title}
                      </h3>
                      <p className="font-mono text-xs text-[var(--text-muted)] truncate">
                        {docItem.folder} · {translateCategory(docItem.category)}
                      </p>
                      <p className="text-[13px] text-[var(--text-secondary)] truncate">
                        {dict.documents.uploadedBy} {docItem.uploadedBy} · {formatShortDate(docItem.updatedAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                    <div className="flex items-center gap-1.5">
                      {isPreviewable(docItem.mimeType, docItem.fileType) ? (
                        <Button variant="outline" size="sm" disabled={busy} onClick={() => void handlePreview(docItem)}>
                          <Eye className="h-3.5 w-3.5" />
                          {dict.common.preview}
                        </Button>
                      ) : null}
                      <Button variant="secondary" size="sm" disabled={busy} onClick={() => void handleDownload(docItem)}>
                        <Download className="h-3.5 w-3.5" />
                        {dict.common.download}
                      </Button>
                    </div>
                    {canDelete ? (
                      <button
                        type="button"
                        aria-label={`${dict.common.delete} ${docItem.title}`}
                        disabled={busy}
                        onClick={() => setConfirmDeleteDoc(docItem)}
                        className="p-1.5 rounded-[6px] text-[var(--status-high-text)] hover:bg-[var(--status-high-bg)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </Card>

      {/* Upload Modal */}
      {uploadOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="upload-doc-title"
        >
          <button
            type="button"
            aria-label={dict.common.close}
            onClick={() => setUploadOpen(false)}
            className="absolute inset-0 bg-[#191720]/65 dark:bg-[#0b1020]/78 backdrop-blur-xs cursor-pointer"
          />
          <div className="relative z-10 w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[22px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] dark:bg-[#131b30]/96 text-[var(--text-primary)] shadow-[var(--shadow-card)]">
            <div className="retro-checker-bar h-2 w-full" aria-hidden="true" />
            <form onSubmit={(e) => void handleUploadSubmit(e)} className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="upload-doc-title" className="font-display text-xl font-bold">
                    {isId ? 'Unggah File ke Drive' : 'Upload File to Drive'}
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    {dict.documents.maxSizeNote}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={dict.common.close}
                  onClick={() => setUploadOpen(false)}
                  className="p-1.5 rounded-[8px] border border-[var(--border-default)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const dropped = e.dataTransfer.files?.[0] ?? null;
                  handleFileChosen(dropped);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-[12px] border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
                  dragActive
                    ? 'border-[var(--brand-primary)] bg-[var(--bg-surface-muted)]'
                    : 'border-[var(--border-default)] hover:border-[var(--border-strong)]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_FILES}
                  className="hidden"
                  onChange={(e) => handleFileChosen(e.target.files?.[0] ?? null)}
                />
                <Upload className="h-6 w-6 mx-auto mb-2 text-[var(--brand-primary)]" />
                {selectedFile ? (
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold">{selectedFile.name}</div>
                    <div className="font-mono text-xs text-[var(--text-muted)]">
                      {(selectedFile.size / 1024).toFixed(1)} KB · {isId ? 'Klik untuk mengganti' : 'Click to change'}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold">
                      {isId ? 'Tarik file ke sini atau klik untuk memilih' : 'Drop a file here or click to browse'}
                    </div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {isId ? 'Dibagikan sesuai pengaturan visibilitas' : 'Shared with members based on visibility'}
                    </div>
                  </div>
                )}
              </div>

              <Input
                label={isId ? 'Judul Dokumen' : 'Document Title'}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={isId ? 'mis. Proposal Final Tech Week' : 'e.g. Tech Week Final Proposal'}
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label={dict.documents.folder}
                  value={folder}
                  onChange={(e) => setFolder(e.target.value)}
                  placeholder="General"
                  helperText={isId ? 'Gunakan folder yang ada atau ketik nama baru.' : 'Use existing or type a new folder.'}
                />
                <Select
                  label={dict.common.category}
                  value={docCategory}
                  onChange={(e) => setDocCategory(e.target.value as DocumentCategory)}
                  options={CATEGORIES.map((c) => ({ value: c, label: translateCategory(c) }))}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label={isId ? 'Tipe Konteks' : 'Context Type'}
                  value={contextType}
                  onChange={(e) => {
                    const next = e.target.value as TaskContextType;
                    setContextType(next);
                    if (next === 'organization') setContextName(organization.name);
                    if (next === 'program') setContextName(programs[0]?.name ?? organization.name);
                    if (next === 'event') setContextName(events[0]?.name ?? organization.name);
                  }}
                  options={[
                    { value: 'organization', label: dict.common.organization },
                    { value: 'program', label: dict.common.program },
                    { value: 'event', label: dict.common.event },
                  ]}
                />
                <Select
                  label={isId ? 'Terhubung Ke' : 'Linked To'}
                  value={contextName}
                  onChange={(e) => setContextName(e.target.value)}
                  options={contextOptions}
                />
              </div>

              <Select
                label={dict.common.visibility}
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as DocumentVisibility)}
                options={VISIBILITIES.map((v) => ({ value: v, label: translateCategory(v) }))}
              />

              <Textarea
                label={isId ? 'Catatan (Opsional)' : 'Notes (Optional)'}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={isId ? 'Ringkasan singkat untuk tim...' : 'Short summary for teammates...'}
              />

              <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
                <Button type="button" variant="outline" size="sm" onClick={() => setUploadOpen(false)}>
                  {dict.common.cancel}
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={uploading || !selectedFile}>
                  {uploading ? dict.common.uploading : isId ? 'Unggah & Simpan' : 'Upload & Save'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* File Preview Modal */}
      {previewDoc ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-doc-title"
        >
          <button
            type="button"
            aria-label={dict.common.close}
            onClick={closePreview}
            className="absolute inset-0 bg-[#191720]/75 dark:bg-[#0b1020]/82 backdrop-blur-xs cursor-pointer"
          />
          <div className="relative z-10 w-full max-w-4xl h-[82vh] flex flex-col overflow-hidden rounded-[22px] border-2 border-[var(--border-strong)] bg-[var(--bg-surface)] dark:bg-[#131b30]/96 text-[var(--text-primary)] shadow-[var(--shadow-card)]">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <div className="min-w-0">
                <h2 id="preview-doc-title" className="font-display font-bold truncate">
                  {previewDoc.title}
                </h2>
                <p className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                  {previewDoc.originalName} · {previewDoc.fileSize} · {dict.documents.uploadedBy} {previewDoc.uploadedBy}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button variant="secondary" size="sm" onClick={() => void handleDownload(previewDoc)}>
                  <Download className="h-3.5 w-3.5" />
                  {dict.common.download}
                </Button>
                <button
                  type="button"
                  aria-label={dict.common.close}
                  onClick={closePreview}
                  className="p-2 rounded-[8px] border border-[var(--border-default)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-[var(--bg-surface-muted)] p-4 flex items-center justify-center">
              {previewLoading ? (
                <div className="text-sm text-[var(--text-muted)]">{dict.common.loading}</div>
              ) : previewText !== null ? (
                <pre className="w-full h-full overflow-auto rounded-[10px] border border-[var(--border-default)] bg-[var(--bg-surface)] p-4 font-mono text-xs text-[var(--text-primary)] whitespace-pre-wrap break-words">
                  {previewText}
                </pre>
              ) : previewUrl && (previewDoc.mimeType.startsWith('image/') || ['PNG', 'JPG', 'WEBP', 'GIF'].includes(previewDoc.fileType.toUpperCase())) ? (
                <img
                  src={previewUrl}
                  alt={previewDoc.title}
                  className="max-h-full max-w-full rounded-[10px] object-contain border border-[var(--border-default)]"
                />
              ) : previewUrl ? (
                <iframe
                  title={previewDoc.title}
                  src={previewUrl}
                  className="w-full h-full rounded-[10px] border border-[var(--border-default)] bg-white"
                />
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmDeleteDoc)}
        title={dict.documents.deleteTitle}
        description={
          confirmDeleteDoc
            ? fmt(dict.documents.deleteDesc, { title: confirmDeleteDoc.title })
            : ''
        }
        confirmLabel={dict.common.delete}
        tone="danger"
        busy={Boolean(confirmDeleteDoc && busyDocId === confirmDeleteDoc.id)}
        error={actionError}
        onConfirm={() => {
          if (confirmDeleteDoc) void handleDelete(confirmDeleteDoc);
        }}
        onCancel={() => {
          if (!busyDocId) setConfirmDeleteDoc(null);
        }}
      />
    </PageContainer>
  );
}
