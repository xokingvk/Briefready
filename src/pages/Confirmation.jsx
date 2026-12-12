import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Edit3,
  LayoutTemplate,
  Loader2,
  Mail,
  User,
} from 'lucide-react';
import WorkflowHeader from '../components/common/WorkflowHeader';
import { useProject } from '../context/ProjectContext';
import { MOCK_QUESTIONS } from '../mock/questions';
import { submitFinalProject } from '../services/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getOptionLabel(questionId, value) {
  const question = MOCK_QUESTIONS.find((q) => q.id === questionId);
  if (!question) return value || 'Not provided';
  if (Array.isArray(value)) {
    return value.map((v) => question.options?.find((o) => o.value === v)?.label || v);
  }
  return question.options?.find((o) => o.value === value)?.label || value || 'Not provided';
}

export default function Confirmation() {
  const navigate = useNavigate();
  const {
    sessionId,
    projectIdea,
    answers,
    selectedTemplates,
    generatedTemplates,
    contactInfo,
    updateContactInfo,
    resetProjectWorkflow,
  } = useProject();

  const [submittedReceipt, setSubmittedReceipt] = useState(null);
  const [editingContact, setEditingContact] = useState(false);
  const [contactDraft, setContactDraft] = useState(
    contactInfo || { fullName: '', email: '', notes: '' }
  );
  const [contactError, setContactError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    setContactDraft(contactInfo || { fullName: '', email: '', notes: '' });
  }, [contactInfo]);

  const handleSaveContact = () => {
    if (!contactDraft.fullName?.trim()) {
      setContactError('Full name is required.');
      return;
    }
    if (!contactDraft.email?.trim() || !EMAIL_REGEX.test(contactDraft.email.trim())) {
      setContactError('Please enter a valid email address.');
      return;
    }
    updateContactInfo({
      fullName: contactDraft.fullName.trim(),
      email: contactDraft.email.trim(),
      notes: contactDraft.notes?.trim() || '',
    });
    setContactError('');
    setEditingContact(false);
  };

  const handleFinalSubmit = async () => {
    setSubmitError('');

    if (selectedTemplates.length === 0) {
      setSubmitError('Please select at least one homepage template before submitting.');
      return;
    }
    if (!contactInfo?.fullName?.trim() || !EMAIL_REGEX.test(contactInfo?.email || '')) {
      setEditingContact(true);
      setContactError('Please provide a valid name and email address before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitFinalProject({
        sessionId,
        projectIdea,
        answers,
        selectedTemplates,
        generatedTemplates,
        contactInfo,
      });
      setSubmittedReceipt(result);
      // Clear active workflow state immediately after successful submission so the next project starts fresh.
      resetProjectWorkflow();
    } catch (err) {
      setSubmitError(err.message || 'Unable to submit your project brief.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartNew = () => {
    setSubmittedReceipt(null);
    setSubmitError('');
    setContactError('');
    resetProjectWorkflow();
    navigate('/');
  };

  const featureLabels = getOptionLabel('core_features', answers.core_features || []);
  const categoryLabel = getOptionLabel('website_category', answers.website_category);
  const styleLabel = getOptionLabel('visual_style', answers.visual_style);

  const missingData = !projectIdea && selectedTemplates.length === 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF8] text-[#1C1E21]">
      <WorkflowHeader currentStep="confirmation" />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
        {submittedReceipt ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="rounded-xl border border-[#E6E8EC] bg-white p-8 text-center shadow-[0_1px_4px_rgba(16,24,40,0.03)] sm:p-12"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#EDF5F2] text-[#2F6F5E]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>

            <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#1C1E21] sm:text-3xl">
              Project brief submitted
            </h1>
            <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-[#555B64]">
              Your structured requirements and selected homepage{' '}
              {submittedReceipt.selectedTemplates?.length > 1 ? 'templates' : 'template'} (
              <span className="font-medium text-[#1C1E21]">
                {submittedReceipt.selectedTemplates?.map((t) => t.name).join(', ') ||
                  submittedReceipt.selectedTemplate?.name}
              </span>
              ) have been prepared for{' '}
              <span className="font-medium text-[#1C1E21]">
                {submittedReceipt.contactInfo?.email}
              </span>
              .
            </p>

            <div className="mx-auto mt-6 max-w-md rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-4 text-left text-xs text-[#555B64]">
              <div className="flex items-center justify-between py-1">
                <span>Reference ID</span>
                <span className="font-mono font-semibold text-[#1C1E21]">
                  {submittedReceipt.referenceId}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span>Submitted</span>
                <span>
                  {new Date(submittedReceipt.submittedAt).toLocaleString()}
                </span>
              </div>
              <div className="mt-2 border-t border-[#E6E8EC] pt-2 text-[11px] text-[#6E747E]">
                Your brief, requirements, and generated design files have been saved on the server and are ready for review.
              </div>
            </div>

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleStartNew}
                className="cursor-pointer rounded-lg bg-[#3B5BDB] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#324EC2]"
              >
                Start a New Brief
              </button>
              <Link
                to="/"
                onClick={() => {
                  setSubmittedReceipt(null);
                  resetProjectWorkflow();
                }}
                className="rounded-lg border border-[#D9DCE2] bg-white px-5 py-2.5 text-sm font-medium text-[#1C1E21] transition-colors hover:bg-[#FAFAF8]"
              >
                Back to Home
              </Link>
            </div>
          </motion.div>
        ) : missingData ? (
          <div className="rounded-xl border border-[#E6E8EC] bg-white p-8 text-center">
            <h1 className="text-lg font-semibold text-[#1C1E21]">
              Complete earlier steps first
            </h1>
            <p className="mt-2 text-sm text-[#555B64]">
              Enter a project idea, answer the guided questions, and pick a homepage
              template before confirming your brief.
            </p>
            <div className="mt-6">
              <Link
                to="/"
                className="inline-block rounded-lg bg-[#3B5BDB] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#324EC2]"
              >
                Go to Home
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="mb-8">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#3B5BDB]">
                Final Confirmation
              </p>
              <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#1C1E21] sm:text-3xl">
                Confirm and submit your project brief
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#555B64]">
                Review your project information, requirements, selected design template,
                and contact details before final submission.
              </p>
            </div>

            <div className="space-y-6">
              {/* Project Information & Collected Requirements */}
              <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
                <div className="flex items-center justify-between border-b border-[#F0F1F4] pb-3">
                  <h2 className="text-base font-semibold text-[#1C1E21]">
                    Project &amp; Requirement Summary
                  </h2>
                  <Link
                    to="/review"
                    className="text-xs font-medium text-[#3B5BDB] hover:underline"
                  >
                    Edit Requirements
                  </Link>
                </div>

                <dl className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <dt className="text-xs font-medium text-[#6E747E]">Project Name</dt>
                    <dd className="mt-1 text-sm font-medium text-[#1C1E21]">
                      {answers.project_name || 'Untitled Project'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#6E747E]">Category</dt>
                    <dd className="mt-1 text-sm font-medium text-[#1C1E21]">
                      {categoryLabel}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-medium text-[#6E747E]">
                      Original Project Description
                    </dt>
                    <dd className="mt-1 text-sm leading-relaxed text-[#1C1E21]">
                      {projectIdea || 'Not provided'}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-medium text-[#6E747E]">
                      Target Audience &amp; Primary Action
                    </dt>
                    <dd className="mt-1 text-sm leading-relaxed text-[#1C1E21]">
                      {answers.target_audience || 'Not provided'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#6E747E]">Visual Tone</dt>
                    <dd className="mt-1 text-sm font-medium text-[#1C1E21]">
                      {styleLabel}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-medium text-[#6E747E]">Colour Scheme</dt>
                    <dd className="mt-1 flex flex-wrap items-center gap-3 text-sm font-medium text-[#1C1E21]">
                      {answers.color_scheme?.primary ? (
                        <>
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-4 w-4 rounded-sm border border-black/15"
                              style={{ backgroundColor: answers.color_scheme.primary }}
                            />
                            <span className="font-mono text-xs">
                              Primary {answers.color_scheme.primary}
                            </span>
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className="h-4 w-4 rounded-sm border border-black/15"
                              style={{ backgroundColor: answers.color_scheme.secondary }}
                            />
                            <span className="font-mono text-xs">
                              Secondary {answers.color_scheme.secondary}
                            </span>
                          </span>
                        </>
                      ) : (
                        'Not provided'
                      )}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-xs font-medium text-[#6E747E]">
                      Selected Features
                    </dt>
                    <dd className="mt-2 flex flex-wrap gap-1.5">
                      {Array.isArray(featureLabels) && featureLabels.length > 0 ? (
                        featureLabels.map((feat) => (
                          <span
                            key={feat}
                            className="rounded-md border border-[#E2E4E9] bg-[#FAFAF8] px-2.5 py-1 text-xs font-medium text-[#1C1E21]"
                          >
                            {feat}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-[#6E747E]">None selected</span>
                      )}
                    </dd>
                  </div>
                </dl>
              </section>

              {/* Selected Homepage Templates */}
              <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
                <div className="flex items-center justify-between border-b border-[#F0F1F4] pb-3">
                  <h2 className="flex items-center gap-2 text-base font-semibold text-[#1C1E21]">
                    <LayoutTemplate className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
                    Selected Homepage Templates ({selectedTemplates.length})
                  </h2>
                  <Link
                    to="/templates"
                    className="text-xs font-medium text-[#3B5BDB] hover:underline"
                  >
                    Edit Selection
                  </Link>
                </div>

                {selectedTemplates.length > 0 ? (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {selectedTemplates.map((template) => (
                      <div
                        key={template.id}
                        className="flex flex-col gap-3 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-3.5"
                      >
                        <div className="overflow-hidden rounded-md border border-[#E6E8EC] bg-[#F4F5F7]">
                          {template.html ? (
                            <iframe
                              title={`${template.name} preview`}
                              srcDoc={template.html}
                              sandbox="allow-scripts"
                              className="aspect-[16/10] w-full border-0 pointer-events-none bg-white"
                            />
                          ) : template.previewImage ? (
                            <img
                              src={template.previewImage}
                              alt={`${template.name} preview`}
                              className="aspect-[16/10] w-full object-cover"
                            />
                          ) : (
                            <div className="flex aspect-[16/10] items-center justify-center text-xs text-[#6E747E]">
                              Generated Design Reference
                            </div>
                          )}
                        </div>
                        <div>
                          <span className="inline-block rounded-md bg-[#EEF2FF] px-2 py-0.5 text-[11px] font-medium text-[#3B5BDB]">
                            {template.style || template.styleTag || 'Custom Design'}
                          </span>
                          <h3 className="mt-1.5 text-sm font-semibold text-[#1C1E21]">
                            {template.name}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-[#555B64]">
                            {template.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 flex items-center justify-between rounded-lg border border-dashed border-[#D9DCE2] bg-[#FAFAF8] p-4">
                    <p className="text-sm text-[#555B64]">
                      No homepage templates selected yet.
                    </p>
                    <Link
                      to="/templates"
                      className="rounded-md bg-[#3B5BDB] px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Choose Templates
                    </Link>
                  </div>
                )}
              </section>

              {/* User Contact Information */}
              <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
                <div className="flex items-center justify-between border-b border-[#F0F1F4] pb-3">
                  <h2 className="text-base font-semibold text-[#1C1E21]">
                    Contact Information
                  </h2>
                  {!editingContact && (
                    <button
                      type="button"
                      onClick={() => {
                        setContactDraft(
                          contactInfo || { fullName: '', email: '', notes: '' }
                        );
                        setEditingContact(true);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[#3B5BDB] hover:underline"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden="true" />
                      Edit Contact
                    </button>
                  )}
                </div>

                {editingContact ? (
                  <div className="mt-4 space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="confirm-name"
                          className="mb-1 block text-xs font-medium text-[#555B64]"
                        >
                          Full Name
                        </label>
                        <input
                          id="confirm-name"
                          type="text"
                          value={contactDraft.fullName || ''}
                          onChange={(e) => {
                            setContactDraft({ ...contactDraft, fullName: e.target.value });
                            if (contactError) setContactError('');
                          }}
                          className="w-full rounded-lg border border-[#D9DCE2] px-3 py-2 text-sm text-[#1C1E21] focus:border-[#3B5BDB] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="confirm-email"
                          className="mb-1 block text-xs font-medium text-[#555B64]"
                        >
                          Email Address
                        </label>
                        <input
                          id="confirm-email"
                          type="email"
                          value={contactDraft.email || ''}
                          onChange={(e) => {
                            setContactDraft({ ...contactDraft, email: e.target.value });
                            if (contactError) setContactError('');
                          }}
                          className="w-full rounded-lg border border-[#D9DCE2] px-3 py-2 text-sm text-[#1C1E21] focus:border-[#3B5BDB] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor="confirm-notes"
                        className="mb-1 block text-xs font-medium text-[#555B64]"
                      >
                        Notes (optional)
                      </label>
                      <textarea
                        id="confirm-notes"
                        rows={2}
                        value={contactDraft.notes || ''}
                        onChange={(e) =>
                          setContactDraft({ ...contactDraft, notes: e.target.value })
                        }
                        className="w-full resize-none rounded-lg border border-[#D9DCE2] px-3 py-2 text-sm text-[#1C1E21] focus:border-[#3B5BDB] focus:outline-none"
                      />
                    </div>
                    {contactError && (
                      <p role="alert" className="text-xs font-medium text-[#C92A2A]">
                        {contactError}
                      </p>
                    )}
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setContactError('');
                          setEditingContact(false);
                        }}
                        className="cursor-pointer rounded-md border border-[#D9DCE2] px-3 py-1.5 text-xs font-medium text-[#555B64]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveContact}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#3B5BDB] px-3 py-1.5 text-xs font-medium text-white"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Save Contact
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="flex items-center gap-2.5 text-sm text-[#1C1E21]">
                      <User className="h-4 w-4 text-[#6E747E]" aria-hidden="true" />
                      <span>{contactInfo?.fullName || 'Not provided'}</span>
                    </div>
                    <div className="flex items-center gap-2.5 text-sm text-[#1C1E21]">
                      <Mail className="h-4 w-4 text-[#6E747E]" aria-hidden="true" />
                      <span>{contactInfo?.email || 'Not provided'}</span>
                    </div>
                    {contactInfo?.notes && (
                      <p className="text-xs text-[#555B64] sm:col-span-2">
                        Notes: {contactInfo.notes}
                      </p>
                    )}
                  </div>
                )}
              </section>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-[#C92A2A]/30 bg-[#FFF5F5] px-4 py-3 text-sm text-[#C92A2A]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Bottom Actions */}
              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
                <Link
                  to="/templates"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2.5 text-sm font-medium text-[#1C1E21] transition-colors hover:bg-[#FAFAF8]"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back to Templates
                </Link>

                <motion.button
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={submitting}
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  transition={{ duration: 0.15 }}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#3B5BDB] px-6 py-2.5 text-sm font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#324EC2] disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting Brief...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Submit Project Brief
                    </>
                  )}
                </motion.button>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

