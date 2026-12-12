import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  FileText,
  Layers,
  ListChecks,
  PenLine,
  LayoutTemplate,
  Users,
} from 'lucide-react';
import Navbar from '../components/common/Navbar';
import Footer from '../components/common/Footer';
import { useProject } from '../context/ProjectContext';
import { validateProjectIdea } from '../services/api';

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Describe Your Idea',
    description: 'Tell us what you want to build.',
    icon: PenLine,
  },
  {
    step: '02',
    title: 'Clarify Requirements',
    description: 'Answer guided questions to define your project.',
    icon: ListChecks,
  },
  {
    step: '03',
    title: 'Explore Designs',
    description:
      'Review generated website design references and choose your preferred direction.',
    icon: LayoutTemplate,
  },
];

const FEATURES = [
  {
    title: 'Guided Requirement Discovery',
    description:
      'Move past blank-page uncertainty with focused questions that surface goals, audience, and core scope.',
    icon: Compass,
  },
  {
    title: 'Clear Project Briefs',
    description:
      'Turn scattered notes into a structured, readable brief that anyone on your team can act on.',
    icon: FileText,
  },
  {
    title: 'Visual Design References',
    description:
      'Explore curated website layout directions early so visual expectations are grounded before development starts.',
    icon: Layers,
  },
  {
    title: 'Better Client-Building Alignment',
    description:
      'Reduce rework and miscommunication by agreeing on requirements and design direction upfront.',
    icon: Users,
  },
];

const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.4,
      delay,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

const sectionReveal = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
    },
  },
};

export default function Home() {
  const [idea, setIdea] = useState('');
  const [error, setError] = useState('');
  const textareaRef = useRef(null);
  const navigate = useNavigate();
  const { resetProjectWorkflow } = useProject();

  const focusIdeaInput = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 300);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = idea.trim();
    const validationMessage = validateProjectIdea(trimmed);

    if (validationMessage) {
      setError(validationMessage);
      textareaRef.current?.focus();
      return;
    }

    setError('');
    resetProjectWorkflow();
    setIdea('');
    navigate('/questions', { state: { projectIdea: trimmed, isNewProject: true } });
  };

  const handleIdeaChange = (e) => {
    setIdea(e.target.value);
    if (error && !validateProjectIdea(e.target.value)) {
      setError('');
    }
  };

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#FAFAF8] text-[#1C1E21]">
      <Navbar onGetStarted={focusIdeaInput} />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="mx-auto max-w-4xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24 sm:pb-28 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <motion.h1
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              custom={0}
              className="text-3xl font-semibold tracking-tight text-[#1C1E21] sm:text-5xl sm:leading-[1.12]"
            >
              Turn your idea into a clear project brief.
            </motion.h1>

            <motion.p
              variants={fadeUp}
              initial="hidden"
              animate="visible"
              custom={0.1}
              className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-[#555B64] sm:text-lg"
            >
              Describe what you want to build. We&apos;ll help you clarify the requirements,
              explore design directions, and prepare a structured project brief.
            </motion.p>
          </div>

          <motion.form
            onSubmit={handleSubmit}
            variants={fadeUp}
            initial="hidden"
            animate="visible"
            custom={0.2}
            noValidate
            className="mx-auto mt-10 max-w-2xl"
          >
            <div
              className={`rounded-xl border bg-white p-3 shadow-[0_2px_10px_rgba(16,24,40,0.04)] transition-colors sm:p-4 ${error
                ? 'border-[#C92A2A]/60 focus-within:border-[#C92A2A]'
                : 'border-[#E2E4E9] focus-within:border-[#3B5BDB]'
                }`}
            >
              <label htmlFor="project-idea" className="sr-only">
                Describe your project idea
              </label>
              <textarea
                ref={textareaRef}
                id="project-idea"
                name="projectIdea"
                rows={5}
                value={idea}
                onChange={handleIdeaChange}
                placeholder="I want to build an e-commerce website for clothing..."
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'idea-error' : 'idea-helper'}
                className="w-full resize-none border-0 bg-transparent p-1.5 text-base leading-relaxed text-[#1C1E21] placeholder:text-[#8B929C] focus:outline-none sm:text-[17px]"
              />

              <div className="mt-3 flex flex-col gap-3 border-t border-[#F0F1F4] pt-3 sm:flex-row sm:items-center sm:justify-between">
                <p id="idea-helper" className="text-xs text-[#6E747E] sm:text-sm">
                  Start with an idea. Refine it step by step.
                </p>

                <motion.button
                  type="submit"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#3B5BDB] px-5 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#324EC2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] focus-visible:ring-offset-2"
                >
                  Start Building
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </motion.button>
              </div>
            </div>

            {error && (
              <p
                id="idea-error"
                role="alert"
                className="mt-2.5 text-sm font-medium text-[#C92A2A]"
              >
                {error}
              </p>
            )}
          </motion.form>
        </section>

        {/* How It Works Section */}
        <section
          id="how-it-works"
          className="scroll-mt-20 border-t border-[#E6E8EC] bg-white py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <motion.div
              variants={sectionReveal}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="max-w-xl"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#3B5BDB]">
                How it works
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#1C1E21] sm:text-3xl">
                Three steps from rough thought to structured brief
              </h2>
            </motion.div>

            <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
              {HOW_IT_WORKS_STEPS.map((item, index) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.step}
                    variants={fadeUp}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.2 }}
                    custom={index * 0.08}
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.2 }}
                    className="rounded-xl border border-[#E6E8EC] bg-[#FAFAF8] p-6 transition-colors hover:border-[#D3D7DF]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E4E9] bg-white text-[#3B5BDB]">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="text-xs font-medium text-[#6E747E]">{item.step}</span>
                    </div>

                    <h3 className="mt-5 text-lg font-semibold text-[#1C1E21]">{item.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#555B64]">
                      {item.description}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section
          id="features"
          className="scroll-mt-20 border-t border-[#E6E8EC] bg-[#FAFAF8] py-20 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <motion.div
              variants={sectionReveal}
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true, amount: 0.2 }}
              className="max-w-xl"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#3B5BDB]">
                Features
              </p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[#1C1E21] sm:text-3xl">
                Built for clarity before you write a line of code
              </h2>
            </motion.div>

            <div className="mt-12 grid grid-cols-1 gap-6 sm:grid-cols-2">
              {FEATURES.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <motion.div
                    key={feature.title}
                    variants={fadeUp}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.2 }}
                    custom={index * 0.06}
                    whileHover={{ y: -2 }}
                    transition={{ duration: 0.2 }}
                    className="rounded-xl border border-[#E6E8EC] bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.02)] transition-colors hover:border-[#D3D7DF]"
                  >
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#F1F4FD] text-[#3B5BDB]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 text-lg font-semibold text-[#1C1E21]">{feature.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#555B64]">
                      {feature.description}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* About & Final CTA Section */}
        <section
          id="about"
          className="scroll-mt-20 border-t border-[#E6E8EC] bg-white py-20 sm:py-24"
        >
          <motion.div
            variants={sectionReveal}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, amount: 0.25 }}
            className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8"
          >
            <div className="rounded-xl border border-[#E6E8EC] bg-[#FAFAF8] px-6 py-12 sm:px-12 sm:py-16">
              <h2 className="text-2xl font-semibold tracking-tight text-[#1C1E21] sm:text-3xl">
                A better project starts with a clearer brief.
              </h2>
              <p className="mx-auto mt-3 max-w-lg text-base leading-relaxed text-[#555B64]">
                Turn your rough idea into a structured starting point.
              </p>

              <div className="mt-8">
                <motion.button
                  type="button"
                  onClick={focusIdeaInput}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#3B5BDB] px-6 py-3 text-sm font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#324EC2] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] focus-visible:ring-offset-2"
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </motion.button>
              </div>
            </div>
          </motion.div>
        </section>
      </main>

      <Footer />
    </div>
  );
}

