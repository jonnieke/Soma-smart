import React from 'react';
import { useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Helmet } from 'react-helmet-async';
import { PricingPage as PricingComponent } from '../features/subscription/PricingPage';
import { Button } from '../components/Shared';
import { ArrowLeft, Loader2, CheckCircle2, MessageCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { pesapalService } from '../services/pesapalService';
import { getPaymentReceipt, type PaymentRecord } from '../services/transactionAccessService';
import { PurchaseThankYou, purchaseNextStep } from '../components/PurchaseThankYou';
import { SUPPORT_WHATSAPP_PHONE } from '../config/supportConfig';

const MAX_AUTO_VERIFY_ATTEMPTS = 6;
const AUTO_VERIFY_INTERVAL_MS = 5000;

type PaymentStatusResponse = {
    payment_status_description?: string;
    payment_status?: string;
    status?: string;
};

const isCompletedPayment = (statusData: PaymentStatusResponse) => {
    const status = String(
        statusData?.payment_status_description ||
        statusData?.payment_status ||
        statusData?.status ||
        ''
    ).toLowerCase();

    return status === 'completed' || status === 'success' || status === 'successful';
};

export const PricingPage: React.FC = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const { isPro, role, subscriptionPlan, refreshProfile } = useApp();
    const [verifying, setVerifying] = React.useState(false);
    const [verifyAttempt, setVerifyAttempt] = React.useState(0);
    const [verifyError, setVerifyError] = React.useState('');
    const [verifySuccess, setVerifySuccess] = React.useState(false);
    const [receipt, setReceipt] = React.useState<PaymentRecord | null>(null);
    const retryTimerRef = React.useRef<number | null>(null);
    const mountedRef = React.useRef(true);

    React.useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            if (retryTimerRef.current !== null) {
                window.clearTimeout(retryTimerRef.current);
            }
        };
    }, []);

    const source = searchParams.get('source');
    const waPhone = searchParams.get('phone');
    const isFromWhatsApp = source === 'whatsapp';

    React.useEffect(() => {
        if (isFromWhatsApp && waPhone) {
            const digits = waPhone.replace(/\D/g, '');
            if (digits.length >= 9 && digits.length <= 15) {
                try {
                    sessionStorage.setItem('soma_whatsapp_checkout_phone', digits);
                } catch {
                    // ignore restricted WebView storage errors
                }
            }
        }
    }, [isFromWhatsApp, waPhone]);

    const status = searchParams.get('status');
    const ref = searchParams.get('ref');
    const orderTrackingId =
        searchParams.get('OrderTrackingId') ||
        searchParams.get('orderTrackingId') ||
        searchParams.get('order_tracking_id');

    const handleVerification = React.useCallback(async (reference: string, attempt = 1) => {
        if (retryTimerRef.current !== null) {
            window.clearTimeout(retryTimerRef.current);
            retryTimerRef.current = null;
        }
        setVerifying(true);
        setVerifyAttempt(attempt);
        setVerifySuccess(false);
        setVerifyError('');
        localStorage.setItem('soma_pending_payment_ref', reference);

        try {
            const statusData = await pesapalService.checkTransactionStatus({
                orderTrackingId,
                merchantReference: reference
            });

            if (!isCompletedPayment(statusData)) {
                if (attempt < MAX_AUTO_VERIFY_ATTEMPTS && mountedRef.current) {
                    retryTimerRef.current = window.setTimeout(() => {
                        void handleVerification(reference, attempt + 1);
                    }, AUTO_VERIFY_INTERVAL_MS);
                    return;
                }
                setVerifying(false);
                setVerifyError('We could not confirm this payment yet. If M-Pesa completed, wait a moment and try again — do not pay twice.');
                return;
            }

            const verifiedReceipt = await getPaymentReceipt(reference);
            if (!verifiedReceipt || verifiedReceipt.status !== 'SUCCESS') {
                if (attempt < MAX_AUTO_VERIFY_ATTEMPTS && mountedRef.current) {
                    retryTimerRef.current = window.setTimeout(() => {
                        void handleVerification(reference, attempt + 1);
                    }, AUTO_VERIFY_INTERVAL_MS);
                    return;
                }
                setVerifying(false);
                setVerifyError('Payment confirmation is still being prepared. Please retry; do not pay again.');
                return;
            }
            setReceipt(verifiedReceipt);
            localStorage.removeItem('soma_pending_payment_ref');

            // Marketplace entitlements and the 60/40 ledger are granted only by the
            // Pesapal Edge Function after it verifies the payment with Pesapal.

            await refreshProfile();
            setVerifying(false);
            setVerifySuccess(true);

        } catch (err) {
            console.error("Verification sync failed:", err);
            setVerifying(false);
            setVerifyError('Payment verification failed. Please try again or contact support if your account was charged.');
        }
    }, [orderTrackingId, refreshProfile, role]);

    const pendingRef = ref || localStorage.getItem('soma_pending_payment_ref');

    React.useEffect(() => {
        if (status === 'verifying' && ref) {
            handleVerification(ref);
        }
    }, [status, ref, handleVerification]);

    const location = useLocation();
    const state = location.state as { initialTab?: 'STUDENT' | 'TEACHER' | 'SCHOOL' } | null;

    // Pro users can freely view the pricing plans now to see what they are paying for or to upgrade.

    return (
        <div className="relative min-h-screen">
            <Helmet>
                <title>Soma AI Pricing | Affordable AI Education in Kenya</title>
                <meta name="description" content="Explore Soma AI's affordable pricing plans for Kenyan students, parents, and teachers. Get unlimited access to CBC and KCSE past papers and our AI study tutor starting at just KES 20." />
                <meta name="keywords" content="somo smart pricing, learning app subscription kenya, kcse revision cost, affordable cbc learning, smart tutor subscription" />

                {/* AIO */}
                <meta name="ai-search-index" content="index" />
                <meta name="ai-knowledge-base" content="official" />
                <meta name="pricing-structure" content="Daily, Weekly, Monthly, Termly Options Available" />

                {/* Open Graph */}
                <meta property="og:title" content="Soma AI Pricing | Affordable AI Education in Kenya" />
                <meta property="og:description" content="Explore affordable plans for unlimited CBC and KCSE AI-assisted learning. Unlock your potential today." />
                <meta property="og:url" content="https://www.somaai.co.ke/pricing" />

                <link rel="canonical" href="https://www.somaai.co.ke/pricing" />
            </Helmet>

            {/* Status Overlays */}
            {(verifying || verifySuccess || verifyError) && (
                <div className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-6">
                    <div className="bg-white rounded-[2.5rem] p-10 max-w-sm w-full text-center shadow-2xl">
                        {verifying && (
                            <>
                                <Loader2 className="w-16 h-16 text-indigo-600 animate-spin mx-auto mb-6" />
                                <h2 className="text-2xl font-black text-slate-900 mb-2">Verifying Payment</h2>
                                <p className="text-slate-500 font-medium">
                                    Confirming M-Pesa / Pesapal payment (attempt {verifyAttempt || 1} of {MAX_AUTO_VERIFY_ATTEMPTS})… Please do not pay again.
                                </p>
                            </>
                        )}
                        {verifySuccess && (
                            <>
                                <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-6" />
                                {receipt && <PurchaseThankYou receipt={receipt} role={role} onContinue={() => {
                                    window.top!.location.href = window.location.origin + purchaseNextStep(receipt, role).path;
                                }} />}
                            </>
                        )}
                        {verifyError && (
                            <>
                                <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-6">
                                    <ArrowLeft className="w-8 h-8" />
                                </div>
                                <h2 className="text-2xl font-black text-slate-900 mb-2">Payment Pending</h2>
                                <p className="text-slate-500 font-medium mb-6">{verifyError}</p>
                                {pendingRef && (
                                    <Button
                                        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl py-4 mb-3"
                                        onClick={() => handleVerification(pendingRef)}
                                    >
                                        Try Again
                                    </Button>
                                )}
                                <Button
                                    className="w-full bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl py-4"
                                    onClick={() => setVerifyError('')}
                                >
                                    View Pricing Plans
                                </Button>
                                <a
                                    href={`https://wa.me/${SUPPORT_WHATSAPP_PHONE}?text=${encodeURIComponent(`Hi Soma AI Support, I need assistance with payment verification. Reference: ${pendingRef || 'N/A'}`)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="w-full mt-2 inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl py-3 text-sm transition-all shadow-sm"
                                >
                                    <MessageCircle className="w-4 h-4" /> Need Help? Chat on WhatsApp
                                </a>
                            </>
                        )}
                    </div>
                </div>
            )}

            <div className="absolute top-6 left-6 z-50">
                <Button
                    variant="outline"
                    className="bg-white/10 text-white border-white/20 hover:bg-white/20 backdrop-blur-sm gap-2"
                    onClick={() => navigate('/')}
                >
                    <ArrowLeft className="w-4 h-4" /> Back to Home
                </Button>
            </div>

            {isFromWhatsApp && (
                <div className="bg-emerald-600 text-white px-4 py-3 text-center text-sm font-bold flex items-center justify-center gap-2 pt-16 sm:pt-4">
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Welcome from WhatsApp — unlock 40 daily questions + past papers via M-Pesa (Pesapal) from KES 20.</span>
                </div>
            )}

            <PricingComponent
                currentTier={subscriptionPlan}
                initialTab={searchParams.get('segment') === 'TEACHER' ? 'TEACHER' : state?.initialTab}
                onSelectPlan={async (plan) => {
                    // 1. If user is logged in, Initiate Payment Directly
                    if (isPro && !(role === 'TEACHER' && plan.segment === 'TEACHER')) {
                        // Already pro? maybe show toast or just return
                        return;
                    }

                    // We need the user object to initiate payment, but useApp doesn't expose 'user' directly in the destructure above
                    // Let's get it from context if available, or just rely on 'role' check implies logged in?
                    // Actually, 'role' might be default 'LEARNER' even if guest? No, usually null or default.
                    // Let's check session persistence. For now, we'll assume if we have a role that isn't null, we might be logged in?
                    // Better to check specific 'user' object.

                    // To keep it simple and safe for now: 
                    // We will redirect to dashboard with a specific 'initiatePayment' state if logged in.

                    // Actually, let's just do the payment here if we can access user details.
                    // Since 'user' isn't destructured, let's assume we can get it or we drive them to dashboard to pay.
                    // Driving to dashboard to pay is safer because dashboard has the context.

                    if (role) {
                        // User is logged in (presumably)
                        // Navigate to their dashboard with payment intent
                        const target = role === 'TEACHER' ? '/teacher' : (role === 'SCHOOL' ? '/school' : '/learner');
                        navigate(target, { state: { initiatePaymentFor: plan } });
                        return;
                    }

                    // 2. If not logged in, go to registration
                    navigate('/', { state: { selectedPlan: plan, showRegistration: true } });
                }}
                onClose={() => navigate('/')}
            />
        </div>
    );
};
