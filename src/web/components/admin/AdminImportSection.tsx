import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';

import { IMPORT_EXCEL_HEADERS, IMPORT_OPTIONAL_HEADERS } from '../../../shared/constants';
import { es } from '../../i18n/es';
import { validateExcelFile } from '../../lib/admin-helpers';
import {
  ApiClientError,
  apiClient,
  triggerBrowserDownload,
  type ImportUploadResult,
} from '../../lib/api-client';

interface AdminImportSectionProps {
  readonly tenantName: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminImportSection({ tenantName }: AdminImportSectionProps) {
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<ImportUploadResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const uploadMutation = useMutation({
    mutationFn: (file: File) => apiClient.uploadImportExcel(file),
    onSuccess: (result) => {
      setUploadResult(result);
      setUploadError(null);
      void qc.invalidateQueries({ queryKey: ['admin-projects'] });
      void qc.invalidateQueries({ queryKey: ['admin-project-detail'] });
    },
    onError: (error) => {
      setUploadResult(null);
      setUploadError(
        error instanceof ApiClientError
          ? error.message
          : 'No fue posible completar la importación del archivo Excel.',
      );
    },
  });

  const handleCandidateFile = (file: File | null) => {
    setUploadResult(null);
    setUploadError(null);
    if (!file) {
      setSelectedFile(null);
      setValidationError(null);
      return;
    }

    const check = validateExcelFile({ name: file.name, size: file.size });
    if (!check.valid) {
      setSelectedFile(null);
      setValidationError(check.message);
      return;
    }

    setValidationError(null);
    setSelectedFile(file);
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.item(0) ?? null;
    handleCandidateFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files.item(0);
    handleCandidateFile(file);
  };

  const handleClearFile = () => {
    setSelectedFile(null);
    setValidationError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDownloadTemplate = async () => {
    setDownloadingTemplate(true);
    setTemplateError(null);
    try {
      const { blob, filename } = await apiClient.downloadImportTemplate();
      triggerBrowserDownload(blob, filename);
    } catch (error) {
      setTemplateError(error instanceof ApiClientError ? error.message : es.admin.import.templateError);
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleSubmitUpload = () => {
    if (!selectedFile) return;
    uploadMutation.mutate(selectedFile);
  };

  return (
    <div className="space-y-6">
      {/* Header + Template Card */}
      <section className="border-brand-border bg-brand-surface rounded-2xl border p-4 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-brand-ink text-base font-semibold">{es.admin.import.title}</h2>
            <p className="text-brand-muted mt-1 text-sm">{es.admin.import.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              void handleDownloadTemplate();
            }}
            disabled={downloadingTemplate}
            className="border-brand-border bg-brand-bg text-brand-ink hover:border-brand-primary hover:text-brand-primary inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors disabled:opacity-60"
          >
            {downloadingTemplate ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            {downloadingTemplate ? es.admin.import.downloadingTemplate : es.admin.import.templateButton}
          </button>
        </div>

        {templateError && (
          <div className="border-brand-danger/30 bg-brand-danger/5 text-brand-danger mt-4 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs">
            <AlertCircle className="size-4 shrink-0" />
            <span>{templateError}</span>
          </div>
        )}

        {/* Required Headers Guide */}
        <div className="border-brand-border bg-brand-bg/60 mt-5 rounded-xl border p-4">
          <p className="text-brand-ink text-xs font-semibold">{es.admin.import.headersTitle}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {IMPORT_EXCEL_HEADERS.map((header) => (
              <code
                key={header}
                className="border-brand-border bg-brand-surface text-brand-ink rounded-lg border px-2.5 py-1 font-mono text-xs"
              >
                {header}
              </code>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-brand-muted text-[11px] font-medium">
              {es.admin.import.optionalHeadersLabel}
            </span>
            {IMPORT_OPTIONAL_HEADERS.map((header) => (
              <code
                key={header}
                className="border-brand-border/80 bg-brand-surface/70 text-brand-muted rounded-lg border border-dashed px-2 py-0.5 font-mono text-[11px]"
              >
                {header}
              </code>
            ))}
          </div>
          <p className="text-brand-muted mt-2.5 text-xs">{es.admin.import.headersHint}</p>
          <p className="text-brand-primary mt-1.5 text-xs font-medium">
            {es.admin.import.tenantHint(tenantName)}
          </p>
        </div>

        {/* File Dropzone */}
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => {
            setIsDragging(false);
          }}
          onDrop={handleDrop}
          className={`mt-5 rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
            isDragging
              ? 'border-brand-primary bg-brand-primary/5'
              : 'border-brand-border bg-brand-bg/40 hover:border-brand-primary/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={handleFileInputChange}
            className="sr-only"
            id="admin-excel-upload-input"
          />

          <div className="bg-brand-primary/10 text-brand-primary mx-auto flex size-12 items-center justify-center rounded-2xl">
            <FileSpreadsheet className="size-6" />
          </div>
          <p className="text-brand-ink mt-3 text-sm font-medium">{es.admin.import.dropzoneTitle}</p>
          <p className="text-brand-muted mt-1 text-xs">
            {es.admin.import.dropzoneHintPrefix}{' '}
            <span className="whitespace-nowrap">{es.admin.import.dropzoneHintMaxSize}</span>
          </p>

          <div className="mt-4">
            <label
              htmlFor="admin-excel-upload-input"
              className="border-brand-border bg-brand-surface text-brand-ink hover:border-brand-primary inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-medium transition-colors"
            >
              <Upload className="size-4" />
              {es.admin.import.chooseFile}
            </label>
          </div>
        </div>

        {/* Client-side Validation Error */}
        {validationError && (
          <div
            role="alert"
            className="border-brand-danger/30 bg-brand-danger/5 text-brand-danger mt-4 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm"
          >
            <AlertCircle className="size-4 shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Selected File Bar & Submit */}
        {selectedFile && (
          <div className="border-brand-border bg-brand-bg mt-4 flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <FileSpreadsheet className="text-brand-primary size-5 shrink-0" />
              <div className="min-w-0">
                <p className="text-brand-muted text-[11px]">{es.admin.import.selectedFile}</p>
                <p className="text-brand-ink truncate text-sm font-medium">
                  {selectedFile.name}{' '}
                  <span className="text-brand-muted font-normal">({formatBytes(selectedFile.size)})</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearFile}
                disabled={uploadMutation.isPending}
                className="border-brand-border bg-brand-surface text-brand-muted hover:text-brand-ink inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-medium"
              >
                <X className="size-4" />
                {es.admin.import.removeFile}
              </button>
              <button
                type="button"
                onClick={handleSubmitUpload}
                disabled={uploadMutation.isPending}
                className="bg-brand-primary text-brand-primary-fg hover:bg-brand-primary-hover inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-medium transition-colors disabled:opacity-60"
              >
                {uploadMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                {uploadMutation.isPending ? es.admin.import.uploading : es.admin.import.uploadButton}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Structural / HTTP 400 Error Feedback */}
      {uploadError && (
        <section
          role="alert"
          className="border-brand-danger/30 bg-brand-danger/5 rounded-2xl border p-4 sm:p-5"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="text-brand-danger mt-0.5 size-5 shrink-0" />
            <div>
              <h3 className="text-brand-danger text-sm font-semibold">{es.admin.import.resultErrorTitle}</h3>
              <p className="text-brand-danger/90 mt-1 text-sm">{uploadError}</p>
            </div>
          </div>
        </section>
      )}

      {/* HTTP 200 / HTTP 207 Import Summary */}
      {uploadResult && (
        <section className="border-brand-border bg-brand-surface space-y-5 rounded-2xl border p-4 shadow-sm sm:p-6">
          <div
            className={`flex items-start gap-3 rounded-xl border p-4 ${
              uploadResult.status === 200
                ? 'border-brand-success/30 bg-brand-success-bg text-brand-success'
                : 'border-brand-warning/30 bg-brand-warning-bg text-brand-warning'
            }`}
          >
            {uploadResult.status === 200 ? (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 size-5 shrink-0" />
            )}
            <div>
              <h3 className="text-sm font-semibold">
                {uploadResult.status === 200
                  ? es.admin.import.resultSuccessTitle
                  : es.admin.import.resultPartialTitle}
              </h3>
              {uploadResult.status === 207 && (
                <p className="mt-1 text-xs">{es.admin.import.resultPartialHint}</p>
              )}
            </div>
          </div>

          {/* Summary Metrics */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="border-brand-border bg-brand-bg/50 rounded-xl border p-3">
              <p className="text-brand-muted text-[11px]">{es.admin.import.metricProcessed}</p>
              <p className="text-brand-ink mt-1 text-xl font-bold">
                {uploadResult.summary.totalRowsProcessed}
              </p>
            </div>
            <div className="border-brand-border bg-brand-bg/50 rounded-xl border p-3">
              <p className="text-brand-muted text-[11px]">{es.admin.import.metricCreated}</p>
              <p className="text-brand-success mt-1 text-xl font-bold">
                {uploadResult.summary.assignmentsCreated}
              </p>
            </div>
            <div className="border-brand-border bg-brand-bg/50 rounded-xl border p-3">
              <p className="text-brand-muted text-[11px]">{es.admin.import.metricSkipped}</p>
              <p className="text-brand-ink mt-1 text-xl font-bold">
                {uploadResult.summary.assignmentsSkipped}
              </p>
            </div>
            <div className="border-brand-border bg-brand-bg/50 rounded-xl border p-3">
              <p className="text-brand-muted text-[11px]">{es.admin.import.metricUsers}</p>
              <p className="text-brand-primary mt-1 text-xl font-bold">{uploadResult.summary.usersCreated}</p>
            </div>
            <div className="border-brand-border bg-brand-bg/50 rounded-xl border p-3">
              <p className="text-brand-muted text-[11px]">{es.admin.import.metricProjects}</p>
              <p className="text-brand-primary mt-1 text-xl font-bold">
                {uploadResult.summary.projectsCreated}
              </p>
            </div>
          </div>

          {/* HTTP 207 Row Errors Table / Cards */}
          {uploadResult.summary.errors.length > 0 && (
            <div className="space-y-3">
              <h4 className="text-brand-ink text-sm font-semibold">
                {es.admin.import.errorsTitle(uploadResult.summary.errors.length)}
              </h4>

              {/* Mobile Error Cards */}
              <div className="space-y-2 md:hidden">
                {uploadResult.summary.errors.map((err, index) => (
                  <div
                    key={`${String(err.row)}-${err.field}-${err.code}-${String(index)}`}
                    className="border-brand-danger/20 bg-brand-danger/5 rounded-xl border p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-brand-ink font-semibold">
                        {es.admin.import.colRow} {err.row} · {err.field}
                      </span>
                      <code className="bg-brand-surface text-brand-danger rounded px-1.5 py-0.5 font-mono text-[11px]">
                        {err.code}
                      </code>
                    </div>
                    <p className="text-brand-ink mt-1.5">{err.message}</p>
                  </div>
                ))}
              </div>

              {/* Desktop Error Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-brand-border text-brand-muted border-b uppercase">
                      <th className="py-2 pr-4 font-semibold">{es.admin.import.colRow}</th>
                      <th className="py-2 pr-4 font-semibold">{es.admin.import.colField}</th>
                      <th className="py-2 pr-4 font-semibold">{es.admin.import.colCode}</th>
                      <th className="py-2 font-semibold">{es.admin.import.colMessage}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-brand-border divide-y">
                    {uploadResult.summary.errors.map((err, index) => (
                      <tr key={`${String(err.row)}-${err.field}-${err.code}-${String(index)}`}>
                        <td className="text-brand-ink py-2.5 pr-4 font-semibold">{err.row}</td>
                        <td className="text-brand-ink py-2.5 pr-4 font-mono">{err.field}</td>
                        <td className="py-2.5 pr-4">
                          <code className="bg-brand-danger/10 text-brand-danger rounded px-2 py-0.5 font-mono text-[11px]">
                            {err.code}
                          </code>
                        </td>
                        <td className="text-brand-ink py-2.5">{err.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
