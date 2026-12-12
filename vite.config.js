import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function formatReadableMarkdown(payload) {
  const user = payload.user || {};
  const project = payload.project || {};
  const colors = project.color_scheme || {};
  const features = Array.isArray(project.selected_features)
    ? project.selected_features
    : [];
  const templates = Array.isArray(payload.selected_templates)
    ? payload.selected_templates
    : [];

  const featureLines =
    features.length > 0
      ? features.map((f) => `- ${f}`).join('\n')
      : '- None selected';

  const templateLines =
    templates.length > 0
      ? templates
          .map(
            (t) =>
              `### ${t.name} (${t.style})\n- Image file: \`${t.local_image_path}\`\n- Supabase storage target: \`${t.supabase_storage_path}\`\n\n![${t.name}](${t.local_image_path})`
          )
          .join('\n\n')
      : '_No templates selected._';

  return `# Project Brief — ${project.project_name || 'Untitled Project'}

**Reference ID:** \`${payload.reference_id}\`  
**Submitted At:** ${payload.submitted_at}

---

## User Contact Details

- **Name:** ${user.full_name || 'Not provided'}
- **Email:** ${user.email || 'Not provided'}
- **Notes:** ${user.notes || 'None'}

---

## Project Requirements

- **Project Name:** ${project.project_name || 'Untitled Project'}
- **Website Category:** ${project.website_category || 'Not specified'}
- **Visual Style:** ${project.visual_style || 'Not specified'}
- **Primary Colour:** \`${colors.primary || 'Not specified'}\`
- **Secondary Colour:** \`${colors.secondary || 'Not specified'}\` (${colors.name || 'Custom'})

### Original Idea
> ${project.original_idea || 'Not provided'}

### Target Audience & Goal
${project.target_audience || 'Not provided'}

### Selected Features
${featureLines}

---

## Selected Homepage Templates

${templateLines}
`;
}

function updateSubmissionsIndex(logsRoot, payload) {
  const indexPath = path.resolve(logsRoot, 'README.md');
  const row = `| \`${payload.reference_id}\` | ${payload.user?.full_name || '—'} | ${payload.user?.email || '—'} | ${payload.project?.project_name || 'Untitled'} | ${payload.selected_templates?.length || 0} | [View Brief](./${payload.reference_id}/README.md) |`;

  const header = `# BriefReady Submission Logs

Human-readable user brief submissions and selected template images, organized for Supabase integration.

| Reference ID | Name | Email | Project | Templates | Details |
| :--- | :--- | :--- | :--- | :---: | :--- |
`;

  if (!fs.existsSync(indexPath)) {
    fs.writeFileSync(indexPath, `${header}${row}\n`, 'utf-8');
    return;
  }

  const existing = fs.readFileSync(indexPath, 'utf-8');
  if (!existing.includes(payload.reference_id)) {
    fs.writeFileSync(indexPath, `${existing.trimEnd()}\n${row}\n`, 'utf-8');
  }
}

/**
 * Local dev-only Vite plugin that saves clean user details (`README.md` +
 * `user-details.json`) and copies selected template images into
 * `submission-logs/<referenceId>/` so teammates can inspect and upload to Supabase.
 */
function submissionLogPlugin() {
  return {
    name: 'briefready-submission-log',
    configureServer(server) {
      server.middlewares.use('/__submission-log', (req, res, next) => {
        if (req.method !== 'POST') {
          next();
          return;
        }

        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });

        req.on('end', () => {
          try {
            const payload = JSON.parse(body || '{}');
            const rawRef = String(payload.reference_id || `BR-${Date.now()}`);
            const safeRef = rawRef.replace(/[^a-zA-Z0-9_-]/g, '') || `BR-${Date.now()}`;

            const rootDir = process.cwd();
            const logsRoot = path.resolve(rootDir, 'submission-logs');
            const targetDir = path.resolve(logsRoot, safeRef);
            const imagesDir = path.resolve(targetDir, 'images');

            fs.mkdirSync(imagesDir, { recursive: true });

            const copiedImages = [];
            const selectedTemplates = Array.isArray(payload.selected_templates)
              ? payload.selected_templates
              : [];

            for (const tpl of selectedTemplates) {
              const sourceRel = String(tpl.source_image_path || '');
              const fileName = path.basename(sourceRel);
              if (!fileName) continue;

              const srcFile = path.resolve(rootDir, 'public', 'images', fileName);
              const destFile = path.resolve(imagesDir, fileName);

              if (fs.existsSync(srcFile)) {
                fs.copyFileSync(srcFile, destFile);
                copiedImages.push(`submission-logs/${safeRef}/images/${fileName}`);
              }
            }

            // Write readable user-details JSON
            const jsonFilePath = path.resolve(targetDir, 'user-details.json');
            fs.writeFileSync(jsonFilePath, JSON.stringify(payload, null, 2), 'utf-8');

            // Write clean human-readable README.md
            const readmeFilePath = path.resolve(targetDir, 'README.md');
            fs.writeFileSync(readmeFilePath, formatReadableMarkdown(payload), 'utf-8');

            // Update top-level submission-logs/README.md index
            updateSubmissionsIndex(logsRoot, { ...payload, reference_id: safeRef });

            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                savedToDisk: true,
                folder: `submission-logs/${safeRef}`,
                readmeFile: `submission-logs/${safeRef}/README.md`,
                jsonFile: `submission-logs/${safeRef}/user-details.json`,
                files: copiedImages,
              })
            );
          } catch (error) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                savedToDisk: false,
                error: error?.message || 'Failed to save submission log.',
              })
            );
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), submissionLogPlugin()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
    watch: {
      ignored: ['**/submission-logs/**'],
    },
  },
});
