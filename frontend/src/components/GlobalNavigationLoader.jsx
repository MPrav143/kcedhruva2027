import React, { createContext, useContext, useState } from 'react';
import { useLocation } from 'react-router-dom';
import ParticleLoader from './ParticleLoader';

const LoaderContext = createContext({
    triggerLoader: () => { },
    isLoading: false,
});

// eslint-disable-next-line react-refresh/only-export-components
export const useParticleLoader = () => useContext(LoaderContext);

const isAdminPath = (pathname = '') =>
    pathname.startsWith('/admin') || pathname === '/login' || pathname === '/signup';

export const GlobalNavigationLoader = ({ children }) => {
    const location = useLocation();
    const isAdminRoute = isAdminPath(location.pathname);
    const [prevPath, setPrevPath] = useState(location.pathname);
    const [isLoading, setIsLoading] = useState(() => !isAdminPath(location.pathname));
    const [isInitialLoad, setIsInitialLoad] = useState(true);
    const [loaderKey, setLoaderKey] = useState(0);

    // Sync loader visibility on route transitions without triggering admin routes
    if (location.pathname !== prevPath) {
        setPrevPath(location.pathname);
        if (isAdminPath(location.pathname)) {
            setIsLoading(false);
        } else {
            setIsInitialLoad(false);
            setIsLoading(true);
            setLoaderKey((prev) => prev + 1);
        }
    }

    const handleAnimationComplete = () => {
        setIsLoading(false);
    };

    const triggerLoader = () => {
        if (isAdminPath(location.pathname)) return;
        setIsInitialLoad(false);
        setIsLoading(true);
        setLoaderKey((prev) => prev + 1);
    };

    return (
        <LoaderContext.Provider value={{ triggerLoader, isLoading: !isAdminRoute && isLoading }}>
            {!isAdminRoute && isLoading && (
                <ParticleLoader
                    key={`loader-${loaderKey}`}
                    isActive={isLoading}
                    isInitial={isInitialLoad}
                    onComplete={handleAnimationComplete}
                    pageLabel={location.pathname === '/' ? 'DHRUVA 2027' : location.pathname.slice(1).toUpperCase()}
                />
            )}
            {children}
        </LoaderContext.Provider>
    );
};

export default GlobalNavigationLoader;
