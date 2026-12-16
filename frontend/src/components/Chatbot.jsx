import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const TAWK_SRC = "https://embed.tawk.to/6ae8c1ce0066f63c2c030643/default";

const Chatbot = () => {
    const location = useLocation();

    useEffect(() => {
        // Hide chatbot on all admin-related routes and auth pages
        const isAdminPage = location.pathname.startsWith('/admin') ||
            location.pathname === '/login' ||
            location.pathname === '/signup';

        // Fallback injection if not already in document (e.g., dynamic imports or custom mounts)
        if (!document.querySelector(`script[src="${TAWK_SRC}"]`)) {
            window.Tawk_API = window.Tawk_API || {};
            window.Tawk_LoadStart = new Date();
            const script = document.createElement("script");
            script.async = true;
            script.src = TAWK_SRC;
            script.charset = "UTF-8";
            script.setAttribute("crossorigin", "*");
            document.body.appendChild(script);
        }

        const updateVisibility = () => {
            if (window.Tawk_API) {
                if (isAdminPage) {
                    if (typeof window.Tawk_API.hideWidget === "function") {
                        try {
                            window.Tawk_API.hideWidget();
                        } catch (e) {}
                    }
                } else {
                    if (typeof window.Tawk_API.showWidget === "function") {
                        try {
                            window.Tawk_API.showWidget();
                        } catch (e) {}
                    }
                }
            }
        };

        // If Tawk is already ready, update immediately
        updateVisibility();

        // Also register onLoad hook in case Tawk is still downloading/booting
        if (window.Tawk_API) {
            const prevOnLoad = window.Tawk_API.onLoad;
            window.Tawk_API.onLoad = function () {
                if (typeof prevOnLoad === "function") {
                    try {
                        prevOnLoad();
                    } catch (e) {}
                }
                updateVisibility();
            };
        }
    }, [location.pathname]);

    return null;
};

export default Chatbot;
