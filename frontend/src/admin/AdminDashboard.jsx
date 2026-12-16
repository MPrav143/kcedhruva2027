import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import Sidebar from './components/AdminSidebar';
import Loader from '../components/Loader';
import {
    Users,
    Calendar,
    DollarSign,
    Ticket,
    FileText,
    FileSpreadsheet,
    Globe,
    RefreshCw,
    CheckCircle2,
    AlertCircle,
    Clock,
    Database,
    Layers,
    ArrowUpRight,
    Sparkles,
    Check
} from 'lucide-react';
import { API_URL } from '../utils/config';

const DashboardCard = ({ title, value, icon: Icon, color }) => (
    <div className="bg-white/5 backdrop-blur-md border border-white/10 p-6 rounded-2xl flex items-center justify-between hover:bg-white/10 transition-all group">
        <div>
            <p className="text-gray-400 text-sm font-medium mb-1">{title}</p>
            <h3 className="text-2xl font-bold text-white">{value}</h3>
        </div>
        <div className={`w-12 h-12 rounded-xl bg-${color}-500/20 flex items-center justify-center text-${color}-400 group-hover:scale-110 transition-transform`}>
            <Icon className="w-6 h-6" />
        </div>
    </div>
);

const AdminDashboard = () => {
    const [stats, setStats] = useState({
        totalEvents: 0,
        totalRegistrations: 0,
        totalPasses: 0,
        totalRevenue: 0,
        recentRegistrations: [],
        allRegistrations: []
    });
    const [loading, setLoading] = useState(true);
    const [user, setUser] = useState(null);

    // Frontend synchronization state
    const [frontendSync, setFrontendSync] = useState({
        status: 'idle', // 'idle' | 'syncing' | 'success' | 'failed'
        loading: false,
        lastSuccessAt: null,
        lastAttemptAt: null,
        message: '',
        datasetStats: null,
        filesWritten: null,
        error: null
    });

    useEffect(() => {
        const userData = JSON.parse(localStorage.getItem('adminUser') || 'null');
        setUser(userData);
    }, []);

    const getAuthConfig = () => {
        const token = localStorage.getItem('adminToken');
        return { headers: { Authorization: `Bearer ${token}` } };
    };

    // Fetch initial sync status from backend
    const fetchSyncStatus = useCallback(async () => {
        try {
            const res = await axios.get(`${API_URL}/admin/sync/status`, getAuthConfig());
            if (res.data?.success) {
                if (res.data.frontend) {
                    setFrontendSync(prev => ({
                        ...prev,
                        status: res.data.frontend.status || 'idle',
                        lastSuccessAt: res.data.frontend.lastSuccessAt,
                        lastAttemptAt: res.data.frontend.lastAttemptAt,
                        message: res.data.frontend.message || '',
                        datasetStats: res.data.frontend.datasetStats || null,
                        filesWritten: res.data.frontend.filesWritten || null
                    }));
                }
            }
        } catch (error) {
            console.warn('[Dashboard] Could not fetch initial sync status:', error.message);
        }
    }, []);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const [statsRes, allRegRes] = await Promise.all([
                    axios.get(`${API_URL}/auth/stats`, getAuthConfig()),
                    axios.get(`${API_URL}/registrations/all`, getAuthConfig())
                ]);

                setStats({
                    ...statsRes.data,
                    allRegistrations: allRegRes.data
                });

                setLoading(false);
            } catch (error) {
                console.error('Error fetching dashboard stats:', error);
                if (error.response?.status === 401) {
                    window.location.href = '/login';
                }
                setLoading(false);
            }
        };

        fetchStats();
        fetchSyncStatus();
    }, [fetchSyncStatus]);

    // Handle Sync to Frontend
    const handleSyncFrontend = async () => {
        if (frontendSync.loading) return;

        setFrontendSync(prev => ({
            ...prev,
            loading: true,
            status: 'syncing',
            message: 'Extracting latest MongoDB Atlas collections and generating frontend JSON in src/data/...',
            error: null
        }));

        try {
            const res = await axios.post(`${API_URL}/admin/sync/frontend`, {}, getAuthConfig());
            if (res.data?.success && res.data.data) {
                const data = res.data.data;
                setFrontendSync({
                    status: 'success',
                    loading: false,
                    lastSuccessAt: data.lastSuccessAt,
                    lastAttemptAt: data.lastAttemptAt,
                    message: data.message || 'Frontend JSON files successfully updated!',
                    datasetStats: data.datasetStats,
                    filesWritten: data.filesWritten,
                    error: null
                });
            } else {
                throw new Error(res.data?.message || 'Sync completed with unexpected response');
            }
        } catch (error) {
            console.error('Frontend sync error:', error);
            const errMsg = error.response?.data?.message || error.message || 'Failed to synchronize frontend data';
            setFrontendSync(prev => ({
                ...prev,
                status: 'failed',
                loading: false,
                lastAttemptAt: new Date().toISOString(),
                message: errMsg,
                error: errMsg
            }));
        }
    };

    // Helper for formatting timestamps
    const formatTimestamp = (isoString) => {
        if (!isoString) return 'Never synced';
        try {
            const date = new Date(isoString);
            return date.toLocaleString('en-IN', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                hour12: true
            });
        } catch {
            return isoString;
        }
    };

    if (loading) return (
        <div className="flex min-h-screen bg-[#14050E] text-white">
            <Sidebar />
            <div className="flex-1 flex items-center justify-center">
                <Loader text="Loading Dashboard..." />
            </div>
        </div>
    );

    return (
        <div className="flex min-h-screen bg-[#14050E] text-white font-inter flex-col md:flex-row">
            <Sidebar />
            <div className="flex-1 flex flex-col lg:ml-64">
                <main className="flex-1 p-4 sm:p-6 lg:p-8 pt-20 lg:pt-8 relative z-10">

                    <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
                        <div>
                            <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#F2D10A] via-[#F47721] to-[#D62C76]">
                                Dashboard
                            </h1>
                            <p className="text-gray-400 mt-1 uppercase tracking-widest text-xs font-bold">
                                Welcome back, {user?.role || 'Admin'}
                            </p>
                        </div>
                    </header>

                    {/* Metrics */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                        <DashboardCard title="Total Events" value={stats.totalEvents} icon={Calendar} color="blue" />
                        <DashboardCard title="Real Registrations" value={stats.totalRegistrations} icon={Users} color="purple" />
                        <DashboardCard title="Live Revenue" value={`₹${stats.totalRevenue.toLocaleString()}`} icon={DollarSign} color="green" />
                        <DashboardCard title="Active Passes" value={stats.totalPasses} icon={Ticket} color="yellow" />
                    </div>

                    {/* Database Synchronization: Frontend Data Sync */}
                    <section className="mb-10">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                                    <Database className="w-5 h-5 text-cyan-400" />
                                    Frontend Website Synchronization
                                </h2>
                                <p className="text-sm text-gray-400 mt-0.5">
                                    Export authoritative MongoDB Atlas collections into production JSON files under <code className="text-cyan-300">src/data/</code>.
                                </p>
                            </div>
                        </div>

                        {/* Sync to Frontend Card */}
                        <div className="bg-gradient-to-br from-white/[0.07] to-white/[0.02] backdrop-blur-md border border-cyan-500/20 rounded-2xl p-6 relative flex flex-col justify-between shadow-xl shadow-cyan-950/20 hover:border-cyan-500/40 transition-all max-w-3xl">
                            <div>
                                <div className="flex items-start justify-between mb-4">
                                    <div className="flex items-center gap-3">
                                        <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                                            <Globe className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <h3 className="text-lg font-bold text-white">Sync to Frontend</h3>
                                            <p className="text-xs text-gray-400">JSON files under <code className="text-cyan-300 bg-cyan-950/60 px-1.5 py-0.5 rounded">src/data/</code></p>
                                        </div>
                                    </div>

                                    {/* Status Tag */}
                                    <div className="text-right">
                                        {frontendSync.loading ? (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 animate-pulse">
                                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                                Syncing Data...
                                            </span>
                                        ) : frontendSync.status === 'success' ? (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                Frontend Synced
                                            </span>
                                        ) : frontendSync.status === 'failed' ? (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                                                <AlertCircle className="w-3.5 h-3.5" />
                                                Sync Failed
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-gray-300 border border-white/10">
                                                Idle / Ready
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <p className="text-xs text-gray-300 leading-relaxed mb-4">
                                    Serializes authoritative MongoDB collections (Events, Passes, Categories, SiteConfig, Clubs, Past Events) into clean JSON structures inside <code className="text-cyan-300 font-mono">frontend/src/data/</code>. (To synchronize website content or view waiting users in Google Sheets, use the <span className="text-emerald-400 font-semibold">Sync to Google Sheets</span> option in the sidebar).
                                </p>

                                {/* Sync Info Meta */}
                                <div className="bg-black/30 rounded-xl p-3 border border-white/5 space-y-2 mb-4 text-xs">
                                    <div className="flex items-center justify-between text-gray-400">
                                        <span className="flex items-center gap-1.5">
                                            <Clock className="w-3.5 h-3.5 text-gray-400" />
                                            Last Successful Sync:
                                        </span>
                                        <span className="font-medium text-white">
                                            {formatTimestamp(frontendSync.lastSuccessAt)}
                                        </span>
                                    </div>

                                    {frontendSync.datasetStats && (
                                        <div className="pt-2 border-t border-white/5 flex flex-wrap gap-1.5">
                                            <span className="px-2 py-0.5 rounded bg-cyan-900/40 text-cyan-300 text-[11px] font-medium">
                                                Events: {frontendSync.datasetStats.eventsCount ?? '-'}
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-purple-900/40 text-purple-300 text-[11px] font-medium">
                                                Passes: {frontendSync.datasetStats.passesCount ?? '-'}
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-pink-900/40 text-pink-300 text-[11px] font-medium">
                                                Categories: {frontendSync.datasetStats.categoriesCount ?? '-'}
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-amber-900/40 text-amber-300 text-[11px] font-medium">
                                                Clubs: {frontendSync.datasetStats.clubsCount ?? '-'}
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-emerald-900/40 text-emerald-300 text-[11px] font-medium">
                                                Total: {frontendSync.datasetStats.totalRecords ?? '-'} records
                                            </span>
                                        </div>
                                    )}

                                    {frontendSync.message && (
                                        <p className={`text-[11px] pt-1 leading-snug ${frontendSync.status === 'failed' ? 'text-rose-400 font-medium' : 'text-gray-300'}`}>
                                            {frontendSync.message}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center gap-3 pt-2">
                                <button
                                    id="btn-sync-frontend"
                                    onClick={handleSyncFrontend}
                                    disabled={frontendSync.loading}
                                    className={`flex-1 py-3 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer ${frontendSync.loading
                                        ? 'bg-cyan-600/50 text-cyan-200 cursor-not-allowed'
                                        : 'bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white shadow-cyan-500/25 active:scale-[0.98]'
                                        }`}
                                >
                                    <RefreshCw className={`w-4 h-4 ${frontendSync.loading ? 'animate-spin' : ''}`} />
                                    <span>{frontendSync.loading ? 'Syncing to Frontend...' : 'Sync to Frontend'}</span>
                                </button>

                                {frontendSync.status === 'failed' && (
                                    <button
                                        onClick={handleSyncFrontend}
                                        disabled={frontendSync.loading}
                                        className="px-3 py-3 rounded-xl bg-rose-500/20 text-rose-300 border border-rose-500/30 hover:bg-rose-500/30 text-xs font-semibold transition-all cursor-pointer"
                                        title="Retry Frontend Synchronization"
                                    >
                                        Retry
                                    </button>
                                )}
                            </div>
                        </div>
                    </section>

                    {/* Management Shortcuts */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
                        <div onClick={() => window.location.href = '/admin/sheets'} className="cursor-pointer">
                            <DashboardCard title="Database Integration" value="Google Sheets Sync" icon={FileSpreadsheet} color="green" />
                        </div>
                        <div onClick={() => window.location.href = '/admin/passes'} className="cursor-pointer">
                            <DashboardCard title="Pass Management" value="Manage Passes" icon={Ticket} color="yellow" />
                        </div>
                        <div onClick={() => window.location.href = '/admin/content'} className="cursor-pointer">
                            <DashboardCard title="Site Config" value="Content" icon={FileText} color="cyan" />
                        </div>
                        <div onClick={() => window.location.href = '/admin/categories'} className="cursor-pointer">
                            <DashboardCard title="Festival Structure" value="Categories" icon={Layers} color="purple" />
                        </div>
                    </div>

                    {/* Recent Registrations */}
                    <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6">
                        <h2 className="text-xl font-bold mb-4">Recent Registrations (Paid)</h2>
                        <div className="space-y-4">
                            {stats.recentRegistrations.length === 0 ? (
                                <p className="text-gray-500 text-center py-4">No recent activity</p>
                            ) : stats.recentRegistrations.map((reg) => (
                                <div key={reg._id} className="flex items-center justify-between p-4 bg-black/20 rounded-xl border border-white/5">
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-400">
                                            <Users size={18} />
                                        </div>
                                        <div>
                                            <p className="font-medium">
                                                {reg.studentName} - {reg.pass?.name || 'Pass'}
                                            </p>
                                            <p className="text-xs text-gray-500">
                                                {new Date(reg.createdAt).toLocaleString()}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-medium text-green-400">₹{reg.amount}</p>
                                        <p className="text-[10px] text-gray-500">{reg.rollNumber}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                </main>
            </div>
        </div>
    );
};

export default AdminDashboard;
