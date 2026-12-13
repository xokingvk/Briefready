import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Image as ImageIcon,
  Layers,
  ListChecks,
  Maximize2,
  MessageSquareText,
  Palette,
  RotateCcw,
  User,
} from 'lucide-react';
import {
  formatCategoryLabel,
  formatFeatureLabel,
  formatSubmissionDate,
  formatVisualStyleLabel,
  getDeliveryStatus,
  valueOrNotProvided,
} from '../../services/adminApi';
import AISummary from './AISummary';
import { DeliveryStatusBadge } from './DeliveryBadge';
import DesignPreviewModal, { DesignThumbnail } from './DesignPreviewModal';
import ImageGallery from './ImageGallery';

function DetailField({ label, value, mono = false, fullWidth = false }) {
  const display = valueOrNotProvided(value);
  const isMissing = display === 'Not provided';

  return (
    <div className={fullWidth ? 'sm:col-span-2' : ''}>
      <dt className="text-xs font-medium text-[#6E747E]">{label}</dt>
      <dd
        className={`mt-1 text-sm ${isMissing
            ? 'text-[#8B929C] italic'
            : `font-medium text-[#1C1E21] ${mono ? 'font-mono text-xs' : ''}`
          }`}
      >
        {display}
      </dd>
    </div>
  );
}

function ColorSwatchField({ label, hex, paletteName }) {
  const cleanHex = hex && String(hex).trim();

  return (
    <div>
      <dt className="text-xs font-medium text-[#6E747E]">{label}</dt>
      <dd className="mt-1.5">
        {cleanHex ? (
          <div className="inline-flex items-center gap-2.5 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] px-3 py-2">
            <span
              className="h-6 w-6 shrink-0 rounded-md border border-black/15"
              style={{ backgroundColor: cleanHex }}
            />
            <div>
              <p className="font-mono text-xs font-medium text-[#1C1E21]">{cleanHex}</p>
              {paletteName && (
                <p className="text-[11px] text-[#6E747E]">{paletteName}</p>
              )}
            </div>
          </div>
        ) : (
          <span className="text-sm italic text-[#8B929C]">Not provided</span>
        )}
      </dd>
    </div>
  );
}

export default function SubmissionDetails({
  submission,
  groqConfigured = true,
  deliverySuccessMessage = '',
  onBack,
  onSummaryUpdated,
  onRequestDeliveryChange,
}) {
  const user = submission.user || {};
  const project = submission.project || {};
  const colors = project.color_scheme || {};
  const deliveryStatus = getDeliveryStatus(submission);
  const isDelivered = deliveryStatus === 'delivered';
  const deliveredAt = submission.delivery?.delivered_at;
  const features = Array.isArray(project.selected_features)
    ? project.selected_features
    : [];
  const selectedTemplates = Array.isArray(submission.selected_templates)
    ? submission.selected_templates
    : [];
  const images = Array.isArray(submission.images) ? submission.images : [];
  const generatedTemplates = Array.isArray(submission.generated_templates)
    ? submission.generated_templates
    : [];
  const aiAnswers = Array.isArray(submission.ai_answers)
    ? submission.ai_answers
    : [];
  const finalRequirements = submission.final_requirements || null;
  const [selectedPreviewItem, setSelectedPreviewItem] = useState(null);
  const totalGeneratedCount = images.length > 0 ? images.length : generatedTemplates.length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6"
    >
      {/* Top breadcrumb / back bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#E6E8EC] bg-white p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            className="mt-0.5 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-3 py-1.5 text-xs font-medium text-[#1C1E21] transition-colors hover:bg-[#FAFAF8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back
          </button>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-[#1C1E21] sm:text-xl">
                {valueOrNotProvided(project.project_name)}
              </h2>
              <span className="rounded-md border border-[#E2E4E9] bg-[#FAFAF8] px-2 py-0.5 font-mono text-xs font-medium text-[#1C1E21]">
                {submission.reference_id}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#6E747E]">
              Submitted {formatSubmissionDate(submission.submitted_at, { includeTime: true })}
              {submission.source ? ` · Source: ${submission.source}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <DeliveryStatusBadge status={deliveryStatus} size="md" />
          <span className="inline-flex w-fit items-center rounded-md bg-[#EEF2FF] px-2.5 py-1 text-xs font-medium text-[#3B5BDB]">
            {formatCategoryLabel(project.website_category)}
          </span>
        </div>
      </div>

      {/* Project Delivery Management */}
      <section className="rounded-xl border border-[#E6E8EC] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.03)]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span
              className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isDelivered
                  ? 'bg-[#EDF5F2] text-[#2F6F5E]'
                  : 'bg-[#FEF9EC] text-[#9A6700]'
                }`}
            >
              {isDelivered ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Clock className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-base font-semibold text-[#1C1E21]">
                  Project Delivery Management
                </h3>
                <DeliveryStatusBadge status={deliveryStatus} />
              </div>
              <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#555B64]">
                <span>
                  Submitted:{' '}
                  <strong className="font-medium text-[#1C1E21]">
                    {formatSubmissionDate(submission.submitted_at, { includeTime: true })}
                  </strong>
                </span>
                <span>
                  {isDelivered && deliveredAt ? (
                    <>
                      Delivered:{' '}
                      <strong className="font-medium text-[#2F6F5E]">
                        {formatSubmissionDate(deliveredAt, { includeTime: true })}
                      </strong>
                    </>
                  ) : (
                    'Not delivered yet'
                  )}
                </span>
              </div>
            </div>
          </div>

          {onRequestDeliveryChange && (
            <div className="flex items-center gap-2">
              {isDelivered ? (
                <button
                  type="button"
                  onClick={() => onRequestDeliveryChange(submission, 'pending')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#D9DCE2] bg-white px-4 py-2 text-xs font-medium text-[#1C1E21] transition-colors hover:border-[#C5CAD3] hover:bg-[#FAFAF8]"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-[#555B64]" aria-hidden="true" />
                  Revert to Pending
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onRequestDeliveryChange(submission, 'delivered')}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#2F6F5E] px-4 py-2 text-xs font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.06)] transition-colors hover:bg-[#25594B]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Mark as Delivered
                </button>
              )}
            </div>
          )}
        </div>

        {deliverySuccessMessage && (
          <div
            role="status"
            className="mt-4 flex items-center gap-2 rounded-lg border border-[#CFE3DC] bg-[#EDF5F2] px-3.5 py-2 text-xs font-medium text-[#2F6F5E]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{deliverySuccessMessage}</span>
          </div>
        )}
      </section>

      {/* Groq AI Summary Section */}
      <AISummary
        referenceId={submission.reference_id}
        aiSummary={submission.ai_summary}
        groqConfigured={groqConfigured}
        onSummaryUpdated={(nextSummary) =>
          onSummaryUpdated?.(submission.reference_id, nextSummary)
        }
      />

      {/* A. User Information & B. Project Overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* A. User Information */}
        <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
          <div className="flex items-center gap-2 border-b border-[#F0F1F4] pb-3">
            <User className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#1C1E21]">
              User Information
            </h3>
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailField label="Name" value={user.full_name} />
            <DetailField label="Email" value={user.email} />
            <DetailField label="Reference ID" value={submission.reference_id} mono />
            <DetailField
              label="Submission Date"
              value={formatSubmissionDate(submission.submitted_at, { includeTime: true })}
            />
            <DetailField label="Additional Notes" value={user.notes} fullWidth />
          </dl>
        </section>

        {/* B. Project Overview */}
        <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
          <div className="flex items-center gap-2 border-b border-[#F0F1F4] pb-3">
            <FileText className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#1C1E21]">
              Project Overview
            </h3>
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailField label="Project Name" value={project.project_name} />
            <DetailField
              label="Website Category"
              value={
                project.website_category
                  ? formatCategoryLabel(project.website_category)
                  : ''
              }
            />
            <DetailField
              label="Original Project Idea"
              value={project.original_idea}
              fullWidth
            />
            <DetailField
              label="Target Audience"
              value={project.target_audience}
              fullWidth
            />
            <DetailField
              label="Project Goal"
              value={project.project_goal}
              fullWidth
            />
          </dl>
        </section>
      </div>

      {/* C. Design Requirements & D. Selected Features */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* C. Design Preferences */}
        <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
          <div className="flex items-center gap-2 border-b border-[#F0F1F4] pb-3">
            <Palette className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#1C1E21]">
              Design Preferences
            </h3>
          </div>

          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <DetailField
              label="Visual Direction"
              value={
                project.visual_style ? formatVisualStyleLabel(project.visual_style) : ''
              }
              fullWidth
            />
            <ColorSwatchField
              label="Primary Colour"
              hex={colors.primary}
              paletteName={colors.name}
            />
            <ColorSwatchField
              label="Secondary Colour"
              hex={colors.secondary}
              paletteName={colors.name}
            />
            {project.other_preferences && (
              <DetailField
                label="Other Design Preferences"
                value={project.other_preferences}
                fullWidth
              />
            )}
          </dl>
        </section>

        {/* D. Requested Homepage Sections */}
        <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
          <div className="flex items-center gap-2 border-b border-[#F0F1F4] pb-3">
            <ListChecks className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#1C1E21]">
              Requested Homepage Sections &amp; Features
            </h3>
          </div>

          {features.length > 0 ? (
            <ul className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {features.map((feat) => (
                <li
                  key={feat}
                  className="flex items-center gap-2 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] px-3 py-2 text-xs font-medium text-[#1C1E21]"
                >
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-sm bg-[#EEF2FF] text-[#3B5BDB]">
                    <Check className="h-3 w-3" aria-hidden="true" />
                  </span>
                  <span>{formatFeatureLabel(feat)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm italic text-[#8B929C]">Not provided</p>
          )}
        </section>
      </div>

      {/* E. AI Discovery Answers */}
      <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F1F4] pb-3">
          <div className="flex items-center gap-2">
            <MessageSquareText className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#1C1E21]">
              AI Discovery Answers
            </h3>
          </div>
          <span className="text-xs text-[#6E747E]">
            {aiAnswers.length}{' '}
            {aiAnswers.length === 1 ? 'follow-up question' : 'follow-up questions'}
          </span>
        </div>

        {aiAnswers.length > 0 ? (
          <dl className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {aiAnswers.map((item, idx) => {
              const isSkipped = Boolean(item.skipped);
              const customOther = item.other_text && String(item.other_text).trim();
              const answerDisplay = valueOrNotProvided(item.display_answer);

              return (
                <div
                  key={item.question_id || idx}
                  className="rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-4"
                >
                  <dt className="text-xs font-medium text-[#555B64]">
                    {item.question || `Follow-up ${idx + 1}`}
                  </dt>
                  <dd className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span
                      className={`text-sm font-medium ${isSkipped ? 'italic text-[#8B929C]' : 'text-[#1C1E21]'
                        }`}
                    >
                      {answerDisplay}
                    </span>
                    {isSkipped && (
                      <span className="rounded border border-[#E2E4E9] bg-white px-2 py-0.5 text-[11px] font-medium text-[#6E747E]">
                        Skipped
                      </span>
                    )}
                  </dd>
                  {customOther && !String(item.display_answer || '').includes(customOther) && (
                    <p className="mt-1 text-xs text-[#555B64]">
                      Custom note: {customOther}
                    </p>
                  )}
                </div>
              );
            })}
          </dl>
        ) : (
          <p className="text-sm italic text-[#8B929C]">
            No AI discovery questions recorded for this submission (legacy format or skipped).
          </p>
        )}
      </section>

      {/* E. Selected Homepage References */}
      <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F1F4] pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#1C1E21]">
              Selected Homepage References ({selectedTemplates.length})
            </h3>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md bg-[#EEF2FF] px-2.5 py-0.5 text-xs font-medium text-[#3B5BDB]">
            <Check className="h-3 w-3" aria-hidden="true" />
            Chosen by User
          </span>
        </div>

        {selectedTemplates.length > 0 ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {selectedTemplates.map((tpl, idx) => {
              const title = valueOrNotProvided(tpl.template_name || tpl.name);
              const style = tpl.style || '';
              const description = tpl.template_description || tpl.description || '';
              const filename = tpl.template_filename || tpl.image_file || '';
              const refNum = tpl.template_id || tpl.id;
              const modalPayload = {
                title,
                style,
                description,
                filename,
                imageUrl: tpl.image_url || '',
                previewUrl: tpl.preview_url || '',
                isSelected: true,
              };

              return (
                <article
                  key={`${refNum || title}-${idx}`}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#3B5BDB]/35 bg-white shadow-[0_2px_8px_rgba(59,91,219,0.06)]"
                >
                  <DesignThumbnail
                    title={title}
                    imageUrl={tpl.image_url || ''}
                    previewUrl={tpl.preview_url || ''}
                    showSelectedBadge
                    onPreview={() => setSelectedPreviewItem(modalPayload)}
                  />

                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold text-[#1C1E21]">{title}</h4>
                        {refNum !== undefined && refNum !== '' && (
                          <span className="shrink-0 rounded bg-[#FAFAF8] px-1.5 py-0.5 font-mono text-[11px] text-[#6E747E] border border-[#E6E8EC]">
                            #{refNum}
                          </span>
                        )}
                      </div>
                      {style ? (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#555B64]">
                          {style}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-xs italic text-[#8B929C]">
                          Style not provided
                        </p>
                      )}
                      {description && (
                        <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[#6E747E]">
                          {description}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-[#F0F1F4] pt-3">
                      <span className="truncate font-mono text-[11px] text-[#6E747E]">
                        {filename || 'No image file'}
                      </span>

                      <button
                        type="button"
                        onClick={() => setSelectedPreviewItem(modalPayload)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md bg-[#3B5BDB] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#324EC2]"
                      >
                        <Maximize2 className="h-3 w-3" aria-hidden="true" />
                        Preview
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <p className="text-sm italic text-[#8B929C]">Not provided</p>
        )}
      </section>

      {/* F. Generated Design Images */}
      <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
        <div className="mb-4 flex items-center justify-between border-b border-[#F0F1F4] pb-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
            <h3 className="text-base font-semibold text-[#1C1E21]">
              Generated Design Images
            </h3>
          </div>
          <span className="text-xs text-[#6E747E]">
            {totalGeneratedCount}{' '}
            {totalGeneratedCount === 1 ? 'design' : 'designs'} in submission folder
          </span>
        </div>

        <ImageGallery
          images={images}
          generatedTemplates={generatedTemplates}
        />
      </section>

      {/* G. Final Project Requirements */}
      <section className="rounded-xl border border-[#E6E8EC] bg-white p-6">
        <div className="flex items-center gap-2 border-b border-[#F0F1F4] pb-3">
          <Layers className="h-4 w-4 text-[#3B5BDB]" aria-hidden="true" />
          <h3 className="text-base font-semibold text-[#1C1E21]">
            Final Project Requirements
          </h3>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 rounded-lg border border-[#E6E8EC] bg-[#FAFAF8] p-4 sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E747E]">
              Project Scope
            </p>
            <p className="mt-1 text-sm font-medium text-[#1C1E21]">
              {valueOrNotProvided(
                finalRequirements?.project_overview?.project_name || project.project_name
              )}
            </p>
            <p className="mt-0.5 text-xs text-[#555B64]">
              Category:{' '}
              {finalRequirements?.project_overview?.website_category ||
                (project.website_category
                  ? formatCategoryLabel(project.website_category)
                  : 'Not provided')}
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E747E]">
              Visual Direction
            </p>
            <p className="mt-1 text-sm font-medium text-[#1C1E21]">
              {finalRequirements?.design_preferences?.visual_style ||
                (project.visual_style
                  ? formatVisualStyleLabel(project.visual_style)
                  : 'Not provided')}
            </p>
            <p className="mt-0.5 text-xs text-[#555B64]">
              Palette: {valueOrNotProvided(colors.name)}
            </p>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6E747E]">
              Submission Status
            </p>
            <p className="mt-1 text-sm font-medium capitalize text-[#1C1E21]">
              {valueOrNotProvided(submission.status)}
            </p>
            <p className="mt-0.5 text-xs text-[#555B64]">
              Sections: {features.length} · AI answers:{' '}
              {aiAnswers.filter((a) => !a.skipped).length} · Designs:{' '}
              {selectedTemplates.length}
            </p>
          </div>
        </div>

        {Array.isArray(finalRequirements?.summary_highlights) &&
          finalRequirements.summary_highlights.length > 0 && (
            <div className="mt-4 rounded-lg border border-[#E6E8EC] bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6E747E]">
                Combined Discovery Brief Highlights
              </p>
              <ul className="mt-2 space-y-1.5 text-xs text-[#1C1E21]">
                {finalRequirements.summary_highlights.map((line, i) => (
                  <li key={i} className="leading-relaxed">
                    • {line}
                  </li>
                ))}
              </ul>
            </div>
          )}
      </section>

      <DesignPreviewModal
        item={selectedPreviewItem}
        onClose={() => setSelectedPreviewItem(null)}
      />
    </motion.div>
  );
}

