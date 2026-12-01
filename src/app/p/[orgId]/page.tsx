'use client';

import React, { useState, useEffect, useRef, use } from 'react';
import PwaInstallButton from '@/components/PwaInstallButton';
import {
  Camera,
  MapPin,
  Mic,
  MicOff,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  Search,
  RotateCcw,
  Volume2,
  Phone,
  ShieldCheck,
  Send,
  Building2,
  ChevronDown,
  Navigation,
  Globe2,
  Check,
  Zap,
  Droplet,
  Lightbulb,
  Trash,
  UserCheck,
  FileText,
  Wrench,
  Sparkles,
  ExternalLink,
  MessageSquare,
  Maximize2,
  X,
  LucideIcon
} from 'lucide-react';
import { IndianLanguage, MGMT_TRANSLATIONS } from '@/lib/mgmtI18n';
import { EXTRA_I18N, fitTextClass } from '@/lib/extraI18n';
import { resolveLocalizedSlogan } from '@/lib/sloganTranslator';
import { formatWardDisplay } from '@/lib/wardUtils';
import { SUPPORTED_LANGUAGES } from '@/lib/landingI18n';
import { CITIZEN_TRANSLATIONS } from '@/lib/citizenI18n';
import { ComplaintCategory, Complaint } from '@/types';
import { compressImage } from '@/lib/imageCompression';
import { formatDateTime } from '@/lib/dateUtils';
import LocationPickerModal from '@/components/LocationPickerModal';
import Link from 'next/link';

interface Ward {
  id: string;
  ward_number: string;
  name: string;
  incharge_name?: string;
  incharge_phone?: string;
}

interface Organization {
  id: string;
  name: string;
  slug: string;
  mlaName: string;
  mlaDesignation: string;
  mlaPhotoUrl: string | null;
  partyName: string | null;
  partyLogoUrl: string | null;
  partyPrimaryColor: string;
  partySecondaryColor: string;
  constituencySlogan: string;
}

export default function ScopedCitizenPortal({
  params,
}: {
  params: Promise<{ orgId: string }>;
}) {
  const resolvedParams = use(params);
  const orgParam = resolvedParams.orgId;

  // Language State - Supporting all 9 Indian Languages
  const [lang, setLang] = useState<IndianLanguage>('te');
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'raise' | 'track'>('raise');

  useEffect(() => {
    const saved = localStorage.getItem('praja_seva_lang') as IndianLanguage;
    if (saved && CITIZEN_TRANSLATIONS[saved]) {
      setLang(saved);
    }
    const handleLangChange = (e: any) => {
      if (e.detail && CITIZEN_TRANSLATIONS[e.detail as IndianLanguage]) {
        setLang(e.detail as IndianLanguage);
      }
    };
    window.addEventListener('praja_lang_change', handleLangChange);
    return () => window.removeEventListener('praja_lang_change', handleLangChange);
  }, []);

  const handleSelectLang = (newLang: IndianLanguage) => {
    setLang(newLang);
    setIsLangMenuOpen(false);
    localStorage.setItem('praja_seva_lang', newLang);
    window.dispatchEvent(new CustomEvent('praja_lang_change', { detail: newLang }));
  };

  const ct = CITIZEN_TRANSLATIONS[lang] || CITIZEN_TRANSLATIONS.te;
  const ex = EXTRA_I18N[lang] || EXTRA_I18N.en;

  const getTrackCategoryLabel = (cat: string) => {
    switch (cat) {
      case 'ROADS': return ct.catRoads;
      case 'WATER': return ct.catWater;
      case 'DRAINAGE': return ct.catDrainage;
      case 'LIGHTS': return ct.catLights;
      case 'GARBAGE': return ct.catGarbage;
      default: return ct.catOther;
    }
  };

  // Organization & Wards State
  const [org, setOrg] = useState<Organization | null>(null);
  const [wards, setWards] = useState<Ward[]>([]);
  const [selectedWardId, setSelectedWardId] = useState<string>('');
  const [loadingOrg, setLoadingOrg] = useState(true);
  const [orgError, setOrgError] = useState<string | null>(null);

  // Form State
  const [citizenName, setCitizenName] = useState('');
  const [citizenPhone, setCitizenPhone] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [category, setCategory] = useState<ComplaintCategory>('ROADS');
  const [description, setDescription] = useState('');

  // Location State
  const [gpsLoading, setGpsLoading] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationName, setLocationName] = useState('');
  const [showLocationModal, setShowLocationModal] = useState(false);

  // Media
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isCompressing, setIsCompressing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Audio Recording
  const [isRecording, setIsRecording] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // Submission & Confirmation
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);

  // Tracking Tab State
  const [trackQuery, setTrackQuery] = useState('');
  const [trackLoading, setTrackLoading] = useState(false);
  const [trackedComplaints, setTrackedComplaints] = useState<Complaint[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // 1. Fetch Organization & Wards
  useEffect(() => {
    async function loadOrgData() {
      try {
        setLoadingOrg(true);
        const res = await fetch(`/api/organizations/${orgParam}`);
        const data = await res.json();
        if (data.success) {
          setOrg(data.organization);
          setWards(data.wards || []);
          if (data.wards && data.wards.length > 0) {
            setSelectedWardId(data.wards[0].id);
          }
        } else {
          setOrgError(data.error || 'Constituency portal not found');
        }
      } catch (e: any) {
        setOrgError(e.message || 'Failed to connect to constituency portal');
      } finally {
        setLoadingOrg(false);
      }
    }
    loadOrgData();
  }, [orgParam]);

  // 2. Auto-detect GPS on component mount & handle incoming ?track= URL param
  useEffect(() => {
    requestGpsLocation();

    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const trackParam = urlParams.get('track') || urlParams.get('t') || urlParams.get('query');
      if (trackParam) {
        setTrackQuery(trackParam);
        setActiveTab('track');
        (async () => {
          try {
            setTrackLoading(true);
            setHasSearched(true);
            const res = await fetch(`/api/complaints/track?query=${encodeURIComponent(trackParam.trim())}&q=${encodeURIComponent(trackParam.trim())}&organizationId=${encodeURIComponent(orgParam)}`);
            const data = await res.json();
            setTrackedComplaints(data.complaints || []);
          } catch {
            setTrackedComplaints([]);
          } finally {
            setTrackLoading(false);
          }
        })();
      }
    }
  }, []);

  const resolveExactAddress = async (lat: number, lng: number): Promise<string> => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`,
        {
          headers: { 'Accept-Language': 'en' },
          signal: controller.signal,
        }
      );
      clearTimeout(timeoutId);

      if (res.ok) {
        const data = await res.json();
        if (data?.address) {
          const a = data.address;
          const street = a.building || a.amenity || a.shop || a.road || a.pedestrian;
          const area = a.neighbourhood || a.suburb || a.residential;
          const city = a.city || a.town || a.village || a.county;
          const parts = [street, area, city].filter(Boolean);
          if (parts.length > 0) {
            return parts.join(', ');
          }
        }
        if (data?.display_name) {
          return data.display_name.split(',').slice(0, 3).join(', ');
        }
      }
    } catch {}
    return `GeoPin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  };

  const requestGpsLocation = () => {
    setGpsLoading(true);
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setCoords({ lat, lng });
          const addr = await resolveExactAddress(lat, lng);
          setLocationName(addr);
          setGpsLoading(false);
        },
        async () => {
          try {
            const ipRes = await fetch('https://api.bigdatacloud.net/data/client-info');
            if (ipRes.ok) {
              const ipData = await ipRes.json();
              if (ipData?.latitude && ipData?.longitude) {
                const lat = ipData.latitude;
                const lng = ipData.longitude;
                setCoords({ lat, lng });
                const addr = await resolveExactAddress(lat, lng);
                setLocationName(addr);
                setGpsLoading(false);
                return;
              }
            }
          } catch {}
          const defaultLat = 16.4419;
          const defaultLng = 80.5649;
          setCoords({ lat: defaultLat, lng: defaultLng });
          setLocationName(org?.name || 'Constituency Location');
          setGpsLoading(false);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 10000 }
      );
    } else {
      setCoords({ lat: 16.4419, lng: 80.5649 });
      setLocationName('Mangalagiri Central Area, AP');
      setGpsLoading(false);
    }
  };

  const handleLocationConfirmed = (lat: number, lng: number, address: string) => {
    setCoords({ lat, lng });
    setLocationName(address);
    setShowLocationModal(false);
  };

  // 3. Photo capture & compression
  const handlePhotoCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsCompressing(true);
      const res = await compressImage(file, 1280, 1280, 0.8);
      setPhotoPreview(res.base64);
    } catch (err) {
      alert(ex.errProcessImage);
    } finally {
      setIsCompressing(false);
    }
  };

  // 4. Voice Recording
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          setAudioUrl(reader.result as string);
        };
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch {
      alert(ex.errMicDenied);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const clearRecording = () => {
    setAudioUrl(null);
    audioChunksRef.current = [];
  };

  // OTP Cooldown Timer
  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setInterval(() => {
      setOtpCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpCooldown]);

  const OTP_LABELS: Record<
    IndianLanguage,
    {
      sendOtp: string;
      resendIn: string;
      enterOtp: string;
      verifyBtn: string;
      verifiedBadge: string;
      verifyRequired: string;
      sentHint: string;
    }
  > = {
    en: {
      sendOtp: 'Send OTP',
      resendIn: 'Resend in',
      enterOtp: 'Enter 6-digit WhatsApp OTP',
      verifyBtn: 'Verify OTP',
      verifiedBadge: 'WhatsApp Verified',
      verifyRequired: 'Please verify your WhatsApp mobile number with OTP first.',
      sentHint: '6-digit code sent to your WhatsApp',
    },
    te: {
      sendOtp: 'OTP పంపండి',
      resendIn: 'మళ్ళీ పంపండి',
      enterOtp: '6-అంకెల WhatsApp OTP నమోదు చేయండి',
      verifyBtn: 'నిర్ధారించండి',
      verifiedBadge: 'WhatsApp ధృవీకరించబడింది',
      verifyRequired: 'దయచేసి ముందుగా మీ WhatsApp నంబర్‌ను OTP తో నిర్ధారించండి.',
      sentHint: 'మీ WhatsApp కు 6-అంకెల కోడ్ పంపబడింది',
    },
    hi: {
      sendOtp: 'OTP भेजें',
      resendIn: 'पुनः भेजें',
      enterOtp: '6-अंकों का WhatsApp OTP दर्ज करें',
      verifyBtn: 'सत्यापित करें',
      verifiedBadge: 'WhatsApp सत्यापित',
      verifyRequired: 'कृपया पहले OTP के माध्यम से अपना WhatsApp नंबर सत्यापित करें।',
      sentHint: 'आपके WhatsApp पर 6-अंकों का कोड भेजा गया है',
    },
    ta: {
      sendOtp: 'OTP அனுப்பு',
      resendIn: 'மீண்டும் அனுப்பு',
      enterOtp: '6-இலக்க WhatsApp OTP உள்ளிடவும்',
      verifyBtn: 'சரிபார்',
      verifiedBadge: 'WhatsApp சரிபார்க்கப்பட்டது',
      verifyRequired: 'முதலில் உங்கள் WhatsApp எண்ணை OTP மூலம் சரிபார்க்கவும்.',
      sentHint: 'உங்கள் WhatsApp-க்கு 6-இலக்க குறியீடு அனுப்பப்பட்டது',
    },
    kn: {
      sendOtp: 'OTP ಕಳುಹಿಸಿ',
      resendIn: 'ಮತ್ತೆ ಕಳುಹಿಸಿ',
      enterOtp: '6-ಅಂಕಿಯ WhatsApp OTP ನಮೂದಿಸಿ',
      verifyBtn: 'ಪರಿಶೀಲಿಸಿ',
      verifiedBadge: 'WhatsApp ಪರಿಶೀಲಿಸಲಾಗಿದೆ',
      verifyRequired: 'ದಯವಿಟ್ಟು ಮೊದಲು OTP ಮೂಲಕ ನಿಮ್ಮ WhatsApp ಸಂಖ್ಯೆಯನ್ನು ಪರಿಶೀಲಿಸಿ.',
      sentHint: 'ನಿಮ್ಮ WhatsApp ಗೆ 6-ಅಂಕಿಯ ಕೋಡ್ ಕಳುಹಿಸಲಾಗಿದೆ',
    },
    ml: {
      sendOtp: 'OTP അയക്കുക',
      resendIn: 'വീണ്ടും അയക്കുക',
      enterOtp: '6-അക്ക WhatsApp OTP നൽകുക',
      verifyBtn: 'പരിശോധിക്കുക',
      verifiedBadge: 'WhatsApp പരിശോധിച്ചു',
      verifyRequired: 'ദയവായി ആദ്യം OTP വഴി നിങ്ങളുടെ WhatsApp നമ്പർ സ്ഥിരീകരിക്കുക.',
      sentHint: 'നിങ്ങളുടെ WhatsApp-ലേക്ക് 6-അക്ക കോഡ് അയച്ചിട്ടുണ്ട്',
    },
    bn: {
      sendOtp: 'OTP পাঠান',
      resendIn: 'আবার পাঠান',
      enterOtp: '৬-সংখ্যার WhatsApp OTP লিখুন',
      verifyBtn: 'যাচাই করুন',
      verifiedBadge: 'WhatsApp যাচাইকৃত',
      verifyRequired: 'অনুগ্রহ করে প্রথমে OTP দিয়ে আপনার WhatsApp নম্বর যাচাই করুন।',
      sentHint: 'আপনার WhatsApp-এ ৬-সংখ্যার কোড পাঠানো হয়েছে',
    },
    mr: {
      sendOtp: 'OTP पाठवा',
      resendIn: 'पुन्हा पाठवा',
      enterOtp: '६-अंकी WhatsApp OTP टाका',
      verifyBtn: 'पडताळा',
      verifiedBadge: 'WhatsApp पडताळले',
      verifyRequired: 'कृपया प्रथम OTP द्वारे तुमचा WhatsApp क्रमांक पडताळून घ्या.',
      sentHint: 'तुमच्या WhatsApp वर ६-अंकी कोड पाठवला आहे',
    },
    gu: {
      sendOtp: 'OTP મોકલો',
      resendIn: 'ફરી મોકલો',
      enterOtp: '૬-અંકનો WhatsApp OTP દાખલ કરો',
      verifyBtn: 'ચકાસો',
      verifiedBadge: 'WhatsApp ચકાસાયેલ',
      verifyRequired: 'કૃપા કરીને પહેલા OTP દ્વારા તમારો WhatsApp નંબર ચકાસો.',
      sentHint: 'તમારા WhatsApp પર ૬-અંકનો કોડ મોકલવામાં આવ્યો છે',
    },
  };
  const otpT = OTP_LABELS[lang] || OTP_LABELS.en;

  const handleSendCitizenOtp = async () => {
    const cleanPhone = citizenPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setOtpError('Please enter a valid 10-digit WhatsApp number');
      return;
    }
    setOtpError(null);
    setOtpLoading(true);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', phone: cleanPhone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send OTP');
      setOtpSent(true);
      setOtpCode('');
      setOtpCooldown(45);
    } catch (err: any) {
      setOtpError(err.message || 'Failed to send WhatsApp OTP');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyCitizenOtp = async () => {
    const cleanPhone = citizenPhone.replace(/\D/g, '');
    if (otpCode.trim().length < 6) {
      setOtpError('Please enter the 6-digit OTP');
      return;
    }
    setOtpError(null);
    setOtpLoading(true);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify', phone: cleanPhone, code: otpCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid OTP code');
      setOtpVerified(true);
      setOtpSent(false);
    } catch (err: any) {
      setOtpError(err.message || 'Verification failed');
    } finally {
      setOtpLoading(false);
    }
  };

  // 5. Submit Complaint
  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!citizenName.trim()) {
      alert(ex.errEnterName);
      return;
    }
    const cleanPhone = citizenPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      alert(ex.errValidPhone);
      return;
    }
    if (!otpVerified) {
      setOtpError(otpT.verifyRequired);
      alert(otpT.verifyRequired);
      return;
    }
    if (!photoPreview) {
      alert(ex.errAttachPhoto);
      return;
    }
    if (!coords) {
      alert(ex.errEnableGps);
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/complaints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: org?.id,
          organizationSlug: org?.slug || orgParam,
          wardId: selectedWardId || wards[0]?.id,
          citizenName: citizenName.trim(),
          citizenPhone: cleanPhone,
          category,
          description: description.trim() || undefined,
          photoBase64: photoPreview,
          voiceNoteUrl: audioUrl || undefined,
          latitude: coords.lat,
          longitude: coords.lng,
          locationAddress: locationName,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit grievance');

      setSubmittedTicket(data.complaint.ticket_number);
      setOtpVerified(false);
      setOtpSent(false);
      setOtpCode('');
    } catch (err: any) {
      alert(err.message || ex.errLodgeGrievance);
    } finally {
      setIsSubmitting(false);
    }
  };

  // 6. Track Complaint
  const handleTrackComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackQuery.trim()) return;

    try {
      setTrackLoading(true);
      setHasSearched(true);
      const res = await fetch(`/api/complaints/track?query=${encodeURIComponent(trackQuery.trim())}&q=${encodeURIComponent(trackQuery.trim())}&organizationId=${encodeURIComponent(org?.id || orgParam)}`);
      const data = await res.json();
      setTrackedComplaints(data.complaints || []);
    } catch {
      setTrackedComplaints([]);
    } finally {
      setTrackLoading(false);
    }
  };

  // Categories configuration with pure dynamic labels
  const categories: { key: ComplaintCategory; label: string; icon: LucideIcon; color: string; bg: string }[] = [
    { key: 'ROADS', label: ct.catRoads, icon: Zap, color: 'text-amber-600', bg: 'bg-amber-50 border-amber-200' },
    { key: 'WATER', label: ct.catWater, icon: Droplet, color: 'text-blue-600', bg: 'bg-blue-50 border-blue-200' },
    { key: 'DRAINAGE', label: ct.catDrainage, icon: Droplet, color: 'text-indigo-600', bg: 'bg-indigo-50 border-indigo-200' },
    { key: 'LIGHTS', label: ct.catLights, icon: Lightbulb, color: 'text-yellow-600', bg: 'bg-yellow-50 border-yellow-200' },
    { key: 'GARBAGE', label: ct.catGarbage, icon: Trash, color: 'text-emerald-600', bg: 'bg-emerald-50 border-emerald-200' },
    { key: 'OTHER', label: ct.catOther, icon: Zap, color: 'text-purple-600', bg: 'bg-purple-50 border-purple-200' },
  ];

  if (loadingOrg) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 rounded-full border-4 border-blue-600 border-t-transparent animate-spin mb-4" />
        <h2 className="text-xl font-bold text-slate-900 font-sans">{ex.connectingPortal}</h2>
        <p className="text-sm text-slate-500 mt-1">{ex.verifyingCredentials}</p>
      </div>
    );
  }

  if (orgError || !org) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto">
        <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">{ex.portalNotFound}</h1>
        <p className="text-slate-600 mt-2 text-sm">
          {orgError || 'The requested constituency organization is not enrolled or the link is invalid.'}
        </p>
        <Link
          href="/"
          className="mt-6 px-6 py-2.5 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700 transition"
        >
          Return to Platform Home
        </Link>
      </div>
    );
  }

  const selectedWardObj = wards.find((w) => w.id === selectedWardId);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-slate-800 antialiased pb-20">
      {/* Location Picker Modal */}
      {showLocationModal && coords && (
        <LocationPickerModal
          isOpen={showLocationModal}
          currentLat={coords.lat}
          currentLng={coords.lng}
          currentAddress={locationName}
          onConfirm={handleLocationConfirmed}
          onClose={() => setShowLocationModal(false)}
          lang={lang === 'te' || lang === 'en' || lang === 'hi' ? lang : 'te'}
        />
      )}

      {/* Top Super-Clean Sticky Header */}
      <header className="sticky top-0 z-40 bg-white/95 border-b border-slate-200 shadow-2xs backdrop-blur-md">
        <div className="max-w-2xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          {/* Left: Constituency Brand */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <span className="font-black text-slate-900 text-sm sm:text-base leading-tight truncate">
              {org.name}
            </span>
          </div>

          {/* Right: Uncropped Indian Languages Selector Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsLangMenuOpen(!isLangMenuOpen)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition shadow-2xs cursor-pointer whitespace-nowrap active:scale-95"
            >
              <Globe2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span>{SUPPORTED_LANGUAGES.find((l) => l.code === lang)?.nativeName || 'తెలుగు'}</span>
              <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
            </button>

            {isLangMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-48 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-50 animate-in fade-in zoom-in-95">
                <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                  Select Language / భాష ఎంచుకోండి
                </div>
                <div className="max-h-64 overflow-y-auto py-1">
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => handleSelectLang(l.code)}
                      className={`w-full px-3 py-1.5 text-left text-xs font-medium flex items-center justify-between hover:bg-slate-50 transition cursor-pointer ${
                        lang === l.code ? 'text-blue-600 font-bold bg-blue-50/50' : 'text-slate-700'
                      }`}
                    >
                      <span>{l.nativeName}</span>
                      <span className="text-[10px] text-slate-400 font-mono">({l.name})</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Slogan & Hero Banner */}
      <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 text-white py-4 px-4 shadow-inner">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-blue-200">
              {ct.portalSubtitle}
            </p>
            <h2 className="text-lg font-bold text-white mt-0.5">
              {resolveLocalizedSlogan(org.constituencySlogan, lang)}
            </h2>
          </div>
          <div className="hidden sm:flex items-center gap-2 bg-white/10 backdrop-blur-xs px-3 py-1.5 rounded-full text-xs font-medium border border-white/20">
            <Zap className="w-3.5 h-3.5 text-amber-300" />
            <span>{ct.redressalCell}</span>
          </div>
        </div>
      </div>

      <main className="max-w-2xl mx-auto px-4 pt-4">
        {/* Navigation Tabs (Raise Grievance / Track Status) */}
        <div className="flex bg-slate-100 p-1 rounded-xl mb-4 border border-slate-200">
          <button
            onClick={() => {
              setActiveTab('raise');
              setSubmittedTicket(null);
            }}
            className={`flex-1 py-2 text-sm font-bold rounded-lg transition ${
              activeTab === 'raise'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {ct.tabRaise}
          </button>
          <button
            onClick={() => setActiveTab('track')}
            className={`flex-1 py-2 text-sm font-bold rounded-lg transition ${
              activeTab === 'track'
                ? 'bg-white text-blue-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {ct.tabTrack}
          </button>
        </div>

        {/* Tab 1: Raise Grievance */}
        {activeTab === 'raise' && (
          <div>
            {submittedTicket ? (
              /* Success Confirmation Card */
              <div className="bg-white rounded-2xl p-6 border border-emerald-200 shadow-sm text-center">
                <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 ring-8 ring-emerald-50">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold uppercase tracking-wider">
                  {ct.successBadge}
                </span>
                <h2 className="text-2xl font-black text-slate-900 mt-2 font-mono">
                  {submittedTicket}
                </h2>
                <p className="text-sm text-slate-600 mt-2 max-w-md mx-auto">
                  {ct.successMsgPrefix}{' '}
                  <strong className="text-slate-900">
                    {selectedWardObj?.name || 'Local Ward Crew'}
                  </strong>{' '}
                  {ct.successMsgSuffix}
                </p>

                {/* Ward Badge */}
                {selectedWardObj && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold mt-3 border border-blue-200">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>{selectedWardObj.name}</span>
                  </div>
                )}

                {/* Evidence preview if uploaded */}
                {photoPreview && (
                  <div className="mt-4 rounded-xl overflow-hidden border border-slate-200 max-w-xs mx-auto">
                    <img
                      src={photoPreview}
                      alt="Submitted evidence"
                      className="w-full h-40 object-cover"
                    />
                    <div className="bg-slate-50 py-1.5 px-3 text-[11px] text-slate-500 font-medium">
                      {ct.evidenceLabel}
                    </div>
                  </div>
                )}

                <div className="mt-6 p-4 rounded-xl bg-slate-50 border border-slate-200 text-left space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">{ct.complainantLabel}</span>
                    <span className="font-semibold text-slate-800">{citizenName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">{ct.whatsappAlertLabel}</span>
                    <span className="font-semibold text-emerald-600 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" /> +91 {citizenPhone}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">{ct.locationLabel}</span>
                    <span className="font-semibold text-slate-800 truncate max-w-[200px]">
                      {locationName}
                    </span>
                  </div>
                </div>

                <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                  <button
                    onClick={() => {
                      setSubmittedTicket(null);
                      setPhotoPreview(null);
                      setAudioUrl(null);
                      setDescription('');
                    }}
                    className="px-6 py-2.5 rounded-xl border border-slate-300 font-semibold text-slate-700 hover:bg-slate-100 transition text-sm cursor-pointer"
                  >
                    {ct.submitAnotherBtn}
                  </button>
                  <button
                    onClick={() => {
                      setActiveTab('track');
                      setTrackQuery(submittedTicket);
                    }}
                    className="px-6 py-2.5 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 transition text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {ct.trackProgressBtn}
                  </button>
                </div>
              </div>
            ) : (
              /* Grievance Submission Form */
              <form onSubmit={handleSubmitComplaint} className="space-y-4">
                {/* 1. Universal Ward / Area Selector */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-blue-600" />
                      {ct.step1Ward}
                    </label>
                    <span className="text-[11px] font-semibold text-blue-600">
                      {wards.length} {ct.wardsActive}
                    </span>
                  </div>

                  <div className="relative">
                    <select
                      value={selectedWardId}
                      onChange={(e) => setSelectedWardId(e.target.value)}
                      className="w-full h-12 pl-3.5 pr-10 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-semibold text-sm appearance-none cursor-pointer focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition"
                      required
                    >
                      {wards.map((ward) => (
                        <option key={ward.id} value={ward.id}>
                          {ward.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                  </div>

                  {/* Ward Incharge hint */}
                  {selectedWardObj?.incharge_name && (
                    <p className="text-[11px] text-slate-500 mt-2 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      {ct.wardIncharge} <strong className="text-slate-700">{selectedWardObj.incharge_name}</strong>
                    </p>
                  )}
                </div>

                {/* 2. Issue Category Touchpads */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-2">
                    {ct.step2Category}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {categories.map((cfg) => {
                      const Icon = cfg.icon;
                      const isSelected = category === cfg.key;
                      return (
                        <button
                          key={cfg.key}
                          type="button"
                          onClick={() => setCategory(cfg.key)}
                          className={`p-3 rounded-xl border text-left transition flex flex-col justify-between h-20 cursor-pointer ${
                            isSelected
                              ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between w-full">
                            <div className={`p-1.5 rounded-lg ${cfg.bg}`}>
                              <Icon className={`w-4 h-4 ${cfg.color}`} />
                            </div>
                            {isSelected && (
                              <div className="w-4 h-4 rounded-full bg-blue-600 text-white flex items-center justify-center">
                                <Check className="w-2.5 h-2.5" />
                              </div>
                            )}
                          </div>
                          <span
                            className={`text-xs font-bold leading-tight ${
                              isSelected ? 'text-blue-900' : 'text-slate-700'
                            }`}
                          >
                            {cfg.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Live Location Card */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Navigation className="w-4 h-4 text-blue-600" />
                      {ct.step3Location}
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowLocationModal(true)}
                      className="text-xs font-bold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                    >
                      {ct.changeSearch}
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                        <MapPin className="w-5 h-5" />
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {gpsLoading ? ct.detectingGps : locationName || ct.detectingAddress}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : ct.waitingGps}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={requestGpsLocation}
                      disabled={gpsLoading}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 shrink-0 flex items-center gap-1 transition cursor-pointer"
                    >
                      <RotateCcw className={`w-3.5 h-3.5 text-blue-600 ${gpsLoading ? 'animate-spin' : ''}`} />
                      <span>{ct.gpsButton}</span>
                    </button>
                  </div>
                </div>

                {/* 4. Issue Evidence (Camera + Voice Note) */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                    {ct.step4Evidence}
                  </label>

                  {/* Photo Capture */}
                  <div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoCapture}
                      className="hidden"
                    />

                    {photoPreview ? (
                      <div className="relative rounded-xl overflow-hidden border border-slate-200">
                        <img
                          src={photoPreview}
                          alt="Captured preview"
                          className="w-full h-48 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setPhotoPreview(null)}
                          className="absolute top-2 right-2 p-1.5 rounded-full bg-black/60 text-white hover:bg-black/80 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <div className="absolute bottom-2 left-2 bg-black/60 text-white text-[11px] px-2 py-0.5 rounded font-medium">
                          {ct.photoAttached}
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isCompressing}
                        className="w-full py-4 border-2 border-dashed border-blue-300 rounded-xl bg-blue-50/50 hover:bg-blue-50 text-blue-700 flex flex-col items-center justify-center gap-1 transition cursor-pointer"
                      >
                        <Camera className="w-7 h-7 text-blue-600" />
                        <span className="text-sm font-bold">
                          {isCompressing ? ct.compressingPhoto : ct.takePhoto}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {ct.photoHint}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Voice Note Audio Pill */}
                  <div className="pt-1">
                    {audioUrl ? (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <Volume2 className="w-5 h-5 text-blue-600 shrink-0" />
                          <audio src={audioUrl} controls className="h-8 max-w-[200px]" />
                        </div>
                        <button
                          type="button"
                          onClick={clearRecording}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition"
                          title="Delete Recording"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={isRecording ? stopRecording : startRecording}
                        className={`w-full py-2.5 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                          isRecording
                            ? 'bg-red-50 border-red-300 text-red-700 animate-pulse'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isRecording ? (
                          <>
                            <MicOff className="w-4 h-4 text-red-600" />
                            <span>{ct.recordingVoice}</span>
                          </>
                        ) : (
                          <>
                            <Mic className="w-4 h-4 text-blue-600" />
                            <span>{ct.recordVoice}</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Optional short description */}
                  <div className="pt-1">
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder={ct.detailsPlaceholder}
                      rows={2}
                      className="w-full p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {/* 5. Citizen Details */}
                <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      {ct.step5Citizen}
                    </label>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {ct.whatsappUpdatesBadge}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div>
                      <input
                        type="text"
                        value={citizenName}
                        onChange={(e) => setCitizenName(e.target.value)}
                        placeholder={ct.namePlaceholder}
                        className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-medium text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                      />
                    </div>

                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">
                          +91
                        </div>
                        <input
                          type="tel"
                          value={citizenPhone}
                          onChange={(e) => {
                            const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                            setCitizenPhone(val);
                            setOtpVerified(false);
                            setOtpSent(false);
                            setOtpCode('');
                            setOtpError(null);
                          }}
                          maxLength={10}
                          placeholder={ct.phonePlaceholder}
                          className="w-full h-11 pl-12 pr-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 font-mono font-medium text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                          required
                        />
                      </div>

                      {otpVerified ? (
                        <div className="h-11 px-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold flex items-center gap-1.5 shrink-0">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span className="hidden sm:inline">{otpT.verifiedBadge}</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSendCitizenOtp}
                          disabled={otpLoading || citizenPhone.replace(/\D/g, '').length !== 10 || otpCooldown > 0}
                          className="h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold transition shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          {otpLoading
                            ? '...'
                            : otpCooldown > 0
                            ? `${otpT.resendIn} ${otpCooldown}s`
                            : otpT.sendOtp}
                        </button>
                      )}
                    </div>

                    {otpSent && !otpVerified && (
                      <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2 animate-in fade-in">
                        <p className="text-[11px] font-semibold text-blue-800">{otpT.sentHint}</p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={otpCode}
                            onChange={(e) => {
                              setOtpCode(e.target.value.replace(/\D/g, ''));
                              setOtpError(null);
                            }}
                            placeholder={otpT.enterOtp}
                            className="flex-1 h-10 px-3 rounded-xl bg-white border border-blue-200 text-center font-mono text-sm font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyCitizenOtp}
                            disabled={otpLoading || otpCode.length < 6}
                            className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition shrink-0 cursor-pointer"
                          >
                            {otpT.verifyBtn}
                          </button>
                        </div>
                      </div>
                    )}

                    {otpError && (
                      <p className="text-xs font-semibold text-red-600 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{otpError}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Big Submit CTA */}
                <button
                  type="submit"
                  disabled={isSubmitting || !otpVerified}
                  className="w-full py-4 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-base shadow-lg shadow-blue-500/25 flex flex-col items-center justify-center transition disabled:opacity-50 cursor-pointer active:scale-98"
                >
                  <span className="flex items-center gap-2">
                    <Send className="w-5 h-5" />
                    {isSubmitting ? ct.submittingBtn : ct.submitBtn}
                  </span>
                  <span className="text-[11px] font-normal text-blue-100 mt-0.5">
                    {ct.submitSubtitle}
                  </span>
                </button>
              </form>
            )}
          </div>
        )}

        {/* Tab 2: Track Grievance Status */}
        {activeTab === 'track' && (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 mb-2">
                {ct.trackTitle}
              </h3>
              <form onSubmit={handleTrackComplaint} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={trackQuery}
                    onChange={(e) => setTrackQuery(e.target.value)}
                    placeholder={ct.trackPlaceholder}
                    className="w-full h-11 pl-9 pr-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={trackLoading}
                  className="h-11 px-5 rounded-xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 transition cursor-pointer"
                >
                  {trackLoading ? ct.searchingBtn : ct.trackSearchBtn}
                </button>
              </form>
            </div>

            {/* Results List */}
            {hasSearched && (
              <div className="space-y-4">
                {trackedComplaints.length === 0 ? (
                  <div className="bg-white rounded-2xl p-8 border border-slate-200 text-center text-slate-500 text-sm">
                    {ct.noComplaintsFound}
                  </div>
                ) : (
                  trackedComplaints.map((item) => {
                    const statusText =
                      item.status === 'NEW'
                        ? ct.statusNew
                        : item.status === 'ASSIGNED'
                        ? ct.statusAssigned
                        : item.status === 'IN_PROGRESS'
                        ? ct.statusInProgress
                        : item.status === 'PENDING_APPROVAL'
                        ? ct.statusPendingApproval
                        : ct.statusResolved;

                    const isAssigned = ['ASSIGNED', 'IN_PROGRESS', 'PENDING_APPROVAL', 'RESOLVED'].includes(item.status);
                    const isInProgress = ['IN_PROGRESS', 'PENDING_APPROVAL', 'RESOLVED'].includes(item.status);
                    const isPendingApproval = ['PENDING_APPROVAL', 'RESOLVED'].includes(item.status);
                    const isResolved = item.status === 'RESOLVED';

                    // Tenopilot-Style 5-Stage Live Milestones (colors matched to stage cards)
                    const milestones = [
                      {
                        stepNumber: 1,
                        title: ct.milestone1Title,
                        desc: ct.milestone1Desc,
                        timestamp: item.created_at,
                        status: item.status === 'NEW' ? 'active' : 'completed',
                        icon: FileText,
                        nodeActiveClass: 'bg-blue-600 text-white ring-4 ring-blue-100 shadow-md animate-pulse',
                        nodeCompletedClass: 'bg-blue-600 text-white ring-4 ring-blue-50 shadow-xs',
                        activeTitleClass: 'text-blue-900 font-extrabold',
                        activeBadgeClass: 'bg-blue-100 text-blue-700',
                      },
                      {
                        stepNumber: 2,
                        title: ct.milestone2Title,
                        desc: isAssigned
                          ? (item as any).assigned_staff?.full_name
                            ? `${ct.volunteerAssignedLabel} ${(item as any).assigned_staff.full_name}`
                            : item.ward?.name
                            ? formatWardDisplay(item.ward.ward_number, item.ward.name, lang)
                            : ct.milestone2Desc
                          : ct.milestone2Desc,
                        timestamp: item.assigned_at,
                        status: isAssigned
                          ? item.status === 'ASSIGNED'
                            ? 'active'
                            : 'completed'
                          : 'pending',
                        icon: UserCheck,
                        nodeActiveClass: 'bg-fuchsia-600 text-white ring-4 ring-fuchsia-100 shadow-md animate-pulse',
                        nodeCompletedClass: 'bg-fuchsia-600 text-white ring-4 ring-fuchsia-50 shadow-xs',
                        activeTitleClass: 'text-fuchsia-900 font-extrabold',
                        activeBadgeClass: 'bg-fuchsia-100 text-fuchsia-700',
                      },
                      {
                        stepNumber: 3,
                        title: ct.milestone3Title,
                        desc: ct.milestone3Desc,
                        timestamp: item.work_started_at,
                        status: isInProgress
                          ? item.status === 'IN_PROGRESS'
                            ? 'active'
                            : 'completed'
                          : 'pending',
                        icon: Wrench,
                        nodeActiveClass: 'bg-amber-500 text-white ring-4 ring-amber-100 shadow-md animate-pulse',
                        nodeCompletedClass: 'bg-amber-500 text-white ring-4 ring-amber-50 shadow-xs',
                        activeTitleClass: 'text-amber-900 font-extrabold',
                        activeBadgeClass: 'bg-amber-100 text-amber-800',
                      },
                      {
                        stepNumber: 4,
                        title: ct.milestone4Title,
                        desc: ct.milestone4Desc,
                        timestamp: item.submitted_for_approval_at,
                        status: isPendingApproval
                          ? item.status === 'PENDING_APPROVAL'
                            ? 'active'
                            : 'completed'
                          : 'pending',
                        icon: ShieldCheck,
                        nodeActiveClass: 'bg-purple-600 text-white ring-4 ring-purple-100 shadow-md animate-pulse',
                        nodeCompletedClass: 'bg-purple-600 text-white ring-4 ring-purple-50 shadow-xs',
                        activeTitleClass: 'text-purple-900 font-extrabold',
                        activeBadgeClass: 'bg-purple-100 text-purple-700',
                      },
                      {
                        stepNumber: 5,
                        title: ct.milestone5Title,
                        desc: ct.milestone5Desc,
                        timestamp: item.resolved_at,
                        status: isResolved ? 'completed' : 'pending',
                        icon: CheckCircle2,
                        nodeActiveClass: 'bg-emerald-600 text-white ring-4 ring-emerald-100 shadow-md animate-pulse',
                        nodeCompletedClass: 'bg-emerald-600 text-white ring-4 ring-emerald-50 shadow-xs',
                        activeTitleClass: 'text-emerald-900 font-extrabold',
                        activeBadgeClass: 'bg-emerald-100 text-emerald-700',
                      },
                    ];

                    return (
                      <div
                        key={item.id}
                        className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-xs space-y-5"
                      >
                        {/* Header: Ticket ID & Status Badge */}
                        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-black text-blue-600 text-lg tracking-tight">
                                {item.ticket_number}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-extrabold uppercase tracking-wide ${fitTextClass(getTrackCategoryLabel(item.category))}`}>
                                {getTrackCategoryLabel(item.category)}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                              {ct.lodgedLabel} {formatDateTime(item.created_at)}
                            </p>
                          </div>

                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 shadow-2xs ${
                              item.status === 'RESOLVED'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 ring-2 ring-emerald-100/70'
                                : item.status === 'ASSIGNED'
                                ? 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200'
                                : item.status === 'IN_PROGRESS'
                                ? 'bg-amber-50 text-amber-800 border-amber-200 ring-2 ring-amber-100/70'
                                : item.status === 'PENDING_APPROVAL'
                                ? 'bg-purple-50 text-purple-800 border-purple-200'
                                : 'bg-blue-50 text-blue-800 border-blue-200'
                            }`}
                          >
                            {item.status === 'RESOLVED' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                            {item.status === 'IN_PROGRESS' && (
                              <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
                              </span>
                            )}
                            {statusText}
                          </span>
                        </div>

                        {/* Location Details Pill */}
                        <div className="p-3 bg-slate-50/90 rounded-2xl border border-slate-100 text-xs text-slate-700 flex items-start gap-2.5">
                          <div className="w-6 h-6 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                            <MapPin className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 truncate">
                              {item.location_address || 'Constituency Location'}
                            </p>
                            {item.ward?.name && (
                              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                {formatWardDisplay(item.ward.ward_number, item.ward.name, lang)}
                              </p>
                            )}
                            {item.description && (
                              <p className="text-[11px] text-slate-600 mt-1 italic border-t border-slate-200/60 pt-1 line-clamp-2">
                                &quot;{item.description}&quot;
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Tenopilot-Style Vertical Milestone Timeline */}
                        <div className="pt-1">
                          <div className="flex items-center justify-between mb-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                              {ct.timelineTitle}
                            </h4>
                          </div>

                          <div className="relative space-y-6 before:absolute before:left-[13px] before:top-3.5 before:bottom-3.5 before:w-0.5 before:bg-slate-200">
                            {milestones.map((m) => {
                              const IconComponent = m.icon;
                              const isCompleted = m.status === 'completed';
                              const isActive = m.status === 'active';

                              return (
                                <div key={m.stepNumber} className="relative flex items-start gap-3.5">
                                  {/* Milestone Circular Node (in-flow so text never overlaps) */}
                                  <div
                                    className={`relative w-7 h-7 rounded-full flex items-center justify-center shrink-0 z-10 transition-all mt-0.5 ${
                                      isCompleted
                                        ? m.nodeCompletedClass
                                        : isActive
                                        ? m.nodeActiveClass
                                        : 'bg-white border-2 border-slate-300 text-slate-300'
                                    }`}
                                  >
                                    {isCompleted ? (
                                      <Check className="w-4 h-4 stroke-[3]" />
                                    ) : (
                                      <IconComponent className="w-3.5 h-3.5" />
                                    )}
                                  </div>

                                  {/* Milestone Content */}
                                  <div className="flex-1 min-w-0 pt-0.5">
                                    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                                      <span
                                        className={`font-bold ${fitTextClass(m.title)} ${
                                          isActive
                                            ? m.activeTitleClass
                                            : isCompleted
                                            ? 'text-slate-900'
                                            : 'text-slate-400'
                                        }`}
                                      >
                                        {m.title}
                                      </span>

                                      {isActive && (
                                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider animate-pulse shrink-0 ${m.activeBadgeClass}`}>
                                          {ct.stepCurrent}
                                        </span>
                                      )}
                                      {isCompleted && m.timestamp && (
                                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                          {formatDateTime(m.timestamp)}
                                        </span>
                                      )}
                                    </div>

                                    <p
                                      className={`text-[11px] mt-0.5 leading-relaxed ${
                                        isActive
                                          ? 'text-slate-700 font-medium'
                                          : isCompleted
                                          ? 'text-slate-500'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {m.desc}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Photographic Proof: Before & After Evidence */}
                        <div className="pt-3 border-t border-slate-100">
                          <div className="grid grid-cols-2 gap-3">
                            {/* Citizen Evidence (Before) */}
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block truncate">
                                {ct.evidenceBeforeTitle}
                              </span>
                              {item.before_photo_url ? (
                                <div
                                  onClick={() => setPreviewImage(item.before_photo_url)}
                                  className="relative group rounded-2xl overflow-hidden border border-slate-200 cursor-pointer aspect-4/3 bg-slate-100 shadow-2xs"
                                >
                                  <img
                                    src={item.before_photo_url}
                                    alt="Citizen Evidence"
                                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                  />
                                  <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                                    <Maximize2 className="w-5 h-5 drop-shadow" />
                                  </div>
                                  <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/60 text-white text-[9px] font-bold backdrop-blur-xs">
                                    BEFORE
                                  </span>
                                </div>
                              ) : (
                                <div className="rounded-2xl border border-dashed border-slate-200 aspect-4/3 flex items-center justify-center text-slate-400 text-xs">
                                  No photo
                                </div>
                              )}
                            </div>

                            {/* Volunteer Resolution (After) */}
                            <div className="space-y-1">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block truncate">
                                {ct.evidenceAfterTitle}
                              </span>
                              {item.after_photo_url ? (
                                <div
                                  onClick={() => setPreviewImage(item.after_photo_url || null)}
                                  className="relative group rounded-2xl overflow-hidden border border-emerald-300 ring-2 ring-emerald-100 cursor-pointer aspect-4/3 bg-emerald-50 shadow-2xs"
                                >
                                  <img
                                    src={item.after_photo_url}
                                    alt="Resolved Work"
                                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                                  />
                                  <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white">
                                    <Maximize2 className="w-5 h-5 drop-shadow" />
                                  </div>
                                  <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[9px] font-bold backdrop-blur-xs">
                                    VERIFIED AFTER ✓
                                  </span>
                                </div>
                              ) : (
                                <div className="rounded-2xl border border-dashed border-slate-200 aspect-4/3 flex flex-col items-center justify-center text-slate-400 text-center p-2.5 bg-slate-50/70">
                                  <Clock className="w-4 h-4 mb-1 text-slate-300" />
                                  <span className="text-[10px] font-medium leading-tight text-slate-400">
                                    {item.status === 'RESOLVED' ? 'Resolution recorded' : ct.statusInProgress}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Rejection Notice if any */}
                        {item.rejection_reason && (
                          <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs text-red-800 space-y-1">
                            <p className="font-bold">{ct.rejectionNotice}</p>
                            <p className="text-[11px] text-red-700 leading-relaxed">{item.rejection_reason}</p>
                          </div>
                        )}

                        {/* Official Resolution Poster Action (if resolved) */}
                        {item.poster_url && (
                          <a
                            href={item.poster_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition shadow-xs"
                          >
                            <Sparkles className="w-4 h-4 text-emerald-200" />
                            <span>{ct.viewPosterBtn}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {/* Direct WhatsApp Camp Office Assistance */}
                        <a
                          href={`https://wa.me/919206651295?text=${encodeURIComponent(
                            `Namaskaram, I am tracking my grievance #${item.ticket_number} (${item.category}). Could I please get an update?`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-2.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition text-center"
                        >
                          <MessageSquare className="w-4 h-4 text-emerald-600" />
                          <span>{ct.callHelpdeskBtn}</span>
                        </a>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* Lightbox Modal for Fullscreen Photo View */}
        {previewImage && (
          <div
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPreviewImage(null)}
          >
            <div className="relative max-w-lg w-full max-h-[85vh] flex flex-col items-center">
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="absolute -top-11 right-0 text-white hover:text-slate-200 p-1.5 bg-white/10 hover:bg-white/20 rounded-full transition"
              >
                <X className="w-6 h-6" />
              </button>
              <img
                src={previewImage}
                alt="Enlarged Evidence"
                className="max-h-[80vh] w-auto object-contain rounded-2xl shadow-2xl border border-white/10"
              />
            </div>
          </div>
        )}
        {/* Install PWA App Button (Respects selected top-bar language) */}
        <div className="mt-6 mb-4">
          <PwaInstallButton lang={lang} />
        </div>
      </main>
    </div>
  );
}
