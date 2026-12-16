import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import axios from 'axios';
import {
    LayoutDashboard,
    Calendar,
    FileText,
    LogOut,
    Ticket,
    Image as ImageIcon,
    FileSpreadsheet,
    Menu,
    X,
    Layers,
    RefreshCw,
    CheckCircle2,
    AlertCircle,
    UploadCloud
} from 'lucide-react';
import { useGlobalConfig } from '../../context/GlobalConfigContext';
import { API_URL } from '../../utils/config';

const AdminSidebar = () => {
    const { config = {} } = useGlobalConfig() || {};
    const location = useLocation();
    const [mobileOpen, setMobileOpen] = useState(false);
    const [expanded, setExpanded] = useState({});
    const [user, setUser] = useState(null);

    // Sidebar quick sync states
    const [syncingSheets, setSyncingSheets] = useState(false);
    const [syncingFrontend, setSyncingFrontend] = useState(false);
    const [syncNotice, setSyncNotice] = useState(null); // { type: 'success' | 'error', text: '' }

    useEffect(() => {
        const userData = JSON.parse(localStorage.getItem('adminUser') || 'null');
        setUser(userData);
    }, []);

    const isActive = (path) => location.pathname === path;

    const toggleSubMenu = (label) => {
        setExpanded(prev => ({ ...prev, [label]: !prev[label] }));
    };

    const getAuthConfig = () => {
        const token = localStorage.getItem('adminToken');
        return { headers: { Authorization: `Bearer ${token}` } };
    };

    const handleQuickSyncSheets = async () => {
        if (syncingSheets) return;
        setSyncingSheets(true);
        setSyncNotice(null);

        try {
            const res = await axios.post(`${API_URL}/sheets/sync`, {}, getAuthConfig());
            if (res.data.success) {
                setSyncNotice({
                    type: 'success',
                    text: 'Google Sheets synced successfully!'
                });
            } else {
                setSyncNotice({
                    type: 'error',
                    text: res.data.message || 'Sheets sync failed'
                });
            }
        } catch (error) {
            setSyncNotice({
                type: 'error',
                text: error.response?.data?.message || error.message || 'Could not sync Google Sheets'
            });
        } finally {
            setSyncingSheets(false);
            setTimeout(() => {
                setSyncNotice(null);
            }, 4500);
        }
    };

    const handleSyncToFrontend = async () => {
        if (syncingFrontend) return;
        setSyncingFrontend(true);
        setSyncNotice(null);

        try {
            const res = await axios.post(`${API_URL}/admin/sync/frontend`, {}, getAuthConfig());
            if (res.data.success) {
                const stats = res.data.data?.datasetStats || {};
                setSyncNotice({
                    type: 'success',
                    text: `Frontend Synced! (${stats.eventsCount || 0} events in category JSONs)`
                });
            } else {
                setSyncNotice({
                    type: 'error',
                    text: res.data.message || 'Frontend sync failed'
                });
            }
        } catch (error) {
            setSyncNotice({
                type: 'error',
                text: error.response?.data?.message || error.message || 'Could not sync to frontend'
            });
        } finally {
            setSyncingFrontend(false);
            setTimeout(() => {
                setSyncNotice(null);
            }, 4500);
        }
    };

    const getNavItems = () => {
        return [
            { path: '/admin/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
            { path: '/admin/events', icon: Calendar, label: 'Manage Events' },
            { path: '/admin/categories', icon: Layers, label: 'Manage Categories' },
            { path: '/admin/passes', icon: Ticket, label: 'Manage Passes' },
            { path: '/admin/content', icon: FileText, label: 'Manage Content' },
            { path: '/admin/sheets', icon: FileSpreadsheet, label: 'Google Sheets Sync' },
            { path: '/admin/images', icon: ImageIcon, label: 'Page Backgrounds & Cards' }
        ];
    };

    const navItems = getNavItems();

    return (
        <>
            {/* Mobile Toggle */}
            <button
                onClick={() => setMobileOpen(!mobileOpen)}
                className="lg:hidden fixed top-4 left-4 z-50 p-2 bg-[#14050E]/80 backdrop-blur-md rounded-lg text-white border border-[#D62C76]/30"
                aria-label="Toggle navigation menu"
            >
                {mobileOpen ? <X size={24} /> : <Menu size={24} />}
            </button>

            {/* Sidebar */}
            <aside className={`fixed top-0 left-0 h-screen w-64 bg-[#14050E]/95 backdrop-blur-xl border-r border-white/10 p-6 flex flex-col z-40 transition-transform duration-300 ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
                }`}>
                {/* Logo & Brand */}
                <div className="flex items-center gap-3 mb-8 px-2">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#D62C76] to-[#24BCE0] p-0.5 shadow-lg shadow-[#D62C76]/20">
                        <div className="w-full h-full bg-[#14050E] rounded-[10px] flex items-center justify-center">
                            <span className="font-heading font-black text-transparent bg-clip-text bg-gradient-to-r from-[#D62C76] to-[#24BCE0] text-xl">D</span>
                        </div>
                    </div>
                    <div>
                        <h1 className="font-heading font-bold text-lg leading-none bg-gradient-to-r from-[#F2D10A] to-[#24BCE0] bg-clip-text text-transparent">DHRUVA 2027</h1>
                        <span className="text-[10px] text-gray-500 font-mono tracking-wider uppercase">Admin Portal</span>
                    </div>
                </div>

                {/* User Info Card */}
                {user && (
                    <div className="bg-white/5 border border-white/10 rounded-xl p-3 mb-6 flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-r from-[#D62C76] to-[#F47721] flex items-center justify-center font-bold text-sm">
                            {user.username ? user.username[0].toUpperCase() : 'A'}
                        </div>
                        <div className="overflow-hidden">
                            <p className="text-sm font-semibold truncate text-white">{user.username}</p>
                            <p className="text-xs text-gray-400 capitalize">{user.role || 'Administrator'}</p>
                        </div>
                    </div>
                )}

                {/* Navigation Links */}
                <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                    {navItems.map((item, index) => (
                        <div key={index}>
                            {item.subItems ? (
                                <div>
                                    <button
                                        onClick={() => toggleSubMenu(item.label)}
                                        className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-300 group ${isActive(item.path)
                                            ? 'bg-[#D62C76]/20 text-[#24BCE0] border border-[#D62C76]/30 shadow-lg shadow-[#D62C76]/15'
                                            : 'text-gray-400 hover:bg-white/5 hover:text-white'
                                            }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <item.icon className={`w-5 h-5 ${isActive(item.path) ? 'text-[#24BCE0]' : 'text-gray-500 group-hover:text-white'} transition-colors`} />
                                            <span className="font-medium text-sm">{item.label}</span>
                                        </div>
                                    </button>
                                </div>
                            ) : (
                                <Link
                                    to={item.path}
                                    onClick={() => setMobileOpen(false)}
                                    className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 group ${isActive(item.path)
                                        ? 'bg-[#D62C76]/20 text-[#24BCE0] border border-[#D62C76]/30 shadow-lg shadow-[#D62C76]/15'
                                        : 'text-gray-400 hover:bg-white/5 hover:text-white'
                                        }`}
                                >
                                    <item.icon className={`w-5 h-5 ${isActive(item.path) ? 'text-[#24BCE0]' : 'text-gray-500 group-hover:text-white'} transition-colors`} />
                                    <span className="font-medium text-sm">{item.label}</span>
                                </Link>
                            )}
                        </div>
                    ))}
                </nav>

                {/* Sidebar Sync Quick Actions */}
                <div className="pt-4 border-t border-white/10 mt-auto space-y-2">
                    {/* Sync to Frontend Button */}
                    <button
                        type="button"
                        onClick={handleSyncToFrontend}
                        disabled={syncingFrontend}
                        className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#24BCE0]/20 to-[#0E94B3]/20 hover:from-[#24BCE0]/30 hover:to-[#0E94B3]/30 border border-[#24BCE0]/40 text-[#24BCE0] font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-[#24BCE0]/10 active:scale-98"
                        title="Generate and publish all category-based JSON files to frontend/src/data/events/"
                    >
                        <UploadCloud size={14} className={syncingFrontend ? 'animate-bounce text-[#24BCE0]' : 'text-[#24BCE0]'} />
                        <span>{syncingFrontend ? 'Publishing JSONs...' : 'Sync to Frontend'}</span>
                    </button>

                    {/* Sync to Google Sheets Button */}
                    <button
                        type="button"
                        onClick={handleQuickSyncSheets}
                        disabled={syncingSheets}
                        className="w-full py-2.5 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-emerald-950/20 active:scale-98"
                        title="Synchronize all MongoDB collections into Google Sheets tabs"
                    >
                        <RefreshCw size={14} className={syncingSheets ? 'animate-spin text-emerald-300' : 'text-emerald-400'} />
                        <span>{syncingSheets ? 'Syncing to Sheets...' : 'Sync to Google Sheets'}</span>
                    </button>

                    {/* Notice toast */}
                    {syncNotice && (
                        <div className={`p-2 rounded-lg text-[11px] flex items-center gap-1.5 animate-fadeIn leading-tight ${
                            syncNotice.type === 'success'
                                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30'
                                : 'bg-rose-500/20 text-rose-200 border border-rose-500/30'
                        }`}>
                            {syncNotice.type === 'success' ? (
                                <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />
                            ) : (
                                <AlertCircle size={13} className="text-rose-400 shrink-0" />
                            )}
                            <span className="truncate">{syncNotice.text}</span>
                        </div>
                    )}

                    <button
                        onClick={() => {
                            localStorage.removeItem('adminToken');
                            localStorage.removeItem('adminUser');
                            window.location.href = '/login';
                        }}
                        className="flex items-center gap-3 px-4 py-2.5 rounded-xl text-red-400 hover:bg-red-500/10 hover:text-red-300 transition-all group w-full text-sm"
                    >
                        <LogOut className="w-4 h-4 group-hover:text-red-300" />
                        <span className="font-medium">Logout</span>
                    </button>
                </div>
            </aside>

            {/* Overlay for mobile */}
            {mobileOpen && (
                <div
                    className="fixed inset-0 bg-[#14050E]/80 backdrop-blur-sm z-30 lg:hidden"
                    onClick={() => setMobileOpen(false)}
                />
            )}
        </>
    );
};

export default AdminSidebar;
