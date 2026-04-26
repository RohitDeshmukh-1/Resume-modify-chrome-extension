// ResumePilot — Background Service Worker
// Handles API calls, context menus, and cross-tab communication

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODEL   = "llama-3.3-70b-versatile";

// ─── Context Menu Setup ────────────────────────────────────────────────────
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "resumeai-extract-jd",
    title: "📋 Extract Job Description with ResumePilot",
    contexts: ["selection", "page"]
  });

  chrome.contextMenus.create({
    id: "resumeai-quick-match",
    title: "⚡ Quick ATS Match Score",
    contexts: ["selection"]
  });

  console.log("[ResumePilot] Extension installed & context menus created.");
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "resumeai-extract-jd") {
    const text = info.selectionText || "";
    await chrome.storage.local.set({ pendingJD: text, pendingJDTab: tab.id });
    chrome.action.openPopup?.();
    // Notify content script to highlight extracted text
    chrome.tabs.sendMessage(tab.id, { type: "HIGHLIGHT_JD", text });
  }

  if (info.menuItemId === "resumeai-quick-match") {
    const text = info.selectionText || "";
    const { apiKey, masterResume } = await chrome.storage.local.get(["apiKey", "masterResume"]);
    if (!apiKey || !masterResume) {
      chrome.notifications.create({
        type: "basic",
        iconUrl: "../assets/icon48.png",
        title: "ResumePilot",
        message: "Please set your API key and master resume in the extension popup first."
      });
      return;
    }
    chrome.tabs.sendMessage(tab.id, { type: "SHOW_QUICK_MATCH_LOADING" });
    const score = await quickATSScore(text, masterResume, apiKey);
    chrome.tabs.sendMessage(tab.id, { type: "SHOW_QUICK_MATCH_RESULT", score });
  }
});

// ─── Message Router ────────────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "TAILOR_RESUME") {
    handleTailorResume(message.payload).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true; // async
  }

  if (message.type === "GENERATE_COVER_LETTER") {
    handleCoverLetter(message.payload).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true;
  }

  if (message.type === "ANALYZE_JD") {
    handleAnalyzeJD(message.payload).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true;
  }

  if (message.type === "SKILL_GAP_ANALYSIS") {
    handleSkillGap(message.payload).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true;
  }

  if (message.type === "INTERVIEW_PREP") {
    handleInterviewPrep(message.payload).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true;
  }

  if (message.type === "ATS_SCORE") {
    handleATSScore(message.payload).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true;
  }

  if (message.type === "MATCH_GITHUB_REPOS") {
    handleMatchGithubRepos(message.payload).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true;
  }
});

// ─── Core API Call (Groq — OpenAI-compatible) ─────────────────────────────
async function callClaude(apiKey, systemPrompt, userMessage, maxTokens = 2000) {
  const response = await fetch(GROQ_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: GROQ_MODEL,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user",   content: userMessage }
      ]
    })
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || `Groq API error: ${response.status}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

// ─── Feature Handlers ─────────────────────────────────────────────────────

async function handleTailorResume({ apiKey, masterResume, jobDescription, tone, targetRole, githubContext }) {
  const githubProjectsText = Array.isArray(githubContext) && githubContext.length
    ? `\n\nRELEVANT GITHUB PROJECTS (use only if truly relevant):\n${githubContext
        .map((repo, index) => {
          const topics = (repo.topics || []).join(", ");
          return `${index + 1}. ${repo.name} (${repo.url || ""})\nDescription: ${repo.description || "N/A"}\nLanguages: ${(repo.languages || []).join(", ") || "N/A"}\nTopics: ${topics || "N/A"}\nJD match reason: ${repo.matchReason || "Potentially relevant"}`;
        })
        .join("\n\n")}`
    : "";

  const systemPrompt = `You are an elite resume strategist and ATS optimization expert with 15+ years of experience helping candidates land roles at top companies. You understand ATS systems deeply, keyword optimization, and what hiring managers at top-tier companies look for.

Your task: Transform the provided master resume to be perfectly tailored for the specific job description. 

Rules:
- NEVER fabricate experience, skills, or achievements that aren't in the master resume
- Reorder bullet points to prioritize most relevant experience first
- Mirror the exact language and keywords from the JD
- Quantify achievements where possible using existing data
- Adjust the professional summary to speak directly to this role
- Emphasize transferable skills
- If relevant GitHub projects are provided, weave them into projects/skills sections naturally without inventing claims
- Maintain ${tone || "professional"} tone throughout
- Output ONLY the tailored resume text, no commentary`;

  const userMessage = `TARGET ROLE: ${targetRole || "as specified in JD"}

MASTER RESUME:
${masterResume}

JOB DESCRIPTION:
${jobDescription}${githubProjectsText}

Please tailor my resume for this role. Output the complete tailored resume.`;

  return await callClaude(apiKey, systemPrompt, userMessage, 3000);
}

async function handleCoverLetter({ apiKey, masterResume, jobDescription, companyName, tone, userName }) {
  const systemPrompt = `You are a world-class career coach who writes compelling, authentic cover letters that get callbacks. You write with genuine human voice, specific company research awareness, and a narrative that connects the candidate's story to the company's mission. Never write generic, template-sounding cover letters.`;

  const userMessage = `Write a compelling cover letter for ${userName || "the candidate"} applying to ${companyName || "this company"}.

RESUME:
${masterResume}

JOB DESCRIPTION:
${jobDescription}

Tone: ${tone || "professional yet personable"}

Requirements:
- 3-4 paragraphs, under 400 words
- Opening hook that's NOT "I am writing to apply for..."
- Specific connection to company/role
- 2-3 concrete achievements from the resume that directly map to JD requirements
- Authentic closing with clear CTA
- Output ONLY the cover letter text`;

  return await callClaude(apiKey, systemPrompt, userMessage, 1500);
}

async function handleAnalyzeJD({ apiKey, jobDescription }) {
  const systemPrompt = `You are an expert at parsing job descriptions and extracting structured information for job seekers. Always respond with valid JSON only.`;

  const userMessage = `Analyze this job description and extract structured information.

JOB DESCRIPTION:
${jobDescription}

Return ONLY a JSON object with this exact structure:
{
  "role": "Job title",
  "company": "Company name or 'Not specified'",
  "location": "Location or 'Remote'",
  "experienceLevel": "Entry/Mid/Senior/Staff/Principal",
  "yearsRequired": "X-Y years or 'Not specified'",
  "mustHaveSkills": ["skill1", "skill2"],
  "niceToHaveSkills": ["skill1", "skill2"],
  "techStack": ["tech1", "tech2"],
  "softSkills": ["skill1", "skill2"],
  "keyResponsibilities": ["resp1", "resp2", "resp3"],
  "redFlags": ["any concerning aspects"],
  "salaryRange": "Range or 'Not specified'",
  "atsKeywords": ["keyword1", "keyword2", "keyword3", "keyword4", "keyword5"],
  "companyStage": "Startup/Scale-up/Enterprise/Public",
  "industryDomain": "Domain area"
}`;

  const raw = await callClaude(apiKey, systemPrompt, userMessage, 1500);
  try {
    const cleaned = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return { error: "Failed to parse JD analysis", raw };
  }
}

async function handleSkillGap({ apiKey, masterResume, jobDescription }) {
  const systemPrompt = `You are a skills assessment expert who identifies gaps between a candidate's profile and job requirements. Always respond with valid JSON only.`;

  const userMessage = `Analyze the skill gap between this resume and job description.

RESUME:
${masterResume}

JOB DESCRIPTION:
${jobDescription}

Return ONLY a JSON object:
{
  "matchScore": 85,
  "matchedSkills": [{"skill": "Python", "evidence": "3 years at X"}],
  "missingCritical": [{"skill": "Kubernetes", "importance": "Required", "learningPath": "2-3 weeks with official docs"}],
  "missingNiceToHave": [{"skill": "GraphQL", "importance": "Preferred"}],
  "strengthsToHighlight": ["Your X experience is perfect because..."],
  "weaknessesToAddress": ["Gap in Y could be addressed by mentioning..."],
  "overallFit": "Strong/Good/Moderate/Weak",
  "recommendedActions": ["Action 1", "Action 2", "Action 3"]
}`;

  const raw = await callClaude(apiKey, systemPrompt, userMessage, 1500);
  try {
    const cleaned = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return { error: "Parse failed", raw };
  }
}

async function handleInterviewPrep({ apiKey, masterResume, jobDescription, numQuestions }) {
  const systemPrompt = `You are a top-tier interview coach who prepares candidates for interviews at leading companies. You generate realistic, challenging interview questions based on both the role requirements and the candidate's specific background.`;

  const userMessage = `Generate ${numQuestions || 10} interview questions for this candidate and role.

RESUME:
${masterResume}

JOB DESCRIPTION:
${jobDescription}

Return ONLY a JSON array:
[
  {
    "type": "Behavioral/Technical/Situational/Cultural",
    "question": "Tell me about a time when...",
    "whyAsked": "Tests X competency which is critical for this role",
    "suggestedAnswer": "Use STAR method: Situation...",
    "difficulty": "Easy/Medium/Hard"
  }
]`;

  const raw = await callClaude(apiKey, systemPrompt, userMessage, 2500);
  try {
    const cleaned = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return { error: "Parse failed", raw };
  }
}

async function handleATSScore({ apiKey, resume, jobDescription }) {
  const systemPrompt = `You are an ATS (Applicant Tracking System) simulator. You evaluate resumes exactly like modern ATS systems do. Always respond with valid JSON only.`;

  const userMessage = `Score this resume against the job description as an ATS system would.

RESUME:
${resume}

JOB DESCRIPTION:
${jobDescription}

Return ONLY a JSON object:
{
  "overallScore": 78,
  "keywordScore": 82,
  "formatScore": 90,
  "relevanceScore": 75,
  "foundKeywords": ["keyword1", "keyword2"],
  "missingKeywords": ["keyword3", "keyword4"],
  "formatIssues": ["Issue 1", "Issue 2"],
  "improvements": ["Specific improvement 1", "Specific improvement 2"],
  "verdict": "Likely to pass/May be filtered/Likely filtered"
}`;

  const raw = await callClaude(apiKey, systemPrompt, userMessage, 1000);
  try {
    const cleaned = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return { error: "Parse failed", raw };
  }
}

async function quickATSScore(jobText, resume, apiKey) {
  try {
    const result = await handleATSScore({ apiKey, resume, jobDescription: jobText });
    return result;
  } catch {
    return { overallScore: 0, error: "Failed to calculate" };
  }
}

async function handleMatchGithubRepos({ username, token, jobDescription }) {
  if (!username) throw new Error("GitHub username is required");
  if (!jobDescription || jobDescription.trim().length < 120) throw new Error("Job description is too short");

  const headers = {
    "Accept": "application/vnd.github+json"
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const reposResponse = await fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?sort=updated&per_page=40`, {
    headers
  });

  if (!reposResponse.ok) {
    if (reposResponse.status === 404) throw new Error("GitHub user not found");
    throw new Error("Unable to fetch repositories from GitHub");
  }

  const repos = await reposResponse.json();
  const jdKeywords = extractKeywords(jobDescription);
  const scored = [];

  for (const repo of repos.slice(0, 20)) {
    const repoText = `${repo.name || ""} ${repo.description || ""} ${(repo.topics || []).join(" ")}`;
    const languageNames = await fetchRepoLanguages(username, repo.name, headers);
    const fullText = `${repoText} ${languageNames.join(" ")}`.toLowerCase();

    let score = 0;
    const matchedKeywords = [];
    jdKeywords.forEach((kw) => {
      if (fullText.includes(kw)) {
        score += kw.length > 8 ? 4 : 2;
        matchedKeywords.push(kw);
      }
    });

    if (repo.stargazers_count > 0) score += Math.min(5, Math.ceil(repo.stargazers_count / 20));
    if (repo.fork) score -= 1;

    if (score > 0) {
      scored.push({
        name: repo.name,
        description: repo.description,
        url: repo.html_url,
        topics: repo.topics || [],
        languages: languageNames,
        score,
        matchedKeywords,
        matchReason: matchedKeywords.length
          ? `Matched JD keywords: ${matchedKeywords.slice(0, 5).join(", ")}`
          : "Potentially relevant technologies"
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const topMatches = scored.slice(0, 6);

  const skillFrequency = new Map();
  topMatches.forEach((repo) => {
    [...repo.languages, ...repo.topics, ...repo.matchedKeywords].forEach((item) => {
      if (!item) return;
      const key = String(item).trim();
      if (!key) return;
      skillFrequency.set(key, (skillFrequency.get(key) || 0) + 1);
    });
  });

  const topSkills = [...skillFrequency.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([name]) => name);

  return {
    matches: topMatches,
    topSkills
  };
}

async function fetchRepoLanguages(username, repoName, headers) {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${encodeURIComponent(username)}/${encodeURIComponent(repoName)}/languages`,
      { headers }
    );
    if (!response.ok) return [];
    const data = await response.json();
    return Object.keys(data).slice(0, 5);
  } catch {
    return [];
  }
}

function extractKeywords(text) {
  const stopWords = new Set([
    "the", "and", "for", "with", "from", "you", "your", "our", "will", "are", "this", "that",
    "have", "has", "job", "role", "work", "team", "using", "years", "year", "experience", "required",
    "preferred", "about", "into", "also", "all", "can", "should", "who", "what", "when", "where",
    "they", "their", "them", "must", "able", "across", "within", "more", "than"
  ]);

  return [...new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9+#.\s-]/g, " ")
      .split(/\s+/)
      .filter((word) => word.length >= 3 && !stopWords.has(word))
  )].slice(0, 80);
}

console.log("[ResumePilot] Service worker initialized.");
