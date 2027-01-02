import { Link } from '@tanstack/react-router';
import { motion, MotionConfig } from 'framer-motion';
import AppNavigation from '@/components/AppNavigation';
import { ExamMark } from '@/components/ExamLogo';
import FunctionsOutlinedIcon from '@mui/icons-material/FunctionsOutlined';
import TranslateOutlinedIcon from '@mui/icons-material/TranslateOutlined';
import BiotechOutlinedIcon from '@mui/icons-material/BiotechOutlined';
import ScienceOutlinedIcon from '@mui/icons-material/ScienceOutlined';
import BoltOutlinedIcon from '@mui/icons-material/BoltOutlined';
import AccountBalanceOutlinedIcon from '@mui/icons-material/AccountBalanceOutlined';
import AutoStoriesOutlinedIcon from '@mui/icons-material/AutoStoriesOutlined';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import CalculateOutlinedIcon from '@mui/icons-material/CalculateOutlined';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';

// Locally bundled photographs keep this section free of third-party image requests.
const entryPoints = [
  { art: '/learning-past-questions.webp', label: 'Past questions', detail: 'Choose an exam, subject, and year.', tone: 'questions' },
  { art: '/learning-practice-quiz.webp', label: 'Build a practice quiz', detail: 'Make questions from a topic or PDF.', tone: 'quiz' },
  { art: '/learning-digital-tutor.webp', label: 'Ask the AI tutor', detail: 'Get help with a topic you are working on.', tone: 'tutor' },
];

const steps = [
  ['Choose your exam', 'Pick the exam and subject you are preparing for.'],
  ['Practise at your pace', 'Work through questions one at a time.'],
  ['See what to do next', 'Review your answers and choose a useful next step.'],
];

// Official examination marks, shown in the muted treatment from the supplied reference.
const featuredExams = [
  { label: 'WAEC', logo: '/exam-logos/waec.webp' },
  { label: 'NECO', logo: '/exam-logos/neco.webp' },
  { label: 'JAMB', logo: '/exam-logos/jamb.webp' },
  { label: 'NABTEB', logo: '/exam-logos/nabteb.webp' },
  { label: 'IELTS', logo: '/exam-logos/ielts.svg' },
  { label: 'TOEFL', logo: '/exam-logos/toefl.webp' },
];

const landingPhotos = {
  examRoom: '/hero-student.avif',
  studentsTakingExam: '/nigerian-students-classroom.webp',
};

const revealList = {
  hidden: {},
  visible: { transition: { delayChildren: 0.04, staggerChildren: 0.055 } },
};

const revealItem = {
  hidden: { opacity: 0, y: 14 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.48, ease: [0.16, 1, 0.3, 1] } },
};

const subjects = [
  { label: 'Mathematics', Icon: FunctionsOutlinedIcon },
  { label: 'English', Icon: TranslateOutlinedIcon },
  { label: 'Biology', Icon: BiotechOutlinedIcon },
  { label: 'Chemistry', Icon: ScienceOutlinedIcon },
  { label: 'Physics', Icon: BoltOutlinedIcon },
  { label: 'Government', Icon: AccountBalanceOutlinedIcon },
  { label: 'Literature', Icon: AutoStoriesOutlinedIcon },
  { label: 'Commerce', Icon: ShoppingBagOutlinedIcon },
  { label: 'Accounting', Icon: CalculateOutlinedIcon },
  { label: 'and more...', Icon: AddOutlinedIcon },
];

const ArrowUpRight = () => <svg className="learning-arrow-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 15 15 5M6 5h9v9" /></svg>;
const CheckMark = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4.5 10.5 3.4 3.4 7.6-8" /></svg>;

const LandingPage = () => (
  <MotionConfig reducedMotion="user">
  <main className="learning-canvas">
    <div className="learning-document">
      <AppNavigation pathname="/" />

      <section className="learning-hero">
        <span className="learning-hero-shape learning-hero-shape--soft-blob" aria-hidden="true" />
        <span className="learning-hero-shape learning-hero-shape--orbit" aria-hidden="true" />
        <span className="learning-hero-shape learning-hero-shape--petal" aria-hidden="true" />
        <span className="learning-hero-shape learning-hero-shape--zigzag" aria-hidden="true">
          <svg viewBox="0 0 200 60" focusable="false">
            <path d="M10 42 27 24 43 44 60 20 77 42 94 17 111 39 128 17 145 37 162 20 178 39 192 23" />
          </svg>
        </span>
        <div className="learning-hero-inner">
          <div className="learning-hero-copy">
            <h1 className="learning-display learning-title">Exam prep,<br />made <span className="accent">clearer.</span></h1>
            <p className="learning-lead">Choose an exam, practise at your pace, and use each result to plan what comes next.</p>
            <div className="learning-actions">
              <Link to="/auth" className="learning-button">Start practising <ArrowUpRight /></Link>
            </div>
          </div>

          <figure className="learning-hero-art">
            <span className="learning-hero-photo">
              <img src={landingPhotos.examRoom} alt="A Black schoolgirl in uniform writes at her desk beside a stack of schoolbooks." fetchPriority="high" loading="eager" decoding="async" />
            </span>
          </figure>
        </div>
      </section>

      <section id="study-options" className="learning-options" aria-labelledby="study-options-title">
        <div className="learning-section-inner">
          <div className="learning-section-heading">
            <h2 id="study-options-title" className="learning-display learning-section-title">Choose how you want to practise.</h2>
          </div>
          <div className="learning-card-grid">
            {entryPoints.map(item => (
              <Link to="/auth" key={item.label} className="learning-card">
                <span className={`learning-card-art learning-card-art--${item.tone}`}>
                  <img src={item.art} alt="" aria-hidden="true" loading="lazy" decoding="async" />
                </span>
                <span className="learning-card-body">
                  <span className="learning-card-text">
                    <span className="learning-card-title">{item.label}</span>
                    <span className="learning-card-detail">{item.detail}</span>
                  </span>
                  <span className="learning-card-arrow"><ArrowUpRight /></span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="exams" className="learning-exams-band" aria-labelledby="exam-options-title">
        <div className="learning-section-inner learning-exams-inner">
          <h2 id="exam-options-title" className="learning-display learning-exams-heading">Exams to prepare for</h2>
          <p className="learning-exams-subtitle">Explore the exam pathways available on iWanPass, with more on the way.</p>
          <motion.div
            className="learning-exam-grid"
            variants={revealList}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
          >
            {featuredExams.map(exam => (
              <motion.div className="learning-exam-item" variants={revealItem} key={exam.label}>
                <ExamMark src={exam.logo} alt={`${exam.label} logo`} label={exam.label} />
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      <section className="learning-quiz-preview" aria-labelledby="learning-quiz-preview-title">
        <div className="learning-section-inner learning-quiz-preview-inner">
          <div className="learning-quiz-preview-copy">
            <h2 id="learning-quiz-preview-title" className="learning-display learning-section-title">Set up your practice in moments.</h2>
            <p>Choose an exam and subjects, then begin a focused session.</p>
          </div>
          <div className="learning-quiz-preview-stage" aria-label="JAMB Mock Exam setup on desktop and mobile">
            <figure className="learning-quiz-preview-desktop">
              <span className="learning-device-frame learning-device-frame--laptop">
                <span className="learning-device-screen learning-device-screen--laptop">
                  <img className="learning-device-screen-image" src="/landing-jamb-mock-desktop.png" alt="Desktop JAMB Mock Exam setup with English Language, Mathematics, Biology, and Chemistry selected, ready for 180 questions in 120 minutes." loading="lazy" decoding="async" />
                </span>
                <img className="learning-device-shell" src="/landing-laptop-device-frame.png" alt="" aria-hidden="true" loading="lazy" decoding="async" />
              </span>
            </figure>
            <figure className="learning-quiz-preview-mobile">
              <span className="learning-device-frame learning-device-frame--phone">
                <span className="learning-device-screen learning-device-screen--phone">
                  <img className="learning-device-screen-image" src="/landing-jamb-mock-mobile.png" alt="Mobile view of the same JAMB Mock Exam setup, with English Language, Mathematics, Biology, and Chemistry selected." loading="lazy" decoding="async" />
                </span>
                <img className="learning-device-shell" src="/landing-phone-device-frame.png" alt="" aria-hidden="true" loading="lazy" decoding="async" />
              </span>
            </figure>
          </div>
        </div>
      </section>

      <section id="subjects" className="learning-subjects" aria-labelledby="subjects-title">
        <div className="learning-section-inner">
          <h2 id="subjects-title" className="learning-display learning-subjects-title">Practise across subjects</h2>
          <p className="learning-subjects-subtitle">Explore Mathematics, English, sciences, humanities, and more.</p>
          <motion.div
            className="learning-subject-grid"
            variants={revealList}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.2 }}
          >
            {subjects.map(({ label, Icon }) => (
              <motion.div className="learning-subject-item" variants={revealItem} key={label}>
                <Icon aria-hidden="true" className="learning-subject-icon" />
                <span>{label}</span>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      <section id="how-it-works" className="learning-steps" aria-labelledby="learning-steps-title">
        <div className="learning-section-inner">
          <div className="learning-steps-layout">
            <div className="learning-steps-copy">
              <h2 id="learning-steps-title" className="learning-display learning-section-title">A little practice adds up.</h2>
              <p>iWanPass brings your practice, results, and next steps together so you can keep moving with confidence.</p>
              <Link to="/auth" className="learning-text-link">Make a study plan <ArrowUpRight /></Link>
            </div>
            <div className="learning-step-list">
              {steps.map(([title, copy], index) => (
                <article key={title} className="learning-step">
                  <span className="learning-step-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                  <span><h3>{title}</h3><p>{copy}</p></span>
                  <span className="learning-step-tick"><CheckMark /></span>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="learning-together" aria-labelledby="together-title">
        <div className="learning-section-inner learning-together-inner">
          <div className="learning-together-art"><img src={landingPhotos.studentsTakingExam} alt="Students in uniform studying and writing together at classroom desks." loading="lazy" decoding="async" /></div>
          <div className="learning-together-copy">
            <h2 id="together-title" className="learning-display learning-section-title">Make room for steady progress.</h2>
            <p>Review your scores, revisit a tricky topic, or ask the AI tutor to explain it another way. Small steps are still progress.</p>
            <ul>
              <li><span><CheckMark /></span> Keep past questions close by</li>
              <li><span><CheckMark /></span> Practise with your own focus topics</li>
              <li><span><CheckMark /></span> See what you have worked on</li>
            </ul>
            <Link to="/dashboard" className="learning-button">Open your dashboard <ArrowUpRight /></Link>
          </div>
        </div>
      </section>

      <section className="learning-faq" aria-labelledby="faq-title">
        <div className="learning-section-inner learning-faq-inner">
          <div>
            <h2 id="faq-title" className="learning-display learning-section-title">Ready when you are.</h2>
            <p>A few things to know before you begin.</p>
          </div>
          <div className="learning-faq-list">
            <details><summary>Which exams can I prepare for?<span className="learning-faq-toggle" aria-hidden="true" /></summary><p>Prepare for Common Entrance, JAMB, WAEC, NECO, and Junior WAEC.</p></details>
            <details><summary>Do I need to know how to use AI tools?<span className="learning-faq-toggle" aria-hidden="true" /></summary><p>No. Choose a topic and ask the tutor a question in everyday language, or use past questions to practise.</p></details>
            <details><summary>Can I use my own study material?<span className="learning-faq-toggle" aria-hidden="true" /></summary><p>Yes. You can create a quiz from a topic or an uploaded PDF in your study space.</p></details>
          </div>
        </div>
      </section>

      <section className="learning-closing" aria-labelledby="closing-title">
        <div className="learning-closing-card">
          <div><h2 id="closing-title" className="learning-display">What will you practise next?</h2><p>Start with one subject, one topic, or one question.</p></div>
          <Link to="/auth" className="learning-button learning-button-warm">Start practising <ArrowUpRight /></Link>
        </div>
      </section>

    </div>
  </main>
  </MotionConfig>
);

export default LandingPage;
