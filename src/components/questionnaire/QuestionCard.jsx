import { motion } from 'framer-motion';
import QuestionInput from './QuestionInput';

export default function QuestionCard({
  question,
  value,
  onChange,
  otherValue = '',
  onOtherChange,
  colorValue,
  onColorChange,
  error,
  projectName = '',
  websiteCategory = '',
}) {
  return (
    <motion.div
      key={question.id}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-xl border border-[#E6E8EC] bg-white p-6 shadow-[0_1px_4px_rgba(16,24,40,0.03)] sm:p-8"
    >
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold tracking-tight text-[#1C1E21] sm:text-2xl">
            {question.question}
          </h2>
          {!question.required && (
            <span className="rounded-md border border-[#E2E4E9] bg-[#FAFAF8] px-2 py-0.5 text-xs font-medium text-[#6E747E]">
              Optional
            </span>
          )}
        </div>
        {question.description && (
          <p className="mt-2 text-sm leading-relaxed text-[#555B64]">
            {question.description}
          </p>
        )}
      </div>

      <QuestionInput
        question={question}
        value={value}
        onChange={onChange}
        otherValue={otherValue}
        onOtherChange={onOtherChange}
        colorValue={colorValue}
        onColorChange={onColorChange}
        error={error}
        projectName={projectName}
        websiteCategory={websiteCategory}
      />

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-[#C92A2A]">
          {error}
        </p>
      )}
    </motion.div>
  );
}
