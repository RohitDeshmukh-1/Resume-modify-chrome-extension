// ResumePilot — Popup Script
// Full application logic for the extension popup

// ══════════════════════════════════════════════════════
// STATE
// ══════════════════════════════════════════════════════
const state = {
  view: "main",       // "main" | "settings" | "history"
  activeTab: "tailor",
  apiKey: "",
  masterResume: "",
  resumeSource: "text",
  resumePdfName: "",
  githubUsername: "",
  githubToken: "",
  useGithubContext: true,
  githubMatches: [],
  userName: "",
  tone: "professional",
  jd: "",
  jdAnalysis: null,
  loading: false,
  history: []
};

const GITHUB_OAUTH_CLIENT_ID = "Ov23li5DyG47Mza4u6lv";
const HAS_GITHUB_OAUTH_CLIENT_ID =
  !!GITHUB_OAUTH_CLIENT_ID && GITHUB_OAUTH_CLIENT_ID !== "YOUR_GITHUB_OAUTH_CLIENT_ID";

const SUPPORTED_IN_PAGE_CAPTURE_DOMAINS = [
  "linkedin.com",
  "indeed.com",
  "glassdoor.com",
  "monster.com",
  "ziprecruiter.com",
  "wellfound.com",
  "greenhouse.io",
  "lever.co",
  "myworkdayjobs.com",
  "smartrecruiters.com"
];

// ══════════════════════════════════════════════════════
// DOM REFS
// ══════════════════════════════════════════════════════
const $ = (id) => document.getElementById(id);
const els = {
  views: {
    main: $("view-main"),
    settings: $("view-settings"),
    history: $("view-history")
  },
  // Header
  btnSettings: $("btn-settings"),
  btnHistory: $("btn-history"),
  // Settings
  inputApiKey: $("input-apikey"),
  btnToggleKey: $("btn-toggle-key"),
  inputUsername: $("input-username"),
  inputTone: $("input-tone"),
  inputGithubUsername: $("input-github-username"),
  inputGithubToken: $("input-github-token"),
  btnToggleGithubToken: $("btn-toggle-github-token"),
  btnGithubDisconnect: $("btn-github-disconnect"),
  btnGithubLogin: $("btn-github-login"),
  githubAuthStatus: $("github-auth-status"),
  inputMasterResume: $("input-master-resume"),
  btnUploadPdf: $("btn-upload-pdf"),
  inputResumePdf: $("input-resume-pdf"),
  pdfUploadStatus: $("pdf-upload-status"),
  resumeStats: $("resume-stats"),
  btnSaveSettings: $("btn-save-settings"),
  btnClearResume: $("btn-clear-resume"),
  saveIndicator: $("save-indicator"),
  // JD
  inputJD: $("input-jd"),
  btnPasteJD: $("btn-paste-jd"),
  btnCaptureTab: $("btn-capture-tab"),
  siteSupportNote: $("site-support-note"),
  githubMatchPanel: $("github-match-panel"),
  btnMatchGithub: $("btn-match-github"),
  inputUseGithub: $("input-use-github"),
  githubMatchSummary: $("github-match-summary"),
  githubMatchList: $("github-match-list"),
  jdMeta: $("jd-meta"),
  jdChars: $("jd-chars"),
  jdWords: $("jd-words"),
  btnAnalyzeJD: $("btn-analyze-jd"),
  // Analysis
  analysisPanel: $("analysis-panel"),
  analysisLoading: $("analysis-loading"),
  analysisResult: $("analysis-result"),
  analysisChips: $("analysis-chips"),
  atsKeywords: $("ats-keywords"),
  // Tabs
  tabs: document.querySelectorAll(".tab"),
  tabContents: document.querySelectorAll(".tab-content"),
  // Tailor
  btnTailorResume: $("btn-tailor-resume"),
  btnEditResume: $("btn-edit-resume"),
  resumeSourceLabel: $("resume-source-label"),
  // Cover Letter
  inputCompany: $("input-company"),
  btnGenCover: $("btn-gen-cover"),
  // ATS
  btnATSScore: $("btn-ats-score"),
  // Skill Gap
  btnSkillGap: $("btn-skill-gap"),
  // Interview
  inputNumQuestions: $("input-num-questions"),
  btnInterviewPrep: $("btn-interview-prep"),
  // Results
  resultArea: $("result-area"),
  resultLoading: $("result-loading"),
  loadingText: $("loading-text"),
  resultContent: $("result-content"),
  resultBadge: $("result-badge"),
  resultText: $("result-text"),
  downloadFormat: $("download-format"),
  btnCopy: $("btn-copy"),
  btnDownload: $("btn-download"),
  btnSaveVersion: $("btn-save-version"),
  atsDisplay: $("ats-display"),
  skillgapDisplay: $("skillgap-display"),
  interviewDisplay: $("interview-display"),
  // Status
  statusDot: $("status-dot"),
  statusText: $("status-text"),
  // History
  historyList: $("history-list"),
  btnClearHistory: $("btn-clear-history"),
  // Modals
  modalNoResume: $("modal-no-resume"),
  modalNoKey: $("modal-no-key")
};

// ══════════════════════════════════════════════════════
// INIT
// ══════════════════════════════════════════════════════
async function init() {
  await loadSettings();
  await loadHistory();
  bindEvents();
  await checkPendingJD();
  await updateSiteSupportNote();
  setStatus("ready", "Ready");
  updateResumeStats();
}

async function loadSettings() {
  const data = await chrome.storage.local.get([
    "apiKey", "masterResume", "resumeSource", "resumePdfName", "userName", "tone",
    "githubUsername", "githubToken", "useGithubContext", "history"
  ]);
  state.apiKey = data.apiKey || "";
  state.masterResume = data.masterResume || "";
  state.resumeSource = data.resumeSource || "text";
  state.resumePdfName = data.resumePdfName || "";
  state.githubUsername = data.githubUsername || "";
  state.githubToken = data.githubToken || "";
  state.useGithubContext = typeof data.useGithubContext === "boolean" ? data.useGithubContext : true;
  state.userName = data.userName || "";
  state.tone = data.tone || "professional";
  state.history = data.history || [];

  els.inputApiKey.value = state.apiKey;
  els.inputUsername.value = state.userName;
  els.inputTone.value = state.tone;
  els.inputGithubUsername.value = state.githubUsername;
  els.inputGithubToken.value = state.githubToken;
  els.inputUseGithub.checked = state.useGithubContext;
  configureGithubAuthUi();
  els.inputMasterResume.value = state.masterResume;
  updateGithubAuthStatus();
  updatePdfStatus();
}

async function loadHistory() {
  state.history = (await chrome.storage.local.get("history")).history || [];
  renderHistory();
}

async function checkPendingJD() {
  const { pendingJD, pendingJDTitle } = await chrome.storage.local.get(["pendingJD", "pendingJDTitle"]);
  if (pendingJD && pendingJD.length > 50) {
    els.inputJD.value = pendingJD;
    state.jd = pendingJD;
    updateJDMeta();
    // Clear it
    chrome.storage.local.remove(["pendingJD", "pendingJDTitle", "pendingJDTab"]);
    setStatus("ready", `JD captured from tab`);
  }
}

function isSupportedInPageCaptureHost(hostname) {
  return SUPPORTED_IN_PAGE_CAPTURE_DOMAINS.some((domain) =>
    hostname === domain || hostname.endsWith(`.${domain}`)
  );
}

async function updateSiteSupportNote() {
  if (!els.siteSupportNote) return;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab?.url ? new URL(tab.url) : null;

    if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) {
      els.siteSupportNote.classList.add("hidden");
      return;
    }

    const supported = isSupportedInPageCaptureHost(url.hostname.toLowerCase());
    if (supported) {
      els.siteSupportNote.classList.add("hidden");
      return;
    }

    els.siteSupportNote.textContent = "In-page auto-capture UI is limited on this domain. Use Paste or Capture Tab from the popup.";
    els.siteSupportNote.classList.remove("hidden");
  } catch {
    els.siteSupportNote.classList.add("hidden");
  }
}

// ══════════════════════════════════════════════════════
// EVENT BINDING
// ══════════════════════════════════════════════════════
function bindEvents() {
  // Navigation
  els.btnSettings.addEventListener("click", () => toggleView("settings"));
  els.btnHistory.addEventListener("click", () => toggleView("history"));

  // Settings
  els.btnToggleKey.addEventListener("click", () => {
    els.inputApiKey.type = els.inputApiKey.type === "password" ? "text" : "password";
  });

  els.btnToggleGithubToken.addEventListener("click", () => {
    els.inputGithubToken.type = els.inputGithubToken.type === "password" ? "text" : "password";
  });

  els.btnGithubLogin.addEventListener("click", signInWithGitHub);
  els.btnGithubDisconnect.addEventListener("click", disconnectGitHub);

  els.inputGithubUsername.addEventListener("input", () => {
    state.githubUsername = els.inputGithubUsername.value.trim();
    state.githubMatches = [];
    updateGithubAuthStatus();
    updateGithubPanelVisibility();
  });

  els.inputGithubToken.addEventListener("input", () => {
    state.githubToken = els.inputGithubToken.value.trim();
    state.githubMatches = [];
    updateGithubAuthStatus();
  });

  els.inputMasterResume.addEventListener("input", () => {
    state.masterResume = els.inputMasterResume.value;
    if (state.resumeSource === "pdf" && !state.masterResume.trim()) {
      state.resumeSource = "text";
      state.resumePdfName = "";
    }
    updateResumeStats();
    updatePdfStatus();
  });

  els.btnUploadPdf.addEventListener("click", () => {
    els.inputResumePdf.click();
  });

  els.inputResumePdf.addEventListener("change", handleResumePdfUpload);

  els.btnSaveSettings.addEventListener("click", saveSettings);
  els.btnClearResume.addEventListener("click", () => {
    if (confirm("Clear your master resume? This cannot be undone.")) {
      els.inputMasterResume.value = "";
      state.masterResume = "";
      state.resumeSource = "text";
      state.resumePdfName = "";
      updateResumeStats();
      updatePdfStatus();
    }
  });

  // JD Input
  els.inputJD.addEventListener("input", () => {
    state.jd = els.inputJD.value;
    updateJDMeta();
    updateGithubPanelVisibility();
    hideResults();
  });

  els.btnPasteJD.addEventListener("click", async () => {
    try {
      const text = await navigator.clipboard.readText();
      els.inputJD.value = text;
      state.jd = text;
      updateJDMeta();
      updateGithubPanelVisibility();
    } catch {
      setStatus("error", "Clipboard access denied");
    }
  });

  els.btnCaptureTab.addEventListener("click", captureActiveTab);
  els.btnAnalyzeJD.addEventListener("click", analyzeJD);
  els.btnMatchGithub.addEventListener("click", matchGitHubProjects);
  els.inputUseGithub.addEventListener("change", async () => {
    state.useGithubContext = els.inputUseGithub.checked;
    await chrome.storage.local.set({ useGithubContext: state.useGithubContext });
  });

  // Tabs
  els.tabs.forEach(tab => {
    tab.addEventListener("click", () => switchTab(tab.dataset.tab));
  });

  // Action buttons
  els.btnTailorResume.addEventListener("click", () => runAction("tailor"));
  els.btnGenCover.addEventListener("click", () => runAction("cover"));
  els.btnATSScore.addEventListener("click", () => runAction("ats"));
  els.btnSkillGap.addEventListener("click", () => runAction("skills"));
  els.btnInterviewPrep.addEventListener("click", () => runAction("interview"));
  els.btnEditResume.addEventListener("click", () => toggleView("settings"));

  // Result tools
  els.btnCopy.addEventListener("click", copyResult);
  els.btnDownload.addEventListener("click", downloadResult);
  els.btnSaveVersion.addEventListener("click", saveVersion);

  // History
  els.btnClearHistory.addEventListener("click", clearHistory);

  // Modals
  $("modal-no-resume-cancel").addEventListener("click", () => hideModal("modal-no-resume"));
  $("modal-no-resume-goto").addEventListener("click", () => {
    hideModal("modal-no-resume");
    toggleView("settings");
  });
  $("modal-no-key-cancel").addEventListener("click", () => hideModal("modal-no-key"));
  $("modal-no-key-goto").addEventListener("click", () => {
    hideModal("modal-no-key");
    toggleView("settings");
  });
}

// ══════════════════════════════════════════════════════
// VIEW MANAGEMENT
// ══════════════════════════════════════════════════════
function toggleView(targetView) {
  if (state.view === targetView) {
    // Toggle back to main
    showView("main");
  } else {
    showView(targetView);
  }
}

function showView(viewName) {
  state.view = viewName;
  Object.entries(els.views).forEach(([name, el]) => {
    el.classList.toggle("hidden", name !== viewName);
  });
  // Update header button states
  els.btnSettings.classList.toggle("active", viewName === "settings");
  els.btnHistory.classList.toggle("active", viewName === "history");
}

// ══════════════════════════════════════════════════════
// JD MANAGEMENT
// ══════════════════════════════════════════════════════
function updateJDMeta() {
  const text = state.jd.trim();
  if (text.length > 0) {
    els.jdMeta.classList.remove("hidden");
    els.jdChars.textContent = `${text.length.toLocaleString()} chars`;
    els.jdWords.textContent = `${text.split(/\s+/).filter(Boolean).length.toLocaleString()} words`;
  } else {
    els.jdMeta.classList.add("hidden");
  }

  updateGithubPanelVisibility();
}

function updateGithubPanelVisibility() {
  const hasJD = state.jd.trim().length > 120;
  const hasGithubUser = (els.inputGithubUsername.value || state.githubUsername || "").trim().length > 0;
  els.githubMatchPanel.classList.toggle("hidden", !(hasJD && hasGithubUser));
}

async function captureActiveTab() {
  try {
    setStatus("working", "Capturing tab…");
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const selectionText = window.getSelection?.().toString().trim() || "";
        const host = location.hostname.toLowerCase();
        const blockedHosts = [
          "google.", "bing.com", "duckduckgo.com", "search.yahoo.com", "yandex.", "baidu.com"
        ];

        if (blockedHosts.some((blocked) => host.includes(blocked))) {
          return selectionText.length > 180 ? selectionText : "";
        }

        const jobKeywords = [
          "responsibilities", "requirements", "qualifications", "about the role", "about this role",
          "what you'll do", "what you will do", "must have", "nice to have", "preferred qualifications",
          "years of experience", "job description", "apply now"
        ];
        const badKeywords = [
          "all results", "people also ask", "sponsored", "images", "videos", "maps",
          "news", "shopping", "sign in", "privacy", "terms", "cookie"
        ];

        function scoreText(rawText) {
          const text = (rawText || "").replace(/\s+/g, " ").trim();
          if (text.length < 220 || text.length > 18000) return -999;

          const lower = text.toLowerCase();
          let score = 0;

          const jobHits = jobKeywords.reduce((count, kw) => count + (lower.includes(kw) ? 1 : 0), 0);
          const badHits = badKeywords.reduce((count, kw) => count + (lower.includes(kw) ? 1 : 0), 0);

          score += jobHits * 22;
          score -= badHits * 18;

          if (/(\n|\.)\s*(requirements|responsibilities|qualifications)/i.test(rawText)) score += 20;
          if (/\b(experience|skills|benefits|salary)\b/i.test(rawText)) score += 10;

          const bulletCount = (rawText.match(/[•\-*]\s+/g) || []).length;
          score += Math.min(16, bulletCount * 2);

          if (text.length > 900) score += 15;
          if (text.length > 2000) score += 8;

          return score;
        }

        function gatherCandidates() {
          const selectors = [
            "[data-automation-id='jobPostingDescription']",
            "[data-test='job-description']",
            "[data-testid='job-description']",
            ".job-description", ".jobsearch-jobDescriptionText", ".description__text",
            ".job-description-body", ".posting-description", ".jobs-description",
            "[class*='job-description']", "[class*='jobDescription']",
            "[id*='job-description']", "[id*='jobDescription']",
            "article", "main"
          ];
          const candidateNodes = [];

          selectors.forEach((selector) => {
            document.querySelectorAll(selector).forEach((el) => candidateNodes.push(el));
          });

          return candidateNodes;
        }

        function normalizeOutput(text) {
          return text
            .replace(/\u00a0/g, " ")
            .replace(/\n{3,}/g, "\n\n")
            .replace(/[ \t]{2,}/g, " ")
            .trim();
        }

        let bestText = "";
        let bestScore = -999;

        for (const node of gatherCandidates()) {
          const text = node.innerText || "";
          const score = scoreText(text);
          if (score > bestScore) {
            bestScore = score;
            bestText = text;
          }
        }

        if (bestScore >= 20) {
          return normalizeOutput(bestText);
        }

        if (selectionText.length > 180 && scoreText(selectionText) >= 0) {
          return normalizeOutput(selectionText);
        }

        const bodyText = document.body?.innerText || "";
        if (scoreText(bodyText) >= 30) {
          return normalizeOutput(bodyText.slice(0, 9000));
        }

        return "";
      }
    });

    const text = results[0]?.result || "";
    if (text.length > 50) {
      els.inputJD.value = text;
      state.jd = text;
      updateJDMeta();
      setStatus("ready", `Captured ${text.length.toLocaleString()} chars`);
    } else {
      setStatus("error", "No reliable JD found. Select JD text or open the actual job page.");
    }
  } catch (e) {
    setStatus("error", "Cannot access this tab");
  }
}

async function analyzeJD() {
  if (!validateInputs(false)) return;

  els.analysisPanel.classList.remove("hidden");
  els.analysisLoading.classList.remove("hidden");
  els.analysisResult.classList.add("hidden");
  setStatus("working", "Analyzing JD…");

  const result = await chrome.runtime.sendMessage({
    type: "ANALYZE_JD",
    payload: { apiKey: state.apiKey, jobDescription: state.jd }
  });

  els.analysisLoading.classList.add("hidden");

  if (result.error) {
    setStatus("error", "Analysis failed");
    els.analysisPanel.classList.add("hidden");
    return;
  }

  state.jdAnalysis = result;
  renderJDAnalysis(result);
  els.analysisResult.classList.remove("hidden");
  setStatus("ready", `Analysis complete — ${result.role || "Role"} detected`);
}

function renderJDAnalysis(data) {
  const chips = [
    { key: "Role", val: data.role || "—" },
    { key: "Company", val: data.company || "—" },
    { key: "Level", val: data.experienceLevel || "—" },
    { key: "Domain", val: data.industryDomain || "—" },
    { key: "Stage", val: data.companyStage || "—" }
  ];

  els.analysisChips.innerHTML = chips.map(c => `
    <div class="analysis-chip">
      <span class="chip-key">${c.key}</span>
      <span class="chip-val">${c.val}</span>
    </div>
  `).join("");

  const keywords = [...(data.atsKeywords || []), ...(data.mustHaveSkills || [])].slice(0, 12);
  els.atsKeywords.innerHTML = keywords.map(kw => `<span class="kw-tag">${kw}</span>`).join("");

  // Auto-fill company name
  if (data.company && data.company !== "Not specified") {
    els.inputCompany.value = data.company;
  }
}

// ══════════════════════════════════════════════════════
// TABS
// ══════════════════════════════════════════════════════
function switchTab(tabName) {
  state.activeTab = tabName;
  els.tabs.forEach(t => t.classList.toggle("active", t.dataset.tab === tabName));
  els.tabContents.forEach(c => c.classList.toggle("active", c.id === `tab-${tabName}`));
  els.tabContents.forEach(c => c.classList.toggle("hidden", c.id !== `tab-${tabName}`));
  hideResults();
}

// ══════════════════════════════════════════════════════
// VALIDATION
// ══════════════════════════════════════════════════════
function validateInputs(requireResume = true) {
  if (!state.apiKey) {
    showModal("modal-no-key");
    return false;
  }
  if (requireResume && !state.masterResume.trim()) {
    showModal("modal-no-resume");
    return false;
  }
  if (!state.jd.trim()) {
    setStatus("error", "Please add a job description first");
    els.inputJD.focus();
    return false;
  }
  return true;
}

// ══════════════════════════════════════════════════════
// ACTIONS
// ══════════════════════════════════════════════════════
async function runAction(type) {
  if (!validateInputs()) return;

  let githubContext = null;
  if (type === "tailor" && state.useGithubContext) {
    githubContext = await ensureGithubMatches();
  }

  state.loading = true;
  showResultLoading(getLoadingText(type));
  setStatus("working", "Working…");

  try {
    let result;

    if (type === "tailor") {
      result = await chrome.runtime.sendMessage({
        type: "TAILOR_RESUME",
        payload: {
          apiKey: state.apiKey,
          masterResume: state.masterResume,
          jobDescription: state.jd,
          tone: state.tone,
          targetRole: state.jdAnalysis?.role || "",
          githubContext
        }
      });
      if (result?.error) throw new Error(result.error);
      showTextResult(result, "Tailored Resume");
      addToHistory("tailor", result, state.jdAnalysis?.role || "Job Role");

    } else if (type === "cover") {
      result = await chrome.runtime.sendMessage({
        type: "GENERATE_COVER_LETTER",
        payload: {
          apiKey: state.apiKey,
          masterResume: state.masterResume,
          jobDescription: state.jd,
          companyName: els.inputCompany.value || state.jdAnalysis?.company || "",
          tone: state.tone,
          userName: state.userName
        }
      });
      if (result?.error) throw new Error(result.error);
      showTextResult(result, "Cover Letter");
      addToHistory("cover", result, els.inputCompany.value || "Company");

    } else if (type === "ats") {
      result = await chrome.runtime.sendMessage({
        type: "ATS_SCORE",
        payload: {
          apiKey: state.apiKey,
          resume: state.masterResume,
          jobDescription: state.jd
        }
      });
      if (result?.error) throw new Error(result.error);
      showATSResult(result);

    } else if (type === "skills") {
      result = await chrome.runtime.sendMessage({
        type: "SKILL_GAP_ANALYSIS",
        payload: {
          apiKey: state.apiKey,
          masterResume: state.masterResume,
          jobDescription: state.jd
        }
      });
      if (result?.error) throw new Error(result.error);
      showSkillGapResult(result);

    } else if (type === "interview") {
      result = await chrome.runtime.sendMessage({
        type: "INTERVIEW_PREP",
        payload: {
          apiKey: state.apiKey,
          masterResume: state.masterResume,
          jobDescription: state.jd,
          numQuestions: parseInt(els.inputNumQuestions.value) || 8
        }
      });
      if (result?.error) throw new Error(result.error);
      showInterviewResult(result);
    }

    setStatus("ready", "Done ✓");
  } catch (e) {
    hideResultLoading();
    setStatus("error", e.message || "Something went wrong");
  } finally {
    state.loading = false;
  }
}

function getLoadingText(type) {
  const texts = {
    tailor: "Tailoring your resume…",
    cover: "Writing your cover letter…",
    ats: "Running ATS simulation…",
    skills: "Analyzing skill gap…",
    interview: "Generating questions…"
  };
  return texts[type] || "Processing…";
}

// ══════════════════════════════════════════════════════
// RESULT RENDERING
// ══════════════════════════════════════════════════════
function showResultLoading(text) {
  els.resultArea.classList.remove("hidden");
  els.resultLoading.classList.remove("hidden");
  els.resultContent.classList.add("hidden");
  els.atsDisplay.classList.add("hidden");
  els.skillgapDisplay.classList.add("hidden");
  els.interviewDisplay.classList.add("hidden");
  els.loadingText.textContent = text;
}

function hideResultLoading() {
  els.resultLoading.classList.add("hidden");
}

function hideResults() {
  els.resultArea.classList.add("hidden");
}

function showTextResult(text, label) {
  hideResultLoading();
  els.resultContent.classList.remove("hidden");
  els.resultBadge.textContent = label;
  els.resultText.textContent = typeof text === "string" ? text : JSON.stringify(text, null, 2);
  state._currentResult = text;
  state._currentResultLabel = label;
}

function showATSResult(data) {
  hideResultLoading();
  els.atsDisplay.classList.remove("hidden");

  const score = data.overallScore || 0;
  const color = score >= 75 ? "var(--success)" : score >= 50 ? "var(--warning)" : "var(--danger)";

  els.atsDisplay.innerHTML = `
    <div class="ats-score-ring">
      <div class="ats-score-number" style="color:${color}">${score}%</div>
      <div class="ats-score-label">${data.verdict || "ATS Match Score"}</div>
    </div>

    <div class="ats-breakdown">
      ${renderATSMetric("Keywords", data.keywordScore || 0)}
      ${renderATSMetric("Format", data.formatScore || 0)}
      ${renderATSMetric("Relevance", data.relevanceScore || 0)}
      ${renderATSMetric("Overall", data.overallScore || 0)}
    </div>

    <div class="ats-keywords-section">
      <div class="ats-kw-title">✓ Matched Keywords</div>
      <div class="ats-kw-list">
        ${(data.foundKeywords || []).map(k => `<span class="kw-found">${k}</span>`).join("")}
      </div>
    </div>

    <div class="ats-keywords-section">
      <div class="ats-kw-title">✗ Missing Keywords</div>
      <div class="ats-kw-list">
        ${(data.missingKeywords || []).map(k => `<span class="kw-missing">${k}</span>`).join("")}
      </div>
    </div>

    <div>
      <div class="ats-kw-title" style="margin-bottom:8px">Improvements</div>
      <div class="ats-improvements">
        ${(data.improvements || []).map(i => `<div class="ats-improvement-item">${i}</div>`).join("")}
      </div>
    </div>
  `;
}

function renderATSMetric(label, value) {
  const color = value >= 75 ? "var(--success)" : value >= 50 ? "var(--warning)" : "var(--danger)";
  return `
    <div class="ats-metric">
      <div class="ats-metric-label">${label}</div>
      <div class="ats-metric-value" style="color:${color}">${value}%</div>
    </div>
  `;
}

function showSkillGapResult(data) {
  hideResultLoading();
  els.skillgapDisplay.classList.remove("hidden");

  const score = data.matchScore || 0;
  const scoreColor = score >= 75 ? "var(--success)" : score >= 50 ? "var(--warning)" : "var(--danger)";
  const fitColors = {
    "Strong": "rgba(34,211,160,0.15)", "Good": "rgba(74,158,255,0.15)",
    "Moderate": "rgba(245,158,11,0.15)", "Weak": "rgba(248,113,113,0.15)"
  };
  const fitTextColors = {
    "Strong": "var(--success)", "Good": "var(--accent)",
    "Moderate": "var(--warning)", "Weak": "var(--danger)"
  };
  const fit = data.overallFit || "Moderate";

  els.skillgapDisplay.innerHTML = `
    <div class="sg-match-header">
      <div>
        <div class="sg-score" style="color:${scoreColor}">${score}%</div>
        <div style="font-size:11px;color:var(--text-muted)">Match Score</div>
      </div>
      <div class="sg-fit-badge" style="background:${fitColors[fit]||fitColors.Moderate};color:${fitTextColors[fit]||fitTextColors.Moderate}">${fit} Fit</div>
    </div>

    ${(data.matchedSkills || []).length > 0 ? `
    <div>
      <div class="sg-section-title">✓ Matched Skills</div>
      <div class="sg-skill-list">
        ${(data.matchedSkills || []).slice(0, 6).map(s => `
          <div class="sg-skill">
            <span class="sg-skill-name" style="color:var(--success)">${s.skill}</span>
            <span class="sg-skill-meta">${s.evidence || ""}</span>
          </div>
        `).join("")}
      </div>
    </div>` : ""}

    ${(data.missingCritical || []).length > 0 ? `
    <div>
      <div class="sg-section-title">✗ Critical Gaps</div>
      <div class="sg-skill-list">
        ${(data.missingCritical || []).slice(0, 5).map(s => `
          <div class="sg-skill">
            <span class="sg-skill-name" style="color:var(--danger)">${s.skill}</span>
            <span class="sg-skill-meta">${s.learningPath || s.importance || ""}</span>
          </div>
        `).join("")}
      </div>
    </div>` : ""}

    ${(data.recommendedActions || []).length > 0 ? `
    <div>
      <div class="sg-section-title">Recommended Actions</div>
      <div class="ats-improvements">
        ${(data.recommendedActions || []).map(a => `<div class="ats-improvement-item">${a}</div>`).join("")}
      </div>
    </div>` : ""}
  `;
}

function showInterviewResult(questions) {
  hideResultLoading();
  els.interviewDisplay.classList.remove("hidden");

  const arr = Array.isArray(questions) ? questions : [];

  els.interviewDisplay.innerHTML = arr.map((q, i) => `
    <div class="iq-item" onclick="this.classList.toggle('open')">
      <div class="iq-header">
        <span class="iq-type-badge iq-type-${(q.type||'behavioral').toLowerCase().split(' ')[0]}">${q.type || "Behavioral"}</span>
        <span class="iq-question">Q${i+1}. ${q.question}</span>
      </div>
      <div class="iq-body">
        <div class="iq-label">Why This Is Asked</div>
        <div class="iq-why">${q.whyAsked || ""}</div>
        <div class="iq-label">Suggested Answer</div>
        <div class="iq-answer">${q.suggestedAnswer || ""}</div>
        <span class="iq-difficulty difficulty-${(q.difficulty||'medium').toLowerCase()}">${q.difficulty || "Medium"}</span>
      </div>
    </div>
  `).join("");
}

// ══════════════════════════════════════════════════════
// RESULT TOOLS
// ══════════════════════════════════════════════════════
async function copyResult() {
  const text = els.resultText.textContent || "";
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    const orig = els.btnCopy.textContent;
    els.btnCopy.textContent = "Copied!";
    setTimeout(() => els.btnCopy.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg> Copy`, 2000);
  } catch {
    setStatus("error", "Copy failed");
  }
}

function downloadResult() {
  const text = els.resultText.textContent || "";
  if (!text) return;

  const format = els.downloadFormat?.value || "txt";
  const label = state._currentResultLabel || "resume";
  const safeBaseName = `${label.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}`;

  if (format === "pdf") {
    const pdfBytes = createPdfFromText(text);
    triggerBlobDownload(new Blob([pdfBytes], { type: "application/pdf" }), `${safeBaseName}.pdf`);
    return;
  }

  if (format === "docx") {
    const docxBytes = createDocxFromText(text);
    triggerBlobDownload(
      new Blob([docxBytes], {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      }),
      `${safeBaseName}.docx`
    );
    return;
  }

  const blob = new Blob([text], { type: "text/plain" });
  triggerBlobDownload(blob, `${safeBaseName}.txt`);
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function saveVersion() {
  const text = els.resultText.textContent;
  if (!text) return;
  addToHistory(state.activeTab, text, state.jdAnalysis?.role || "Job");
  setStatus("ready", "Version saved to history");
}

// ══════════════════════════════════════════════════════
// SETTINGS
// ══════════════════════════════════════════════════════
async function saveSettings() {
  state.apiKey = els.inputApiKey.value.trim();
  state.userName = els.inputUsername.value.trim();
  state.tone = els.inputTone.value;
  state.githubUsername = els.inputGithubUsername.value.trim();
  state.githubToken = els.inputGithubToken.value.trim();
  state.useGithubContext = els.inputUseGithub.checked;
  state.masterResume = els.inputMasterResume.value;

  if (!state.masterResume.trim()) {
    state.resumeSource = "text";
    state.resumePdfName = "";
  }

  await chrome.storage.local.set({
    apiKey: state.apiKey,
    userName: state.userName,
    tone: state.tone,
    githubUsername: state.githubUsername,
    githubToken: state.githubToken,
    useGithubContext: state.useGithubContext,
    masterResume: state.masterResume,
    resumeSource: state.resumeSource,
    resumePdfName: state.resumePdfName
  });

  els.saveIndicator.classList.remove("hidden");
  setTimeout(() => els.saveIndicator.classList.add("hidden"), 2500);
  updateResumeStats();
  updateGithubAuthStatus();
  updateGithubPanelVisibility();
  setStatus("ready", "Settings saved");
}

function updateGithubAuthStatus() {
  if (!els.githubAuthStatus) return;

  if (state.githubToken && state.githubUsername) {
    els.githubAuthStatus.textContent = `Connected as @${state.githubUsername}`;
    els.githubAuthStatus.classList.remove("muted");
    return;
  }

  if (state.githubToken) {
    els.githubAuthStatus.textContent = "Connected";
    els.githubAuthStatus.classList.remove("muted");
    return;
  }

  if (!HAS_GITHUB_OAUTH_CLIENT_ID) {
    els.githubAuthStatus.textContent = "OAuth not configured by publisher";
    els.githubAuthStatus.classList.add("muted");
    return;
  }

  els.githubAuthStatus.textContent = "Not connected";
  els.githubAuthStatus.classList.add("muted");
}

function configureGithubAuthUi() {
  if (!els.btnGithubLogin) return;

  if (HAS_GITHUB_OAUTH_CLIENT_ID) {
    els.btnGithubLogin.disabled = false;
    els.btnGithubLogin.title = "Sign in with GitHub";
  } else {
    els.btnGithubLogin.disabled = true;
    els.btnGithubLogin.title = "Publisher has not configured GitHub OAuth client ID yet";
  }
}

async function disconnectGitHub() {
  state.githubToken = "";
  state.githubUsername = "";
  state.githubMatches = [];

  els.inputGithubToken.value = "";
  els.inputGithubUsername.value = "";
  renderGithubMatches({ matches: [], topSkills: [] });

  await chrome.storage.local.remove(["githubToken", "githubUsername"]);

  updateGithubAuthStatus();
  updateGithubPanelVisibility();
  setStatus("ready", "GitHub disconnected");
}

async function signInWithGitHub() {
  if (!HAS_GITHUB_OAUTH_CLIENT_ID) {
    setStatus("error", "GitHub OAuth is not configured in this build");
    return;
  }

  els.btnGithubLogin.disabled = true;
  const originalText = els.btnGithubLogin.textContent;
  els.btnGithubLogin.textContent = "Connecting…";
  setStatus("working", "Starting GitHub sign-in…");

  try {
    const deviceRes = await fetch("https://github.com/login/device/code", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json"
      },
      body: new URLSearchParams({
        client_id: GITHUB_OAUTH_CLIENT_ID,
        scope: "repo read:user"
      })
    });

    const deviceData = await deviceRes.json();
    if (!deviceRes.ok || !deviceData.device_code) {
      throw new Error(deviceData.error_description || "Failed to start GitHub sign-in");
    }

    const verifyUrl = deviceData.verification_uri_complete || deviceData.verification_uri;
    await chrome.tabs.create({ url: verifyUrl });
    setStatus("working", `Authorize with code ${deviceData.user_code} in GitHub tab`);

    const token = await pollForGithubToken(deviceData);
    if (!token) {
      throw new Error("GitHub authorization timed out");
    }

    const userInfo = await fetchGithubUser(token);
    state.githubToken = token;
    state.githubUsername = userInfo?.login || state.githubUsername;
    state.githubMatches = [];

    els.inputGithubToken.value = state.githubToken;
    if (state.githubUsername) {
      els.inputGithubUsername.value = state.githubUsername;
    }

    await chrome.storage.local.set({
      githubToken: state.githubToken,
      githubUsername: state.githubUsername
    });

    updateGithubAuthStatus();
    updateGithubPanelVisibility();
    setStatus("ready", `GitHub connected${state.githubUsername ? ` as @${state.githubUsername}` : ""}`);
  } catch (error) {
    setStatus("error", error.message || "GitHub sign-in failed");
  } finally {
    configureGithubAuthUi();
    els.btnGithubLogin.textContent = originalText;
  }
}

async function pollForGithubToken(deviceData) {
  const startedAt = Date.now();
  const expiresMs = (deviceData.expires_in || 900) * 1000;
  let intervalMs = Math.max(3000, (deviceData.interval || 5) * 1000);

  while (Date.now() - startedAt < expiresMs) {
    await wait(intervalMs);

    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json"
      },
      body: new URLSearchParams({
        client_id: GITHUB_OAUTH_CLIENT_ID,
        device_code: deviceData.device_code,
        grant_type: "urn:ietf:params:oauth:grant-type:device_code"
      })
    });

    const tokenData = await tokenRes.json();
    if (tokenData.access_token) return tokenData.access_token;

    if (tokenData.error === "authorization_pending") {
      continue;
    }

    if (tokenData.error === "slow_down") {
      intervalMs += 2000;
      continue;
    }

    if (tokenData.error === "expired_token") {
      return "";
    }

    throw new Error(tokenData.error_description || "GitHub authorization failed");
  }

  return "";
}

async function fetchGithubUser(token) {
  try {
    const response = await fetch("https://api.github.com/user", {
      headers: {
        "Accept": "application/vnd.github+json",
        "Authorization": `Bearer ${token}`
      }
    });

    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function ensureGithubMatches() {
  if (!state.jd.trim() || !state.githubUsername) return null;
  if (state.githubMatches.length > 0) return state.githubMatches;
  return await matchGitHubProjects(true);
}

async function matchGitHubProjects(silent = false) {
  const username = (els.inputGithubUsername.value || state.githubUsername || "").trim();
  if (!username) {
    if (!silent) setStatus("error", "Add GitHub username in Settings first");
    return null;
  }
  if (!state.jd.trim()) {
    if (!silent) setStatus("error", "Add a JD before matching repositories");
    return null;
  }

  if (!silent) setStatus("working", "Matching GitHub projects to JD…");

  const response = await chrome.runtime.sendMessage({
    type: "MATCH_GITHUB_REPOS",
    payload: {
      username,
      token: (els.inputGithubToken.value || state.githubToken || "").trim(),
      jobDescription: state.jd
    }
  });

  if (response?.error) {
    if (!silent) setStatus("error", response.error);
    return null;
  }

  state.githubMatches = response.matches || [];
  renderGithubMatches(response);
  if (!silent) setStatus("ready", `Matched ${state.githubMatches.length} repos`);
  return state.githubMatches;
}

function renderGithubMatches(data) {
  const matches = data.matches || [];
  if (!matches.length) {
    els.githubMatchSummary.textContent = "No strong project match found. Try a more specific JD or token with private repo access.";
    els.githubMatchList.innerHTML = "";
    return;
  }

  const topSkills = (data.topSkills || []).slice(0, 8);
  els.githubMatchSummary.textContent = `Top ${matches.length} repos selected for this JD. Skills: ${topSkills.join(", ") || "none"}`;

  els.githubMatchList.innerHTML = matches
    .slice(0, 6)
    .map(
      (m) => `<span class="kw-tag" title="${m.description || ""}">${m.name}${m.score ? ` (${m.score})` : ""}</span>`
    )
    .join("");
}

function createPdfFromText(text) {
  const lines = text.replace(/\r/g, "").split("\n");
  const escapedLines = lines.map((line) => line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)"));

  const pageWidth = 595;
  const pageHeight = 842;
  const marginLeft = 48;
  const marginTop = 56;
  const lineHeight = 14;
  const linesPerPage = 50;

  const pages = [];
  for (let i = 0; i < escapedLines.length; i += linesPerPage) {
    pages.push(escapedLines.slice(i, i + linesPerPage));
  }
  if (!pages.length) pages.push([""]);

  const objects = [];

  function addObject(content) {
    objects.push(content);
    return objects.length;
  }

  const fontObjectId = addObject("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const contentObjectIds = [];
  const pageObjectIds = [];

  pages.forEach((pageLines) => {
    const textOps = ["BT", "/F1 11 Tf", `${marginLeft} ${pageHeight - marginTop} Td`, `${lineHeight} TL`];
    pageLines.forEach((line, index) => {
      if (index === 0) {
        textOps.push(`(${line || " "}) Tj`);
      } else {
        textOps.push("T*");
        textOps.push(`(${line || " "}) Tj`);
      }
    });
    textOps.push("ET");
    const stream = textOps.join("\n");
    const contentId = addObject(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    contentObjectIds.push(contentId);
  });

  const pagesRootId = addObject("<< /Type /Pages /Kids [] /Count 0 >>");

  contentObjectIds.forEach((contentId) => {
    const pageId = addObject(
      `<< /Type /Page /Parent ${pagesRootId} 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 ${fontObjectId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageObjectIds.push(pageId);
  });

  objects[pagesRootId - 1] = `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageObjectIds.length} >>`;
  const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesRootId} 0 R >>`);

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  objects.forEach((obj, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${obj}\nendobj\n`;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new TextEncoder().encode(pdf);
}

function createDocxFromText(text) {
  const escapedParagraphs = text
    .replace(/\r/g, "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) =>
      `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`
    )
    .join("");

  const files = [
    {
      name: "[Content_Types].xml",
      content:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
        `</Types>`
    },
    {
      name: "_rels/.rels",
      content:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
        `</Relationships>`
    },
    {
      name: "word/document.xml",
      content:
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
        `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">` +
        `<w:body>${escapedParagraphs || "<w:p><w:r><w:t></w:t></w:r></w:p>"}<w:sectPr/></w:body>` +
        `</w:document>`
    }
  ];

  return buildZip(files);
}

function escapeXml(value) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildZip(files) {
  const fileEntries = [];
  const centralEntries = [];
  let offset = 0;

  files.forEach((file) => {
    const nameBytes = new TextEncoder().encode(file.name);
    const dataBytes = new TextEncoder().encode(file.content);
    const crc = crc32(dataBytes);

    const localHeader = concatUint8Arrays([
      uint32ToBytes(0x04034b50),
      uint16ToBytes(20),
      uint16ToBytes(0),
      uint16ToBytes(0),
      uint16ToBytes(0),
      uint16ToBytes(0),
      uint32ToBytes(crc),
      uint32ToBytes(dataBytes.length),
      uint32ToBytes(dataBytes.length),
      uint16ToBytes(nameBytes.length),
      uint16ToBytes(0),
      nameBytes,
      dataBytes
    ]);

    fileEntries.push(localHeader);

    const centralHeader = concatUint8Arrays([
      uint32ToBytes(0x02014b50),
      uint16ToBytes(20),
      uint16ToBytes(20),
      uint16ToBytes(0),
      uint16ToBytes(0),
      uint16ToBytes(0),
      uint16ToBytes(0),
      uint32ToBytes(crc),
      uint32ToBytes(dataBytes.length),
      uint32ToBytes(dataBytes.length),
      uint16ToBytes(nameBytes.length),
      uint16ToBytes(0),
      uint16ToBytes(0),
      uint16ToBytes(0),
      uint16ToBytes(0),
      uint32ToBytes(0),
      uint32ToBytes(offset),
      nameBytes
    ]);

    centralEntries.push(centralHeader);
    offset += localHeader.length;
  });

  const centralDirectory = concatUint8Arrays(centralEntries);
  const fileData = concatUint8Arrays(fileEntries);

  const endRecord = concatUint8Arrays([
    uint32ToBytes(0x06054b50),
    uint16ToBytes(0),
    uint16ToBytes(0),
    uint16ToBytes(files.length),
    uint16ToBytes(files.length),
    uint32ToBytes(centralDirectory.length),
    uint32ToBytes(fileData.length),
    uint16ToBytes(0)
  ]);

  return concatUint8Arrays([fileData, centralDirectory, endRecord]);
}

function concatUint8Arrays(chunks) {
  const totalSize = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(totalSize);
  let pointer = 0;
  chunks.forEach((chunk) => {
    output.set(chunk, pointer);
    pointer += chunk.length;
  });
  return output;
}

function uint16ToBytes(value) {
  return new Uint8Array([value & 0xff, (value >> 8) & 0xff]);
}

function uint32ToBytes(value) {
  return new Uint8Array([
    value & 0xff,
    (value >> 8) & 0xff,
    (value >> 16) & 0xff,
    (value >> 24) & 0xff
  ]);
}

function crc32(bytes) {
  let crc = 0 ^ -1;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = (crc >>> 8) ^ CRC32_TABLE[(crc ^ bytes[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function updateResumeStats() {
  const text = els.inputMasterResume.value;
  state.masterResume = text;

  if (text.trim()) {
    const words = text.trim().split(/\s+/).length;
    const chars = text.length;
    els.resumeStats.textContent = `${words.toLocaleString()} words · ${chars.toLocaleString()} chars`;
  } else {
    els.resumeStats.textContent = "";
  }

  // Update resume source label in main view
  if (text.trim()) {
    const words = text.trim().split(/\s+/).length;
    const sourceTag = state.resumeSource === "pdf" ? `PDF: ${state.resumePdfName || "uploaded resume"}` : "Master Resume";
    els.resumeSourceLabel.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>
      ${sourceTag} · ${words.toLocaleString()} words
    `;
  } else {
    els.resumeSourceLabel.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14,2 14,8 20,8"/></svg>
      Master Resume
    `;
  }
}

function updatePdfStatus() {
  if (!els.pdfUploadStatus) return;

  if (state.resumeSource === "pdf" && state.resumePdfName) {
    els.pdfUploadStatus.textContent = `${state.resumePdfName} loaded`;
    els.pdfUploadStatus.classList.remove("muted");
  } else {
    els.pdfUploadStatus.textContent = "No PDF selected";
    els.pdfUploadStatus.classList.add("muted");
  }
}

async function handleResumePdfUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    setStatus("error", "Please select a PDF file");
    return;
  }

  setStatus("working", "Extracting text from PDF…");

  try {
    const arrayBuffer = await file.arrayBuffer();
    const parsedText = await extractTextFromPdf(arrayBuffer);

    if (!parsedText || parsedText.trim().length < 80) {
      throw new Error("Could not extract enough text from this PDF");
    }

    state.masterResume = parsedText;
    state.resumeSource = "pdf";
    state.resumePdfName = file.name;

    els.inputMasterResume.value = parsedText;
    updateResumeStats();
    updatePdfStatus();

    await chrome.storage.local.set({
      masterResume: state.masterResume,
      resumeSource: state.resumeSource,
      resumePdfName: state.resumePdfName
    });

    setStatus("ready", `Loaded PDF: ${file.name}`);
  } catch (error) {
    setStatus("error", error.message || "Failed to parse PDF");
  } finally {
    event.target.value = "";
  }
}

async function extractTextFromPdf(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const raw = new TextDecoder("latin1").decode(bytes);
  const chunks = [];
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;

  while ((match = streamRegex.exec(raw)) !== null) {
    const streamStart = match.index;
    const streamData = match[1];
    const headerContext = raw.slice(Math.max(0, streamStart - 220), streamStart);

    let streamBytes = latin1ToBytes(streamData);
    if (/\/FlateDecode/.test(headerContext)) {
      const inflated = await inflateDeflateStream(streamBytes);
      if (inflated) streamBytes = inflated;
    }

    const streamText = new TextDecoder("latin1").decode(streamBytes);
    const extracted = extractPdfOperatorsText(streamText);
    if (extracted) chunks.push(extracted);
  }

  if (chunks.length === 0) {
    return extractPdfOperatorsText(raw);
  }

  return chunks
    .join("\n")
    .replace(/\s{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function latin1ToBytes(text) {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    out[i] = text.charCodeAt(i) & 0xff;
  }
  return out;
}

async function inflateDeflateStream(bytes) {
  if (typeof DecompressionStream === "undefined") return null;
  try {
    const decompressedStream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
    const buffer = await new Response(decompressedStream).arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

function extractPdfOperatorsText(pdfLikeText) {
  const textRuns = [];

  const simpleMatches = pdfLikeText.matchAll(/\(([^()]*)\)\s*Tj/g);
  for (const m of simpleMatches) {
    textRuns.push(unescapePdfString(m[1]));
  }

  const arrayMatches = pdfLikeText.matchAll(/\[(.*?)\]\s*TJ/gs);
  for (const m of arrayMatches) {
    const segment = m[1];
    const innerStrings = segment.match(/\(([^()]*)\)/g) || [];
    for (const piece of innerStrings) {
      textRuns.push(unescapePdfString(piece.slice(1, -1)));
    }
  }

  const hexMatches = pdfLikeText.matchAll(/<([0-9A-Fa-f]{4,})>\s*Tj/g);
  for (const m of hexMatches) {
    textRuns.push(decodePdfHexString(m[1]));
  }

  return textRuns
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .trim();
}

function unescapePdfString(text) {
  return text
    .replace(/\\\(/g, "(")
    .replace(/\\\)/g, ")")
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\n")
    .replace(/\\t/g, "\t")
    .replace(/\\f/g, "")
    .replace(/\\b/g, "")
    .replace(/\\\\/g, "\\");
}

function decodePdfHexString(hex) {
  const cleaned = hex.length % 2 === 0 ? hex : `${hex}0`;
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes[i / 2] = parseInt(cleaned.slice(i, i + 2), 16);
  }

  if (bytes.length > 1 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    try {
      return new TextDecoder("utf-16be").decode(bytes.slice(2));
    } catch {
      return new TextDecoder("latin1").decode(bytes);
    }
  }

  return new TextDecoder("latin1").decode(bytes);
}

// ══════════════════════════════════════════════════════
// HISTORY
// ══════════════════════════════════════════════════════
async function addToHistory(type, content, label) {
  const item = {
    id: Date.now(),
    type,
    label: label || "Untitled",
    content: typeof content === "string" ? content : JSON.stringify(content),
    timestamp: new Date().toISOString(),
    jd: state.jd.substring(0, 200)
  };

  state.history.unshift(item);
  if (state.history.length > 50) state.history = state.history.slice(0, 50);

  await chrome.storage.local.set({ history: state.history });
  renderHistory();
}

function renderHistory() {
  if (state.history.length === 0) {
    els.historyList.innerHTML = `
      <div class="empty-state">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg>
        <p>No history yet.<br/>Tailor your first resume to get started.</p>
      </div>
    `;
    return;
  }

  const typeLabels = {
    tailor: "Resume", cover: "Cover Letter", ats: "ATS Score",
    skills: "Skill Gap", interview: "Interview Prep"
  };

  els.historyList.innerHTML = state.history.map(item => `
    <div class="history-item" data-id="${item.id}">
      <div class="history-item-header">
        <div class="history-item-title">${item.label}</div>
        <span class="history-item-type">${typeLabels[item.type] || item.type}</span>
      </div>
      <div class="history-item-meta">${formatDate(item.timestamp)}</div>
    </div>
  `).join("");

  // Click to restore
  els.historyList.querySelectorAll(".history-item").forEach(el => {
    el.addEventListener("click", () => {
      const id = parseInt(el.dataset.id);
      const item = state.history.find(h => h.id === id);
      if (!item) return;
      showView("main");
      if (["tailor", "cover"].includes(item.type)) {
        switchTab(item.type === "cover" ? "cover" : "tailor");
        showTextResult(item.content, typeLabels[item.type] || "Result");
      }
    });
  });
}

async function clearHistory() {
  if (!confirm("Clear all history?")) return;
  state.history = [];
  await chrome.storage.local.set({ history: [] });
  renderHistory();
}

function formatDate(iso) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return "just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ══════════════════════════════════════════════════════
// STATUS
// ══════════════════════════════════════════════════════
function setStatus(type, text) {
  els.statusDot.className = `status-dot ${type}`;
  els.statusText.textContent = text;
}

// ══════════════════════════════════════════════════════
// MODALS
// ══════════════════════════════════════════════════════
function showModal(id) { $(id).classList.remove("hidden"); }
function hideModal(id) { $(id).classList.add("hidden"); }

// ══════════════════════════════════════════════════════
// BOOT
// ══════════════════════════════════════════════════════
document.addEventListener("DOMContentLoaded", init);
