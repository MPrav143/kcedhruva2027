import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
    X,
    Sparkles,
    CheckCircle2,
    AlertCircle,
    User,
    Mail,
    Phone,
    Building,
    MapPin,
    Hash,
    GraduationCap,
    Crown,
    Ticket,
    Send
} from 'lucide-react';
import { useGlobalConfig } from '../../context/GlobalConfigContext';
import { submitWaitingUserToGoogleSheet } from '../../utils/waitingListApi';

const WaitingListModal = ({ isOpen, onClose, pass }) => {
    const { config } = useGlobalConfig();
    const [formData, setFormData] = useState({
        fullName: '',
        department: '',
        rollNumber: '',
        email: '',
        phone: '',
        collegeName: '',
        collegeCity: ''
    });
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState(null); // { type: 'success' | 'error', message: '' }
    const [fieldErrors, setFieldErrors] = useState({});

    if (!isOpen || !pass) return null;

    const passName = pass.name || 'Festival Pass';
    const passId = pass._id || pass.id || 'dhruva-pass';

    const validateForm = () => {
        const errors = {};
        if (!formData.fullName.trim()) errors.fullName = 'Full Name is required';
        if (!formData.department.trim()) errors.department = 'Department is required';
        if (!formData.rollNumber.trim()) errors.rollNumber = 'Roll Number is required';

        const cleanEmail = formData.email.trim();
        if (!cleanEmail) {
            errors.email = 'Email ID is required';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            errors.email = 'Please enter a valid email address';
        }

        const cleanPhone = formData.phone.trim().replace(/[\s-]/g, '');
        if (!cleanPhone) {
            errors.phone = 'Phone Number is required';
        } else if (!/^[0-9+]{10,15}$/.test(cleanPhone)) {
            errors.phone = 'Enter a valid phone number (at least 10 digits)';
        }

        if (!formData.collegeName.trim()) errors.collegeName = 'College Name is required';
        if (!formData.collegeCity.trim()) errors.collegeCity = 'College City is required';

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        if (fieldErrors[name]) {
            setFieldErrors(prev => ({ ...prev, [name]: null }));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (loading) return;

        if (!validateForm()) return;

        setLoading(true);
        setStatus(null);

        try {
            const result = await submitWaitingUserToGoogleSheet({
                fullName: formData.fullName,
                department: formData.department,
                rollNumber: formData.rollNumber,
                email: formData.email,
                phone: formData.phone,
                collegeName: formData.collegeName,
                collegeCity: formData.collegeCity,
                passId: String(passId),
                passName: String(passName)
            }, config);

            setStatus({
                type: 'success',
                message: result.message || 'Your interest has been registered successfully. We will notify you when registration opens.'
            });

            // Reset form on success
            setFormData({
                fullName: '',
                department: '',
                rollNumber: '',
                email: '',
                phone: '',
                collegeName: '',
                collegeCity: ''
            });
        } catch (error) {
            // Preserve entered values on error so user can retry without re-typing
            const errMsg = error.message || 'Failed to submit registration to Google Sheets. Please check your connection and try again.';
            setStatus({
                type: 'error',
                message: errMsg
            });
        } finally {
            setLoading(false);
        }
    };

    const modalContent = (
        <AnimatePresence>
            <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 bg-black/85 backdrop-blur-md overflow-y-auto">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95, y: 15 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 15 }}
                    transition={{ duration: 0.2 }}
                    className="relative w-full max-w-lg bg-[#140612] border border-[#D62C76]/30 rounded-3xl shadow-2xl shadow-[#D62C76]/20 overflow-hidden my-auto max-h-[92vh] flex flex-col"
                >
                    {/* Atmospheric Glow */}
                    <div className="pointer-events-none absolute -top-20 -left-20 w-52 h-52 bg-[#F5A623]/20 rounded-full blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-20 -right-20 w-52 h-52 bg-[#D62C76]/25 rounded-full blur-3xl" />

                    {/* Modal Header */}
                    <div className="relative p-5 sm:p-6 pb-4 border-b border-white/10 flex items-start justify-between shrink-0 bg-white/[0.02]">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-[#D62C76] to-[#F47721] flex items-center justify-center text-white shadow-lg shadow-[#D62C76]/30 shrink-0">
                                <Ticket size={20} />
                            </div>
                            <div>
                                <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[#F2D10A]">
                                    <Sparkles size={11} /> DHRUVA 2027 Waiting List
                                </div>
                                <h2 className="text-xl sm:text-2xl font-black font-heading text-white tracking-tight">
                                    Register Your Interest
                                </h2>
                                <p className="text-xs text-[#D8D4F0]/70 mt-0.5">
                                    Selected Pass: <span className="text-white font-bold uppercase">{passName}</span>
                                    {pass.price ? ` (₹${pass.price}/-)` : ''}
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 text-white/50 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                            aria-label="Close modal"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    {/* Modal Content / Form */}
                    <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                        {/* Success Notification */}
                        {status?.type === 'success' ? (
                            <div className="p-6 text-center space-y-4 animate-fadeIn">
                                <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 mx-auto flex items-center justify-center">
                                    <CheckCircle2 size={36} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-white">Interest Registered!</h3>
                                    <p className="text-xs sm:text-sm text-gray-300 mt-2 leading-relaxed">
                                        {status.message}
                                    </p>
                                </div>
                                <div className="pt-2">
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#D62C76] to-[#F47721] text-white font-bold text-xs uppercase tracking-wider shadow-lg shadow-[#D62C76]/25 hover:brightness-110 cursor-pointer"
                                    >
                                        Done
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-4">
                                {status?.type === 'error' && (
                                    <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
                                        <AlertCircle size={16} className="shrink-0 mt-0.5 text-rose-400" />
                                        <span>{status.message}</span>
                                    </div>
                                )}

                                <p className="text-xs text-[#D8D4F0]/80 leading-relaxed">
                                    Official passes for <strong className="text-white">{passName}</strong> will open soon. Please provide your academic details below so we can notify you the moment passes become available.
                                </p>

                                {/* 1. Full Name */}
                                <div>
                                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-300 mb-1">
                                        Full Name *
                                    </label>
                                    <div className="relative">
                                        <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                        <input
                                            type="text"
                                            name="fullName"
                                            value={formData.fullName}
                                            onChange={handleChange}
                                            placeholder="e.g. John Doe"
                                            className={`w-full bg-black/50 border rounded-xl pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none transition-all ${
                                                fieldErrors.fullName ? 'border-rose-500 focus:border-rose-400' : 'border-white/15 focus:border-[#D62C76]'
                                            }`}
                                        />
                                    </div>
                                    {fieldErrors.fullName && <p className="text-[10px] text-rose-400 mt-1">{fieldErrors.fullName}</p>}
                                </div>

                                {/* 2 & 3: Department and Roll Number */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-300 mb-1">
                                            Department *
                                        </label>
                                        <div className="relative">
                                            <GraduationCap size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                            <input
                                                type="text"
                                                name="department"
                                                value={formData.department}
                                                onChange={handleChange}
                                                placeholder="e.g. CSE, ECE, Mech"
                                                className={`w-full bg-black/50 border rounded-xl pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none transition-all ${
                                                    fieldErrors.department ? 'border-rose-500 focus:border-rose-400' : 'border-white/15 focus:border-[#D62C76]'
                                                }`}
                                            />
                                        </div>
                                        {fieldErrors.department && <p className="text-[10px] text-rose-400 mt-1">{fieldErrors.department}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-300 mb-1">
                                            Roll Number *
                                        </label>
                                        <div className="relative">
                                            <Hash size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                            <input
                                                type="text"
                                                name="rollNumber"
                                                value={formData.rollNumber}
                                                onChange={handleChange}
                                                placeholder="e.g. 22CS045"
                                                className={`w-full bg-black/50 border rounded-xl pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none transition-all ${
                                                    fieldErrors.rollNumber ? 'border-rose-500 focus:border-rose-400' : 'border-white/15 focus:border-[#D62C76]'
                                                }`}
                                            />
                                        </div>
                                        {fieldErrors.rollNumber && <p className="text-[10px] text-rose-400 mt-1">{fieldErrors.rollNumber}</p>}
                                    </div>
                                </div>

                                {/* 4 & 5: Email ID & Phone Number */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-300 mb-1">
                                            Email ID *
                                        </label>
                                        <div className="relative">
                                            <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                            <input
                                                type="email"
                                                name="email"
                                                value={formData.email}
                                                onChange={handleChange}
                                                placeholder="john@example.com"
                                                className={`w-full bg-black/50 border rounded-xl pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none transition-all ${
                                                    fieldErrors.email ? 'border-rose-500 focus:border-rose-400' : 'border-white/15 focus:border-[#D62C76]'
                                                }`}
                                            />
                                        </div>
                                        {fieldErrors.email && <p className="text-[10px] text-rose-400 mt-1">{fieldErrors.email}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-300 mb-1">
                                            Phone Number *
                                        </label>
                                        <div className="relative">
                                            <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                            <input
                                                type="tel"
                                                name="phone"
                                                value={formData.phone}
                                                onChange={handleChange}
                                                placeholder="9876543210"
                                                className={`w-full bg-black/50 border rounded-xl pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none transition-all ${
                                                    fieldErrors.phone ? 'border-rose-500 focus:border-rose-400' : 'border-white/15 focus:border-[#D62C76]'
                                                }`}
                                            />
                                        </div>
                                        {fieldErrors.phone && <p className="text-[10px] text-rose-400 mt-1">{fieldErrors.phone}</p>}
                                    </div>
                                </div>

                                {/* 6 & 7: College Name and College City */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-300 mb-1">
                                            College Name *
                                        </label>
                                        <div className="relative">
                                            <Building size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                            <input
                                                type="text"
                                                name="collegeName"
                                                value={formData.collegeName}
                                                onChange={handleChange}
                                                placeholder="e.g. Karpagam College"
                                                className={`w-full bg-black/50 border rounded-xl pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none transition-all ${
                                                    fieldErrors.collegeName ? 'border-rose-500 focus:border-rose-400' : 'border-white/15 focus:border-[#D62C76]'
                                                }`}
                                            />
                                        </div>
                                        {fieldErrors.collegeName && <p className="text-[10px] text-rose-400 mt-1">{fieldErrors.collegeName}</p>}
                                    </div>

                                    <div>
                                        <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-300 mb-1">
                                            College City *
                                        </label>
                                        <div className="relative">
                                            <MapPin size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                            <input
                                                type="text"
                                                name="collegeCity"
                                                value={formData.collegeCity}
                                                onChange={handleChange}
                                                placeholder="e.g. Coimbatore"
                                                className={`w-full bg-black/50 border rounded-xl pl-10 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder-gray-500 focus:outline-none transition-all ${
                                                    fieldErrors.collegeCity ? 'border-rose-500 focus:border-rose-400' : 'border-white/15 focus:border-[#D62C76]'
                                                }`}
                                            />
                                        </div>
                                        {fieldErrors.collegeCity && <p className="text-[10px] text-rose-400 mt-1">{fieldErrors.collegeCity}</p>}
                                    </div>
                                </div>

                                {/* Submit Button */}
                                <div className="pt-2">
                                    <button
                                        type="submit"
                                        disabled={loading}
                                        className="w-full py-3 px-5 rounded-xl bg-gradient-to-r from-[#D62C76] via-[#F47721] to-[#F2D10A] text-white font-extrabold text-sm uppercase tracking-wider shadow-lg shadow-[#D62C76]/30 hover:brightness-110 active:scale-98 transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                        {loading ? (
                                            <>
                                                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                                <span>Registering Interest...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Send size={15} />
                                                <span>Register My Interest</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>
    );

    if (typeof document !== 'undefined' && document.body) {
        return createPortal(modalContent, document.body);
    }
    return modalContent;
};

export default WaitingListModal;
