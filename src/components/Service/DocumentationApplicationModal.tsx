import React, { useState, useEffect, useRef } from "react";
import {
  X,
  FileText,
  UploadCloud,
  CheckCircle2,
  User,
  MessageCircle,
  Trash2,
  ShieldCheck,
  AlertCircle,
  Loader2,
  BadgeCheck,
} from "lucide-react";
import ReactCountryFlag from "react-country-flag";
import { COUNTRY_CODES, isoToFlag } from "../../utils/countrycodes";
import {
  type DocumentationServiceOption,
  DEFAULT_DOCUMENTATION_SERVICES,
} from "./documentationConfig";

const DOC_DEPARTMENT_WHATSAPP = "9779851420882";
const DOC_DEPARTMENT_PHONE = "9851420882";
const DOC_DEPARTMENT_EMAIL = "dev.triphimalayatt@gmail.com";
const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB per file
const ALLOWED_EXTENSIONS = ["png", "jpeg", "jpg", "pdf"];
const ALLOWED_MIME_TYPES = ["image/png", "image/jpeg", "application/pdf"];

export interface DocumentationApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  preselectedDocumentId?: number | string;
  preselectedDocumentTitle?: string;
  availableServices?: DocumentationServiceOption[];
}

interface FormState {
  serviceId: number | string;
  fullName: string;
  gender: string;
  address: string;
  phoneCode: string;
  phone: string;
  email: string;
  purpose: string;
  documents: File[];
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isAllowedFile(file: File): boolean {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  const validExt = ALLOWED_EXTENSIONS.includes(ext);
  const validMime = !file.type || ALLOWED_MIME_TYPES.includes(file.type.toLowerCase());
  return validExt && validMime;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

export const DocumentationApplicationModal: React.FC<DocumentationApplicationModalProps> = ({
  isOpen,
  onClose,
  preselectedDocumentId,
  preselectedDocumentTitle,
  availableServices = DEFAULT_DOCUMENTATION_SERVICES,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [formData, setFormData] = useState<FormState>({
    serviceId: preselectedDocumentId || availableServices[0]?.id || 1,
    fullName: "",
    gender: "",
    address: "",
    phoneCode: "+977",
    phone: "",
    email: "",
    purpose: "",
    documents: [],
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [emailStatus, setEmailStatus] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  const [lastWhatsappUrl, setLastWhatsappUrl] = useState("");

  useEffect(() => {
    if (isOpen) {
      setFormErrors({});
      setIsSubmitted(false);
      setEmailStatus("idle");
      setLastWhatsappUrl("");

      if (preselectedDocumentId || preselectedDocumentTitle) {
        const matched = availableServices.find(
          (s) =>
            (preselectedDocumentId !== undefined &&
              String(s.id) === String(preselectedDocumentId)) ||
            (preselectedDocumentTitle &&
              s.title.toLowerCase() === preselectedDocumentTitle.toLowerCase())
        );
        if (matched) {
          setFormData((prev) => ({ ...prev, serviceId: matched.id }));
        }
      }
    }
  }, [isOpen, preselectedDocumentId, preselectedDocumentTitle, availableServices]);

  if (!isOpen) return null;

  const activeService =
    availableServices.find((s) => String(s.id) === String(formData.serviceId)) ||
    availableServices[0];

  const cardTitle =
    preselectedDocumentTitle &&
    (!activeService ||
      (preselectedDocumentId !== undefined &&
        String(activeService.id) === String(preselectedDocumentId)))
      ? preselectedDocumentTitle
      : activeService?.title || "Documentation Service";

  const cardSubtitle = activeService?.subtitle || "Official documentation processing & assistance";

  const inputBaseClass =
    "w-full px-3 py-2 bg-white border rounded-xl text-xs sm:text-sm font-semibold text-[#200B3B] placeholder:text-xs placeholder:text-gray-400 placeholder:font-normal focus:outline-none transition-all";
  const inputNormalClass =
    "border-gray-200 focus:border-[#E91E63] focus:ring-2 focus:ring-pink-100";
  const inputErrorClass =
    "border-rose-400 bg-rose-50/20 focus:border-rose-500 focus:ring-2 focus:ring-rose-100 ring-2 ring-rose-200";

  const clearError = (key: string) => {
    if (formErrors[key]) {
      setFormErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleFieldChange = (field: keyof FormState, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    clearError(field);
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    if (selected.length === 0) return;

    const validFiles: File[] = [];
    const errors: string[] = [];

    for (const file of selected) {
      if (!isAllowedFile(file)) {
        errors.push(`"${file.name}" must be PNG, JPEG, JPG, or PDF.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        errors.push(`"${file.name}" exceeds the 2 MB size limit.`);
        continue;
      }
      const alreadyAdded = formData.documents.some(
        (existing) => existing.name === file.name && existing.size === file.size
      );
      if (!alreadyAdded) {
        validFiles.push(file);
      }
    }

    if (validFiles.length > 0) {
      setFormData((prev) => ({
        ...prev,
        documents: [...prev.documents, ...validFiles],
      }));
    }

    if (errors.length > 0) {
      setFormErrors((prev) => ({ ...prev, documents: errors.join(" ") }));
    } else {
      clearError("documents");
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveFile = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      documents: prev.documents.filter((_, i) => i !== index),
    }));
    clearError("documents");
  };

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (!formData.fullName.trim()) {
      errors.fullName = "Name is required.";
    }
    if (!formData.gender.trim()) {
      errors.gender = "Gender is required.";
    }
    if (!formData.address.trim()) {
      errors.address = "Address is required.";
    }
    if (!formData.phone.trim()) {
      errors.phone = "Phone No. is required.";
    } else if (formData.phone.replace(/\D/g, "").length < 6) {
      errors.phone = "Please enter a valid phone number.";
    }
    if (formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(formData.email.trim())) {
      errors.email = "Please enter a valid email address.";
    }
    if (formData.documents.length === 0) {
      errors.documents = "Please upload at least one document (PNG, JPEG, JPG, or PDF up to 2 MB).";
    } else {
      for (const file of formData.documents) {
        if (!isAllowedFile(file)) {
          errors.documents = `"${file.name}" must be PNG, JPEG, JPG, or PDF.`;
          break;
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          errors.documents = `"${file.name}" exceeds the 2 MB size limit.`;
          break;
        }
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const dispatchDocumentationEmail = async (fullPhone: string) => {
    setEmailStatus("sending");
    try {
      const attachments = await Promise.all(
        formData.documents.map(async (file) => ({
          filename: file.name,
          contentType:
            file.type ||
            (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg"),
          contentBase64: await fileToBase64(file),
        }))
      );

      const messageLines = [
        `Documentation Service: ${cardTitle}`,
        `Details: ${cardSubtitle}`,
        `Gender: ${formData.gender}`,
        `Address: ${formData.address.trim()}`,
        formData.purpose.trim() ? `Purpose of Application: ${formData.purpose.trim()}` : null,
        `Uploaded Documents (${formData.documents.length}): ${formData.documents
          .map((f) => `${f.name} (${formatFileSize(f.size)})`)
          .join(", ")}`,
      ].filter(Boolean);

      const payload = {
        formType: "documentation",
        fullName: formData.fullName.trim(),
        gender: formData.gender,
        address: formData.address.trim(),
        phone: fullPhone,
        email: formData.email.trim(),
        serviceOrDepartment: cardTitle,
        selectedDocument: cardTitle,
        documentDetails: cardSubtitle,
        purpose: formData.purpose.trim(),
        message: messageLines.join("\n"),
        teamEmail: DOC_DEPARTMENT_EMAIL,
        teamPhone: DOC_DEPARTMENT_PHONE,
        attachments,
      };

      const endpoints = [
        "/api/send-email",
        "/send-email.php",
        "https://triphimalaya.com.np/send-email.php",
      ];

      for (const url of endpoints) {
        try {
          const response = await fetch(url, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify(payload),
          });
          if (response.ok) {
            const contentType = response.headers.get("content-type") || "";
            if (contentType.includes("application/json")) {
              const data = await response.json();
              if (data && data.success !== false) {
                setEmailStatus("sent");
                return;
              }
            }
          }
        } catch {
          // Try next endpoint fallback
        }
      }
      setEmailStatus("failed");
    } catch {
      setEmailStatus("failed");
    }
  };

  const handleProcessNow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    const fullPhone = `${formData.phoneCode} ${formData.phone.trim()}`;
    const docListText = formData.documents
      .map((f, idx) => `${idx + 1}. ${f.name} (${formatFileSize(f.size)})`)
      .join("\n");

    const whatsappLines = [
      `*Documentation Application - Trip Himalaya*`,
      ``,
      `*Selected Documentation:* ${cardTitle}`,
      `*Details:* ${cardSubtitle}`,
      ``,
      `*Applicant Information:*`,
      `• Name: ${formData.fullName.trim()}`,
      `• Gender: ${formData.gender}`,
      `• Address: ${formData.address.trim()}`,
      `• Phone No.: ${fullPhone}`,
      formData.email.trim() ? `• Email: ${formData.email.trim()}` : null,
      formData.purpose.trim() ? `• Purpose of Application: ${formData.purpose.trim()}` : null,
      ``,
      `*Documents (${formData.documents.length}):*`,
      docListText,
      ``,
      `_(All details and document files have also been sent to ${DOC_DEPARTMENT_EMAIL}.)_`,
    ].filter((line): line is string => line !== null);

    const whatsappUrl = `https://wa.me/${DOC_DEPARTMENT_WHATSAPP}?text=${encodeURIComponent(
      whatsappLines.join("\n")
    )}`;

    setLastWhatsappUrl(whatsappUrl);
    setIsSubmitted(true);

    // 1. Parallel: Send all information and documents to documentation department email
    void dispatchDocumentationEmail(fullPhone);

    // 2. Redirect to documentation department WhatsApp number synchronously on user click
    window.open(whatsappUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="print:hidden fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm overflow-y-auto animate-in fade-in duration-200">
      <div
        className="bg-white w-full max-w-xl rounded-3xl shadow-2xl border border-gray-100 overflow-hidden my-3 sm:my-6 flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ── MODAL TOP HEADER ── */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#200B3B] via-[#3B145C] to-[#200B3B] text-white flex items-center justify-between border-b border-white/10 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center flex-shrink-0 shadow-inner">
              <ShieldCheck size={20} className="text-[#FF4FA3]" />
            </div>
            <div>
              <span className="text-[9px] font-black uppercase tracking-[0.2em] text-[#FF4FA3] block">
                {isSubmitted ? "Submission Confirmed" : "Official Documentation Application"}
              </span>
              <h3 className="text-sm sm:text-base font-black tracking-tight leading-tight text-white">
                {cardTitle}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/25 border border-white/15 flex items-center justify-center text-white transition-all cursor-pointer hover:rotate-90"
          >
            <X size={16} />
          </button>
        </div>

        {/* ── SELECTED DOCUMENTATION SUMMARY BAR ── */}
        {!isSubmitted && (
          <div className="bg-[#FAF7FD] px-5 py-2.5 border-b border-purple-100/70 flex flex-wrap items-center justify-between gap-2 text-xs flex-shrink-0">
            <div className="flex items-center gap-2 font-bold text-[#200B3B] flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-[#E91E63] text-white text-[10px] uppercase tracking-wider font-black">
                Selected
              </span>
              <span className="text-xs">{cardTitle}</span>
              <span className="text-gray-300">•</span>
              <span className="text-gray-600 font-semibold text-xs">{cardSubtitle}</span>
            </div>
          </div>
        )}

        {/* ── MODAL BODY SCROLLABLE ── */}
        <div className="p-4 sm:p-5 overflow-y-auto">
          {isSubmitted ? (
            <div className="space-y-4 text-center animate-in fade-in zoom-in-95 duration-200">
              <div className="space-y-1.5 pt-0.5">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl text-white mb-0.5 shadow-md ring-4 bg-gradient-to-tr from-emerald-500 to-teal-400 shadow-emerald-500/20 ring-emerald-50">
                  <CheckCircle2 size={26} className="stroke-[2.5]" />
                </div>
                <div>
                  <span className="px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                    Application Processed
                  </span>
                </div>
                <div className="flex items-center justify-center gap-1.5">
                  <h4 className="text-base sm:text-lg font-black text-[#1A0B2E] tracking-tight">
                    Thank you, {formData.fullName}!
                  </h4>
                  <BadgeCheck size={18} className="text-emerald-600 flex-shrink-0" />
                </div>
                <p className="text-xs text-slate-500">
                  Your documentation details have been forwarded to our Documentation Department via WhatsApp and email.
                </p>
              </div>

              <div className="bg-gray-50/90 border border-gray-200/80 rounded-2xl p-4 text-left text-xs space-y-2">
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500 font-semibold">Documentation:</span>
                  <span className="font-bold text-[#200B3B] text-right">{cardTitle}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500 font-semibold">Applicant:</span>
                  <span className="font-bold text-[#200B3B]">{formData.fullName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500 font-semibold">Documents:</span>
                  <span className="font-bold text-[#200B3B]">{formData.documents.length} file(s)</span>
                </div>
                <div className="flex justify-between items-center gap-2 pt-2 border-t border-gray-200">
                  <span className="text-gray-500 font-semibold">Email Status:</span>
                  {emailStatus === "sending" && (
                    <span className="inline-flex items-center gap-1 text-[#3B145C] font-bold">
                      <Loader2 size={13} className="animate-spin" /> Sending to {DOC_DEPARTMENT_EMAIL}...
                    </span>
                  )}
                  {emailStatus === "sent" && (
                    <span className="text-emerald-600 font-bold">Sent to {DOC_DEPARTMENT_EMAIL}</span>
                  )}
                  {emailStatus === "failed" && (
                    <span className="text-amber-600 font-bold">
                      Could not send email automatically — please share in WhatsApp
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                <a
                  href={lastWhatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#25D366] hover:bg-emerald-600 text-white text-xs sm:text-sm font-black shadow-md transition-all"
                >
                  <MessageCircle size={16} />
                  <span>Open WhatsApp Again</span>
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl border border-gray-200 text-gray-700 hover:bg-gray-100 text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleProcessNow} noValidate className="space-y-4">
              {!preselectedDocumentId && !preselectedDocumentTitle && (
                <div className="bg-gray-50/70 rounded-2xl p-3.5 sm:p-4 border border-gray-100">
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Documentation Service <span className="text-[#E91E63]">*</span>
                  </label>
                  <select
                    value={formData.serviceId}
                    onChange={(e) => handleFieldChange("serviceId", e.target.value)}
                    className={`${inputBaseClass} ${inputNormalClass}`}
                  >
                    {availableServices.map((svc) => (
                      <option key={svc.id} value={svc.id}>
                        {svc.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* ── SECTION 1: APPLICANT DETAILS ── */}
              <div className="bg-gray-50/70 rounded-2xl p-3.5 sm:p-4 border border-gray-100 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-200/60 text-[#200B3B]">
                  <div className="w-6 h-6 rounded-lg bg-pink-100 text-[#E91E63] flex items-center justify-center flex-shrink-0">
                    <User size={13} />
                  </div>
                  <h4 className="text-xs font-black uppercase tracking-wider">
                    1. Applicant Details
                  </h4>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Name * */}
                  <div>
                    <label htmlFor="doc-fullName" className="block text-xs font-bold text-gray-700 mb-1">
                      Name <span className="text-[#E91E63]">*</span>
                    </label>
                    <input
                      id="doc-fullName"
                      type="text"
                      value={formData.fullName}
                      onChange={(e) => handleFieldChange("fullName", e.target.value)}
                      placeholder="Ram Bahadur Thapa"
                      className={`${inputBaseClass} ${
                        formErrors.fullName ? inputErrorClass : inputNormalClass
                      }`}
                    />
                    {formErrors.fullName && (
                      <p className="flex items-center gap-1 text-[11px] text-rose-500 font-medium mt-1">
                        <AlertCircle size={12} className="flex-shrink-0" />
                        <span>{formErrors.fullName}</span>
                      </p>
                    )}
                  </div>

                  {/* Gender * */}
                  <div>
                    <label htmlFor="doc-gender" className="block text-xs font-bold text-gray-700 mb-1">
                      Gender <span className="text-[#E91E63]">*</span>
                    </label>
                    <select
                      id="doc-gender"
                      value={formData.gender}
                      onChange={(e) => handleFieldChange("gender", e.target.value)}
                      className={`${inputBaseClass} ${
                        formErrors.gender ? inputErrorClass : inputNormalClass
                      }`}
                    >
                      <option value="">Select gender</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                    {formErrors.gender && (
                      <p className="flex items-center gap-1 text-[11px] text-rose-500 font-medium mt-1">
                        <AlertCircle size={12} className="flex-shrink-0" />
                        <span>{formErrors.gender}</span>
                      </p>
                    )}
                  </div>

                  {/* Address * */}
                  <div className="sm:col-span-2">
                    <label htmlFor="doc-address" className="block text-xs font-bold text-gray-700 mb-1">
                      Address <span className="text-[#E91E63]">*</span>
                    </label>
                    <input
                      id="doc-address"
                      type="text"
                      value={formData.address}
                      onChange={(e) => handleFieldChange("address", e.target.value)}
                      placeholder="Kathmandu, Nepal"
                      className={`${inputBaseClass} ${
                        formErrors.address ? inputErrorClass : inputNormalClass
                      }`}
                    />
                    {formErrors.address && (
                      <p className="flex items-center gap-1 text-[11px] text-rose-500 font-medium mt-1">
                        <AlertCircle size={12} className="flex-shrink-0" />
                        <span>{formErrors.address}</span>
                      </p>
                    )}
                  </div>

                  {/* Phone No. * */}
                  <div>
                    <label htmlFor="doc-phone" className="block text-xs font-bold text-gray-700 mb-1">
                      Phone No. <span className="text-[#E91E63]">*</span>
                    </label>
                    <div className="flex gap-1.5">
                      <div className="flex items-center border border-gray-200 rounded-xl bg-white px-2 shrink-0">
                        {(() => {
                          const selectedCountry = COUNTRY_CODES.find(
                            (c) => c.code === formData.phoneCode
                          );
                          return selectedCountry?.iso ? (
                            <ReactCountryFlag
                              countryCode={selectedCountry.iso}
                              svg
                              style={{ width: "16px", height: "12px" }}
                              className="mr-1 rounded-[2px]"
                            />
                          ) : (
                            <span className="mr-1 text-xs">{isoToFlag("NP")}</span>
                          );
                        })()}
                        <select
                          value={formData.phoneCode}
                          onChange={(e) => handleFieldChange("phoneCode", e.target.value)}
                          aria-label="Country code"
                          className="bg-transparent text-xs font-semibold text-[#200B3B] focus:outline-none py-2 pr-1 cursor-pointer"
                        >
                          {COUNTRY_CODES.map((c) => (
                            <option key={`${c.iso}-${c.code}`} value={c.code}>
                              {c.code}
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        id="doc-phone"
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => handleFieldChange("phone", e.target.value)}
                        placeholder="98XXXXXXXX"
                        className={`${inputBaseClass} ${
                          formErrors.phone ? inputErrorClass : inputNormalClass
                        }`}
                      />
                    </div>
                    {formErrors.phone && (
                      <p className="flex items-center gap-1 text-[11px] text-rose-500 font-medium mt-1">
                        <AlertCircle size={12} className="flex-shrink-0" />
                        <span>{formErrors.phone}</span>
                      </p>
                    )}
                  </div>

                  {/* Email (Optional — no * and no "optional" text) */}
                  <div>
                    <label htmlFor="doc-email" className="block text-xs font-bold text-gray-700 mb-1">
                      Email
                    </label>
                    <input
                      id="doc-email"
                      type="email"
                      value={formData.email}
                      onChange={(e) => handleFieldChange("email", e.target.value)}
                      placeholder="name@example.com"
                      className={`${inputBaseClass} ${
                        formErrors.email ? inputErrorClass : inputNormalClass
                      }`}
                    />
                    {formErrors.email && (
                      <p className="flex items-center gap-1 text-[11px] text-rose-500 font-medium mt-1">
                        <AlertCircle size={12} className="flex-shrink-0" />
                        <span>{formErrors.email}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* ── SECTION 2: DOCUMENTS & PURPOSE ── */}
              <div className="bg-gray-50/70 rounded-2xl p-3.5 sm:p-4 border border-gray-100 space-y-3">
                <div className="flex items-center gap-2 pb-2 border-b border-gray-200/60 text-[#200B3B]">
                  <div className="w-6 h-6 rounded-lg bg-pink-100 text-[#E91E63] flex items-center justify-center flex-shrink-0">
                    <FileText size={13} />
                  </div>
                  <h4 className="text-xs font-black uppercase tracking-wider">
                    2. Documents &amp; Purpose
                  </h4>
                </div>

                {/* Documents * */}
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Documents <span className="text-[#E91E63]">*</span>
                  </label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className={`rounded-xl border-2 border-dashed p-3.5 text-center cursor-pointer transition-all bg-white ${
                      formErrors.documents
                        ? "border-rose-400 bg-rose-50/30 hover:bg-rose-50/50"
                        : "border-gray-200 hover:border-[#E91E63] hover:bg-pink-50/20"
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      accept=".png,.jpeg,.jpg,.pdf,image/png,image/jpeg,application/pdf"
                      onChange={handleFilesSelected}
                      className="hidden"
                    />
                    <UploadCloud size={22} className="mx-auto text-[#E91E63] mb-1" />
                    <p className="text-xs font-bold text-[#200B3B]">
                      Click to select multiple documents
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      PNG, JPEG, JPG, PDF (Max 2 MB per file)
                    </p>
                  </div>

                  {formData.documents.length > 0 && (
                    <ul className="mt-2 space-y-1.5">
                      {formData.documents.map((file, idx) => (
                        <li
                          key={`${file.name}-${file.size}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText size={14} className="text-[#E91E63] shrink-0" />
                            <span className="font-semibold text-[#200B3B] truncate">
                              {file.name}
                            </span>
                            <span className="text-[10px] font-bold text-gray-500 shrink-0">
                              ({formatFileSize(file.size)})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveFile(idx)}
                            aria-label={`Remove ${file.name}`}
                            className="text-rose-500 hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 size={13} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  {formErrors.documents && (
                    <p className="flex items-center gap-1 text-[11px] text-rose-500 font-medium mt-1">
                      <AlertCircle size={12} className="flex-shrink-0" />
                      <span>{formErrors.documents}</span>
                    </p>
                  )}
                </div>

                {/* Purpose of application (Optional — no * and no "optional" text) */}
                <div>
                  <label htmlFor="doc-purpose" className="block text-xs font-bold text-gray-700 mb-1">
                    Purpose of application
                  </label>
                  <textarea
                    id="doc-purpose"
                    rows={2}
                    value={formData.purpose}
                    onChange={(e) => handleFieldChange("purpose", e.target.value)}
                    placeholder="Briefly describe the purpose of your application"
                    className={`${inputBaseClass} ${inputNormalClass} resize-none`}
                  />
                </div>
              </div>

              {/* ── FOOTER ACTIONS ── */}
              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm font-bold text-gray-600 hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#E91E63] to-[#C2185B] hover:from-[#D81B60] hover:to-[#AD1457] text-white text-xs sm:text-sm font-black shadow-lg shadow-pink-500/25 transition-all cursor-pointer"
                >
                  <MessageCircle size={16} />
                  <span>Process Now</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default DocumentationApplicationModal;
