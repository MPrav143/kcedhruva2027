import { useEffect, useRef, useState, useCallback } from 'react';

const DHRUVA_LOADER_LOGO = 'https://ik.imagekit.io/kalam/Pass%20Card/Dhruva.png';

const ParticleLoader = ({
    isActive = true,
    isInitial = false,
    onComplete = () => { },
    pageLabel = 'DHRUVA 2027'
}) => {
    const isExitingRef = useRef(false);
    const [opacity, setOpacity] = useState(1);
    const [showOverlay, setShowOverlay] = useState(true);

    const prefersReducedMotion = typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const timings = isInitial
        ? { hold: 1600, exit: 300 }
        : { hold: 900, exit: 220 };

    const handleComplete = useCallback(() => {
        if (!isExitingRef.current) {
            isExitingRef.current = true;
            document.body.style.overflow = '';
            setOpacity(0);
            setTimeout(() => {
                setShowOverlay(false);
                document.body.style.overflow = '';
                onComplete();
            }, timings.exit);
        }
    }, [onComplete, timings.exit]);

    useEffect(() => {
        if (!isActive) return;

        isExitingRef.current = false;
        document.body.style.overflow = 'hidden';

        const duration = prefersReducedMotion ? 500 : timings.hold;
        const holdTimer = setTimeout(() => {
            handleComplete();
        }, duration);

        // Safety fallback to ensure the overlay never blocks the page
        const safetyTimer = setTimeout(() => {
            handleComplete();
        }, duration + 1500);

        return () => {
            clearTimeout(holdTimer);
            clearTimeout(safetyTimer);
            document.body.style.overflow = '';
        };
    }, [isActive, prefersReducedMotion, timings.hold, handleComplete]);

    if (!isActive || !showOverlay) return null;

    const displaySubLabel = pageLabel && !pageLabel.toLowerCase().includes('kalam') && !pageLabel.toLowerCase().includes('dhruva')
        ? pageLabel
        : 'DHRUVA 2027';

    return (
        <div
            id="dhruva-global-particle-loader"
            role="status"
            aria-live="polite"
            aria-label="Loading Dhruva 2027"
            style={{
                opacity,
                transition: `opacity ${timings.exit}ms cubic-bezier(0.16, 1, 0.3, 1)`,
            }}
            className="fixed inset-0 z-[999999] bg-[#14050E] flex flex-col items-center justify-center pointer-events-auto select-none overflow-hidden touch-none"
        >
            {/* Ambient radial glow backdrop */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] rounded-full bg-radial from-[#D62C76]/25 via-[#24BCE0]/15 to-transparent blur-3xl" />
            </div>

            {/* Rotating Dhruva Emblem */}
            <div className="relative z-10 flex items-center justify-center">
                <div className="absolute w-36 h-36 sm:w-44 sm:h-44 rounded-full border border-[#24BCE0]/30 border-t-[#F5A623] border-r-[#D62C76]/60 animate-[spin_2.6s_linear_infinite] motion-reduce:animate-none" />
                <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-full bg-[#1a0714]/80 border border-white/10 backdrop-blur-md flex items-center justify-center shadow-[0_0_45px_rgba(36,188,224,0.28)]">
                    <img
                        src={DHRUVA_LOADER_LOGO}
                        alt="Dhruva 2027 Logo"
                        className="w-20 h-20 sm:w-24 sm:h-24 object-contain animate-[spin_1.6s_linear_infinite] motion-reduce:animate-none drop-shadow-[0_0_18px_rgba(255,255,255,0.25)]"
                    />
                </div>
            </div>

            {/* Brand Label */}
            <div className="relative z-10 mt-7 text-center space-y-1.5">
                <p className="font-heading font-bold text-sm sm:text-base tracking-[0.32em] text-white/95 uppercase">
                    {displaySubLabel}
                </p>
                <p className="font-body font-medium text-[10px] sm:text-[11px] tracking-[0.22em] text-[#F2D10A]/90 uppercase">
                    Loading Experience...
                </p>
            </div>
        </div>
    );
};

export default ParticleLoader;
