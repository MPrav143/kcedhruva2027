import { useState, useMemo } from 'react';
import axios from 'axios';
import { X, Download, FileSpreadsheet, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import { API_URL } from '../../utils/config';
import { useGlobalConfig } from '../../context/GlobalConfigContext';

export default function UniversalExportModal({ isOpen, onClose, onExportSuccess }) {
    const { categories = [] } = useGlobalConfig() || {};
    const [scopeType, setScopeType] = useState('all'); // all | category | subcategory | subSubCategory
    const [selectedCat, setSelectedCat] = useState('');
    const [selectedSub, setSelectedSub] = useState('');
    const [selectedSubSub, setSelectedSubSub] = useState('');
    const [statusFilter, setStatusFilter] = useState('all'); // all | enabled
    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState('');

    const matchedCatObj = useMemo(
        () => categories.find(c => c.name === selectedCat || c.code === selectedCat),
        [categories, selectedCat]
    );
    const topSubs = useMemo(
        () => (Array.isArray(matchedCatObj?.subcategories) ? matchedCatObj.subcategories : []),
        [matchedCatObj]
    );
    const matchedSubObj = useMemo(
        () => topSubs.find(s => (s.code || s.name) === selectedSub || s.name === selectedSub),
        [topSubs, selectedSub]
    );
    const childSubSubs = useMemo(
        () => (Array.isArray(matchedSubObj?.subcategories) ? matchedSubObj.subcategories : []),
        [matchedSubObj]
    );

    if (!isOpen) return null;

    const handleExport = async () => {
        setExporting(true);
        setError('');
        try {
            const params = { status: statusFilter };
            if (scopeType !== 'all' && selectedCat) {
                params.category = selectedCat;
            }
            if ((scopeType === 'subcategory' || scopeType === 'subSubCategory') && selectedSub) {
                params.subcategory = selectedSub;
            }
            if (scopeType === 'subSubCategory' && selectedSubSub) {
                params.subSubCategory = selectedSubSub;
            }

            const token = localStorage.getItem('adminToken');
            const res = await axios.get(`${API_URL}/events/export`, {
                headers: { Authorization: `Bearer ${token}` },
                params,
                responseType: 'blob'
            });

            const today = new Date().toISOString().slice(0, 10);
            const filename = `DHRUVA_Events_Export_${today}.xlsx`;
            const url = window.URL.createObjectURL(new Blob([res.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', filename);
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);

            onExportSuccess?.('Excel Export Generated Successfully!');
            onClose?.();
        } catch (err) {
            setError(err.response?.data?.message || err.message || 'Failed to generate Excel export.');
        } finally {
            setExporting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <div className="w-full max-w-lg bg-[#140612] border border-[#24BCE0]/30 rounded-3xl shadow-2xl overflow-hidden">
                <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-[#180816]/80">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                            <FileSpreadsheet size={18} />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-white">Export Events to Excel</h3>
                            <p className="text-[11px] text-white/55">Generates latest MongoDB Atlas data in 28-column format.</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-2 rounded-xl text-white/50 hover:text-white hover:bg-white/10 cursor-pointer"
                    >
                        <X size={18} />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-semibold text-white/70 mb-1.5">Export Scope</label>
                        <select
                            value={scopeType}
                            onChange={(e) => {
                                setScopeType(e.target.value);
                                setSelectedSub('');
                                setSelectedSubSub('');
                            }}
                            className="w-full bg-[#180816] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#24BCE0]"
                        >
                            <option value="all">Export All Events</option>
                            <option value="category">Export by Category</option>
                            <option value="subcategory">Export by Subcategory</option>
                            <option value="subSubCategory">Export by Sub-subcategory</option>
                        </select>
                    </div>

                    {scopeType !== 'all' && (
                        <div>
                            <label className="block text-xs font-semibold text-white/70 mb-1.5">Category</label>
                            <select
                                value={selectedCat}
                                onChange={(e) => {
                                    setSelectedCat(e.target.value);
                                    setSelectedSub('');
                                    setSelectedSubSub('');
                                }}
                                className="w-full bg-[#180816] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#24BCE0]"
                            >
                                <option value="">Select Category</option>
                                {categories.map(c => (
                                    <option key={c._id || c.name} value={c.name}>{c.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {(scopeType === 'subcategory' || scopeType === 'subSubCategory') && selectedCat && (
                        <div>
                            <label className="block text-xs font-semibold text-white/70 mb-1.5">Subcategory</label>
                            <select
                                value={selectedSub}
                                onChange={(e) => {
                                    setSelectedSub(e.target.value);
                                    setSelectedSubSub('');
                                }}
                                className="w-full bg-[#180816] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#24BCE0]"
                            >
                                <option value="">All Subcategories in {selectedCat}</option>
                                {topSubs.map(s => (
                                    <option key={s._id || s.code || s.name} value={s.code || s.name}>{s.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    {scopeType === 'subSubCategory' && selectedSub && (
                        <div>
                            <label className="block text-xs font-semibold text-white/70 mb-1.5">Sub-subcategory</label>
                            <select
                                value={selectedSubSub}
                                onChange={(e) => setSelectedSubSub(e.target.value)}
                                className="w-full bg-[#180816] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#24BCE0]"
                            >
                                <option value="">All Sub-subcategories in {matchedSubObj?.name || selectedSub}</option>
                                {childSubSubs.map(ss => (
                                    <option key={ss._id || ss.code || ss.name} value={ss.code || ss.name}>{ss.name}</option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-semibold text-white/70 mb-1.5">Event Status Filter</label>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="w-full bg-[#180816] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-[#24BCE0]"
                        >
                            <option value="all">Export All Events Including Disabled Events</option>
                            <option value="enabled">Export Enabled Events Only</option>
                        </select>
                    </div>

                    {error && (
                        <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
                            <AlertCircle size={15} />
                            <span>{error}</span>
                        </div>
                    )}

                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 text-[11px] text-white/60 flex items-start gap-2">
                        <CheckCircle2 size={14} className="text-[#24BCE0] shrink-0 mt-0.5" />
                        <span>
                            Includes EVENT, RULE, ROUND (with round-specific rules), and COORDINATOR rows so the exported .xlsx can be edited and re-imported directly.
                        </span>
                    </div>
                </div>

                <div className="px-6 py-4 border-t border-white/10 flex items-center justify-end gap-2.5 bg-[#180816]/80">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={exporting}
                        className="px-4 py-2 rounded-xl text-xs font-semibold text-white/70 hover:text-white bg-white/5 hover:bg-white/10 cursor-pointer"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleExport}
                        disabled={exporting}
                        className="px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-[#24BCE0] text-[#0A051B] shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                        {exporting ? <RefreshCw size={14} className="animate-spin" /> : <Download size={14} />}
                        <span>{exporting ? 'Generating .xlsx...' : 'Download Excel (.xlsx)'}</span>
                    </button>
                </div>
            </div>
        </div>
    );
}

