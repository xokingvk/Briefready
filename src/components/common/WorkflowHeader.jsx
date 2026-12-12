import { Link, useNavigate } from 'react-router-dom';
import { Check, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useProject } from '../../context/ProjectContext';
import Logo from './Logo';

const WORKFLOW_STEPS = [
  { id: 'idea', label: 'Idea', path: '/' },
  { id: 'questions', label: 'Questions', path: '/questions' },
  { id: 'review', label: 'Review', path: '/review' },
  { id: 'templates', label: 'Templates', path: '/templates' },
  { id: 'confirmation', label: 'Confirm', path: '/confirmation' },
];

export default function WorkflowHeader({ currentStep }) {
  const currentIndex = WORKFLOW_STEPS.findIndex((s) => s.id === currentStep);
  const { logout } = useAuth();
  const {
    projectIdea,
    answers,
    selectedTemplates,
    resetProjectWorkflow,
  } = useProject();
  const navigate = useNavigate();

  const hasActiveWorkflowData =
    Boolean(projectIdea) ||
    Object.keys(answers || {}).length > 0 ||
    (selectedTemplates || []).length > 0;

  const handleExitWorkflow = () => {
    if (hasActiveWorkflowData) {
      const confirmed = window.confirm(
        'Exit project creation? Unfinished project details will be cleared.'
      );
      if (!confirmed) return;
    }
    resetProjectWorkflow();
    navigate('/', { replace: true });
  };

  const handleLogout = () => {
    resetProjectWorkflow();
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E6E8EC] bg-[#FAFAF8]/95">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Logo to="/" />

        {/* Stepper */}
        <nav aria-label="Workflow progress" className="hidden items-center gap-1 md:flex">
          {WORKFLOW_STEPS.map((step, index) => {
            const isCompleted = index < currentIndex;
            const isActive = index === currentIndex;

            return (
              <div key={step.id} className="flex items-center">
                {isCompleted ? (
                  <Link
                    to={step.path}
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#3B5BDB] transition-colors hover:bg-[#F1F4FD]"
                  >
                    <span className="flex h-4 w-4 items-center justify-center rounded-sm bg-[#EEF2FF] text-[#3B5BDB]">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                    {step.label}
                  </Link>
                ) : (
                  <span
                    aria-current={isActive ? 'step' : undefined}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium ${isActive
                      ? 'bg-[#EEF2FF] text-[#3B5BDB]'
                      : 'text-[#8B929C]'
                      }`}
                  >
                    <span
                      className={`flex h-4 w-4 items-center justify-center rounded-sm text-[11px] font-semibold ${isActive
                        ? 'bg-[#3B5BDB] text-white'
                        : 'bg-[#ECEEF2] text-[#6E747E]'
                        }`}
                    >
                      {index + 1}
                    </span>
                    {step.label}
                  </span>
                )}

                {index < WORKFLOW_STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="mx-1 h-px w-4 bg-[#D9DCE2]"
                  />
                )}
              </div>
            );
          })}
        </nav>

        {/* Mobile step indicator + Home exit */}
        <div className="flex items-center gap-3">
          {currentIndex >= 0 && (
            <span className="text-xs font-medium text-[#555B64] md:hidden">
              Step {currentIndex + 1} of {WORKFLOW_STEPS.length}:{' '}
              <span className="text-[#1C1E21]">
                {WORKFLOW_STEPS[currentIndex]?.label}
              </span>
            </span>
          )}
          <button
            type="button"
            onClick={handleExitWorkflow}
            className="cursor-pointer rounded-lg border border-[#D9DCE2] bg-white px-3 py-1.5 text-xs font-medium text-[#555B64] transition-colors hover:border-[#C5CAD3] hover:text-[#1C1E21]"
          >
            Exit to Home
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3 py-1.5 text-xs font-medium text-[#555B64] transition-colors hover:border-[#C5CAD3] hover:text-[#1C1E21]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
}

