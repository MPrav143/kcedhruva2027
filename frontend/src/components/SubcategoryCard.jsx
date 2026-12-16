import { ChevronRight } from 'lucide-react';
import { getImageUrl } from '../utils/imageUtils';

const DEFAULT_FALLBACK_IMG = 'https://images.unsplash.com/photo-1517694712202-14dd9538aa97?auto=format&fit=crop&w=800&q=80';

const SubcategoryCard = ({
    subcategory,
    stats,
    totalEvents,
    subCounts = [],
    accentColor = '#24BCE0',
    inGrid = false,
    className = '',
    onClick
}) => {
    const item = subcategory;
    const eventCount = totalEvents !== undefined
        ? totalEvents
        : (item?.count !== undefined
            ? item.count
            : (stats ? (stats.total ?? ((stats.workshops || 0) + (stats.technical || 0) + (stats.nonTechnical || 0))) : 0));

    const isCyan = accentColor === '#24BCE0' || accentColor.includes('24BCE0');
    const displayImg = item?.image ? getImageUrl(item.image) : DEFAULT_FALLBACK_IMG;
    const hasSubCounts = Array.isArray(subCounts) && subCounts.length > 0;

    return (
        <div
            onClick={onClick}
            className={`group flex flex-col ${inGrid ? 'w-full h-full' : 'w-full sm:w-[calc(50%-1rem)] md:w-[calc(33.333%-1.25rem)] min-w-[270px] max-w-[340px]'} rounded-2xl sm:rounded-3xl border border-white/10 ${
                isCyan
                    ? 'hover:border-[#24BCE0]/60 hover:shadow-[0_20px_50px_rgba(36,188,224,0.35)]'
                    : 'hover:border-[#D62C76]/60 hover:shadow-[0_20px_50px_rgba(214,44,118,0.35)]'
            } bg-[#140816]/90 backdrop-blur-xl shadow-2xl transition-all duration-500 cursor-pointer overflow-hidden hover:-translate-y-1.5 ${className}`}
        >
            {/* Top Image — Strict 4:3 Ratio with object-cover */}
            <div className="aspect-[4/3] w-full overflow-hidden relative bg-[#14050E]">
                <img
                    src={displayImg}
                    alt={item?.name || 'Category'}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                    loading="eager"
                    onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = DEFAULT_FALLBACK_IMG;
                    }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#140816] via-[#140816]/25 to-transparent" />
                <div className="absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-10">
                    <span
                        className="px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold uppercase tracking-wider text-black shadow-lg"
                        style={{ backgroundColor: accentColor }}
                    >
                        {eventCount} {eventCount === 1 ? 'Event' : 'Events'}
                    </span>
                </div>
            </div>

            {/* Info Panel — Descriptions hidden per design requirement */}
            <div className="p-4 sm:p-5 flex flex-col flex-1 justify-between">
                <div className="space-y-3">
                    <h3 className={`text-base sm:text-lg md:text-xl font-bold font-heading text-white ${
                        isCyan ? 'group-hover:text-[#24BCE0]' : 'group-hover:text-[#F472B6]'
                    } transition-colors leading-snug`}>
                        {item?.name}
                    </h3>

                    {hasSubCounts && (
                        <div className="space-y-1.5 pt-1">
                            {subCounts.map((entry, idx) => (
                                <div
                                    key={entry.code || entry.name || idx}
                                    className="flex items-center text-[11px] sm:text-xs font-medium text-[#D8D4F0]/90"
                                >
                                    <span className="truncate max-w-[68%] text-[#D8D4F0]/85">
                                        {entry.name}
                                    </span>
                                    <span className="flex-1 mx-2 border-b border-dotted border-white/20" />
                                    <span
                                        className="px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums bg-white/10 text-white border border-white/10"
                                    >
                                        {entry.count}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Bottom Action Footer */}
                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs sm:text-sm font-semibold mt-3.5">
                    <span className="text-[#D8D4F0]/75 group-hover:text-white transition-colors tabular-nums">
                        {hasSubCounts ? `Total Events — ${eventCount}` : `${eventCount} ${eventCount === 1 ? 'event' : 'events'}`}
                    </span>
                    <span
                        className="flex items-center gap-1 transition-all duration-300 group-hover:translate-x-1"
                        style={{ color: accentColor }}
                    >
                        <span>Explore</span>
                        <ChevronRight size={15} />
                    </span>
                </div>
            </div>
        </div>
    );
};

export default SubcategoryCard;
