import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { LayoutGroup, MotionConfig, motion } from 'framer-motion';
import { QuizMode, Topic, QuizSettings } from '../../types';
import { fetchTopics, fetchQuizData } from '../../services/apiService'; // Assuming this fetches general topics
import { v4 as uuidv4 } from 'uuid';
import { authApi } from '@/services/authApi';
import { normalizeExamType } from '@/services/billingService';

const PDF_IMPORT_API_BASE = (import.meta.env.VITE_PDF_API_BASE_URL || 'https://e-prep-server.onrender.com').replace(/\/+$/, '');

function uploadPdf(file: File, onProgress: (percent: number | null) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', PDF_IMPORT_API_BASE + '/api/upload-pdf');
    request.timeout = 120_000;
    request.upload.onprogress = event => onProgress(event.lengthComputable ? Math.round((event.loaded / event.total) * 100) : null);
    request.onerror = () => reject(new Error('network'));
    request.ontimeout = () => reject(new Error('timeout'));
    request.onload = () => {
      let payload: { contentId?: unknown } | null = null;
      try { payload = JSON.parse(request.responseText); } catch { /* Report a recoverable upload error below. */ }
      if (request.status < 200 || request.status >= 300 || typeof payload?.contentId !== 'string' || !payload.contentId) {
        reject(new Error('upload'));
        return;
      }
      resolve(payload.contentId);
    };
    const formData = new FormData();
    formData.append('pdf', file);
    request.send(formData);
  });
}

interface QuizSetupProps {
  onStartQuiz: (settings: QuizSettings) => void;
}

type QuizSelectOption = { value: string; label: string };

interface QuizSelectProps {
  id: string;
  value: string;
  placeholder: string;
  options: QuizSelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  busy?: boolean;
  className?: string;
  ariaLabel?: string;
}

interface QuizSourceOptionProps {
  label: string;
  description: string;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

const QuizSourceOption: React.FC<QuizSourceOptionProps> = ({ label, description, selected, disabled = false, onSelect }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onSelect}
    aria-pressed={selected}
    className={`quiz-source-option${selected ? ' is-selected' : ''}`}
  >
    {selected && <motion.span layoutId="quiz-source-selection" className="quiz-source-selection-indicator" aria-hidden="true" transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.8 }} />}
    <span className="quiz-source-option-copy">
      <span className="quiz-source-option-label">{label}</span>
      <span className="quiz-source-option-description">{description}</span>
    </span>
  </button>
);

const QuizSelect: React.FC<QuizSelectProps> = ({
  id,
  value,
  placeholder,
  options,
  onChange,
  disabled = false,
  busy = false,
  className = '',
  ariaLabel,
}) => {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const selectedIndex = options.findIndex(option => option.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const menuOptions = [{ value: '', label: placeholder }, ...options];
  const listboxId = `${id}-listbox`;

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const bounds = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    const width = Math.min(bounds.width, Math.max(0, viewportWidth - 24));
    const left = Math.max(12, Math.min(bounds.left, viewportWidth - width - 12));
    const below = Math.max(0, viewportHeight - bounds.bottom - 8);
    const above = Math.max(0, bounds.top - 8);
    const desiredHeight = Math.min(320, Math.max(96, menuOptions.length * 44 + 8));
    const opensAbove = below < desiredHeight && above > below;
    const available = opensAbove ? above : below;

    setMenuStyle({
      position: 'fixed',
      left,
      width,
      zIndex: 10000,
      ...(opensAbove
        ? { bottom: Math.max(8, viewportHeight - bounds.top + 6) }
        : { top: bounds.bottom + 6 }),
      maxHeight: Math.max(80, Math.min(desiredHeight, available)),
    });
  }, [menuOptions.length]);

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();

    const closeOnOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (target && (triggerRef.current?.contains(target) || menuRef.current?.contains(target))) return;
      setOpen(false);
    };
    const reposition = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      updateMenuPosition();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };

    // Attach after the opening click finishes bubbling so it cannot close its own menu.
    const outsideClickTimer = window.setTimeout(() => document.addEventListener('click', closeOnOutsideClick), 0);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      window.clearTimeout(outsideClickTimer);
      document.removeEventListener('click', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open, updateMenuPosition]);

  const openMenu = (index = selectedIndex >= 0 ? selectedIndex + 1 : 0) => {
    setActiveIndex(Math.max(0, Math.min(index, menuOptions.length - 1)));
    setOpen(true);
  };

  const chooseOption = (option: QuizSelectOption) => {
    onChange(option.value);
    setOpen(false);
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) openMenu();
      else setActiveIndex(index => Math.min(menuOptions.length - 1, index + 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) openMenu(selectedIndex >= 0 ? selectedIndex + 1 : menuOptions.length - 1);
      else setActiveIndex(index => Math.max(0, index - 1));
    } else if ((event.key === 'Enter' || event.key === ' ') && !open) {
      event.preventDefault();
      openMenu();
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setActiveIndex(Math.max(0, menuOptions.length - 1));
    } else if (event.key === 'Enter' && open && menuOptions[activeIndex]) {
      event.preventDefault();
      chooseOption(menuOptions[activeIndex]);
    } else if (event.key === 'Tab' && open) {
      setOpen(false);
    }
  };

  const menu = open ? createPortal(
    <div
      ref={menuRef}
      id={listboxId}
      role="listbox"
      aria-label={ariaLabel}
      className="quiz-select-menu"
      style={menuStyle}
      onMouseDown={event => event.preventDefault()}
    >
      {menuOptions.map((option, index) => (
        <div
          key={option.value}
          id={`${listboxId}-option-${index}`}
          role="option"
          aria-selected={option.value === value}
          className={`quiz-select-option${index === activeIndex ? ' is-active' : ''}${option.value === '' ? ' is-placeholder' : ''}`}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => chooseOption(option)}
        >
          <span>{option.label}</span>
          {option.value === value && <span className="quiz-select-check" aria-hidden="true">✓</span>}
        </div>
      ))}
    </div>,
    document.body,
  ) : null;

  return <>
    <button
      ref={triggerRef}
      id={id}
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={listboxId}
      aria-activedescendant={open ? `${listboxId}-option-${activeIndex}` : undefined}
      aria-label={ariaLabel}
      aria-busy={busy || undefined}
      disabled={disabled}
      className={`quiz-setup-select quiz-select-trigger w-full rounded-xl border border-[#E2EAF5] bg-white text-left text-slate-800 outline-none focus:border-[#2E69BF] focus:ring-2 focus:ring-[#EAF2FC] ${className}`}
      onClick={() => openMenu()}
      onKeyDown={handleTriggerKeyDown}
    >
      <span className={`quiz-select-value${selectedOption ? '' : ' is-placeholder'}`}>{selectedOption?.label ?? placeholder}</span>
      <svg className={`quiz-select-chevron${open ? ' is-open' : ''}`} viewBox="0 0 20 20" aria-hidden="true">
        <path d="m5.5 7.5 4.5 4.5 4.5-4.5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
      </svg>
    </button>
    {menu}
  </>;
};

const QuizSetup: React.FC<QuizSetupProps> = ({ onStartQuiz }) => {
  type QuizAccess = {
    membership: { active: boolean; paidActive: boolean; trialActive: boolean; trialEligible: boolean; trialEndsAt: string | null; activeExams: Record<string, string> };
  };
  const [mode, setMode] = useState<QuizMode>(QuizMode.PAST_QUESTIONS);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopic, setSelectedTopic] = useState<string>('');
  const [quizzData, setQuizData] = useState<any[]>([]);
  const [numQuestions, setNumQuestions] = useState<number>(10); // Default to 10 questions
  const [durationMinutes, setDurationMinutes] = useState<number>(10);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUploadingPdf, setIsUploadingPdf] = useState<boolean>(false);
  const [pdfStage, setPdfStage] = useState<'uploading' | 'extracting' | null>(null);
  const [pdfUploadPercent, setPdfUploadPercent] = useState<number | null>(0);
  const [pendingPdfFileName, setPendingPdfFileName] = useState<string | null>(null);
  const [pdfExtractedText, setExtractedPdfText] = useState<string>(''); // New state to hold extracted PDF text
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [pdfMessage, setPdfMessage] = useState('');
  const [pdfError, setPdfError] = useState('');
  const [formError, setFormError] = useState('');
  const [topicsError, setTopicsError] = useState('');
  const [pdfContentId, setPdfContentId] = useState<string | null>(null); // To store identifier for PDF content
  const quizId = uuidv4();

  const [selectedExamType, setSelectedExamType] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [selectedYear, setSelectedYear] = useState<string>('');
  const [sessionKind, setSessionKind] = useState<'practice' | 'mock'>('practice');
  const [selectedMockSubjects, setSelectedMockSubjects] = useState<string[]>([]);
  const [access, setAccess] = useState<QuizAccess | null>(null);
  const [billingLoading, setBillingLoading] = useState(true);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const hasOtherFeatureAccess = Boolean(access?.membership.paidActive || access?.membership.trialActive);

  const uniqueExamTypes = [
    ...new Set(quizzData?.flatMap((item) => item.examType) || [])
  ];
  const accessibleExamTypes = uniqueExamTypes.filter(type => {
    const examId = normalizeExamType(type);
    return Boolean(examId && (access?.membership.trialActive || access?.membership.activeExams[examId]));
  });
  const examCatalogItems = quizzData.filter(item => item.examType === selectedExamType);
  const availableSubjects = [...new Set(examCatalogItems.map(item => item.subject))];
  const selectedSubjectDetails = examCatalogItems.find(item => item.subject === selectedSubject);
  const availableYears = selectedSubjectDetails ? [...new Set(selectedSubjectDetails.years ?? [])].sort((left, right) => right - left) : [];
  const isJambExam = /jamb|utme/i.test(selectedExamType);
  const englishSubject = availableSubjects.find(subject => /english/i.test(subject));
  const selectedMockSubjectList = selectedMockSubjects.filter(Boolean);
  const mockSubjects = englishSubject ? [englishSubject, ...selectedMockSubjectList] : [];
  const mockSubjectsWithQuestions = mockSubjects.filter(subject =>
    (quizzData.find(item => item.examType === selectedExamType && item.subject === subject)?.years ?? []).length > 0,
  );
  const canStartMock = isJambExam
    ? Boolean(englishSubject) && selectedMockSubjectList.length === 3 && mockSubjectsWithQuestions.length === 4
    : Boolean(selectedExamType && selectedSubject && selectedYear);

  const loadExamCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');
    try {
      await fetchQuizData(setQuizData);
    } catch (error) {
      setQuizData([]);
      setCatalogError(error instanceof Error ? error.message : 'Could not load exam options. Please try again.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadExamCatalog();
  }, [loadExamCatalog]);

  useEffect(() => {
    let active = true;
    authApi<QuizAccess>('/api/quiz/access')
      .then(result => { if (active) setAccess(result); })
      .catch(error => console.error('Could not load billing access:', error))
      .finally(() => { if (active) setBillingLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const filteredItems = quizzData.filter(item => item.examType === selectedExamType);
    const subjectsForExam = [...new Set(filteredItems.map(item => item.subject))];
    if (selectedSubject && !subjectsForExam.includes(selectedSubject)) {
      setSelectedSubject('');
      setSelectedYear('');
      return;
    }
    const subjectDetails = filteredItems.find(item => item.subject === selectedSubject);
    if (selectedYear && subjectDetails && !(subjectDetails.years ?? []).includes(parseInt(selectedYear))) {
      setSelectedYear('');
    }
  }, [selectedExamType, selectedSubject, selectedYear, quizzData]);

  const handleExamTypeChange = (value: string) => {
    setSelectedExamType(value);
    setSelectedSubject('');
    setSelectedYear('');
    setSelectedMockSubjects([]);
    setSessionKind('practice');
    setFormError('');
  };

  const handleYearChange = (value: string) => setSelectedYear(value);

  const handleMockSubjectChange = (index: number, subject: string) => {
    setSelectedMockSubjects(current => {
      const next = [...current];
      while (next.length <= index) next.push('');
      next[index] = subject;
      return next.slice(0, 3);
    });
    setSelectedYear('');
  };

  useEffect(() => {
      const loadTopics = async () => {
        setIsLoading(true);
        setTopicsError('');
        try {
        const fetchedTopics = await fetchTopics();
        setTopics(fetchedTopics);
        if (fetchedTopics.length > 0) {
          // Only set default if no topic is already selected
          if (!selectedTopic) {
            setSelectedTopic(fetchedTopics[0].id);
          }
        }
      } catch (error) {
        console.error("Failed to fetch topics:", error);
        setTopicsError('Study topics are temporarily unavailable. Please try again later.');
      } finally {
        setIsLoading(false);
      }
    };
    loadTopics();
  }, [selectedTopic]);

  const handlePdfUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('Choose a PDF file to continue.');
      setPdfMessage('');
      event.target.value = '';
      return;
    }

    setIsUploadingPdf(true);
    setPdfStage('uploading');
    setPdfUploadPercent(0);
    setPendingPdfFileName(file.name);
    setPdfError('');
    setPdfMessage('');
    setFormError('');

    try {
      const contentId = await uploadPdf(file, setPdfUploadPercent);
      setPdfStage('extracting');
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 120_000);
      let textResponse: Response;
      try {
        textResponse = await fetch(PDF_IMPORT_API_BASE + '/api/get-pdf-content/' + encodeURIComponent(contentId), { signal: controller.signal });
      } finally {
        window.clearTimeout(timeout);
      }
      const textData = await textResponse.json().catch(() => null);
      if (!textResponse.ok || typeof textData?.pdfText !== 'string' || !textData.pdfText.trim()) throw new Error('extract');
      if (textData.pdfText.length > 50_000) throw new Error('too-long');
      setUploadedFileName(file.name);
      setExtractedPdfText(textData.pdfText);
      setPdfContentId(contentId);
      setPendingPdfFileName(null);
      setPdfMessage('Your PDF is ready. Set the question count and time limit, then start your quiz.');

    } catch (error) {
      console.error('Could not prepare the uploaded PDF:', error);
      const preparationError = error instanceof Error && error.message === 'too-long'
        ? 'This PDF has too much text for one quiz. Split it into shorter sections and upload one section at a time.'
        : error instanceof Error && (error.message === 'timeout' || error.name === 'AbortError')
          ? 'PDF preparation is taking too long. Please try again in a moment.'
          : 'We could not prepare this PDF. Check your connection and that the file is readable, then try again.';
      const previousPdfStillReady = Boolean(pdfContentId && uploadedFileName);
      setPdfMessage('');
      setPdfError(preparationError + (previousPdfStillReady ? ` Your previous PDF “${uploadedFileName}” is still ready.` : ''));
      setPendingPdfFileName(null);
      event.target.value = '';
    } finally {
      setIsUploadingPdf(false);
      setPdfStage(null);
      setPdfUploadPercent(0);
      setPendingPdfFileName(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!access) {
      setFormError('We could not check your study access. Please refresh the page and try again.');
      return;
    }
    if (!access.membership.active || (mode !== QuizMode.PAST_QUESTIONS && mode !== QuizMode.WEAKNESS_DRILL && !hasOtherFeatureAccess)) {
      window.location.assign('/subscription');
      return;
    }

    if (mode === QuizMode.PAST_QUESTIONS) {
      if (sessionKind === 'mock') {
        if (!canStartMock) {
          setFormError(isJambExam
            ? 'Choose three different subjects. Each subject needs questions in the catalog.'
            : 'Choose an exam, subject, and year to continue.');
          return;
        }
        const examId = normalizeExamType(selectedExamType);
        if (!examId || (!access.membership.trialActive && !access.membership.activeExams[examId])) {
          window.location.assign(`/subscription?exam=${encodeURIComponent(examId ?? selectedExamType)}`);
          return;
        }
        onStartQuiz({
          id: quizId,
          mode,
          sessionKind,
          selectedExamType,
          selectedSubject: isJambExam ? mockSubjects.join(', ') : selectedSubject,
          selectedSubjects: isJambExam ? mockSubjects : [selectedSubject],
          selectedYear,
          numQuestions: isJambExam ? 180 : 30,
          durationSeconds: isJambExam ? 120 * 60 : 30 * 60,
        });
        return;
      }
      if (!selectedExamType || !selectedSubject || !selectedYear || !numQuestions || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 180) {
        setFormError('Choose an exam, subject, year, question count, and a time between 1 and 180 minutes.');
        return;
      }
      const examId = normalizeExamType(selectedExamType);
      if (!examId || (!access.membership.trialActive && !access.membership.activeExams[examId])) {
        window.location.assign(`/subscription?exam=${encodeURIComponent(examId ?? selectedExamType)}`);
        return;
      }
      onStartQuiz({ id: quizId, selectedExamType, selectedSubject, selectedYear, mode, sessionKind: 'practice', numQuestions, durationSeconds: durationMinutes * 60 });
    } else if (mode === QuizMode.WEAKNESS_DRILL) {
      if (!numQuestions || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 180) {
        setFormError('Choose a valid question count and a time between 1 and 180 minutes.');
        return;
      }
      onStartQuiz({
        id: quizId,
        mode,
        numQuestions,
        durationSeconds: durationMinutes * 60,
      });
    } else if (mode === QuizMode.AI_GENERATED) {
      if (!selectedTopic || !numQuestions) {
        setFormError('Choose a topic and number of questions to continue.');
        return;
      }
      const topic = topics.find(t => t.id === selectedTopic);
      if (topic) {
        onStartQuiz({ id: quizId, mode, topic, numQuestions, durationSeconds: durationMinutes * 60 });
      } else {
        setFormError('Choose a study topic to continue.');
      }
    } else if (mode === QuizMode.PDF_UPLOAD) {
      if (!pdfContentId || !numQuestions) {
        setFormError('Upload a PDF and choose the number of questions to continue.');
        return;
      }

      onStartQuiz({ id: quizId, mode, numQuestions, durationSeconds: durationMinutes * 60, pdfContentId, pdfExtractedText });
    }
  };

  const selectQuizMode = (value: QuizMode) => {
    setMode(value);
    setFormError('');
    if (numQuestions < 10) setNumQuestions(10);
  };

  const sourceReady = mode === QuizMode.PAST_QUESTIONS
    ? sessionKind === 'mock'
      ? canStartMock
      : Boolean(selectedExamType && selectedSubject && selectedYear && numQuestions && Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 180)
    : mode === QuizMode.WEAKNESS_DRILL
      ? Boolean(numQuestions > 0 && Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 180)
      : mode === QuizMode.AI_GENERATED
        ? Boolean(selectedTopic && !isLoading && topics.length && Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 180)
        : Boolean(pdfContentId && !isUploadingPdf && Number.isInteger(durationMinutes) && durationMinutes >= 1 && durationMinutes <= 180);
  const submitDisabled = billingLoading || !access?.membership.active || (!hasOtherFeatureAccess && mode !== QuizMode.PAST_QUESTIONS && mode !== QuizMode.WEAKNESS_DRILL) || !sourceReady || isUploadingPdf;
  const submitLabel = 'Start Quiz';
  const previewQuestionCount = mode === QuizMode.PAST_QUESTIONS && sessionKind === 'mock' ? (isJambExam ? 180 : 30) : numQuestions;
  const previewDuration = mode === QuizMode.PAST_QUESTIONS && sessionKind === 'mock' ? (isJambExam ? '120 minutes' : '30 minutes') : `${durationMinutes || '—'} min`;
  const previewSubject = mode !== QuizMode.PAST_QUESTIONS
    ? mode === QuizMode.WEAKNESS_DRILL ? 'Previously missed questions'
      : mode === QuizMode.AI_GENERATED ? topics.find(topic => topic.id === selectedTopic)?.name || 'Choose a topic' : uploadedFileName || 'Upload a PDF'
    : sessionKind === 'mock'
      ? isJambExam
        ? selectedMockSubjectList.length === 3 ? mockSubjects.join(', ') : 'English + 3 subjects'
        : selectedSubject || 'Choose a subject'
      : selectedSubject || 'Choose a subject';
  const isCustomQuiz = mode === QuizMode.AI_GENERATED || mode === QuizMode.PDF_UPLOAD;
  const selectableMockSubjects = availableSubjects.filter(subject => subject !== englishSubject);

  return (
    <div className="quiz-setup-shell pb-28 text-[#172947] lg:pb-6">
      <div className="mx-auto w-full max-w-[1180px] px-4 pb-6 pt-4 sm:px-7 sm:pt-5 lg:px-8 lg:pt-3">
        <header className="quiz-setup-heading mb-4 lg:mb-5">
          <h1>Build your practice</h1>
          <p>Choose a source and shape a session around your study time.</p>
        </header>

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <section className="quiz-setup-form-panel rounded-2xl border border-[#E2EAF5] bg-white p-4 sm:p-5">
            {!billingLoading && access?.membership.trialActive && (
              <div className="mb-5 rounded-xl border border-[#DCE8F7] bg-[#F4F8FE] p-3.5 text-[14px] leading-5 text-[#3A516F]">
                Your three-day trial is available until {new Date(access.membership.trialEndsAt!).toLocaleString()}. Past questions, weakness drills, topic quizzes, and PDF quizzes are included.
              </div>
            )}
            {!billingLoading && access && !access.membership.active && (
              <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-[14px] leading-5 text-amber-900">
                Your trial has ended. Choose an exam plan to continue studying. <a href="/subscription" className="font-semibold underline underline-offset-2">See plans</a>
              </div>
            )}
            {!billingLoading && !access && <p role="alert" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-[14px] text-amber-900">We could not check your study access. Refresh the page and try again.</p>}
            {billingLoading && <p className="mb-4 text-[14px] text-[#60718B]" role="status">Checking study access…</p>}

            <form id="quiz-setup-form" onSubmit={handleSubmit} className="space-y-4">
              <MotionConfig reducedMotion="user">
              <LayoutGroup id="quiz-source-container">
              <motion.div layout="size" transition={{ layout: { type: 'spring', stiffness: 310, damping: 34, mass: 0.9 } }} className="quiz-source-transform">
              <fieldset>
                <legend className="mb-2 text-[14px] font-semibold text-[#172947]">Question source</legend>
                <div className="quiz-source-options" role="group" aria-label="Choose question source">
                  <QuizSourceOption label="Past questions" description="Choose an exam, subject, and year." selected={mode === QuizMode.PAST_QUESTIONS} onSelect={() => selectQuizMode(QuizMode.PAST_QUESTIONS)} />
                  <QuizSourceOption label="Build a quiz" description="Create questions from a topic or your PDF." selected={isCustomQuiz} disabled={billingLoading || !hasOtherFeatureAccess} onSelect={() => { if (!isCustomQuiz) selectQuizMode(QuizMode.AI_GENERATED); }} />
                  <QuizSourceOption label="Weakness drill" description="Review questions you got wrong." selected={mode === QuizMode.WEAKNESS_DRILL} onSelect={() => selectQuizMode(QuizMode.WEAKNESS_DRILL)} />
                </div>
                {isCustomQuiz && (
                  <div className="quiz-source-subtypes">
                    <span className="quiz-source-subtypes-label">Build from</span>
                    <div className="quiz-source-subtype-options" role="group" aria-label="Choose custom quiz input">
                      <button type="button" aria-pressed={mode === QuizMode.AI_GENERATED} onClick={() => selectQuizMode(QuizMode.AI_GENERATED)} className={`quiz-source-subtype${mode === QuizMode.AI_GENERATED ? ' is-selected' : ''}`}>A topic</button>
                      <button type="button" aria-pressed={mode === QuizMode.PDF_UPLOAD} onClick={() => selectQuizMode(QuizMode.PDF_UPLOAD)} className={`quiz-source-subtype${mode === QuizMode.PDF_UPLOAD ? ' is-selected' : ''}`}>Your PDF</button>
                    </div>
                  </div>
                )}
                {!billingLoading && !hasOtherFeatureAccess && (
                  <p className="mt-2.5 text-[13px] leading-5 text-[#60718B]">Topic and PDF quizzes need an active plan. <a href="/subscription" className="font-semibold text-[#2E69BF] underline underline-offset-2">View plans</a></p>
                )}
              </fieldset>

              {mode === QuizMode.PAST_QUESTIONS && (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="examType" className="mb-2 block text-[15px] font-semibold text-[#172947]">Exam</label>
                    {catalogLoading && <p className="mb-2 rounded-lg bg-[#F2F5FC] px-3 py-2 text-[14px] text-[#5C6680]" role="status">Loading exam options…</p>}
                    {!catalogLoading && catalogError && <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F0D9D5] bg-[#FFF8F7] px-3 py-2 text-[14px] text-[#8C3D34]" role="alert"><span>{catalogError}</span><button type="button" onClick={() => void loadExamCatalog()} className="rounded px-2 py-1 font-bold underline underline-offset-2">Try again</button></div>}
                    <QuizSelect id="examType" value={selectedExamType} placeholder={billingLoading ? 'Checking access…' : catalogLoading ? 'Loading exams…' : 'Select an exam'} disabled={billingLoading || catalogLoading || !access || accessibleExamTypes.length === 0} busy={billingLoading || catalogLoading} options={accessibleExamTypes.map(type => ({ value: type, label: type }))} onChange={handleExamTypeChange} className="px-3.5 py-3 text-[15px]" />
                    {!billingLoading && !catalogLoading && !catalogError && access && accessibleExamTypes.length === 0 && <p className="mt-2 text-[13px] leading-5 text-[#60718B]">No exams are available with your current access. <a href="/subscription" className="font-semibold text-[#2E69BF] underline underline-offset-2">View plans</a></p>}
                  </div>

                  {selectedExamType && (
                    <fieldset>
                      <legend className="mb-1.5 text-[14px] font-semibold text-[#172947]">Session type</legend>
                      <div className="quiz-session-options">
                        <button type="button" aria-pressed={sessionKind === 'practice'} onClick={() => { setSessionKind('practice'); setSelectedYear(''); setFormError(''); }} className={`quiz-session-choice${sessionKind === 'practice' ? ' is-selected' : ''}`}>
                          <span className="quiz-session-choice-title">Practice</span>
                        </button>
                        <button type="button" aria-pressed={sessionKind === 'mock'} onClick={() => { setSessionKind('mock'); setSelectedYear(''); setFormError(''); }} className={`quiz-session-choice${sessionKind === 'mock' ? ' is-selected' : ''}`}>
                          <span className="quiz-session-choice-title">Mock Exam</span>
                        </button>
                      </div>
                    </fieldset>
                  )}

                  {selectedExamType && (!isJambExam || sessionKind === 'practice') && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="subject" className="mb-1.5 block text-[15px] font-semibold text-[#172947]">Subject</label>
                        <QuizSelect id="subject" value={selectedSubject} placeholder="Select a subject" options={availableSubjects.map(subject => ({ value: subject, label: subject }))} onChange={value => { setSelectedSubject(value); setFormError(''); }} disabled={!selectedExamType} className="px-3.5 py-2.5 text-[14px]" />
                      </div>
                      <div>
                        <label htmlFor="year" className="mb-1.5 block text-[15px] font-semibold text-[#172947]">{selectedExamType === 'Common Entrance' ? 'Sample' : 'Year'}</label>
                        <QuizSelect id="year" value={selectedYear} placeholder={selectedExamType === 'Common Entrance' ? 'Select a sample' : 'Select a year'} options={availableYears.map(year => ({ value: String(year), label: selectedExamType === 'Common Entrance' ? `Sample ${year}` : String(year) }))} onChange={handleYearChange} disabled={!selectedSubject} className="px-3.5 py-2.5 text-[14px]" />
                      </div>
                    </div>
                  )}

                  {selectedExamType && isJambExam && sessionKind === 'mock' && (
                    <div className="space-y-4">
                      {englishSubject ? (
                        <div className="quiz-mock-required">
                          <span className="quiz-mock-required-icon" aria-hidden="true">
                            <svg viewBox="0 0 20 20" fill="none"><path d="m5.25 10.2 3.05 3.05 6.45-6.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
                          </span>
                          <span className="quiz-mock-required-copy"><strong>{englishSubject}</strong><small>Included in every Mock Exam</small></span>
                          <span className="quiz-mock-required-tag">Required</span>
                        </div>
                      ) : <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-[14px] text-amber-900" role="status">English questions are not available in the current catalog, so a Mock Exam cannot be set up right now.</p>}
                      <fieldset>
                        <legend className="mb-2 text-[14px] font-semibold text-[#172947]">Choose 3 other subjects <span className="font-normal text-[#60718B]">({selectedMockSubjectList.length}/3)</span></legend>
                        <div className="grid gap-2 sm:grid-cols-3">
                          {[0, 1, 2].map(index => (
                            <div key={index}>
                              <label htmlFor={`mock-subject-${index + 1}`} className="mb-1 block text-[12px] font-semibold text-[#60718B]">Subject {index + 1}</label>
                              <QuizSelect id={`mock-subject-${index + 1}`} ariaLabel={`Other subject ${index + 1}`} value={selectedMockSubjects[index] ?? ''} placeholder="Select a subject" options={selectableMockSubjects.filter(subject => !selectedMockSubjectList.includes(subject) || selectedMockSubjects[index] === subject).map(subject => ({ value: subject, label: subject }))} onChange={value => handleMockSubjectChange(index, value)} className="quiz-mock-subject-select px-3 py-2 text-[13px]" />
                            </div>
                          ))}
                        </div>
                      </fieldset>
                      <p className="quiz-mock-random-note">Questions are randomly selected from the available years.</p>
                      {selectedMockSubjectList.length === 3 && mockSubjectsWithQuestions.length < 4 && <p className="rounded-xl border border-[#E2EAF5] bg-[#F4F7FC] p-3 text-[13px] leading-5 text-[#60718B]" role="status">Some selected subjects do not have past questions in the catalog yet. Choose another subject.</p>}
                    </div>
                  )}

                  {selectedExamType && sessionKind === 'practice' && <fieldset className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px] sm:items-end">
                    <legend className="mb-2 text-[14px] font-semibold text-[#172947] sm:col-span-2">Question count</legend>
                    <div>
                      <div className="quiz-count-options" role="group" aria-label="Question count">
                        {[10, 20, 30].map(count => <button type="button" key={count} aria-pressed={numQuestions === count} onClick={() => setNumQuestions(count)} className={`quiz-count-choice${numQuestions === count ? ' is-selected' : ''}`}>{count}</button>)}
                      </div>
                    </div>
                    <div>
                      <label htmlFor="duration-minutes" className="mb-2 block text-[14px] font-semibold text-[#172947]">Time limit</label>
                      <div className="flex items-center gap-2">
                        <input id="duration-minutes" type="number" inputMode="numeric" min="1" max="180" step="1" value={durationMinutes} onChange={event => { setDurationMinutes(Number(event.target.value)); setFormError(''); }} aria-describedby="duration-hint" className="quiz-setup-select min-w-0 w-full rounded-xl border border-[#E2EAF5] bg-white px-3 py-2 text-[14px] text-slate-800 outline-none focus:border-[#2E69BF] focus:ring-2 focus:ring-[#EAF2FC]" />
                        <span className="text-[13px] text-[#60718B]">min</span>
                      </div>
                    </div>
                    <p id="duration-hint" className="text-[12px] text-[#60718B] sm:col-span-2">Set any time from 1 to 180 minutes.</p>
                  </fieldset>}
                </div>
              )}

              {mode === QuizMode.WEAKNESS_DRILL && (
                <div className="space-y-4">
                  <fieldset className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px] sm:items-end">
                    <legend className="mb-2 text-[14px] font-semibold text-[#172947] sm:col-span-2">Question count</legend>
                    <div>
                      <div className="quiz-count-options" role="group" aria-label="Question count">
                        {[10, 20, 30].map(count => <button type="button" key={count} aria-pressed={numQuestions === count} onClick={() => { setNumQuestions(count); setFormError(''); }} className={`quiz-count-choice${numQuestions === count ? ' is-selected' : ''}`}>{count}</button>)}
                      </div>
                    </div>
                    <div>
                      <label htmlFor="duration-minutes" className="mb-2 block text-[14px] font-semibold text-[#172947]">Time limit</label>
                      <div className="flex items-center gap-2"><input id="duration-minutes" type="number" inputMode="numeric" min="1" max="180" step="1" value={durationMinutes} onChange={event => { setDurationMinutes(Number(event.target.value)); setFormError(''); }} aria-describedby="duration-hint" className="quiz-setup-select min-w-0 w-full rounded-xl border border-[#E2EAF5] bg-white px-3 py-2 text-[14px] text-slate-800 outline-none focus:border-[#2E69BF] focus:ring-2 focus:ring-[#EAF2FC]" /><span className="text-[13px] text-[#60718B]">min</span></div>
                    </div>
                    <p id="duration-hint" className="text-[12px] text-[#60718B] sm:col-span-2">Set any time from 1 to 180 minutes.</p>
                  </fieldset>
                </div>
              )}

              {mode === QuizMode.AI_GENERATED && <div>
                <label htmlFor="topic" className="mb-1.5 block text-[15px] font-semibold text-[#172947]">Study topic</label>
                {isLoading ? <div className="flex min-h-12 items-center rounded-xl border border-[#E2EAF5] bg-white px-3.5 text-[14px] text-[#60718B]" role="status">Loading study topics…</div> : <QuizSelect id="topic" value={selectedTopic} placeholder="Select a topic" options={topics.map(topic => ({ value: topic.id, label: topic.name }))} onChange={setSelectedTopic} className="px-3.5 py-3 text-[15px]" />}
                {!isLoading && topicsError && <p className="mt-2 text-[14px] text-red-600" role="alert">{topicsError}</p>}
                {!isLoading && !topicsError && topics.length === 0 && <p className="mt-2 text-[14px] text-[#60718B]">No study topics are available right now.</p>}
              </div>}

              {mode === QuizMode.PDF_UPLOAD && <div>
                <label htmlFor="pdfUpload" className="mb-1.5 block text-[15px] font-semibold text-[#172947]">Study PDF</label>
                <p id="pdf-upload-hint" className="mb-2 text-[13px] leading-5 text-[#60718B]">Choose a text-based PDF. Your uploaded material stays ready if you switch to another source.</p>
                <input type="file" id="pdfUpload" accept=".pdf" aria-describedby="pdf-upload-hint" onChange={handlePdfUpload} disabled={isUploadingPdf} className="quiz-setup-file w-full rounded-xl border border-[#E2EAF5] bg-white p-2.5 text-[14px] text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-[#2E69BF] file:px-3 file:py-2 file:text-[14px] file:font-semibold file:text-white" />
                {isUploadingPdf && <div className="mt-3" role="status" aria-live="polite">
                  <p className="text-[13px] font-medium text-slate-600">{pdfStage === 'uploading' ? `Uploading “${pendingPdfFileName ?? uploadedFileName}”…${pdfUploadPercent === null ? '' : ` ${pdfUploadPercent}%`}` : `Extracting text from “${pendingPdfFileName ?? uploadedFileName}”…`}</p>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EAF2FC]" role="progressbar" aria-label={pdfStage === 'uploading' ? 'Uploading PDF' : 'Extracting PDF text'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pdfStage === 'uploading' ? pdfUploadPercent ?? undefined : undefined} aria-valuetext={pdfStage === 'extracting' ? 'Extracting text from your PDF' : undefined}><div className={'h-full rounded-full bg-[#2E69BF] ' + (pdfStage === 'extracting' || pdfUploadPercent === null ? 'indeterminate-progress-fill' : 'transition-[width]')} style={pdfStage === 'uploading' && pdfUploadPercent !== null ? { width: `${pdfUploadPercent}%` } : undefined} /></div>
                </div>}
                {!isUploadingPdf && pdfMessage && <p className="mt-2 text-[14px] text-emerald-700" role="status">{pdfMessage}</p>}
                {pdfError && <p className="mt-2 text-[14px] text-red-600" role="alert">{pdfError}</p>}
              </div>}

              {mode !== QuizMode.PAST_QUESTIONS && mode !== QuizMode.WEAKNESS_DRILL && <fieldset className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_190px] sm:items-end">
                <legend className="mb-2 text-[14px] font-semibold text-[#172947] sm:col-span-2">Question count</legend>
                  <div>
                    <div className="quiz-count-options" role="group" aria-label="Question count">
                      {[10, 20, 30].map(count => <button type="button" key={count} aria-pressed={numQuestions === count} onClick={() => setNumQuestions(count)} className={`quiz-count-choice${numQuestions === count ? ' is-selected' : ''}`}>{count}</button>)}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="duration-minutes" className="mb-2 block text-[14px] font-semibold text-[#172947]">Time limit</label>
                    <div className="flex items-center gap-2"><input id="duration-minutes" type="number" inputMode="numeric" min="1" max="180" step="1" value={durationMinutes} onChange={event => { setDurationMinutes(Number(event.target.value)); setFormError(''); }} aria-describedby="duration-hint" className="quiz-setup-select min-w-0 w-full rounded-xl border border-[#E2EAF5] bg-white px-3 py-2 text-[14px] text-slate-800 outline-none focus:border-[#2E69BF] focus:ring-2 focus:ring-[#EAF2FC]" /><span className="text-[13px] text-[#60718B]">min</span></div>
                  </div>
                  <p id="duration-hint" className="text-[12px] text-[#60718B] sm:col-span-2">Set any time from 1 to 180 minutes.</p>
              </fieldset>}

              </motion.div>
              </LayoutGroup>
              </MotionConfig>

              {formError && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[14px] leading-5 text-amber-900">{formError}</p>}
            </form>
          </section>

          <aside className="quiz-setup-aside hidden lg:block" aria-label="Quiz summary">
            <div className="quiz-setup-summary">
              <h2 className="quiz-setup-summary-title">{sourceReady ? 'Ready to begin' : 'Your setup'}</h2>
              <dl className="quiz-setup-summary-details">
                <div><dt>Source</dt><dd>{mode === QuizMode.PAST_QUESTIONS ? sessionKind === 'mock' ? 'Mock Exam' : 'Past questions' : mode === QuizMode.WEAKNESS_DRILL ? 'Weakness drill' : mode === QuizMode.AI_GENERATED ? 'From topic' : 'PDF'}</dd></div>
                {mode === QuizMode.PAST_QUESTIONS && <div><dt>Exam</dt><dd>{selectedExamType || 'Choose an exam'}</dd></div>}
                <div><dt>Focus</dt><dd>{previewSubject}</dd></div>
                {mode === QuizMode.PAST_QUESTIONS && !(sessionKind === 'mock' && isJambExam) && <div><dt>Year</dt><dd>{selectedYear || 'Choose a year'}</dd></div>}
                <div><dt>Questions</dt><dd>{previewQuestionCount}</dd></div>
                <div><dt>Time</dt><dd>{previewDuration}</dd></div>
              </dl>
              <button type="submit" form="quiz-setup-form" disabled={submitDisabled} className="quiz-setup-summary-submit" >{submitLabel}</button>
            </div>
          </aside>
        </div>
      </div>

      <div className="quiz-setup-mobile-action fixed inset-x-0 bottom-0 z-20 border-t border-[#E2EAF5] bg-white px-4 pt-3 lg:hidden">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between gap-3 pb-[calc(12px+env(safe-area-inset-bottom))]">
          <div className="min-w-0"><p className="text-[13px] font-bold text-[#172947]">{previewQuestionCount} questions</p><p className="truncate text-[12px] text-[#60718B]">{previewDuration}{selectedYear && !(sessionKind === 'mock' && isJambExam) ? ` · ${selectedYear}` : ''}</p></div>
          <button type="submit" form="quiz-setup-form" disabled={submitDisabled} className="min-h-11 shrink-0 rounded-xl bg-[#2E69BF] px-5 text-[14px] font-bold text-white transition hover:bg-[#1E4E90] focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#2E69BF] disabled:cursor-not-allowed disabled:opacity-50">{submitLabel}</button>
        </div>
      </div>
    </div>
  );
};

export default QuizSetup;
