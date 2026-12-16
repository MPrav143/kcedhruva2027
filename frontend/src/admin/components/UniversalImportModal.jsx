import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import {
    X,
    FileSpreadsheet,
    Upload,
    Download,
    CheckCircle2,
    AlertTriangle,
    RefreshCw,
    ArrowRight,
    FileCheck2,
    ShieldCheck,
    Layers
} from 'lucide-react';
import { API_URL } from '../../utils/config';
import { useGlobalConfig } from '../../context/GlobalConfigContext';

const formatFileSize = (bytes = 0) => {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const getAuthHeaders = () => {
    const token = localStorage.getItem('adminToken');
    return { Authorization: `Bearer ${token}` };
};

export default function UniversalImportModal({ isOpen, onClose, onImportSuccess }) {
    const { refreshConfig } = useGlobalConfig() || {};
    const [file, setFile] = useState(null);
    const [statusStep, setStatusStep] = useState('idle'); // idle | uploading | validated | confirming | saving | done | error
    const [progressLabel, setProgressLabel] = useState('');
    const [previewData, setPreviewData] = useState(null);
    const [errorMessage, setErrorMessage] = useState(null);
    const [strategy, setStrategy] = useState('add_new_only');
    const [allowPartial, setAllowPartial] = useState(false);
    const [showConfirmPrompt, setShowConfirmPrompt] = useState(false);
    const [commitResult, setCommitResult] = useState(null);
    const [downloadingTemplate, setDownloadingTemplate] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        const original = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (e) => {
            if (e.key === 'Escape' && statusStep !== 'uploading' && statusStep !== 'saving') {
                handleClose();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = original;
            window.removeEventListener('keydown', onKey);
        };
    });

    const resetState = () => {
        setFile(null);
        setStatusStep('idle');
        setProgressLabel('');
        setPreviewData(null);
        setErrorMessage(null);
        setStrategy('add_new_only');
        setAllowPartial(false);
        setShowConfirmPrompt(false);
        setCommitResult(null);
    };

    const handleClose = () => {
        resetState();
        onClose?.();
    };

    const handleDownloadTemplate = async () => {
        setDownloadingTemplate(true);
        setErrorMessage(null);
        try {
            const res = await axios.get(`${API_URL}/events/template`, {
                headers: getAuthHeaders(),
                responseType: 'blob'
            });
            const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = blobUrl;
            link.setAttribute('download', 'DHRUVA_Events_Template.xlsx');
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(blobUrl);
        } catch (err) {
            setErrorMessage(err.response?.data?.message || 'Failed to download Excel template.');
        } finally {
            setDownloadingTemplate(false);
        }
    };

    const selectFile = (selected) => {
        if (!selected) return;
        if (!selected.name.match(/\.(xlsx|xls)$/i)) {
            setErrorMessage('Invalid file format. Please select a valid .xlsx or .xls Excel file.');
            return;
        }
        if (selected.size > 10 * 1024 * 1024) {
            setErrorMessage('Excel file exceeds the 10 MB limit.');
            return;
        }
        setFile(selected);
        setErrorMessage(null);
        setPreviewData(null);
        setShowConfirmPrompt(false);
        setCommitResult(null);
        setStatusStep('idle');
    };

    const handleDrop = (e) => {
        e.preventDefault();
        const dropped = e.dataTransfer.files?.[0];
        if (dropped) selectFile(dropped);
    };

    // Upload & run backend 28-column validation + preview
    const handleUploadAndValidate = async () => {
        if (!file) {
            setErrorMessage('Please select an Excel file (.xlsx or .xls) first.');
            return;
        }
        setErrorMessage(null);
        setPreviewData(null);
        setCommitResult(null);
        setShowConfirmPrompt(false);
        setStatusStep('uploading');
        setProgressLabel('Uploading file & reading workbook...');

        const formData = new FormData();
        formData.append('file', file);

        try {
            setTimeout(() => {
                setProgressLabel((prev) =>
                    prev.startsWith('Uploading') ? 'Validating records & category hierarchy...' : prev
                );
            }, 400);

            const { data } = await axios.post(`${API_URL}/events/import/preview`, formData, {
                headers: {
                    ...getAuthHeaders(),
                    'Content-Type': 'multipart/form-data'
                }
            });

            setPreviewData(data);
            setStatusStep('validated');
            setProgressLabel('Workbook parsed and validated.');
        } catch (err) {
            setStatusStep('error');
            setErrorMessage(err.response?.data?.message || err.message || 'Failed to validate Excel file.');
        }
    };

    // Strategy-aware action breakdown for preview
    const strategyCounts = useMemo(() => {
        const events = previewData?.events || [];
        let toInsert = 0;
        let toUpdate = 0;
        let toSkip = 0;
        let failed = 0;

        events.forEach((evt) => {
            if (!evt.isValid) {
                failed++;
                return;
            }
            if (evt.isExisting) {
                if (strategy === 'add_new_only') toSkip++;
                else toUpdate++;
            } else {
                if (strategy === 'update_existing_only') toSkip++;
                else toInsert++;
            }
        });

        return { toInsert, toUpdate, toSkip, failed, actionable: toInsert + toUpdate };
    }, [previewData, strategy]);

    const handleConfirmCommit = async () => {
        if (!previewData?.events) return;
        setStatusStep('saving');
        setProgressLabel('Processing event relationships & saving to MongoDB Atlas...');
        setErrorMessage(null);

        try {
            const { data } = await axios.post(
                `${API_URL}/events/import/execute`,
                {
                    events: previewData.events,
                    strategy,
                    allowPartial,
                    hasValidationErrors: previewData.summary?.hasValidationErrors,
                    fileName: previewData.fileName
                },
                { headers: getAuthHeaders() }
            );

            setShowConfirmPrompt(false);
            setCommitResult(data);
            setStatusStep('done');
            setProgressLabel('Import completed.');
            try {
                sessionStorage.removeItem('dhruva_events_cache');
                sessionStorage.removeItem('dhruva_bootstrap_cache');
            } catch {
                // ignore
            }
            if (refreshConfig) refreshConfig();
            onImportSuccess?.();
        } catch (err) {
            setShowConfirmPrompt(false);
            setStatusStep('validated');
            setErrorMessage(err.response?.data?.message || err.message || 'Failed to import events into MongoDB Atlas.');
        }
    };

    if (!isOpen) return null;

    const summary = previewData?.summary;
    const errors = previewData?.errors || [];
    const hasValidationErrors = Boolean(summary?.hasValidationErrors);
    const canProceedToConfirm = Boolean(
        previewData &&
        strategyCounts.actionable > 0 &&
        (!hasValidationErrors || allowPartial)
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/85 backdrop-blur-md">
            <div className="relative w-full max-w-6xl bg-[#140612] border border-[#24BCE0]/30 rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-[92vh]">
                {/* Header */}
                <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#180816]/80">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-[#24BCE0]/15 border border-[#24BCE0]/30 flex items-center justify-center text-[#24BCE0]">
                            <FileSpreadsheet size={22} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-white flex items-center gap-2 flex-wrap">
                                <span>Import Events from Excel</span>
                                <span className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold bg-[#24BCE0]/20 text-[#24BCE0] border border-[#24BCE0]/30">
                                    28-Column Reference Standard
                                </span>
                            </h2>
                            <p className="text-xs text-white/60">
                                Supports EVENT, RULE, ROUND (with round-specific rules), and COORDINATOR rows grouped by Event ID.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={statusStep === 'uploading' || statusStep === 'saving'}
                        className="p-2 rounded-xl text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 overflow-y-auto space-y-5 flex-1">
                    {/* Template Banner */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                        <div className="flex items-center gap-2.5 text-xs text-white/75">
                            <Layers size={16} className="text-[#F2D10A] shrink-0" />
                            <span>Use the official 28-column Excel workbook with EVENT, RULE, ROUND, and COORDINATOR records.</span>
                        </div>
                        <button
                            type="button"
                            onClick={handleDownloadTemplate}
                            disabled={downloadingTemplate}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#24BCE0]/15 hover:bg-[#24BCE0]/25 text-[#24BCE0] font-semibold text-xs border border-[#24BCE0]/40 transition-all cursor-pointer shrink-0 active:scale-95 disabled:opacity-50"
                        >
                            <Download size={14} />
                            <span>{downloadingTemplate ? 'Generating...' : 'Download Excel Template'}</span>
                        </button>
                    </div>

                    {/* Upload Zone */}
                    <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={handleDrop}
                        className="relative border-2 border-dashed border-[#24BCE0]/40 hover:border-[#24BCE0] rounded-2xl p-6 text-center transition-all bg-[#180816]/50 group"
                    >
                        <input
                            id="universal-excel-input"
                            type="file"
                            accept=".xlsx,.xls"
                            onChange={(e) => selectFile(e.target.files?.[0])}
                            disabled={statusStep === 'uploading' || statusStep === 'saving'}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <div className="flex flex-col items-center pointer-events-none">
                            <div className="w-12 h-12 rounded-2xl bg-[#24BCE0]/15 flex items-center justify-center text-[#24BCE0] mb-2.5 group-hover:scale-105 transition-transform">
                                <Upload size={24} />
                            </div>
                            {file ? (
                                <>
                                    <p className="text-sm font-semibold text-white flex items-center gap-2">
                                        <FileCheck2 size={16} className="text-emerald-400" />
                                        <span>{file.name}</span>
                                    </p>
                                    <p className="text-xs text-[#24BCE0] mt-1 font-mono">
                                        Size: {formatFileSize(file.size)} · Ready to upload & validate
                                    </p>
                                </>
                            ) : (
                                <>
                                    <p className="text-sm font-semibold text-white">
                                        Drag & drop Excel file here, or <span className="text-[#24BCE0] underline">Browse File</span>
                                    </p>
                                    <p className="text-xs text-white/50 mt-1">
                                        Supported formats: .xlsx, .xls (Max 10 MB)
                                    </p>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Upload & Validate Action Bar */}
                    {file && !commitResult && (
                        <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                            <div className="text-xs text-white/70">
                                Selected: <strong className="text-white">{file.name}</strong> ({formatFileSize(file.size)})
                            </div>
                            <div className="flex items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={resetState}
                                    disabled={statusStep === 'uploading' || statusStep === 'saving'}
                                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white/70 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer"
                                >
                                    Clear File
                                </button>
                                <button
                                    type="button"
                                    onClick={handleUploadAndValidate}
                                    disabled={statusStep === 'uploading' || statusStep === 'saving'}
                                    className="px-4 py-2 rounded-xl text-xs font-bold text-[#0A051B] bg-gradient-to-r from-[#24BCE0] to-[#38BDF8] hover:opacity-95 shadow-lg shadow-[#24BCE0]/20 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                    {statusStep === 'uploading' ? (
                                        <>
                                            <RefreshCw size={14} className="animate-spin" />
                                            <span>Validating...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Upload size={14} />
                                            <span>Upload & Preview</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Progress Indicator */}
                    {(statusStep === 'uploading' || statusStep === 'saving') && (
                        <div className="flex items-center justify-center gap-3 py-4 px-5 rounded-2xl bg-[#24BCE0]/10 border border-[#24BCE0]/30 text-sm text-[#24BCE0]">
                            <RefreshCw size={18} className="animate-spin shrink-0" />
                            <span>{progressLabel}</span>
                        </div>
                    )}

                    {/* Error Banner */}
                    {errorMessage && (
                        <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs flex items-start gap-3">
                            <AlertTriangle size={18} className="text-red-400 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-semibold text-red-300">Import Error</p>
                                <p className="mt-0.5 leading-relaxed">{errorMessage}</p>
                            </div>
                        </div>
                    )}

                    {/* Final Commit Success Report */}
                    {commitResult && (
                        <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 space-y-4">
                            <div className="flex items-center gap-3">
                                <CheckCircle2 size={24} className="text-emerald-400 shrink-0" />
                                <div>
                                    <h3 className="text-base font-bold text-emerald-300">
                                        {commitResult.message || 'Excel Import Completed Successfully!'}
                                    </h3>
                                    <p className="text-xs text-emerald-200/75">
                                        Data has been saved to MongoDB Atlas and synced to the Admin Panel and public website.
                                    </p>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-center">
                                <div className="p-2.5 rounded-xl bg-black/30 border border-emerald-500/20">
                                    <div className="text-base font-bold text-emerald-400">{commitResult.summary?.importedCount || 0}</div>
                                    <div className="text-[10px] text-white/60 uppercase">Imported</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-black/30 border border-blue-500/20">
                                    <div className="text-base font-bold text-blue-400">{commitResult.summary?.updatedCount || 0}</div>
                                    <div className="text-[10px] text-white/60 uppercase">Updated</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-black/30 border border-purple-500/20">
                                    <div className="text-base font-bold text-purple-400">{commitResult.summary?.roundsImported || 0}</div>
                                    <div className="text-[10px] text-white/60 uppercase">Rounds</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-black/30 border border-amber-500/20">
                                    <div className="text-base font-bold text-amber-400">{commitResult.summary?.rulesImported || 0}</div>
                                    <div className="text-[10px] text-white/60 uppercase">Rules</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-black/30 border border-cyan-500/20">
                                    <div className="text-base font-bold text-cyan-400">{commitResult.summary?.coordinatorsImported || 0}</div>
                                    <div className="text-[10px] text-white/60 uppercase">Coordinators</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-black/30 border border-white/10">
                                    <div className="text-base font-bold text-white/70">{commitResult.summary?.skippedCount || 0}</div>
                                    <div className="text-[10px] text-white/50 uppercase">Skipped</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-black/30 border border-red-500/20">
                                    <div className="text-base font-bold text-red-400">{commitResult.summary?.failedCount || 0}</div>
                                    <div className="text-[10px] text-white/50 uppercase">Failed</div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Validation & Preview Section */}
                    {previewData && !commitResult && (
                        <div className="space-y-4">
                            {/* Summary Metrics Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                                <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-center">
                                    <div className="text-base font-bold text-white">{summary.totalRowsDetected}</div>
                                    <div className="text-[10px] text-white/60 uppercase">Total Rows</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-center">
                                    <div className="text-base font-bold text-white">{summary.totalUniqueEvents}</div>
                                    <div className="text-[10px] text-white/60 uppercase">Unique Events</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-center">
                                    <div className="text-base font-bold text-cyan-400">{summary.newEvents}</div>
                                    <div className="text-[10px] text-cyan-300/80 uppercase">New Events</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/25 text-center">
                                    <div className="text-base font-bold text-blue-400">{summary.existingEvents}</div>
                                    <div className="text-[10px] text-blue-300/80 uppercase">Existing Events</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-center">
                                    <div className="text-base font-bold text-emerald-400">{summary.validRecords}</div>
                                    <div className="text-[10px] text-emerald-300/80 uppercase">Valid Events</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/25 text-center">
                                    <div className="text-base font-bold text-purple-400">{summary.totalRounds}</div>
                                    <div className="text-[10px] text-purple-300/80 uppercase">Rounds</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-center">
                                    <div className="text-base font-bold text-amber-400">{summary.totalRules}</div>
                                    <div className="text-[10px] text-amber-300/80 uppercase">Rules</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-pink-500/10 border border-pink-500/25 text-center">
                                    <div className="text-base font-bold text-pink-400">{summary.totalCoordinators}</div>
                                    <div className="text-[10px] text-pink-300/80 uppercase">Coordinators</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-center">
                                    <div className="text-base font-bold text-red-400">{summary.invalidRecords}</div>
                                    <div className="text-[10px] text-red-300/80 uppercase">Invalid Events</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-orange-500/10 border border-orange-500/25 text-center">
                                    <div className="text-base font-bold text-orange-400">{summary.duplicateRecords}</div>
                                    <div className="text-[10px] text-orange-300/80 uppercase">Duplicates</div>
                                </div>
                            </div>

                            {/* Duplicate Event Handling Strategy */}
                            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div>
                                        <h4 className="text-xs font-bold uppercase tracking-wider text-white/80">
                                            Duplicate Event Handling Strategy
                                        </h4>
                                        <p className="text-[11px] text-white/50">
                                            Will insert <strong className="text-cyan-400">{strategyCounts.toInsert}</strong> new, update{' '}
                                            <strong className="text-blue-400">{strategyCounts.toUpdate}</strong> existing, skip{' '}
                                            <strong className="text-white/75">{strategyCounts.toSkip}</strong>, invalid{' '}
                                            <strong className="text-red-400">{strategyCounts.failed}</strong>.
                                        </p>
                                    </div>
                                    <select
                                        value={strategy}
                                        onChange={(e) => {
                                            setStrategy(e.target.value);
                                            setShowConfirmPrompt(false);
                                        }}
                                        className="bg-[#180816] border border-white/15 rounded-xl px-3 py-2 text-xs font-semibold text-white outline-none focus:border-[#24BCE0]"
                                    >
                                        <option value="add_new_only">Add New Events Only (Default)</option>
                                        <option value="update_existing_only">Update Existing Events Only</option>
                                        <option value="add_and_update">Add New & Update Existing Events</option>
                                    </select>
                                </div>

                                {hasValidationErrors && (
                                    <label className="flex items-center gap-2 text-xs text-amber-300/90 pt-2 border-t border-white/10 cursor-pointer select-none">
                                        <input
                                            type="checkbox"
                                            checked={allowPartial}
                                            onChange={(e) => setAllowPartial(e.target.checked)}
                                            className="w-4 h-4 accent-[#F2D10A]"
                                        />
                                        <span>
                                            Partial Import Mode: Skip invalid records and commit only valid events (default atomic mode blocks saving until all errors are resolved).
                                        </span>
                                    </label>
                                )}
                            </div>

                            {/* Validation Error Report Table */}
                            {errors.length > 0 && (
                                <div className="border border-red-500/30 rounded-2xl overflow-hidden bg-red-950/20">
                                    <div className="px-4 py-2.5 bg-red-500/15 border-b border-red-500/25 flex items-center justify-between">
                                        <span className="text-xs font-bold text-red-300 flex items-center gap-2">
                                            <AlertTriangle size={15} />
                                            Validation Error Report ({errors.length} {errors.length === 1 ? 'Issue' : 'Issues'})
                                        </span>
                                    </div>
                                    <div className="max-h-52 overflow-y-auto">
                                        <table className="w-full text-left text-xs border-collapse">
                                            <thead className="sticky top-0 bg-[#2a0c14] text-red-200/80 text-[10px] uppercase">
                                                <tr>
                                                    <th className="p-2.5">Excel Row</th>
                                                    <th className="p-2.5">Event ID</th>
                                                    <th className="p-2.5">Column Name</th>
                                                    <th className="p-2.5">Error Description</th>
                                                    <th className="p-2.5">Suggested Correction</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-red-500/10">
                                                {errors.map((err, i) => (
                                                    <tr key={i} className="hover:bg-red-500/5">
                                                        <td className="p-2.5 font-mono text-red-300">{err.row}</td>
                                                        <td className="p-2.5 font-mono text-white/80">{err.eventId}</td>
                                                        <td className="p-2.5 font-semibold text-white">{err.column}</td>
                                                        <td className="p-2.5 text-red-300">{err.error}</td>
                                                        <td className="p-2.5 text-white/65">{err.suggestion || '—'}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {/* Grouped Events Preview Table */}
                            <div className="border border-white/10 rounded-2xl overflow-hidden bg-black/30">
                                <div className="max-h-72 overflow-y-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead className="sticky top-0 bg-[#1e0a1b] text-white/70 uppercase text-[10px] tracking-wider border-b border-white/10">
                                            <tr>
                                                <th className="p-2.5">Row</th>
                                                <th className="p-2.5">Event ID</th>
                                                <th className="p-2.5">Plan</th>
                                                <th className="p-2.5">Event Title</th>
                                                <th className="p-2.5">Hierarchy</th>
                                                <th className="p-2.5">Date & Venue</th>
                                                <th className="p-2.5">Grouped Records</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/5">
                                            {previewData.events.map((evt, idx) => {
                                                let planBadge = { label: 'ERROR', cls: 'bg-red-500/20 text-red-400 border-red-500/30' };
                                                if (evt.isValid) {
                                                    if (evt.isExisting) {
                                                        planBadge = strategy === 'add_new_only'
                                                            ? { label: 'SKIP EXISTING', cls: 'bg-white/10 text-white/60 border-white/20' }
                                                            : { label: 'UPDATE', cls: 'bg-blue-500/20 text-blue-400 border-blue-500/30' };
                                                    } else {
                                                        planBadge = strategy === 'update_existing_only'
                                                            ? { label: 'SKIP NEW', cls: 'bg-white/10 text-white/60 border-white/20' }
                                                            : { label: 'NEW', cls: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' };
                                                    }
                                                }
                                                const totalEventAndRoundRules = (evt.rules?.length || 0) +
                                                    (evt.rounds || []).reduce((acc, r) => acc + (r.rules?.length || 0), 0);

                                                return (
                                                    <tr key={idx} className={evt.isValid ? 'hover:bg-white/[0.02]' : 'bg-red-500/5'}>
                                                        <td className="p-2.5 font-mono text-white/50 text-[11px]">{evt.rowNum}</td>
                                                        <td className="p-2.5 font-mono text-cyan-300/90 text-[11px]">{evt.eventId}</td>
                                                        <td className="p-2.5">
                                                            <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${planBadge.cls}`}>
                                                                {planBadge.label}
                                                            </span>
                                                        </td>
                                                        <td className="p-2.5 font-semibold text-white max-w-[160px] truncate" title={evt.title}>
                                                            {evt.title || <span className="text-red-400 italic">Missing</span>}
                                                        </td>
                                                        <td className="p-2.5 text-white/75 text-[11px]">
                                                            {[evt.category, evt.subCategory, evt.subSubCategory].filter(Boolean).join(' → ') || '—'}
                                                        </td>
                                                        <td className="p-2.5 text-white/65 text-[11px]">
                                                            <div>{evt.date || '—'}</div>
                                                            <div className="text-[10px] text-white/40">{evt.venue || '—'}</div>
                                                        </td>
                                                        <td className="p-2.5 text-white/60 text-[11px]">
                                                            {evt.rounds?.length || 0} rounds · {totalEventAndRoundRules} rules · {evt.coordinators?.length || 0} coords
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {/* Confirmation Box */}
                            {showConfirmPrompt && (
                                <div className="p-4 rounded-2xl bg-[#24BCE0]/10 border border-[#24BCE0]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="flex items-start gap-3">
                                        <ShieldCheck size={20} className="text-[#24BCE0] shrink-0 mt-0.5" />
                                        <div>
                                            <p className="text-sm font-bold text-white">
                                                Your Excel file has been validated successfully. Do you want to import these events into the database?
                                            </p>
                                            <p className="text-xs text-white/65 mt-0.5">
                                                {strategyCounts.toInsert} new events will be added and {strategyCounts.toUpdate} existing events will be updated in MongoDB Atlas.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => setShowConfirmPrompt(false)}
                                            disabled={statusStep === 'saving'}
                                            className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/15 text-white cursor-pointer"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleConfirmCommit}
                                            disabled={statusStep === 'saving'}
                                            className="px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-[#24BCE0] to-[#D62C76] text-white shadow-lg cursor-pointer"
                                        >
                                            Confirm Import
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-white/10 flex items-center justify-between bg-[#180816]/80">
                    <button
                        type="button"
                        onClick={handleClose}
                        disabled={statusStep === 'uploading' || statusStep === 'saving'}
                        className="px-4 py-2 rounded-xl text-xs font-semibold text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                        {commitResult ? 'Done & Close' : 'Cancel'}
                    </button>

                    {previewData && !commitResult && !showConfirmPrompt && (
                        <button
                            type="button"
                            onClick={() => setShowConfirmPrompt(true)}
                            disabled={!canProceedToConfirm || statusStep === 'saving'}
                            className={`px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                                canProceedToConfirm
                                    ? 'bg-gradient-to-r from-[#24BCE0] to-[#D62C76] text-white shadow-lg shadow-[#24BCE0]/20 cursor-pointer active:scale-95'
                                    : 'bg-white/10 text-white/40 cursor-not-allowed'
                            }`}
                        >
                            <span>Proceed to Confirm Import ({strategyCounts.actionable})</span>
                            <ArrowRight size={14} />
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
