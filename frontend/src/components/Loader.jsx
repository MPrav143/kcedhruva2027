import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import ParticleLoader from './ParticleLoader';

const isAdminPath = (pathname = '') =>
    pathname.startsWith('/admin') || pathname === '/login' || pathname === '/signup';

/**
 * Universal Dhruva Loader.
 * Automatically unmounts when the animation completes so it never blocks page interaction or scrolling.
 * On admin/auth routes, renders an inline spinner instead of the full-screen loading page.
 */
const Loader = ({ text = "DHRUVA 2027...", inline = false }) => {
    const [visible, setVisible] = useState(true);
    const location = useLocation();
    const isAdminRoute = isAdminPath(location?.pathname || (typeof window !== 'undefined' ? window.location.pathname : ''));

    if (!visible) return null;

    if (inline || isAdminRoute) {
        return (
            <div className="flex items-center justify-center py-12 gap-3 text-[#38BDF8]">
                <div className="w-6 h-6 rounded-full border-2 border-t-transparent border-[#9333EA] animate-spin" />
                <span className="text-sm font-semibold tracking-wide text-[#D8D4F0]">{text}</span>
            </div>
        );
    }

    return (
        <ParticleLoader
            isActive={visible}
            isInitial={false}
            onComplete={() => setVisible(false)}
            pageLabel={text}
        />
    );
};

export default Loader;
