import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
    X,
    FileSpreadsheet,
    Upload,
    Download,
    CheckCircle2,
    AlertTriangle,
    RefreshCw,
    Layers,
    ArrowRight,
    HelpCircle,
    Info,
    Check
} from 'lucide-react';
import { motion } from 'framer-motion';
import { API_URL } from '../utils/config';
import { useGlobalConfig } from '../context/GlobalConfigContext';

export default function UniversalImportModal({ isOpen, onClose, onImportSuccess, initialCategory = 'All' }) {
    const { categories = [], refreshConfig } = useGlobalConfig() || {};
    const [selectedCategory, setSelectedCategory] = useState(initialCategory || 'All');
    const [file, setFile] = useState(null);
    const [isValidating, setIsValidating] = useState(false);
    const [previewData, setPreviewData] = useState(null);
    const [previewError, setPreviewError] = useState(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveSuccessMsg, setSaveSuccessMsg] = useState(null);

    useEffect(() => {
        if (initialCategory) {
            setSelectedCategory(initialCategory);
        }
    }, [initialCategory]);

    const getAuthConfig = () => {
        const token = localStorage.getItem('adminToken');
        return { headers: { Authorization: `Bearer ${token}` } };
    };

    // Body scroll lock
    useEffect(() => {
        if (isOpen) {
            const original = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
            return () => { document.body.style.overflow = original; };
        }
    }, [isOpen]);

    // Escape key
    useEffect(() => {
        const onKey = (e) => {
            if (e.key === 'Escape' && !isSaving) handleClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isSaving]);

    const handleClose = () => {
        setFile(null);
        setPreviewData(null);
        setPreviewError(null);
        setSaveSuccessMsg(null);
        onClose?.();
    };

    const handleFileChange = (e) => {
        const selected = e.target.files?.[0];
        if (selected) {
            setFile(selected);
            setSaveSuccessMsg(null);
            handlePreview(selected);
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        const dropped = e.dataTransfer.files?.[0];
        if (dropped) {
            if (!dropped.name.match(/\.(xlsx|xls)$/i)) {
                setPreviewError('Please drop a valid .xlsx or .xls Excel file.');
                return;
            }
            setFile(dropped);
            setSaveSuccessMsg(null);
            handlePreview(dropped);
        }
    };

    // Step 1: Upload & preview with server-side validation
    const handlePreview = async (targetFile) => {
        setIsValidating(true);
        setPreviewError(null);
        setPreviewData(null);

        const formData = new FormData();
        formData.append('file', targetFile);
        if (selectedCategory && selectedCategory !== 'All') {
            formData.append('targetCategory', selectedCategory);
        }

        try {
            const { data } = await axios.post(
                `${API_URL}/events/import/preview`,
                formData,
                {
                    headers: {
                        ...getAuthConfig().headers,
                        'Content-Type': 'multipart/form-data'
                    }
                }
            );
            setPreviewData(data);
        } catch (err) {
            console.error('Preview error:', err);
            setPreviewError(err.response?.data?.message || err.message || 'Failed to read Excel file. Please ensure it follows the DHRUVA 2027 22-column template.');
        } finally {
            setIsValidating(false);
        }
    };

    // Step 2: Save valid events to MongoDB Atlas
    const handleSaveToMongoDB = async () => {
        if (!previewData?.events) return;
        setIsSaving(true);
        setPreviewError(null);

        try {
            const validEvents = previewData.events.filter(e => e.isValid);
            if (validEvents.length === 0) {
                setPreviewError('No valid events to save. Please correct validation errors in the sheet.');
                setIsSaving(false);
                return;
            }

            const { data } = await axios.post(
                `${API_URL}/events/import/execute`,
                {
                    events: validEvents,
                    mode: 'upsert',
                    fileName: previewData.fileName,
                    blankRowsSkipped: previewData.summary?.blankRowsSkipped || 0
                },
                getAuthConfig()
            );

            setSaveSuccessMsg(data.message || `Successfully saved ${data.summary?.insertedCount || 0} new and updated ${data.summary?.updatedCount || 0} events in MongoDB Atlas!`);
            if (refreshConfig) refreshConfig();
            onImportSuccess?.();
        } catch (err) {
            console.error('Save error:', err);
            setPreviewError(err.response?.data?.message || err.message || 'Failed to save events to database.');
        } finally {
            setIsSaving(false);
        }
    };

    if (!isOpen) return null;

    const exportUrl = `${API_URL}/events/export${selectedCategory && selectedCategory !== 'All' ? `?category=${encodeURIComponent(selectedCategory)}` : ''}`;
    const validEvents = previewData?.events?.filter(e => e.isValid) || [];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/85 backdrop-blur-md">
            <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="relative w-full max-w-5xl bg-[#140612] border border-[#24BCE0]/30 rounded-3xl shadow-[0_25px_60px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col max-h-[92vh]"
            >
                {/* Header */}
                <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#180816]/70">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-[#24BCE0]/15 border border-[#24BCE0]/30 flex items-center justify-center text-[#24BCE0]">
                            <FileSpreadsheet size={22} />
                        </div>
                        <div>
                            <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                DHRUVA 2027 – Excel Import & Export
                                <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-[#24BCE0]/20 text-[#24BCE0] border border-[#24BCE0]/30">
                                    22 Columns Standard
                                </span>
                            </h2>
                            <p className="text-xs text-white/60">
                                Bidirectional Excel synchronization supporting single-row events, multi-line rules/coordinators, and automatic spacer skipping.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={handleClose}
                        disabled={isSaving}
                        className="p-2 rounded-xl text-white/50 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 overflow-y-auto space-y-5 flex-1">
                    {/* Category Selector Bar & Download Template */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                        <div className="flex items-center gap-2">
                            <Layers size={16} className="text-[#F2D10A] shrink-0" />
                            <span className="text-xs text-white/70 font-semibold">Category Scope:</span>
                            <select
                                value={selectedCategory}
                                onChange={(e) => {
                                    setSelectedCategory(e.target.value);
                                    if (file) handlePreview(file);
                                }}
                                className="bg-[#180816] border border-white/15 text-white text-xs rounded-xl px-3 py-1.5 focus:border-[#24BCE0] outline-none cursor-pointer font-medium"
                            >
                                <option value="All">All Categories (Auto-detect from Excel)</option>
                                {categories.map(c => (
                                    <option key={c._id || c.name} value={c.name}>
                                        {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <a
                            href={exportUrl}
                            download="DHRUVA_2027_Events.xlsx"
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#24BCE0]/15 hover:bg-[#24BCE0]/25 text-[#24BCE0] font-semibold text-xs border border-[#24BCE0]/40 transition-all cursor-pointer shrink-0 active:scale-95 shadow-sm"
                            title="Download standard 22-column Excel template with current events"
                        >
                            <Download size={14} />
                            <span>Download Standard Excel (.xlsx)</span>
                        </a>
                    </div>

                    {/* Drag & Drop Upload Zone */}
                    <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={handleDrop}
                        className="relative border-2 border-dashed border-[#24BCE0]/40 hover:border-[#24BCE0] rounded-2xl p-7 text-center transition-all bg-[#180816]/40 cursor-pointer group"
                    >
                        <input
                            type="file"
                            accept=".xlsx, .xls"
                            onChange={handleFileChange}
                            disabled={isValidating || isSaving}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <div className="flex flex-col items-center pointer-events-none">
                            <div className="w-12 h-12 rounded-2xl bg-[#24BCE0]/15 flex items-center justify-center text-[#24BCE0] mb-2.5 group-hover:scale-110 transition-transform">
                                <Upload size={26} />
                            </div>
                            <p className="text-sm font-semibold text-white">
                                {file ? file.name : 'Click to select or drag & drop Excel file (.xlsx / .xls)'}
                            </p>
                            <p className="text-xs text-white/50 mt-1">
                                Strict 22-column template: blank spacer rows skipped automatically; multi-line rules & coordinators fully supported.
                            </p>
                        </div>
                    </div>

                    {/* Validation in Progress */}
                    {isValidating && (
                        <div className="flex items-center justify-center gap-3 py-6 text-sm text-[#24BCE0]">
                            <RefreshCw size={18} className="animate-spin" />
                            <span>Validating records against MongoDB Atlas database...</span>
                        </div>
                    )}

                    {/* Error Banner */}
                    {previewError && (
                        <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-200 text-xs flex items-start gap-3">
                            <AlertTriangle size={18} className="text-red-400 shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <p className="font-semibold text-red-300">Validation Issue</p>
                                <p className="leading-relaxed">{previewError}</p>
                            </div>
                        </div>
                    )}

                    {/* Success Banner */}
                    {saveSuccessMsg && (
                        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-xs flex items-start gap-3">
                            <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
                            <div className="space-y-1">
                                <p className="font-semibold text-emerald-300">Import Complete</p>
                                <p className="leading-relaxed">{saveSuccessMsg}</p>
                            </div>
                        </div>
                    )}

                    {/* Preview Results & Statistics */}
                    {previewData && (
                        <div className="space-y-4">
                            {/* Summary Statistics Cards */}
                            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                                <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-center">
                                    <div className="text-base font-bold text-white">{previewData.summary.totalEvents}</div>
                                    <div className="text-[10px] text-white/60 uppercase font-semibold">Total Events</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-center">
                                    <div className="text-base font-bold text-emerald-400">{previewData.summary.validCount}</div>
                                    <div className="text-[10px] text-emerald-400/80 uppercase font-semibold">Valid Records</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/25 text-center">
                                    <div className="text-base font-bold text-cyan-400">{previewData.summary.newCount}</div>
                                    <div className="text-[10px] text-cyan-400/80 uppercase font-semibold">New Events</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/25 text-center">
                                    <div className="text-base font-bold text-blue-400">{previewData.summary.updateCount}</div>
                                    <div className="text-[10px] text-blue-400/80 uppercase font-semibold">Updates</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/25 text-center">
                                    <div className="text-base font-bold text-red-400">{previewData.summary.errorCount}</div>
                                    <div className="text-[10px] text-red-400/80 uppercase font-semibold">Errors</div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/10 text-center">
                                    <div className="text-base font-bold text-white/50">{previewData.summary.blankRowsSkipped || 0}</div>
                                    <div className="text-[10px] text-white/40 uppercase font-semibold">Blank Skipped</div>
                                </div>
                            </div>

                            {/* Events Preview Table */}
                            <div className="border border-white/10 rounded-2xl overflow-hidden bg-black/30">
                                <div className="max-h-72 overflow-y-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead className="sticky top-0 bg-[#1e0a1b] text-white/70 uppercase text-[10px] tracking-wider border-b border-white/10">
                                            <tr>
                                                <th className="p-2.5">Row</th>
                                                <th className="p-2.5">Event ID</th>
                                                <th className="p-2.5">Status</th>
                                                <th className="p-2.5">Event Title</th>
                                                <th className="p-2.5">Category</th>
                                                <th className="p-2.5">Subcategory</th>
                                                <th className="p-2.5">Date & Venue</th>
                                                <th className="p-2.5">Validation Details</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/5">
                                            {previewData.events.map((evt, idx) => (
                                                <tr key={idx} className={evt.isValid ? 'hover:bg-white/[0.02]' : 'bg-red-500/5'}>
                                                    <td className="p-2.5 font-mono text-white/50 text-[11px]">{evt.rowNum}</td>
                                                    <td className="p-2.5 font-mono text-cyan-300/80 text-[11px] whitespace-nowrap">{evt.eventId}</td>
                                                    <td className="p-2.5">
                                                        {evt.isValid ? (
                                                            evt.action === 'INSERT' ? (
                                                                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                                                    NEW
                                                                </span>
                                                            ) : (
                                                                <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30">
                                                                    UPDATE
                                                                </span>
                                                            )
                                                        ) : (
                                                            <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-red-500/20 text-red-400 border border-red-500/30">
                                                                ERROR
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-2.5 font-semibold text-white max-w-[160px] truncate" title={evt.title}>
                                                        {evt.title || <span className="text-red-400 italic">Missing Title</span>}
                                                    </td>
                                                    <td className="p-2.5">
                                                        <span className="px-2 py-0.5 rounded-md text-[10px] bg-white/10 text-white/90">
                                                            {evt.category}
                                                        </span>
                                                    </td>
                                                    <td className="p-2.5 text-white/70">
                                                        {evt.subCategory || <span className="text-white/30 italic">None</span>}
                                                    </td>
                                                    <td className="p-2.5 text-white/60">
                                                        <div>{evt.date || '-'}</div>
                                                        <div className="text-[10px] text-white/40">{evt.venue}</div>
                                                    </td>
                                                    <td className="p-2.5">
                                                        {evt.errors && evt.errors.length > 0 ? (
                                                            <span className="text-red-400 text-[11px] font-medium" title={evt.errors.join('; ')}>
                                                                {evt.errors.join('; ')}
                                                            </span>
                                                        ) : (
                                                            <span className="text-white/40 text-[10px]">
                                                                {evt.rounds?.length || 0} rounds, {evt.rules?.length || 0} rules, {(evt.facultyCoordinators?.length || 0) + (evt.studentCoordinators?.length || 0)} coords
                                                            </span>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer Actions */}
                <div className="px-6 py-4 border-t border-white/10 flex items-center justify-between bg-[#180816]/70">
                    <button
                        onClick={handleClose}
                        disabled={isSaving}
                        className="px-4 py-2 rounded-xl text-xs font-semibold text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                        Close
                    </button>

                    {previewData && (
                        <button
                            onClick={handleSaveToMongoDB}
                            disabled={isSaving || validEvents.length === 0}
                            className={`px-5 py-2.5 rounded-xl text-xs font-bold text-white transition-all flex items-center gap-2 shadow-lg ${
                                validEvents.length > 0 && !isSaving
                                    ? 'bg-gradient-to-r from-[#24BCE0] to-[#D62C76] hover:from-[#1fa9ca] hover:to-[#c22066] shadow-[#24BCE0]/20 cursor-pointer active:scale-95'
                                    : 'bg-white/10 text-white/40 cursor-not-allowed'
                            }`}
                        >
                            {isSaving ? (
                                <>
                                    <RefreshCw size={14} className="animate-spin" />
                                    <span>Saving to MongoDB Atlas...</span>
                                </>
                            ) : (
                                <>
                                    <span>Commit {validEvents.length} Valid {validEvents.length === 1 ? 'Event' : 'Events'} to MongoDB Atlas</span>
                                    <ArrowRight size={14} />
                                </>
                            )}
                        </button>
                    )}
                </div>
            </motion.div>
        </div>
    );
}
