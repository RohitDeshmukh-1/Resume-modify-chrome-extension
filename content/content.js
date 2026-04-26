// ResumePilot — Content Script
// Handles in-page UI: floating button, quick match overlay, JD highlighting

(function () {
  if (window.__resumeAIInjected) return;
  window.__resumeAIInjected = true;

  // ─── Floating Quick-Capture Button ──────────────────────────────────────
  function createFloatingButton() {
    const existing = document.getElementById("resumeai-fab");
    if (existing) return;

    const fab = document.createElement("div");
    fab.id = "resumeai-fab";
    fab.innerHTML = `
      <div class="resumeai-fab-inner">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14,2 14,8 20,8"/>
          <line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/>
        </svg>
        <span class="resumeai-fab-label">Capture JD</span>
      </div>
    `;

    fab.addEventListener("click", () => capturePageAsJD());
    document.body.appendChild(fab);

    // Auto-show on job-related pages
    const isJobPage = isJobListing();
    if (isJobPage) {
      fab.classList.add("resumeai-fab-visible");
      showJobDetectedBanner();
    }

    // Show on text selection
    document.addEventListener("mouseup", () => {
      const selection = window.getSelection()?.toString().trim();
      if (selection && selection.length > 100) {
        fab.classList.add("resumeai-fab-visible");
        fab.dataset.mode = "selection";
      }
    });
  }

  function isJobListing() {
    const host = window.location.hostname.toLowerCase();
    const blockedHosts = ["google.", "bing.com", "duckduckgo.com", "search.yahoo.com", "yandex.", "baidu.com"];
    if (blockedHosts.some((blocked) => host.includes(blocked))) return false;

    const jobKeywords = [
      "job description", "responsibilities", "requirements", "qualifications",
      "we are hiring", "we're looking for", "about the role", "what you'll do",
      "what we're looking for", "apply now", "job requirements"
    ];
    const bodyText = document.body.innerText.toLowerCase();
    return jobKeywords.filter(kw => bodyText.includes(kw)).length >= 2;
  }

  function showJobDetectedBanner() {
    if (document.getElementById("resumeai-banner")) return;
    const banner = document.createElement("div");
    banner.id = "resumeai-banner";
    banner.innerHTML = `
      <div class="resumeai-banner-content">
        <span class="resumeai-banner-icon">⚡</span>
        <span class="resumeai-banner-text"><strong>ResumePilot</strong> detected a job listing — click to capture & tailor</span>
        <button class="resumeai-banner-btn" onclick="document.getElementById('resumeai-banner').remove()">✕</button>
      </div>
    `;
    banner.addEventListener("click", (e) => {
      if (!e.target.classList.contains("resumeai-banner-btn")) {
        capturePageAsJD();
      }
    });
    document.body.appendChild(banner);

    setTimeout(() => {
      banner.classList.add("resumeai-banner-fade");
      setTimeout(() => banner.remove(), 500);
    }, 6000);
  }

  function capturePageAsJD() {
    // Try to extract the job description intelligently
    let jdText = extractJobDescription();

    if (!jdText || jdText.length < 120) {
      showCapturedToast(0, "Could not find a clean job description. Select the JD text first.");
      return;
    }

    chrome.storage.local.set({
      pendingJD: jdText,
      pendingJDSource: window.location.href,
      pendingJDTitle: document.title
    });

    // Send to background to notify popup
    chrome.runtime.sendMessage({ type: "JD_CAPTURED", text: jdText, url: window.location.href });

    showCapturedToast(jdText.length);
  }

  function extractJobDescription() {
    const host = window.location.hostname.toLowerCase();
    const blockedHosts = ["google.", "bing.com", "duckduckgo.com", "search.yahoo.com", "yandex.", "baidu.com"];
    const selection = window.getSelection()?.toString().trim() || "";

    if (blockedHosts.some((blocked) => host.includes(blocked))) {
      return selection.length > 180 ? cleanText(selection) : "";
    }

    const selectors = [
      "[data-automation-id='jobPostingDescription']",
      "[data-test='job-description']",
      "[data-testid='job-description']",
      ".job-description", ".jobsearch-jobDescriptionText", ".description__text",
      ".job-description-body", ".posting-description", ".jobs-description",
      "[class*='job-description']", "[class*='jobDescription']",
      "[id*='job-description']", "[id*='jobDescription']",
      "article", "main", ".prose"
    ];

    const jobKeywords = [
      "responsibilities", "requirements", "qualifications", "what you'll do", "what you will do",
      "must have", "nice to have", "preferred qualifications", "years of experience", "about the role"
    ];
    const noiseKeywords = [
      "all results", "people also ask", "sponsored", "privacy", "terms", "images", "videos", "maps", "news"
    ];

    function scoreText(rawText) {
      const text = (rawText || "").replace(/\s+/g, " ").trim();
      if (text.length < 220 || text.length > 18000) return -999;

      const lower = text.toLowerCase();
      const jobHits = jobKeywords.reduce((acc, kw) => acc + (lower.includes(kw) ? 1 : 0), 0);
      const noiseHits = noiseKeywords.reduce((acc, kw) => acc + (lower.includes(kw) ? 1 : 0), 0);

      let score = jobHits * 20 - noiseHits * 18;
      if (/\b(benefits|salary|experience|skills)\b/i.test(rawText)) score += 10;

      const bulletCount = (rawText.match(/[•\-*]\s+/g) || []).length;
      score += Math.min(14, bulletCount * 2);

      if (text.length > 900) score += 12;
      if (text.length > 2000) score += 8;

      return score;
    }

    let bestText = "";
    let bestScore = -999;

    selectors.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        const candidate = el.innerText || "";
        const score = scoreText(candidate);
        if (score > bestScore) {
          bestScore = score;
          bestText = candidate;
        }
      });
    });

    if (bestScore >= 20) {
      return cleanText(bestText);
    }

    if (selection.length > 180 && scoreText(selection) >= 0) {
      return cleanText(selection);
    }

    const bodyText = document.body?.innerText || "";
    if (scoreText(bodyText) >= 30) {
      return cleanText(bodyText.slice(0, 9000));
    }

    return "";
  }

  function cleanText(text) {
    return text
      .replace(/\u00a0/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }

  function showCapturedToast(charCount, customMessage = "") {
    const toast = document.createElement("div");
    toast.className = "resumeai-toast";
    const isError = !!customMessage;
    toast.innerHTML = `
      <span>${isError ? "⚠️" : "✅"}</span>
      <div>
        <strong>${isError ? "Capture needs a cleaner source" : "Job description captured!"}</strong>
        <small>${customMessage || `${charCount} characters • Open ResumePilot to tailor your resume`}</small>
      </div>
    `;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add("resumeai-toast-show"), 10);
    setTimeout(() => {
      toast.classList.remove("resumeai-toast-show");
      setTimeout(() => toast.remove(), 300);
    }, 3500);
  }

  // ─── Quick Match Overlay ───────────────────────────────────────────────
  function showQuickMatchLoading() {
    const overlay = document.createElement("div");
    overlay.id = "resumeai-quick-match";
    overlay.innerHTML = `
      <div class="resumeai-qm-card">
        <div class="resumeai-qm-spinner"></div>
        <p>Calculating ATS match score...</p>
      </div>
    `;
    document.body.appendChild(overlay);
  }

  function showQuickMatchResult(score) {
    const overlay = document.getElementById("resumeai-quick-match");
    if (!overlay) return;

    const s = score.overallScore || 0;
    const color = s >= 75 ? "#22c55e" : s >= 50 ? "#f59e0b" : "#ef4444";
    const verdict = s >= 75 ? "Strong Match" : s >= 50 ? "Moderate Match" : "Weak Match";

    overlay.innerHTML = `
      <div class="resumeai-qm-card resumeai-qm-result">
        <button class="resumeai-qm-close" onclick="document.getElementById('resumeai-quick-match').remove()">✕</button>
        <div class="resumeai-qm-score" style="color:${color}">${s}%</div>
        <div class="resumeai-qm-verdict">${verdict}</div>
        <div class="resumeai-qm-keywords">
          ${(score.foundKeywords || []).slice(0, 5).map(k => `<span class="resumeai-kw-found">✓ ${k}</span>`).join("")}
          ${(score.missingKeywords || []).slice(0, 3).map(k => `<span class="resumeai-kw-missing">✗ ${k}</span>`).join("")}
        </div>
        <p class="resumeai-qm-tip">${score.verdict || "Open ResumePilot for full analysis"}</p>
      </div>
    `;
  }

  function highlightJDText(text) {
    if (!text) return;
    // Simple highlight: wrap page in a visual indicator
    const banner = document.createElement("div");
    banner.className = "resumeai-highlight-banner";
    banner.textContent = `📋 ResumePilot: ${text.length} characters captured from selection`;
    document.body.prepend(banner);
    setTimeout(() => banner.remove(), 3000);
  }

  // ─── Message Listener ─────────────────────────────────────────────────
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "SHOW_QUICK_MATCH_LOADING") showQuickMatchLoading();
    if (message.type === "SHOW_QUICK_MATCH_RESULT") showQuickMatchResult(message.score);
    if (message.type === "HIGHLIGHT_JD") highlightJDText(message.text);
  });

  // ─── Init ─────────────────────────────────────────────────────────────
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createFloatingButton);
  } else {
    createFloatingButton();
  }
})();
