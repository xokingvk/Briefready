import { Check } from 'lucide-react';
import ColorThemeSelector from './ColorThemeSelector';

function normalizeOption(opt) {
  if (typeof opt === 'string') {
    return { value: opt, label: opt, hint: '' };
  }
  return {
    value: opt?.value ?? opt?.label ?? '',
    label: opt?.label ?? opt?.value ?? '',
    hint: opt?.hint ?? '',
  };
}

export default function QuestionInput({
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
  if (!question) return null;

  const qType = question.type;

  if (qType === 'text') {
    return (
      <div>
        <input
          type="text"
          id={`question-${question.id}`}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={question.placeholder || 'Enter your answer...'}
          aria-invalid={Boolean(error)}
          className={`w-full rounded-lg border bg-white px-4 py-3 text-base text-[#1C1E21] placeholder:text-[#8B929C] transition-colors focus:outline-none ${
            error
              ? 'border-[#C92A2A] focus:border-[#C92A2A]'
              : 'border-[#D9DCE2] focus:border-[#3B5BDB]'
          }`}
        />
      </div>
    );
  }

  if (qType === 'textarea') {
    return (
      <div>
        <textarea
          id={`question-${question.id}`}
          rows={4}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={question.placeholder || 'Describe your requirements...'}
          aria-invalid={Boolean(error)}
          className={`w-full resize-none rounded-lg border bg-white px-4 py-3 text-base leading-relaxed text-[#1C1E21] placeholder:text-[#8B929C] transition-colors focus:outline-none ${
            error
              ? 'border-[#C92A2A] focus:border-[#C92A2A]'
              : 'border-[#D9DCE2] focus:border-[#3B5BDB]'
          }`}
        />
      </div>
    );
  }

  if (qType === 'single-choice' || qType === 'single_choice') {
    const options = (question.options || []).map(normalizeOption);
    const showOtherInput =
      Boolean(question.allowOther || question.allow_other) &&
      String(value || '').trim().toLowerCase() === 'other';

    return (
      <div className="space-y-3">
        <div
          role="radiogroup"
          aria-label={question.question}
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
        >
          {options.map((option) => {
            const isSelected = value === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onChange(option.value)}
                className={`flex w-full cursor-pointer items-start justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] ${
                  isSelected
                    ? 'border-[#3B5BDB] bg-[#F5F7FF]'
                    : 'border-[#E2E4E9] bg-white hover:border-[#C5CAD3] hover:bg-[#FAFAF8]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#1C1E21]">{option.label}</p>
                  {option.hint && (
                    <p className="mt-0.5 text-xs text-[#6E747E]">{option.hint}</p>
                  )}
                </div>
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                    isSelected
                      ? 'border-[#3B5BDB] bg-[#3B5BDB] text-white'
                      : 'border-[#C5CAD3] bg-white'
                  }`}
                >
                  {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                </span>
              </button>
            );
          })}
        </div>

        {showOtherInput && onOtherChange && (
          <div className="rounded-lg border border-[#E2E4E9] bg-[#FAFAF8] p-3.5">
            <label
              htmlFor={`question-${question.id}-other`}
              className="mb-1.5 block text-xs font-medium text-[#555B64]"
            >
              Please specify details
            </label>
            <input
              id={`question-${question.id}-other`}
              type="text"
              value={otherValue || ''}
              onChange={(e) => onOtherChange(e.target.value)}
              placeholder={question.otherPlaceholder || 'Enter your custom answer...'}
              className="w-full rounded-lg border border-[#D9DCE2] bg-white px-3.5 py-2.5 text-sm text-[#1C1E21] placeholder:text-[#8B929C] focus:border-[#3B5BDB] focus:outline-none"
            />
          </div>
        )}
      </div>
    );
  }

  if (qType === 'multiple-choice' || qType === 'multiple_choice') {
    const options = (question.options || []).map(normalizeOption);
    const selectedList = Array.isArray(value) ? value : [];
    const showOtherInput =
      Boolean(question.allowOther || question.allow_other) &&
      selectedList.some((item) => String(item).trim().toLowerCase() === 'other');

    const toggleOption = (optionValue) => {
      if (selectedList.includes(optionValue)) {
        onChange(selectedList.filter((item) => item !== optionValue));
      } else {
        onChange([...selectedList, optionValue]);
      }
    };

    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {options.map((option) => {
            const isSelected = selectedList.includes(option.value);
            return (
              <button
                key={option.value}
                type="button"
                role="checkbox"
                aria-checked={isSelected}
                onClick={() => toggleOption(option.value)}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] ${
                  isSelected
                    ? 'border-[#3B5BDB] bg-[#F5F7FF]'
                    : 'border-[#E2E4E9] bg-white hover:border-[#C5CAD3] hover:bg-[#FAFAF8]'
                }`}
              >
                <span className="text-sm font-medium text-[#1C1E21]">
                  {option.label}
                </span>
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                    isSelected
                      ? 'border-[#3B5BDB] bg-[#3B5BDB] text-white'
                      : 'border-[#C5CAD3] bg-white'
                  }`}
                >
                  {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                </span>
              </button>
            );
          })}
        </div>

        {showOtherInput && onOtherChange && (
          <div className="rounded-lg border border-[#E2E4E9] bg-[#FAFAF8] p-3.5">
            <label
              htmlFor={`question-${question.id}-other`}
              className="mb-1.5 block text-xs font-medium text-[#555B64]"
            >
              Please describe what else you need
            </label>
            <input
              id={`question-${question.id}-other`}
              type="text"
              value={otherValue || ''}
              onChange={(e) => onOtherChange(e.target.value)}
              placeholder={question.otherPlaceholder || 'Enter your custom option...'}
              className="w-full rounded-lg border border-[#D9DCE2] bg-white px-3.5 py-2.5 text-sm text-[#1C1E21] placeholder:text-[#8B929C] focus:border-[#3B5BDB] focus:outline-none"
            />
          </div>
        )}
      </div>
    );
  }

  if (qType === 'visual-direction') {
    const options = (question.options || []).map(normalizeOption);
    return (
      <div className="space-y-8">
        <div>
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#6E747E]">
            Visual Direction
          </p>
          <div
            role="radiogroup"
            aria-label={question.question}
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            {options.map((option) => {
              const isSelected = value === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => onChange(option.value)}
                  className={`flex w-full cursor-pointer items-start justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3B5BDB] ${
                    isSelected
                      ? 'border-[#3B5BDB] bg-[#F5F7FF]'
                      : 'border-[#E2E4E9] bg-white hover:border-[#C5CAD3] hover:bg-[#FAFAF8]'
                  }`}
                >
                  <div>
                    <p className="text-sm font-medium text-[#1C1E21]">{option.label}</p>
                    {option.hint && (
                      <p className="mt-0.5 text-xs text-[#6E747E]">{option.hint}</p>
                    )}
                  </div>
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      isSelected
                        ? 'border-[#3B5BDB] bg-[#3B5BDB] text-white'
                        : 'border-[#C5CAD3] bg-white'
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-[#E6E8EC] pt-6">
          <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#6E747E]">
            Preferred Colour Palette
          </p>
          <ColorThemeSelector
            value={colorValue}
            presets={question.presets || []}
            onChange={onColorChange}
            projectName={projectName}
            websiteCategory={websiteCategory}
          />
        </div>
      </div>
    );
  }

  if (qType === 'color-picker') {
    return (
      <ColorThemeSelector
        value={value}
        presets={question.presets || []}
        onChange={onChange}
        projectName={projectName}
        websiteCategory={websiteCategory}
      />
    );
  }

  return null;
}
