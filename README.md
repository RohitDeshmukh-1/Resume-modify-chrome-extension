# ResumePilot - AI Resume Tailoring Engine

ResumePilot is a production-ready Chrome extension that tailors resumes and career materials against real job descriptions using Groq + Llama 3.3.

## Problem We Solve

Job seekers often lose momentum because application prep is fragmented and repetitive:

- They manually rewrite resumes for each role, which is slow and inconsistent.
- They miss ATS keywords hidden in long job descriptions.
- Their best project evidence (often on GitHub) is not mapped to JD requirements.
- They switch between multiple tools for resume edits, cover letters, and interview prep.

ResumePilot solves this by turning a raw job description into an end-to-end application workflow: capture, analyze, tailor, score, and export from one extension popup.

## Why This Project Stands Out

- End-to-end product thinking: capture, analyze, tailor, export, and history in one workflow.
- Real-world recruiter relevance: ATS scoring, skill-gap analysis, and interview preparation.
- Strong engineering scope: Chrome MV3 architecture, background worker orchestration, resilient extraction logic, and multi-format file generation.
- Secure-by-design defaults: local storage for secrets and direct API calls to first-party providers.

## Key Capabilities

### AI Career Workflow

- Tailor resume text to specific JD requirements without fabrication.
- Generate custom cover letters.
- Calculate ATS-style compatibility score and keyword match.
- Run skill gap analysis with improvement recommendations.
- Generate interview questions with suggested answers.

### Job Description Intelligence

- One-click JD capture from supported job platforms.
- JD quality filtering to avoid noisy capture (search-result pages, generic boilerplate).
- Structured JD analysis for role, skills, and company context.

### GitHub-Aware Resume Context

- Connect GitHub via OAuth device flow or manual token.
- Match repositories to JD keywords and tech stack.
- Inject relevant project context into resume tailoring pipeline.
- Disconnect option to clear stored GitHub credentials.

### Resume I/O and Export

- Upload resume as PDF and extract editable text.
- Export generated output as TXT, DOCX, or PDF.
- Persist up to 50 previous generations for quick reuse.

## Architecture

### Architecture Diagram

```mermaid
flowchart TD
  User[Job Seeker]
  Site[Job Platform Tab]
  Popup[Popup UI<br/>popup.html + popup.js]
  Content[Content Script<br/>content.js]
  Worker[Background Service Worker<br/>service-worker.js]
  Groq[Groq API<br/>Llama 3.3]
  GitHub[GitHub API]
  Storage[(Chrome Local Storage)]
  Export[Export Engine<br/>TXT / DOCX / PDF]

  User --> Site
  User --> Popup
  Site --> Content
  Content --> Worker
  Popup --> Worker

  Worker --> Groq
  Worker --> GitHub
  Worker --> Storage
  Popup --> Storage

  Worker --> Popup
  Popup --> Export
  Export --> User
```

### High-Level Flow

1. Capture JD from supported job sites or via popup paste/capture.
2. Parse and score JD context with Groq Llama 3.3 prompts.
3. Optionally enrich tailoring context by matching GitHub repositories to JD skills.
4. Generate outputs (resume, cover letter, analysis artifacts).
5. Export in TXT/DOCX/PDF and store history locally.

### Repository Layout

```text
resume-tailor-ext/
  manifest.json
  background/service-worker.js      # API orchestration + routing
  content/content.js                # in-page capture UI
  content/content.css
  popup/popup.html                  # extension UI
  popup/popup.css
  popup/popup.js                    # state, actions, export logic
  assets/*
```

### Runtime Responsibilities

- [background/service-worker.js](background/service-worker.js): provider integrations, message routing, GitHub repo matching, AI request orchestration.
- [content/content.js](content/content.js): in-page JD capture UX and extraction heuristics.
- [popup/popup.js](popup/popup.js): user workflow state machine, validation, auth flow, render logic, exports.
- [manifest.json](manifest.json): permission boundaries and domain-scoped content injection.

## Tech Stack

### Core Platform

- Chrome Extension Manifest V3
- JavaScript (ES202x), HTML, CSS

### AI and Data Integrations

- Groq Chat Completions API
- Model: `llama-3.3-70b-versatile`
- GitHub Device Authorization Flow
- GitHub REST API (repos, languages, user profile)

### Document and Output Pipeline

- In-browser PDF text extraction for resume intake
- Client-side TXT, DOCX, and PDF export generation

### Product and Security Decisions

- Local-first secret storage via Chrome storage
- No third-party relay backend
- Scoped content-script domain matching for safer production permissions

## Local Setup

### 1. Clone and Open

1. Open this folder in VS Code.
2. Ensure `resume-tailor-ext` contains icons and source files.

### 2. Configure API Credentials

1. Get a Groq key from `https://console.groq.com`.
2. Set GitHub OAuth client ID in [popup/popup.js](popup/popup.js):

```js
const GITHUB_OAUTH_CLIENT_ID = "your_client_id_here";
```

### 3. Load Extension in Chrome

1. Go to `chrome://extensions/`.
2. Enable Developer mode.
3. Click Load unpacked.
4. Select `resume-tailor-ext`.

## Production Readiness Checklist

1. Version bump in [manifest.json](manifest.json).
2. Validate OAuth sign-in, manual token fallback, and disconnect behavior.
3. Validate JD capture + AI actions on all supported job platforms.
4. Verify TXT, DOCX, and PDF export content integrity.
5. Publish with privacy policy and clear data handling disclosures.

## Privacy and Security

- API keys and GitHub tokens are stored locally in Chrome storage.
- AI calls are sent directly to `api.groq.com`.
- GitHub metadata calls are sent directly to `api.github.com`.
- No third-party relay server is used.

## Supported Platforms for Auto In-Page Capture

- LinkedIn
- Indeed
- Glassdoor
- Monster
- ZipRecruiter
- Wellfound
- Greenhouse
- Lever
- Workday Jobs
- SmartRecruiters

Note: popup capture still works via active tab permissions, but floating in-page assist is scoped to the domains above for cleaner production permissions.
The popup now shows a fallback hint on unsupported domains so users can continue via Paste or Capture Tab.

## Recruiter-Focused Project Summary

This project demonstrates product engineering from ideation to deployable extension: robust extraction heuristics, LLM prompt orchestration, secure credential handling, GitHub context enrichment, and document export tooling. It is a practical AI assistant that solves a real candidate pain point and showcases full-stack ownership in a constrained browser runtime.
