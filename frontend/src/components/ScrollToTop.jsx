import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const ScrollToTop = () => {
    const { pathname, search, hash } = useLocation();

    useEffect(() => {
        if (hash || (typeof window !== 'undefined' && window.location.hash)) {
            const currentHash = hash || window.location.hash;
            const targetId = currentHash.replace(/^#/, '');
            const element = document.getElementById(targetId);
            if (element) {
                element.scrollIntoView({ behavior: 'smooth' });
            } else {
                const timer = setTimeout(() => {
                    const el = document.getElementById(targetId);
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                }, 100);
                // Clean hash from URL bar
                window.history.replaceState(null, '', pathname + (search || ''));
                return () => clearTimeout(timer);
            }
            // Strip any hash symbol immediately from the browser URL bar
            window.history.replaceState(null, '', pathname + (search || ''));
        } else if (pathname !== '/events') {
            window.scrollTo(0, 0);
        }
    }, [pathname, search, hash]);

    return null;
};

export default ScrollToTop;
