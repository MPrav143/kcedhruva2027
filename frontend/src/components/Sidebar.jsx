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
    AlertCircle
} from 'lucide-react';
import { useGlobalConfig } from '../context/GlobalConfigContext';
import { API_URL } from '../utils/config';

const Sidebar = () => {
    const { config = {} } = useGlobalConfig() || {};
    const location = useLocation();
    const [mobileOpen, setMobileOpen] = useState(false);
    const [expanded, setExpanded] = useState({});
    const [user, setUser] = useState(null);

    // Sidebar quick sync state
    const [syncingSheets, setSyncingSheets] = useState(false);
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
            <aside className={`fixed inset-y-0 left-0 z-40 w-64 h-screen bg-[#14050E] border-r border-[#D62C76]/20 flex flex-col p-6 overflow-y-auto custom-scrollbar select-none transition-transform duration-300 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}>
                <div className="mb-8 flex items-center gap-3 shrink-0 mt-8 lg:mt-0">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#D62C76] to-[#F47721] flex items-center justify-center font-bold text-white text-sm shadow-md shadow-[#D62C76]/30">
                        D
                    </div>
                    <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-[#F2D10A] via-[#F47721] to-[#D62C76]">
                        {config.website_name || 'DHRUVA 2027'}
                    </h1>
                </div>

                <nav className="space-y-1.5 flex-1">
                    {navItems.map((item) => (
                        <div key={item.label}>
                            {item.children ? (
                                <div>
                                    <button
                                        onClick={() => toggleSubMenu(item.label)}
                                        className={`w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-300 text-gray-400 hover:bg-white/5 hover:text-white group`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <item.icon className="w-5 h-5 text-gray-500 group-hover:text-white transition-colors" />
                                            <span className="font-medium text-sm">{item.label}</span>
                                        </div>
                                        <span className={`transition-transform duration-200 text-xs ${expanded[item.label] ? 'rotate-180' : ''}`}>▼</span>
                                    </button>
                                    {expanded[item.label] && (
                                        <div className="pl-12 space-y-1 mt-1">
                                            {item.children.map(child => (
                                                <Link
                                                    key={child.path}
                                                    to={child.path}
                                                    onClick={() => setMobileOpen(false)}
                                                    className={`block py-2 text-sm transition-colors ${isActive(child.path) ? 'text-[#24BCE0] font-medium' : 'text-gray-400 hover:text-gray-200'}`}
                                                >
                                                    {child.label}
                                                </Link>
                                            ))}
                                        </div>
                                    )}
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

                {/* Sidebar Sync to Google Sheets Quick Action */}
                <div className="pt-4 border-t border-white/10 mt-auto space-y-2">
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

export default Sidebar;
