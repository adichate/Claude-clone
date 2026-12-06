import { lazy, Suspense, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./App.css";

const HighlightedCodeBlock = lazy(() => import("./HighlightedCodeBlock.jsx"));
const configuredApiUrl = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_URL = /^https?:\/\//i.test(configuredApiUrl)
  ? configuredApiUrl.replace(/\/$/, "")
  : `https://${configuredApiUrl.replace(/\/$/, "")}`;

async function apiFetch(url, options = {}) {
  const response = await fetch(url, { ...options, credentials: "include" });
  const path = new URL(url, window.location.href).pathname;
  if (response.status === 401 && !/^\/auth\/(?:login|register|guest|me)$/.test(path)) {
    window.dispatchEvent(new Event("luma:unauthorized"));
  }
  return response;
}

const SUGGESTIONS = [
  { icon: "sparkle", title: "Explain a complex topic", prompt: "Explain a complex topic in a clear, approachable way." },
  { icon: "edit", title: "Write or improve content", prompt: "Help me write or improve a piece of content." },
  { icon: "file", title: "Generate a project report", prompt: "Create a professional project report. Ask only for essential missing details, and use clear sections and practical recommendations." },
  { icon: "edit", title: "Write a professional email", prompt: "Help me write a polished professional email. Ask for the recipient and purpose only if they are missing." },
  { icon: "edit", title: "Create a resume", prompt: "Create a resume from these details:\nName:\nTarget role:\nEducation:\nSkills I have:\nWork experience or projects I have completed:" },
  { icon: "file", title: "Analyze a document", prompt: "I would like to analyze a document." },
  { icon: "code", title: "Generate Python code", prompt: "Help me write a Python function for " },
  { icon: "book", title: "Summarize a PDF", prompt: "Help me summarize a PDF document." },
];
const RESUME_TEMPLATES = [
  { id: "modern", title: "Modern Professional", detail: "Clean headings with a subtle accent color." },
  { id: "ats", title: "ATS-Friendly", detail: "Simple, predictable single-column structure." },
  { id: "fresher", title: "Fresher Resume", detail: "Highlights education, skills, and completed projects." },
  { id: "experienced", title: "Experienced Resume", detail: "Prioritizes a clear professional experience history." },
  { id: "technical", title: "Technical Resume", detail: "Emphasizes technical skills and project experience." },
  { id: "data-analyst", title: "Data Analyst Resume", detail: "A focused style for analytics and reporting roles." },
  { id: "ai-ml", title: "AI/ML Resume", detail: "A focused style for machine learning roles." },
  { id: "business-analyst", title: "Business Analyst Resume", detail: "A polished style for business and operations roles." },
  { id: "classic", title: "Classic Professional", detail: "Traditional serif typography and warm headings." },
  { id: "minimal", title: "Minimal One-Page", detail: "Compact professional layout." },
  { id: "professional", title: "Clean Professional", detail: "Centered header with compact, clear sections." },
];
const CHAT_TEMPLATES = [
  { id: "general", title: "General", prompt: "" },
  { id: "explain", title: "Explain", prompt: "Explain this clearly and step by step: " },
  { id: "write", title: "Write or edit", prompt: "Help me write or improve the following. Preserve the intended meaning and provide a polished version:\n\n" },
  { id: "brainstorm", title: "Brainstorm", prompt: "Help me brainstorm several practical ideas for: " },
  { id: "summarize", title: "Summarize", prompt: "Summarize the following in clear sections, highlighting the key points:\n\n" },
  { id: "code", title: "Code", prompt: "Help me implement this, including a concise explanation and relevant code:\n\n" },
];
const DOCUMENT_TEMPLATES = [
  ["auto", "Let Luma choose"],
  ["academic-report", "Academic Report"],
  ["research-paper", "Research Paper"],
  ["project-report", "Project Report"],
  ["business-proposal", "Business Proposal"],
  ["professional-resume", "Professional Resume"],
  ["internship-report", "Internship Report"],
  ["technical-documentation", "Technical Documentation"],
  ["meeting-report", "Meeting Report"],
  ["company-profile", "Company Profile"],
  ["college-assignment", "College Assignment"],
];
const RESUME_CREATE_INTENT = /\b(?:create|make|build|write|generate|draft)\b[\s\S]{0,100}\b(?:resume|résumé|cv)\b|\b(?:resume|résumé|cv)\b[\s\S]{0,100}\b(?:create|make|build|write|generate|draft)\b|\b(?:need|want)\s+(?:a|an|my|new)\s+(?:professional\s+)?(?:resume|résumé|cv)\b|\b(?:export|download)\b[\s\S]{0,100}\b(?:resume|résumé|cv)\b|\b(?:resume|résumé|cv)\b[\s\S]{0,100}\b(?:export|download|pdf)\b/i;
const isDocumentGenerationRequest = (text) => (
  /\b(?:create|make|write|draft|generate|prepare|build)\b/i.test(text)
  && /\b(?:document|report|research paper|business proposal|college assignment|internship report|technical documentation|meeting report|company profile|project synopsis|presentation|assignment)\b/i.test(text)
);
const isDocumentModificationRequest = (text) => (
  /\b(?:change|update|edit|add|remove|reorder|move|format|regenerate|polish|professionalize)\b/i.test(text)
  || /\bmake\b[\s\S]{0,80}\b(?:all (?:main )?headings|the title|(?:the|my) (?:document|report)|this|it)\b[\s\S]{0,60}\b(?:bold|italic|underline|professional|concise|shorter|longer|formal)\b/i.test(text)
)
&& (
  /\b(?:document|report|section|heading|title|subtitle|color|colour|table of contents|page number|font|conclusion|chapter)\b/i.test(text)
  || (/\b(?:it|this|that)\b/i.test(text) && /\b(?:professional|concise|shorter|longer|formal|readable)\b/i.test(text))
);
const getRequestedDocumentFormat = (text) => {
  const match = text.match(/\b(?:to|into|as)\s+(?:a\s+)?(pdf|docx|word|pptx|powerpoint|txt|text)\b|\b(?:download|export)\s+(?:as\s+)?(pdf|docx|word|pptx|powerpoint|txt|text)\b/i)
    || text.match(/\b(?:create|make|turn|convert|export|download)\b[\s\S]{0,40}\b(pdf|docx|word|pptx|powerpoint|txt|text)\b[\s\S]{0,40}\b(?:from|of)\b/i);
  const format = (match?.[1] || match?.[2] || "").toLowerCase();
  return format === "word" ? "docx" : format === "powerpoint" ? "pptx" : format === "text" ? "txt" : format || null;
};
const isDocumentConversionRequest = (text) => (
  Boolean(getRequestedDocumentFormat(text))
  && /\b(?:convert|create|make|turn|export|download)\b/i.test(text)
  && /\b(?:from|this|the|my|existing|document|report|presentation|it)\b/i.test(text)
);
const isProjectGenerationRequest = (text) => (
  /\b(?:create|build|generate|scaffold|make)\b/i.test(text)
  && /\b(?:project|application|app|website)\b/i.test(text)
  && /\b(?:python|react|javascript|java|machine learning|ai\/ml|data analytics|full[- ]stack|software|coding)\b/i.test(text)
);
const PROGRESS_STAGES = ["Preparing document", "Working with Gemini", "Formatting your result"];

function getResumeChecklist(text) {
  const sections = [
    { label: "Contact details", done: /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/.test(text) && /(?:\+?\d[\d\s().-]{7,}\d)/.test(text), tip: "Add a professional email and phone number." },
    { label: "Experience", done: /\b(experience|employment|work history|career)\b/i.test(text), tip: "Add a clearly labeled work experience section." },
    { label: "Education", done: /\b(education|degree|university|college|bachelor|master)\b/i.test(text), tip: "Include education, qualifications, or relevant training." },
    { label: "Skills", done: /\b(skills|technologies|technical expertise|competencies)\b/i.test(text), tip: "Add a short, truthful skills section." },
    { label: "Specific outcomes", done: /\b(?:increased|reduced|improved|saved|delivered|automated|launched)\b/i.test(text) && /\b\d+(?:\.\d+)?%?\b/.test(text), tip: "Where accurate, add evidence such as scale, time saved, or measurable outcomes." },
    { label: "Readable length", done: text.trim().length <= 12_000, tip: "Consider tightening repeated or unrelated details." },
  ];
  return sections;
}

function Icon({ name, size = 18 }) {
  const paths = {
    sparkle: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h8" /></>,
    edit: <><path d="m16 4 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4Z" /></>,
    code: <><path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" /></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z" /><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20M8 7h8" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    moon: <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
    attach: <><path d="m21.4 11.1-8.5 8.5a6 6 0 0 1-8.5-8.5l8.5-8.5a4 4 0 0 1 5.7 5.7l-8.5 8.5a2 2 0 0 1-2.8-2.8l8.1-8.1" /></>,
    copy: <><rect x="8" y="8" width="13" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" /></>,
    refresh: <><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3" /></>,
    trash: <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" /></>,
    download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m7 10 5 5 5-5m-5 5V3" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name] || paths.sparkle}</svg>;
}

function MarkdownMessage({ content, onCopy }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre: ({ children }) => {
            const codeNode = Array.isArray(children) ? children[0] : children;
            const text = String(codeNode?.props?.children ?? "").replace(/\n$/, "");
            const language = /language-([\w-]+)/.exec(codeNode?.props?.className || "")?.[1];
            return (
              <div className="code-block">
                <button className="code-copy" type="button" aria-label="Copy code" onClick={() => onCopy(text)}>
                  <Icon name="copy" size={14} /> Copy code
                </button>
                <span className="code-language">{language || "Code"}</span>
                <Suspense fallback={<pre><code>{text}</code></pre>}>
                  <HighlightedCodeBlock text={text} language={language} />
                </Suspense>
              </div>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

function ResumePreview({ resume }) {
  if (!resume) return null;
  const personal = resume.personal_information || {};
  const contact = [
    personal.location,
    personal.phone,
    personal.email,
    personal.linkedin && `LinkedIn: ${personal.linkedin}`,
    personal.github && `GitHub: ${personal.github}`,
    personal.portfolio && `Portfolio: ${personal.portfolio}`,
  ].filter(Boolean).join("  |  ");
  return (
    <article className="professional-resume-preview">
      <header className="resume-preview-header">
        <h2>{personal.full_name || "Candidate"}</h2>
        {personal.job_title && <p className="resume-preview-role">{personal.job_title}</p>}
        {contact && <p className="resume-preview-contact">{contact}</p>}
      </header>
      {resume.career_objective && <section><h3>Career Objective</h3><p>{resume.career_objective}</p></section>}
      {resume.professional_summary && <section><h3>Professional Summary</h3><p>{resume.professional_summary}</p></section>}
      {Object.keys(resume.technical_skills || {}).length > 0 && <section><h3>Technical Skills</h3>{Object.entries(resume.technical_skills).map(([category, values]) => (
        <p key={category}><strong>{category}:</strong> {(values || []).join(", ") || "Not provided"}</p>
      ))}</section>}
      {(resume.professional_experience || []).length > 0 && <section><h3>Professional Experience</h3>{resume.professional_experience.map((item, index) => (
        <div className="resume-preview-entry" key={index}>
          <div className="resume-entry-title"><strong>{item.job_title || "Position"}</strong>{item.company && <span>{item.company}</span>}</div>
          {item.duration && <p className="resume-entry-meta">{item.duration}</p>}
          <ul>{[...(item.responsibilities || []), ...(item.achievements || [])].map((bullet, bulletIndex) => <li key={bulletIndex}>{bullet}</li>)}</ul>
        </div>
      ))}</section>}
      {(resume.projects || []).length > 0 && <section><h3>Projects</h3>{resume.projects.map((item, index) => (
        <div className="resume-preview-entry" key={index}>
          <div className="resume-entry-title"><strong>{item.name || "Project"}</strong></div>
          {item.technologies?.length > 0 && <p className="resume-entry-meta">Technologies: {item.technologies.join(", ")}</p>}
          {item.description && <p>{item.description}</p>}
          <ul>{[...(item.contributions || []), ...(item.results || [])].map((bullet, bulletIndex) => <li key={bulletIndex}>{bullet}</li>)}</ul>
        </div>
      ))}</section>}
      {(resume.education || []).length > 0 && <section><h3>Education</h3>{resume.education.map((item, index) => (
        <p key={index}>{[item.degree, item.institution, item.graduation_year, item.cgpa_or_percentage].filter(Boolean).join(" | ")}</p>
      ))}</section>}
      {(resume.certifications || []).length > 0 && <section><h3>Certifications</h3>{resume.certifications.map((item, index) => (
        <p key={index}>{[item.name, item.organization, item.completion_date].filter(Boolean).join(" | ")}</p>
      ))}</section>}
      {(resume.achievements || []).length > 0 && <section><h3>Achievements</h3><ul>{resume.achievements.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
      {(resume.languages || []).length > 0 && <section><h3>Languages</h3><p>{resume.languages.join(", ")}</p></section>}
    </article>
  );
}

function updateAtPath(source, path, value) {
  const [key, ...remaining] = path;
  if (Array.isArray(source)) {
    const updated = [...source];
    updated[key] = remaining.length ? updateAtPath(source[key], remaining, value) : value;
    return updated;
  }
  return {
    ...source,
    [key]: remaining.length ? updateAtPath(source?.[key], remaining, value) : value,
  };
}

function ResumeEditor({ resume, onChange }) {
  const update = (path, value) => onChange(updateAtPath(resume, path, value));
  const addEntry = (key, entry) => onChange({ ...resume, [key]: [...(resume[key] || []), entry] });
  const removeEntry = (key, index) => onChange({ ...resume, [key]: resume[key].filter((_, itemIndex) => itemIndex !== index) });
  const lines = (value) => (value || []).join("\n");
  const parseLines = (value) => value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean);
  const field = (label, path, value, multiline = false, parse = (input) => input) => (
    <label key={path.join(".")}>
      {label}
      {multiline ? (
        <textarea value={value || ""} onChange={(event) => update(path, parse(event.target.value))} rows={3} />
      ) : (
        <input value={value || ""} onChange={(event) => update(path, parse(event.target.value))} />
      )}
    </label>
  );
  const personal = resume.personal_information || {};
  return (
    <div className="resume-editor">
      <section>
        <h3>Contact and summary</h3>
        <div className="resume-editor-grid">
          {["full_name", "job_title", "location", "email", "phone", "linkedin", "github", "portfolio"].map((key) => (
            field(key.replaceAll("_", " "), ["personal_information", key], personal[key])
          ))}
          {field("Career objective", ["career_objective"], resume.career_objective, true)}
          {field("Professional summary", ["professional_summary"], resume.professional_summary, true)}
        </div>
      </section>
      <section>
        <h3>Skills you have</h3>
        {Object.entries(resume.technical_skills || {}).length > 0 ? (
          <div className="resume-editor-grid">
            {Object.entries(resume.technical_skills).map(([category, values]) => (
              field(category, ["technical_skills", category], (values || []).join(", "), true, (input) => input.split(",").map((item) => item.trim()).filter(Boolean))
            ))}
          </div>
        ) : (
          <div className="resume-editor-grid">
            {field("Skills", ["technical_skills", "Skills"], "", true, (input) => input.split(",").map((item) => item.trim()).filter(Boolean))}
          </div>
        )}
      </section>
      <section>
        <div className="resume-editor-heading"><h3>Experience</h3><button type="button" onClick={() => addEntry("professional_experience", { job_title: "", company: "", duration: "", responsibilities: [], achievements: [] })}>Add experience</button></div>
        {(resume.professional_experience || []).length === 0 && <p className="resume-editor-empty">No experience details provided.</p>}
        {(resume.professional_experience || []).map((item, index) => (
            <div className="resume-editor-entry" key={`experience-${index}`}>
              <div className="resume-editor-entry-heading"><span>Experience {index + 1}</span><button type="button" onClick={() => removeEntry("professional_experience", index)}>Remove</button></div>
              <div className="resume-editor-grid">
                {["job_title", "company", "duration"].map((key) => field(key.replaceAll("_", " "), ["professional_experience", index, key], item[key]))}
                {field("Responsibilities", ["professional_experience", index, "responsibilities"], lines(item.responsibilities), true, parseLines)}
                {field("Achievements", ["professional_experience", index, "achievements"], lines(item.achievements), true, parseLines)}
              </div>
            </div>
        ))}
      </section>
      <section>
        <div className="resume-editor-heading"><h3>Completed projects</h3><button type="button" onClick={() => addEntry("projects", { name: "", technologies: [], description: "", contributions: [], results: [] })}>Add completed project</button></div>
        {(resume.projects || []).length === 0 && <p className="resume-editor-empty">No completed projects provided.</p>}
        {(resume.projects || []).map((item, index) => (
            <div className="resume-editor-entry" key={`project-${index}`}>
              <div className="resume-editor-entry-heading"><span>Project {index + 1}</span><button type="button" onClick={() => removeEntry("projects", index)}>Remove</button></div>
              <div className="resume-editor-grid">
                {field("Project name", ["projects", index, "name"], item.name)}
                {field("Technologies", ["projects", index, "technologies"], (item.technologies || []).join(", "), false, (input) => input.split(",").map((part) => part.trim()).filter(Boolean))}
                {field("Description", ["projects", index, "description"], item.description, true)}
                {field("Contributions", ["projects", index, "contributions"], lines(item.contributions), true, parseLines)}
                {field("Results", ["projects", index, "results"], lines(item.results), true, parseLines)}
              </div>
            </div>
        ))}
      </section>
      <section>
        <div className="resume-editor-heading"><h3>Education</h3><button type="button" onClick={() => addEntry("education", { degree: "", institution: "", graduation_year: "", cgpa_or_percentage: "" })}>Add education</button></div>
        {(resume.education || []).map((item, index) => (
            <div className="resume-editor-entry" key={`education-${index}`}>
              <div className="resume-editor-entry-heading"><span>Education {index + 1}</span><button type="button" onClick={() => removeEntry("education", index)}>Remove</button></div>
              <div className="resume-editor-grid">
                {["degree", "institution", "graduation_year", "cgpa_or_percentage"].map((key) => field(key.replaceAll("_", " "), ["education", index, key], item[key]))}
              </div>
            </div>
        ))}
      </section>
      <section>
        <div className="resume-editor-heading"><h3>Earned certifications</h3><button type="button" onClick={() => addEntry("certifications", { name: "", organization: "", completion_date: "" })}>Add earned certification</button></div>
        {(resume.certifications || []).map((item, index) => (
            <div className="resume-editor-entry" key={`certification-${index}`}>
              <div className="resume-editor-entry-heading"><span>Certification {index + 1}</span><button type="button" onClick={() => removeEntry("certifications", index)}>Remove</button></div>
              <div className="resume-editor-grid">
                {["name", "organization", "completion_date"].map((key) => field(key.replaceAll("_", " "), ["certifications", index, key], item[key]))}
              </div>
            </div>
        ))}
      </section>
      <section>
        <h3>Additional details</h3>
        <div className="resume-editor-grid">
          {field("Achievements", ["achievements"], lines(resume.achievements), true, parseLines)}
          {field("Languages", ["languages"], lines(resume.languages), true, parseLines)}
        </div>
      </section>
    </div>
  );
}

function ResumeRecommendations({ recommendations }) {
  const groups = [
    { title: "Skills to consider · confirm before adding", values: recommendations.suggested_skills },
    { title: "Project ideas · not completed projects", values: recommendations.project_ideas },
    { title: "Certifications to consider · not earned", values: recommendations.certification_ideas },
  ].filter((group) => group.values?.length);
  const resources = recommendations.certification_resources || [];
  if (!groups.length && !resources.length) return null;
  return (
    <div className="resume-recommendations">
      <p>These are suggestions only. They are kept separate from your resume facts.</p>
      <div>
        {groups.map((group) => (
          <section key={group.title}>
            <h3>{group.title}</h3>
            <ul>{group.values.map((value, index) => <li key={`${group.title}-${index}`}>{value}</li>)}</ul>
          </section>
        ))}
        {resources.length > 0 && (
          <section>
            <h3>Official certification information · recommendations only</h3>
            <ul>{resources.map((item) => <li key={item.id}><a href={item.url} target="_blank" rel="noopener noreferrer">{item.name}</a> <span>— {item.issuer}</span></li>)}</ul>
          </section>
        )}
      </div>
    </div>
  );
}

function ResumeBuilderContent({
  resumePrompt,
  onPromptChange,
  resumeBasics,
  onBasicsChange,
  onCreatePrompt,
  onCreateBasics,
  busy,
  complete,
  resume,
  recommendations,
  conversationId,
  onOpenConversation,
  onUploadResume,
  template,
  onTemplateChange,
  onDownload,
  editMode,
  onToggleEdit,
  onResumeChange,
}) {
  return (
    <>
      <section className="resume-create-card">
        <span className="eyebrow">START WITH A PROMPT</span>
        <h2>Create a resume with AI</h2>
        <p>Describe your target role and share verified experience. Suggestions stay outside the factual resume.</p>
        <form className="resume-create-form" onSubmit={onCreatePrompt}>
          <div className="resume-create-fields">
            <label className="resume-create-wide">
              What should your resume include?
              <textarea value={resumePrompt} onChange={(event) => onPromptChange(event.target.value)} placeholder="Example: Create a resume for a junior data analyst. My name is Jordan Lee. I graduated in 2025 and have used Python and SQL. I built a sales dashboard during my internship. Include separate ideas for skills to learn and projects to build." rows={5} minLength={10} maxLength={20_000} required />
            </label>
          </div>
          <div className="resume-builder-actions">
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? <><span className="spinner light" /> Creating your resume…</> : <><Icon name="sparkle" size={16} /> Generate resume</>}
            </button>
            <button className="secondary-button" type="button" onClick={onUploadResume}><Icon name="attach" size={15} /> Review an existing resume</button>
          </div>
          <p className="resume-create-note">Only facts you provide are included as credentials. Verify the draft before downloading or sharing.</p>
        </form>
        <details className="resume-create-guided">
          <summary>Prefer a guided form? Enter your details one by one</summary>
          <form className="resume-create-form" onSubmit={onCreateBasics}>
            <div className="resume-create-fields">
              <label>Full name<input value={resumeBasics.full_name} onChange={(event) => onBasicsChange("full_name", event.target.value)} placeholder="e.g. Jordan Lee" maxLength={120} required /></label>
              <label>Target role<input value={resumeBasics.target_role} onChange={(event) => onBasicsChange("target_role", event.target.value)} placeholder="e.g. Java Developer" maxLength={200} required /></label>
              <label>Career objective <span>Optional</span><input value={resumeBasics.career_objective} onChange={(event) => onBasicsChange("career_objective", event.target.value)} placeholder="What kind of role are you seeking?" maxLength={2000} /></label>
              <label>Location <span>Optional</span><input value={resumeBasics.location} onChange={(event) => onBasicsChange("location", event.target.value)} placeholder="City, country" maxLength={120} /></label>
              <label>Email <span>Optional</span><input type="email" value={resumeBasics.email} onChange={(event) => onBasicsChange("email", event.target.value)} placeholder="you@example.com" maxLength={254} /></label>
              <label>Phone <span>Optional</span><input value={resumeBasics.phone} onChange={(event) => onBasicsChange("phone", event.target.value)} placeholder="Your phone number" maxLength={80} /></label>
              <label className="resume-create-wide">Education<textarea value={resumeBasics.education} onChange={(event) => onBasicsChange("education", event.target.value)} placeholder="Degree, institution, graduation year, grade or CGPA" rows={3} maxLength={4000} required /></label>
              <label className="resume-create-wide">Skills you have <span>Optional</span><textarea value={resumeBasics.skills} onChange={(event) => onBasicsChange("skills", event.target.value)} placeholder="Only skills you actually have" rows={3} maxLength={4000} /></label>
              <label className="resume-create-wide">Work experience <span>Optional</span><textarea value={resumeBasics.experience} onChange={(event) => onBasicsChange("experience", event.target.value)} placeholder="Role, organization, dates, and what you did." rows={3} maxLength={6000} /></label>
              <label className="resume-create-wide">Completed projects <span>Optional</span><textarea value={resumeBasics.projects} onChange={(event) => onBasicsChange("projects", event.target.value)} placeholder="Project names, tools, and your contributions." rows={3} maxLength={6000} /></label>
              <label>Achievements <span>Optional</span><textarea value={resumeBasics.achievements} onChange={(event) => onBasicsChange("achievements", event.target.value)} placeholder="Verified awards or outcomes" rows={3} maxLength={4000} /></label>
              <label>Certifications earned <span>Optional</span><textarea value={resumeBasics.certifications} onChange={(event) => onBasicsChange("certifications", event.target.value)} placeholder="Certifications you have earned" rows={3} maxLength={4000} /></label>
              <label className="resume-create-wide">Job description <span>Optional</span><textarea value={resumeBasics.job_description} onChange={(event) => onBasicsChange("job_description", event.target.value)} placeholder="Paste the role description to guide keywords and recommendations. It will not be treated as candidate experience." rows={4} maxLength={30000} /></label>
            </div>
            <button className="primary-button" type="submit" disabled={busy}>
              {busy ? <><span className="spinner light" /> Creating your resume…</> : <><Icon name="sparkle" size={16} /> Create resume</>}
            </button>
          </form>
        </details>
      </section>
      {complete && resume && (
        <section className="resume-created-result" aria-live="polite">
          <div className="tool-heading">
            <div><span className="eyebrow">YOUR NEW RESUME</span><h2>Review and refine your draft</h2></div>
            <button className="secondary-button resume-edit-toggle" type="button" onClick={onToggleEdit}>{editMode ? "Preview resume" : "Edit details"}</button>
          </div>
          {editMode ? (
            <ResumeEditor resume={resume} onChange={onResumeChange} />
          ) : (
            <div className="resume-created-preview"><ResumePreview resume={resume} /></div>
          )}
          {editMode && <p className="resume-create-note">Changes are held in this workspace and included in downloads. Your saved conversation remains unchanged.</p>}
          <ResumeRecommendations recommendations={recommendations} />
          {conversationId && <div className="resume-history-link"><span>Saved to chat history</span><button type="button" onClick={() => onOpenConversation(conversationId)}>Open saved chat</button></div>}
          {resume.missing_sections?.length > 0 && <p className="document-note">Not included because details weren’t provided: {resume.missing_sections.join(", ")}.</p>}
          <div className="template-picker">
            <div className="tool-heading"><div><span className="eyebrow">EXPORT STYLE</span><h3>Choose a template</h3></div></div>
            <div className="template-options">{RESUME_TEMPLATES.map((item) => <button className={`template-option ${template === item.id ? "selected" : ""}`} aria-pressed={template === item.id} key={item.id} onClick={() => onTemplateChange(item.id)}><span className={`template-swatch ${item.id}`}><i /><i /><i /></span><strong>{item.title}</strong><small>{item.detail}</small></button>)}</div>
            <div className="structured-export-actions"><button className="primary-button" type="button" onClick={() => onDownload("pdf")}><Icon name="download" size={16} /> Download PDF</button><button className="secondary-button" type="button" onClick={() => onDownload("docx")}><Icon name="download" size={16} /> Download DOCX</button><button className="secondary-button" type="button" onClick={() => onDownload("txt")}><Icon name="download" size={16} /> Download TXT</button></div>
          </div>
        </section>
      )}
    </>
  );
}

function ProjectStudioContent({
  mode,
  onModeChange,
  prompt,
  onPromptChange,
  projectFile,
  onProjectFileChange,
  consent,
  onConsentChange,
  onSubmit,
  busy,
  result,
  onDownload,
  onRunTests,
  testing,
}) {
  const fileContents = result?.file_contents || result?.changed_file_contents || [];
  return (
    <section className="project-studio">
      <div className="document-heading">
        <span className="eyebrow">AI PROJECT STUDIO</span>
        <h1>Build a project, not just a code snippet.</h1>
        <p>Generate complete projects or ask Luma to modify an existing ZIP. Python, React, JavaScript, Java, AI/ML, data analytics, and full-stack briefs are supported.</p>
      </div>
      <div className="project-mode-switch" role="group" aria-label="Project task">
        <button type="button" className={mode === "generate" ? "selected" : ""} aria-pressed={mode === "generate"} onClick={() => onModeChange("generate")}>Generate a project</button>
        <button type="button" className={mode === "modify" ? "selected" : ""} aria-pressed={mode === "modify"} onClick={() => onModeChange("modify")}>Modify a project ZIP</button>
      </div>
      <form className="project-request-card" onSubmit={onSubmit}>
        {mode === "modify" && (
          <label className="project-upload-field">
            Existing project ZIP
            <input type="file" accept=".zip,application/zip" onChange={(event) => onProjectFileChange(event.target.files?.[0] || null)} />
            {projectFile && <small>{projectFile.name} · {(projectFile.size / (1024 * 1024)).toFixed(1)} MB</small>}
          </label>
        )}
        <label className="project-prompt-field">
          {mode === "generate" ? "Describe the complete project you want" : "What should Luma change?"}
          <textarea
            value={prompt}
            onChange={(event) => onPromptChange(event.target.value)}
            placeholder={mode === "generate"
              ? "Create a complete Python machine learning project for house price prediction. Include dataset handling, model training and evaluation, requirements.txt, a README, setup and run instructions, and tests."
              : "Add a login page and protected dashboard using the project's existing conventions. Preserve existing behavior and add tests."}
            rows={5}
            minLength={10}
            maxLength={mode === "generate" ? 8000 : 4000}
            required
          />
        </label>
        {mode === "modify" && (
          <div className="project-consent">
            <label>
              <input type="checkbox" checked={consent} onChange={(event) => onConsentChange(event.target.checked)} />
              <span>I understand readable project source files will be sent to the configured Gemini service for this change.</span>
            </label>
            <p>Common secret files and recognizable tokens are excluded or redacted, and original files are preserved in the downloadable ZIP. Do not upload secrets, private keys, or data you cannot share.</p>
          </div>
        )}
        <button className="primary-button" type="submit" disabled={busy || (mode === "modify" && (!projectFile || !consent))}>
          {busy ? <><span className="spinner light" /> {mode === "generate" ? "Generating project…" : "Reviewing and modifying files…"}</> : <><Icon name="sparkle" size={16} /> {mode === "generate" ? "Generate project" : "Modify project"}</>}
        </button>
      </form>
      {result && (
        <section className="project-result" aria-live="polite">
          <div className="tool-heading">
            <div><span className="eyebrow">PROJECT OUTPUT</span><h2>{result.name}</h2></div>
            <span className={`project-test-badge ${result.test_result?.status || "not_run"}`}>{(result.test_result?.status || "not_run").replace("_", " ")}</span>
          </div>
          <p>{result.summary}</p>
          <div className="project-file-panel">
            <div className="project-file-heading"><strong>Project files</strong><span>{result.files?.length || 0} files · original archive remains unchanged</span></div>
            <ul>{(result.files || []).map((path) => <li key={path}><code>{path}</code>{result.changed_files?.includes(path) && <span>modified</span>}</li>)}</ul>
          </div>
          {fileContents.length > 0 && (
            <details className="project-source-preview">
              <summary>Review generated or modified source ({fileContents.length} files)</summary>
              {fileContents.map((file) => <details key={file.path}><summary><code>{file.path}</code></summary><pre>{file.content}</pre></details>)}
            </details>
          )}
          <div className="project-instructions">
            <section><h3>Installation</h3><ol>{(result.setup_instructions || []).map((item, index) => <li key={index}>{item}</li>)}</ol></section>
            <section><h3>Run</h3><ol>{(result.run_instructions || []).map((item, index) => <li key={index}>{item}</li>)}</ol></section>
            <section><h3>Test instructions</h3><ol>{(result.test_instructions || []).map((item, index) => <li key={index}>{item}</li>)}</ol></section>
          </div>
          <div className="project-result-actions">
            <button type="button" className="primary-button" onClick={onDownload}><Icon name="download" size={16} /> Download project ZIP</button>
            <button type="button" className="secondary-button" onClick={onRunTests} disabled={testing}>
              {testing ? <><span className="spinner" /> Running in isolated container…</> : "Run isolated checks"}
            </button>
          </div>
          {result.test_result && (
            <section className="project-test-result" aria-live="polite">
              <h3>Execution report · {result.test_result.status.replace("_", " ")}</h3>
              <p>{result.test_result.summary}</p>
              {result.test_result.command && <code className="project-test-command">{result.test_result.command}</code>}
              {result.test_result.stdout && <pre><strong>Output</strong>{"\n"}{result.test_result.stdout}</pre>}
              {result.test_result.stderr && <pre className="project-test-error"><strong>Errors</strong>{"\n"}{result.test_result.stderr}</pre>}
            </section>
          )}
          <p className="privacy-note">Generated code is not automatically executed. Isolated checks require a local Docker daemon and preloaded sandbox image; tests never run on the backend host or with network access.</p>
        </section>
      )}
    </section>
  );
}

function DocumentGenerationPanel({
  query,
  onQueryChange,
  template,
  onTemplateChange,
  onGenerate,
  busy,
  questions,
  library,
  onOpen,
  onDelete,
  onUpload,
}) {
  return (
    <div className="document-generation-panel">
      <form className="document-generator-form" onSubmit={onGenerate}>
        <div className="document-generator-title">
          <div><span className="eyebrow">AI DOCUMENT GENERATOR</span><h2>Describe the document you need.</h2></div>
          <button type="button" className="secondary-button" onClick={onUpload}><Icon name="attach" size={15} /> Upload existing</button>
        </div>
        <p>Tell Luma the topic, audience, purpose, and any requirements. It will choose a useful structure, ask when essential details are missing, and avoid filler.</p>
        <label className="document-query-label" htmlFor="document-query">Your instructions</label>
        <textarea id="document-query" value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder="Create a professional project report on machine learning for a final-year computer science course. Include objectives, methodology, evaluation criteria, limitations, and references." rows={5} minLength={5} maxLength={20000} required disabled={busy} />
        <div className="document-generator-controls">
          <label>Template
            <select value={template} onChange={(event) => onTemplateChange(event.target.value)} disabled={busy}>
              {DOCUMENT_TEMPLATES.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
            </select>
          </label>
          <button className="primary-button" type="submit" disabled={busy || query.trim().length < 5}>
            {busy ? <><span className="spinner light" /> Creating document…</> : <><Icon name="sparkle" size={16} /> Generate document</>}
          </button>
        </div>
        {questions.length > 0 && <div className="document-clarifications" role="status"><strong>A little more detail is needed:</strong><ul>{questions.map((question, index) => <li key={index}>{question}</li>)}</ul><span>Answer in the instructions above, then generate again.</span></div>}
      </form>
      {library.length > 0 && <section className="document-library">
        <div className="tool-heading"><div><span className="eyebrow">SAVED DOCUMENTS</span><h3>Your document history</h3></div></div>
        <ul>{library.map((item) => <li key={item.id}>
          <button type="button" onClick={() => onOpen(item.id)}><strong>{item.title}</strong><small>{item.document_type} · Updated {new Date(item.updated_at).toLocaleDateString()}</small></button>
          <button className="icon-button" type="button" aria-label={`Delete ${item.title}`} title="Delete document" onClick={() => onDelete(item.id)}><Icon name="trash" size={15} /></button>
        </li>)}</ul>
      </section>}
    </div>
  );
}

function GeneratedChartEditor({ block, onChange }) {
  const updateSeries = (seriesIndex, transform) => onChange({
    ...block,
    series: block.series.map((series, index) => index === seriesIndex ? transform(series) : series),
  });
  const addCategory = () => {
    if (block.categories.length >= 20) return;
    onChange({
      ...block,
      categories: [...block.categories, "New category"],
      series: block.series.map((series) => ({ ...series, values: [...series.values, 0] })),
    });
  };
  const removeCategory = (categoryIndex) => onChange({
    ...block,
    categories: block.categories.filter((_, index) => index !== categoryIndex),
    series: block.series.map((series) => ({ ...series, values: series.values.filter((_, index) => index !== categoryIndex) })),
  });

  return (
    <div className="generated-chart-editor">
      <label>Chart title<input value={block.title} maxLength={180} onChange={(event) => onChange({ ...block, title: event.target.value })} /></label>
      <label>Chart type<select value={block.chart_type} onChange={(event) => onChange({ ...block, chart_type: event.target.value })}>{["column", "bar", "line", "pie"].map((type) => <option key={type} disabled={type === "pie" && block.series.length > 1}>{type}</option>)}</select></label>
      <div className="generated-chart-row generated-chart-series-head"><span>Category</span>{block.series.map((series, index) => <input key={index} aria-label={`Chart series ${index + 1} name`} value={series.name} maxLength={80} onChange={(event) => updateSeries(index, (current) => ({ ...current, name: event.target.value }))} />)}</div>
      {block.categories.map((category, categoryIndex) => <div className="generated-chart-row" key={categoryIndex}>
        <input aria-label={`Chart category ${categoryIndex + 1}`} value={category} onChange={(event) => onChange({ ...block, categories: block.categories.map((value, index) => index === categoryIndex ? event.target.value : value) })} />
        {block.series.map((series, seriesIndex) => <input key={seriesIndex} type="number" aria-label={`${series.name} value for ${category}`} value={series.values[categoryIndex] ?? 0} onChange={(event) => updateSeries(seriesIndex, (current) => ({ ...current, values: current.values.map((value, index) => index === categoryIndex ? Number(event.target.value) : value) }))} />)}
        <button type="button" aria-label={`Remove category ${categoryIndex + 1}`} disabled={block.categories.length <= 1} onClick={() => removeCategory(categoryIndex)}>×</button>
      </div>)}
      <div className="generated-chart-actions">
        <button type="button" disabled={block.categories.length >= 20} onClick={addCategory}>Add category</button>
        <button type="button" disabled={block.series.length >= 5 || block.chart_type === "pie"} onClick={() => onChange({ ...block, series: [...block.series, { name: `Series ${block.series.length + 1}`, values: block.categories.map(() => 0) }] })}>Add series</button>
        {block.series.length > 1 && <button type="button" onClick={() => onChange({ ...block, series: block.series.slice(0, -1) })}>Remove last series</button>}
      </div>
    </div>
  );
}

function GeneratedDocumentEditor({
  id,
  document,
  dirty,
  saving,
  onChange,
  onDirty,
  onSave,
  onExport,
  onRegenerate,
  onBack,
  regeneratingIndex,
  clarifyingQuestions,
  onClarificationResponse,
}) {
  const [previewPage, setPreviewPage] = useState(0);
  const [sectionInstructions, setSectionInstructions] = useState({});
  const [clarificationAnswer, setClarificationAnswer] = useState("");
  const sections = document.sections || [];
  const pageCount = 1 + sections.length + (document.references?.length ? 1 : 0);
  const previewSection = previewPage > 0 && previewPage <= sections.length ? sections[previewPage - 1] : null;
  const changeDocument = (transform) => {
    onChange((current) => transform(current));
    onDirty();
  };
  const changeStyle = (field, value) => changeDocument((current) => ({ ...current, style: { ...current.style, [field]: value } }));
  const changeSection = (sectionIndex, transform) => changeDocument((current) => ({
    ...current,
    sections: current.sections.map((section, index) => index === sectionIndex ? transform(section) : section),
  }));
  const changeBlock = (sectionIndex, blockIndex, transform) => changeSection(sectionIndex, (section) => ({
    ...section,
    blocks: section.blocks.map((block, index) => index === blockIndex ? transform(block) : block),
  }));
  const moveSection = (index, offset) => changeDocument((current) => {
    const next = [...current.sections];
    const target = index + offset;
    if (target < 0 || target >= next.length) return current;
    [next[index], next[target]] = [next[target], next[index]];
    return { ...current, sections: next };
  });
  const colorInput = (field, value) => changeStyle(field, value.replace("#", "").toUpperCase());
  const changeTemplate = (template) => {
    const palette = {
      "academic-report": ["17365D", "2878A5"],
      "research-paper": ["263238", "426B8A"],
      "project-report": ["17365D", "2878A5"],
      "business-proposal": ["234E52", "2C7A7B"],
      "professional-resume": ["243B53", "486581"],
      "internship-report": ["285E61", "319795"],
      "technical-documentation": ["1A365D", "3182CE"],
      "meeting-report": ["3C366B", "6B46C1"],
      "company-profile": ["234E52", "38A169"],
      "college-assignment": ["44337A", "805AD5"],
    }[template];
    onChange((current) => ({
      ...current,
      template,
      style: palette ? { ...current.style, heading_color: palette[0], accent_color: palette[1] } : current.style,
    }));
    onDirty();
  };
  const currentPageLabel = previewPage === 0 ? "Title" : previewPage <= sections.length ? sections[previewPage - 1]?.heading : "References";

  return (
    <div className="generated-document-workspace">
      <div className="generated-document-toolbar">
        <div><span className="eyebrow">DOCUMENT EDITOR</span><h2>{document.title}</h2><small>{dirty ? "Unsaved changes" : "All changes saved"} · {document.document_type}</small></div>
        <div className="generated-document-actions">
          <button type="button" className="secondary-button" onClick={onBack}>Document library</button>
          <button type="button" className="secondary-button" onClick={onSave} disabled={!dirty || saving}>{saving ? "Saving…" : "Save changes"}</button>
        </div>
      </div>
      {clarifyingQuestions.length > 0 && <div className="document-clarifications" role="status"><strong>Luma needs a detail before applying your instruction:</strong><ul>{clarifyingQuestions.map((question, index) => <li key={index}>{question}</li>)}</ul><textarea value={clarificationAnswer} onChange={(event) => setClarificationAnswer(event.target.value)} placeholder="Add the missing detail" rows={2} maxLength={4000} /><button className="primary-button" type="button" disabled={clarificationAnswer.trim().length < 2} onClick={() => { onClarificationResponse(clarificationAnswer); setClarificationAnswer(""); }}>Continue</button></div>}
      <div className="generated-document-layout">
        <section className="generated-document-preview-panel">
          <div className="generated-preview-heading">
            <div><span className="eyebrow">LIVE PREVIEW</span><strong>{currentPageLabel}</strong></div>
            <div className="document-page-navigation">
              <button type="button" className="secondary-button" onClick={() => setPreviewPage((page) => Math.max(0, page - 1))} disabled={previewPage === 0}>Previous</button>
              <span>{previewPage + 1} / {pageCount}</span>
              <button type="button" className="secondary-button" onClick={() => setPreviewPage((page) => Math.min(pageCount - 1, page + 1))} disabled={previewPage >= pageCount - 1}>Next</button>
            </div>
          </div>
          <article className="generated-document-page" style={{ fontFamily: document.style.font_family, color: `#${document.style.text_color}`, backgroundColor: `#${document.style.background_color}`, "--document-heading": `#${document.style.heading_color}`, "--document-accent": `#${document.style.accent_color}`, "--document-body-size": `${document.style.body_size}px`, "--document-title-size": `${document.style.title_size}px`, "--document-h1-size": `${document.style.heading_1_size}px`, "--document-h2-size": `${document.style.heading_2_size}px`, "--document-h3-size": `${document.style.heading_3_size}px`, lineHeight: document.style.line_spacing, textAlign: document.style.alignment }}>
            {previewPage === 0 ? <>
              <h1>{document.title}</h1>
              {document.subtitle && <p className="generated-document-subtitle">{document.subtitle}</p>}
              <small>{document.document_type}</small>
            </> : previewSection ? <>
              <h2 className={`generated-heading-level-${previewSection.level}`}>{previewSection.heading}</h2>
              {previewSection.blocks.map((block, blockIndex) => block.kind === "paragraph" ? <p key={blockIndex} style={{ fontWeight: block.bold ? 700 : 400, fontStyle: block.italic ? "italic" : "normal", textDecoration: block.underline ? "underline" : "none", textAlign: block.alignment || document.style.alignment }}>{block.text}</p> : block.kind === "table" ? (
                <table key={blockIndex}><thead><tr>{block.headers.map((header, index) => <th key={index}>{header}</th>)}</tr></thead><tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}</tr>)}</tbody></table>
              ) : block.kind === "chart" ? (
                <div className="generated-chart-preview" key={blockIndex}><strong>{block.title || "Chart data"}</strong><table><thead><tr><th>Category</th>{block.series.map((series, index) => <th key={index}>{series.name}</th>)}</tr></thead><tbody>{block.categories.map((category, categoryIndex) => <tr key={categoryIndex}><td>{category}</td>{block.series.map((series, seriesIndex) => <td key={seriesIndex}>{series.values[categoryIndex]}</td>)}</tr>)}</tbody></table></div>
              ) : block.kind === "numbered" ? <ol key={blockIndex}>{block.items.map((item, index) => <li key={index}>{item}</li>)}</ol> : <ul key={blockIndex}>{block.items.map((item, index) => <li key={index}>{item}</li>)}</ul>)}
            </> : <><h2>References</h2><ol>{(document.references || []).map((reference, index) => <li key={index}>{reference}</li>)}</ol></>}
            <footer>{document.style.footer || document.title}{document.style.page_numbers ? ` · ${previewPage + 1}` : ""}</footer>
          </article>
          <p className="document-preview-disclaimer">Preview pages are section-based; final pagination can vary by export format and installed fonts.</p>
        </section>
        <section className="generated-document-controls">
          <div className="document-control-section">
            <div className="tool-heading"><div><span className="eyebrow">CONTENT</span><h3>Document details</h3></div></div>
            <label>Title<input value={document.title} maxLength={200} onChange={(event) => changeDocument((current) => ({ ...current, title: event.target.value }))} /></label>
            <label>Subtitle<input value={document.subtitle} maxLength={300} onChange={(event) => changeDocument((current) => ({ ...current, subtitle: event.target.value }))} /></label>
            <label>Template<select value={document.template} onChange={(event) => changeTemplate(event.target.value)}>
              {DOCUMENT_TEMPLATES.map(([templateId, name]) => <option value={templateId} key={templateId}>{name}</option>)}
            </select></label>
            <div className="generated-style-grid">
              <label>Font<select value={document.style.font_family} onChange={(event) => changeStyle("font_family", event.target.value)}>{["Arial", "Calibri", "Georgia", "Times New Roman", "Courier New"].map((font) => <option key={font}>{font}</option>)}</select></label>
              <label>Body size<input type="number" min="8" max="16" value={document.style.body_size} onChange={(event) => changeStyle("body_size", Number(event.target.value))} /></label>
              <label>Title size<input type="number" min="20" max="40" value={document.style.title_size} onChange={(event) => changeStyle("title_size", Number(event.target.value))} /></label>
              <label>H1 size<input type="number" min="14" max="28" value={document.style.heading_1_size} onChange={(event) => changeStyle("heading_1_size", Number(event.target.value))} /></label>
              <label>H2 size<input type="number" min="12" max="22" value={document.style.heading_2_size} onChange={(event) => changeStyle("heading_2_size", Number(event.target.value))} /></label>
              <label>H3 size<input type="number" min="10" max="18" value={document.style.heading_3_size} onChange={(event) => changeStyle("heading_3_size", Number(event.target.value))} /></label>
              <label>Heading color<input type="color" value={`#${document.style.heading_color}`} onChange={(event) => colorInput("heading_color", event.target.value)} /></label>
              <label>Accent color<input type="color" value={`#${document.style.accent_color}`} onChange={(event) => colorInput("accent_color", event.target.value)} /></label>
              <label>Text color<input type="color" value={`#${document.style.text_color}`} onChange={(event) => colorInput("text_color", event.target.value)} /></label>
              <label>Page background<input type="color" value={`#${document.style.background_color}`} onChange={(event) => colorInput("background_color", event.target.value)} /></label>
              <label>Alignment<select value={document.style.alignment} onChange={(event) => changeStyle("alignment", event.target.value)}>{["left", "center", "right", "justify"].map((alignment) => <option key={alignment}>{alignment}</option>)}</select></label>
              <label>Line spacing<input type="number" min="1" max="2" step="0.05" value={document.style.line_spacing} onChange={(event) => changeStyle("line_spacing", Number(event.target.value))} /></label>
              <label>Paragraph spacing<input type="number" min="0" max="24" value={document.style.paragraph_spacing} onChange={(event) => changeStyle("paragraph_spacing", Number(event.target.value))} /></label>
              {["top", "bottom", "left", "right"].map((edge) => <label key={edge}>{edge} margin (in)<input type="number" min="0.4" max="1.5" step="0.05" value={document.style[`margin_${edge}`]} onChange={(event) => changeStyle(`margin_${edge}`, Number(event.target.value))} /></label>)}
            </div>
            <label>Header<input value={document.style.header} maxLength={160} onChange={(event) => changeStyle("header", event.target.value)} /></label>
            <label>Footer<input value={document.style.footer} maxLength={160} onChange={(event) => changeStyle("footer", event.target.value)} /></label>
            <label className="document-checkbox"><input type="checkbox" checked={document.style.table_of_contents} onChange={(event) => changeStyle("table_of_contents", event.target.checked)} /> Include a table of contents</label>
            <label className="document-checkbox"><input type="checkbox" checked={document.style.page_numbers} onChange={(event) => changeStyle("page_numbers", event.target.checked)} /> Include page numbers</label>
          </div>
          <div className="document-control-section">
            <div className="tool-heading"><div><span className="eyebrow">STRUCTURE</span><h3>Sections and content</h3></div><button className="secondary-button" type="button" onClick={() => changeDocument((current) => ({ ...current, sections: [...current.sections, { heading: "New section", level: 1, page_break_before: false, blocks: [{ kind: "paragraph", text: "" }] }] }))}>Add section</button></div>
            {sections.map((section, sectionIndex) => <article className="generated-section-editor" key={`${sectionIndex}-${section.heading}`}>
              <div className="generated-section-editor-heading">
                <strong>Section {sectionIndex + 1}</strong>
                <div>
                  <button type="button" title="Move up" disabled={sectionIndex === 0} onClick={() => moveSection(sectionIndex, -1)}>↑</button>
                  <button type="button" title="Move down" disabled={sectionIndex === sections.length - 1} onClick={() => moveSection(sectionIndex, 1)}>↓</button>
                  <button type="button" title="Remove section" onClick={() => changeDocument((current) => ({ ...current, sections: current.sections.filter((_, index) => index !== sectionIndex) }))}>×</button>
                </div>
              </div>
              <label>Heading<input value={section.heading} maxLength={180} onChange={(event) => changeSection(sectionIndex, (current) => ({ ...current, heading: event.target.value }))} /></label>
              <label>Heading level<select value={section.level} onChange={(event) => changeSection(sectionIndex, (current) => ({ ...current, level: Number(event.target.value) }))}>{[1, 2, 3].map((level) => <option value={level} key={level}>H{level}</option>)}</select></label>
              <label className="document-checkbox"><input type="checkbox" checked={section.page_break_before} onChange={(event) => changeSection(sectionIndex, (current) => ({ ...current, page_break_before: event.target.checked }))} /> Start on a new page</label>
              {section.blocks.map((block, blockIndex) => <div className="generated-block-editor" key={blockIndex}>
                {block.kind === "paragraph" ? <><textarea aria-label={`Section ${sectionIndex + 1} paragraph ${blockIndex + 1}`} value={block.text} rows={4} maxLength={8000} onChange={(event) => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, text: event.target.value }))} /><div className="generated-paragraph-style-row">{["bold", "italic", "underline"].map((field) => <label className="document-checkbox" key={field}><input type="checkbox" checked={Boolean(block[field])} onChange={(event) => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, [field]: event.target.checked }))} /> {field}</label>)}<select aria-label="Paragraph alignment" value={block.alignment || ""} onChange={(event) => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, alignment: event.target.value || null }))}><option value="">Default alignment</option>{["left", "center", "right", "justify"].map((alignment) => <option key={alignment}>{alignment}</option>)}</select></div></> : block.kind === "chart" ? (
                  <GeneratedChartEditor block={block} onChange={(next) => changeBlock(sectionIndex, blockIndex, () => next)} />
                ) : block.kind === "table" ? (
                  <div className="generated-table-editor"><div className="generated-table-row">{block.headers.map((header, columnIndex) => <input aria-label={`Table header ${columnIndex + 1}`} key={columnIndex} value={header} onChange={(event) => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, headers: current.headers.map((value, index) => index === columnIndex ? event.target.value : value) }))} />)}</div>{block.rows.map((row, rowIndex) => <div className="generated-table-row" key={rowIndex}>{block.headers.map((_, columnIndex) => <input aria-label={`Table row ${rowIndex + 1}, column ${columnIndex + 1}`} key={columnIndex} value={row[columnIndex] || ""} onChange={(event) => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, rows: current.rows.map((values, index) => index === rowIndex ? values.map((value, cellIndex) => cellIndex === columnIndex ? event.target.value : value) : values) }))} />)}<button type="button" onClick={() => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, rows: current.rows.filter((_, index) => index !== rowIndex) }))}>Remove</button></div>)}<button type="button" onClick={() => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, rows: [...current.rows, current.headers.map(() => "")] }))}>Add table row</button></div>
                ) : <div className="generated-list-editor">{block.items.map((item, itemIndex) => <div key={itemIndex}><input value={item} aria-label={`List item ${itemIndex + 1}`} onChange={(event) => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, items: current.items.map((value, index) => index === itemIndex ? event.target.value : value) }))} /><button type="button" onClick={() => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, items: current.items.filter((_, index) => index !== itemIndex) }))}>×</button></div>)}<button type="button" onClick={() => changeBlock(sectionIndex, blockIndex, (current) => ({ ...current, items: [...current.items, ""] }))}>Add list item</button></div>}
                <button className="generated-remove-block" type="button" onClick={() => changeSection(sectionIndex, (current) => ({ ...current, blocks: current.blocks.filter((_, index) => index !== blockIndex) }))}>Remove content block</button>
              </div>)}
              <div className="generated-block-actions">
                <button type="button" onClick={() => changeSection(sectionIndex, (current) => ({ ...current, blocks: [...current.blocks, { kind: "paragraph", text: "" }] }))}>Add paragraph</button>
                <button type="button" onClick={() => changeSection(sectionIndex, (current) => ({ ...current, blocks: [...current.blocks, { kind: "bullets", items: [""] }] }))}>Add bullets</button>
                <button type="button" onClick={() => changeSection(sectionIndex, (current) => ({ ...current, blocks: [...current.blocks, { kind: "table", headers: ["Column 1", "Column 2"], rows: [["", ""]] }] }))}>Add table</button>
              </div>
              <textarea className="regenerate-section-input" value={sectionInstructions[sectionIndex] || ""} onChange={(event) => setSectionInstructions((current) => ({ ...current, [sectionIndex]: event.target.value }))} placeholder="Optional instructions for regenerating this section" rows={2} maxLength={4000} />
              <button className="secondary-button" type="button" disabled={!id || regeneratingIndex === sectionIndex} onClick={() => onRegenerate(sectionIndex, sectionInstructions[sectionIndex] || "")}>{regeneratingIndex === sectionIndex ? "Regenerating…" : "Regenerate section with AI"}</button>
            </article>)}
            <label className="document-references-label">References, one per line<textarea rows={4} value={(document.references || []).join("\n")} onChange={(event) => changeDocument((current) => ({ ...current, references: event.target.value.split("\n").filter((line) => line.trim()) }))} /></label>
          </div>
          <div className="document-export-section">
            <div className="tool-heading"><div><span className="eyebrow">EXPORT</span><h3>Download your document</h3></div></div>
            <div className="generated-export-buttons">{["pdf", "docx", "pptx", "txt"].map((format) => <button key={format} className={format === "pdf" ? "primary-button" : "secondary-button"} type="button" onClick={() => onExport(format)}>{format.toUpperCase()}</button>)}</div>
            <p className="privacy-note">Exports use the saved editable structure and current formatting. Verify factual claims and any references before sharing.</p>
          </div>
        </section>
      </div>
    </div>
  );
}

function Workspace({ user }) {
  const [theme, setTheme] = useState(() => localStorage.getItem("luma-theme") || "light");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("luma-sidebar-collapsed") === "true");
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [view, setView] = useState("chat");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [document, setDocument] = useState(null);
  const [generatedDocumentId, setGeneratedDocumentId] = useState(null);
  const [generatedDocument, setGeneratedDocument] = useState(null);
  const [generatedDocumentDirty, setGeneratedDocumentDirty] = useState(false);
  const [documentQuery, setDocumentQuery] = useState("");
  const [documentTemplate, setDocumentTemplate] = useState("auto");
  const [documentQuestions, setDocumentQuestions] = useState([]);
  const [pendingDocumentInstruction, setPendingDocumentInstruction] = useState("");
  const [generatedDocuments, setGeneratedDocuments] = useState([]);
  const [documentGenerationBusy, setDocumentGenerationBusy] = useState(false);
  const [documentSaving, setDocumentSaving] = useState(false);
  const [regeneratingSectionIndex, setRegeneratingSectionIndex] = useState(null);
  const [chatDocument, setChatDocument] = useState(null);
  const [chatDocumentBusy, setChatDocumentBusy] = useState(false);
  const [referenceFile, setReferenceFile] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const [achievementDetails, setAchievementDetails] = useState({ project: "", action: "", outcome: "" });
  const [achievementBullet, setAchievementBullet] = useState("");
  const [resumeTemplate, setResumeTemplate] = useState("professional");
  const [chatTemplate, setChatTemplate] = useState("general");
  const [instruction, setInstruction] = useState("");
  const [editedText, setEditedText] = useState("");
  const [resumeReview, setResumeReview] = useState("");
  const [targetRole, setTargetRole] = useState("");
  const [applied, setApplied] = useState(false);
  const [documentBusy, setDocumentBusy] = useState(false);
  const [resumeBusy, setResumeBusy] = useState(false);
  const [jobMatchBusy, setJobMatchBusy] = useState(false);
  const [achievementBusy, setAchievementBusy] = useState(false);
  const [progressIndex, setProgressIndex] = useState(0);
  const [showGettingStarted, setShowGettingStarted] = useState(() => localStorage.getItem("luma-resume-onboarding") !== "dismissed");
  const [documentTab, setDocumentTab] = useState("original");
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [copiedIndex, setCopiedIndex] = useState(null);
  const [exportingMessageIndex, setExportingMessageIndex] = useState(null);
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [resumeStructure, setResumeStructure] = useState(null);
  const [resumeRecommendations, setResumeRecommendations] = useState({
    suggested_skills: [],
    project_ideas: [],
    certification_ideas: [],
    certification_resources: [],
  });
  const [resumeEditMode, setResumeEditMode] = useState(false);
  const [atsScore, setAtsScore] = useState(null);
  const [structuredBusy, setStructuredBusy] = useState(false);
  const [resumeCreationBusy, setResumeCreationBusy] = useState(false);
  const [resumeCreationComplete, setResumeCreationComplete] = useState(false);
  const [resumeCreationConversationId, setResumeCreationConversationId] = useState(null);
  const [resumeBasics, setResumeBasics] = useState({
    full_name: "",
    target_role: "",
    location: "",
    career_objective: "",
    email: "",
    phone: "",
    education: "",
    skills: "",
    experience: "",
    projects: "",
    achievements: "",
    certifications: "",
    job_description: "",
  });
  const [resumePrompt, setResumePrompt] = useState("");
  const [projectMode, setProjectMode] = useState("generate");
  const [projectPrompt, setProjectPrompt] = useState("");
  const [projectFile, setProjectFile] = useState(null);
  const [projectConsent, setProjectConsent] = useState(false);
  const [projectBusy, setProjectBusy] = useState(false);
  const [projectTesting, setProjectTesting] = useState(false);
  const [projectResult, setProjectResult] = useState(null);
  const fileInput = useRef(null);
  const resumeFileInput = useRef(null);
  const chatFileInput = useRef(null);
  const referenceFileInput = useRef(null);
  const resumeChecklist = document ? getResumeChecklist(document.text) : [];
  const busyTask = documentBusy ? "edit" : resumeBusy ? "review" : jobMatchBusy ? "match" : achievementBusy ? "achievement" : resumeCreationBusy ? "create" : null;
  const workspaceTaskBusy = documentBusy || resumeBusy || jobMatchBusy || achievementBusy || resumeCreationBusy;
  const progressLabels = {
    edit: ["Preparing your resume", "Applying your instructions", "Building the edited preview"],
    review: ["Reading your resume", "Reviewing your experience", "Preparing feedback"],
    match: ["Reading your resume", "Comparing role requirements", "Preparing your match report"],
    achievement: ["Reviewing your notes", "Drafting a truthful bullet", "Checking the wording"],
    create: ["Organizing your details", "Drafting your resume", "Preparing your preview"],
  };
  const currentProgressLabel = busyTask ? progressLabels[busyTask][progressIndex] : "";
  const messageInput = useRef(null);
  const requestInFlight = useRef(false);
  const streamController = useRef(null);
  const scrollArea = useRef(null);

  useEffect(() => {
    window.document.documentElement.dataset.theme = theme;
    localStorage.setItem("luma-theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("luma-sidebar-collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  useEffect(() => {
    loadConversations();
  }, [user.id]);

  useEffect(() => {
    if (view === "documents") loadGeneratedDocuments();
  }, [view]);

  useEffect(() => {
    if (scrollArea.current) scrollArea.current.scrollTop = scrollArea.current.scrollHeight;
  }, [messages, loading]);

  useEffect(() => {
    if (!busyTask) return undefined;
    const timer = window.setInterval(() => {
      setProgressIndex((index) => (index + 1) % PROGRESS_STAGES.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, [busyTask]);

  async function loadConversations() {
    try {
      const response = await apiFetch(`${API_URL}/conversations`);
      if (!response.ok) throw new Error("Chat history is temporarily unavailable.");
      setConversations(await response.json());
    } catch {
      setNotice("Connect to the backend to load saved conversations.");
    }
  }

  async function loadGeneratedDocuments() {
    try {
      const response = await apiFetch(`${API_URL}/documents/library`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Saved documents could not be loaded.");
      setGeneratedDocuments(data);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the document service." : error.message);
    }
  }

  async function generateDocument(queryOverride = documentQuery, templateOverride = documentTemplate) {
    const query = queryOverride.trim();
    if (query.length < 5 || documentGenerationBusy) return;
    setDocumentGenerationBusy(true);
    setNotice("");
    setDocumentQuestions([]);
    setPendingDocumentInstruction("");
    setGeneratedDocument(null);
    setGeneratedDocumentId(null);
    setGeneratedDocumentDirty(false);
    try {
      const response = await apiFetch(`${API_URL}/documents/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, template: templateOverride }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The document could not be generated.");
      if (data.clarification_required) {
        setDocumentQuestions(data.document.clarifying_questions || []);
        return;
      }
      setGeneratedDocument(data.document);
      setGeneratedDocumentId(data.id);
      setDocument(null);
      setDocumentQuery(query);
      setView("documents");
      await loadGeneratedDocuments();
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the document service. Check the backend connection." : error.message);
    } finally {
      setDocumentGenerationBusy(false);
    }
  }

  async function openGeneratedDocument(id) {
    try {
      const response = await apiFetch(`${API_URL}/documents/${encodeURIComponent(id)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "This document could not be opened.");
      setGeneratedDocumentId(data.id);
      setGeneratedDocument(data.document);
      setGeneratedDocumentDirty(false);
      setDocumentQuestions([]);
      setPendingDocumentInstruction("");
      setDocument(null);
      setView("documents");
      setNotice("");
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the document service." : error.message);
    }
  }

  async function saveGeneratedDocument() {
    if (!generatedDocumentId || !generatedDocument) return false;
    setDocumentSaving(true);
    try {
      const response = await apiFetch(`${API_URL}/documents/${encodeURIComponent(generatedDocumentId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ document: generatedDocument }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Document changes could not be saved.");
      setGeneratedDocument(data.document);
      setGeneratedDocumentDirty(false);
      await loadGeneratedDocuments();
      return true;
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the document service." : error.message);
      return false;
    } finally {
      setDocumentSaving(false);
    }
  }

  async function exportGeneratedDocument(format) {
    if (generatedDocumentDirty && !(await saveGeneratedDocument())) return;
    if (!generatedDocumentId) return;
    try {
      const response = await apiFetch(`${API_URL}/documents/${encodeURIComponent(generatedDocumentId)}/export?format=${encodeURIComponent(format)}`);
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.detail || `The ${format.toUpperCase()} export failed.`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = `${(generatedDocument.title || "luma-document").replace(/[^\w.-]+/g, "-")}.${format}`;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the document service." : error.message);
    }
  }

  async function regenerateDocumentSection(index, instruction) {
    if (!generatedDocumentId || regeneratingSectionIndex !== null) return;
    if (generatedDocumentDirty && !(await saveGeneratedDocument())) return;
    setRegeneratingSectionIndex(index);
    try {
      const response = await apiFetch(`${API_URL}/documents/${encodeURIComponent(generatedDocumentId)}/sections/${index}/regenerate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The section could not be regenerated.");
      setGeneratedDocument(data.document);
      setGeneratedDocumentDirty(false);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the document service." : error.message);
    } finally {
      setRegeneratingSectionIndex(null);
    }
  }

  async function applyGeneratedDocumentInstruction(instruction) {
    if (!generatedDocumentId) return;
    if (generatedDocumentDirty && !(await saveGeneratedDocument())) return;
    try {
      const response = await apiFetch(`${API_URL}/documents/${encodeURIComponent(generatedDocumentId)}/instruct`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The document instruction could not be applied.");
      if (data.clarification_required) {
        setDocumentQuestions(data.document.clarifying_questions || []);
        setPendingDocumentInstruction(instruction);
        setNotice("Luma needs clarification before changing this document. Answer the questions in the Document Workspace.");
        return;
      }
      setGeneratedDocument(data.document);
      setGeneratedDocumentDirty(false);
      setDocumentQuestions([]);
      setPendingDocumentInstruction("");
      setNotice("Your instruction was applied. Review the updated document before exporting.");
      await loadGeneratedDocuments();
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the document service." : error.message);
    }
  }

  async function respondToDocumentClarification(answer) {
    if (!pendingDocumentInstruction || !answer.trim()) return;
    await applyGeneratedDocumentInstruction(
      `${pendingDocumentInstruction}\n\nUSER CLARIFICATION:\n${answer.trim()}`,
    );
  }

  async function deleteGeneratedDocument(id) {
    if (!window.confirm("Delete this saved document and its history? This cannot be undone.")) return;
    try {
      const response = await apiFetch(`${API_URL}/documents/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || "This document could not be deleted.");
      }
      setGeneratedDocuments((items) => items.filter((item) => item.id !== id));
      if (generatedDocumentId === id) {
        setGeneratedDocument(null);
        setGeneratedDocumentId(null);
        setGeneratedDocumentDirty(false);
      }
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the document service." : error.message);
    }
  }

  function returnToDocumentLibrary() {
    if (generatedDocumentDirty && !window.confirm("Discard your unsaved edits and return to the document generator?")) return;
    setGeneratedDocument(null);
    setGeneratedDocumentId(null);
    setGeneratedDocumentDirty(false);
    setDocumentQuestions([]);
    setPendingDocumentInstruction("");
  }

  function startNewChat() {
    setActiveId(null);
    setMessages([]);
    setMessage("");
    setChatDocument(null);
    setEditingMessageId(null);
    setChatTemplate("general");
    setNotice("");
    setView("chat");
    setSidebarOpen(false);
    messageInput.current?.focus();
  }

  async function openConversation(id, preserveDocument = false) {
    try {
      const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(id)}`);
      if (!response.ok) throw new Error("This conversation could not be opened.");
      const data = await response.json();
      setActiveId(id);
      setMessages(data.messages || []);
      if (!preserveDocument) setChatDocument(null);
      setEditingMessageId(null);
      setChatTemplate("general");
      setNotice("");
      setView("chat");
      setSidebarOpen(false);
    } catch (error) {
      setNotice(error.message);
    }
  }

  function selectChatTemplate(templateId) {
    setChatTemplate(templateId);
    const template = CHAT_TEMPLATES.find((item) => item.id === templateId);
    if (!template) return;
    setMessage((current) => {
      if (!template.prompt) return current;
      if (current.trim() && !current.startsWith(template.prompt)) return `${template.prompt}${current}`;
      return current || template.prompt;
    });
    window.requestAnimationFrame(() => messageInput.current?.focus());
  }

  async function sendMessage(text = message, options = {}) {
    const userText = text.trim();
    if (!userText || requestInFlight.current) return;
    const editMessageId = options.editMessageId ?? editingMessageId;
    const createResume = Boolean(options.resumeCreate || RESUME_CREATE_INTENT.test(userText));
    if (
      generatedDocumentId
      && !createResume
      && !options.retry
      && !options.regenerate
      && editMessageId === null
      && isDocumentConversionRequest(userText)
    ) {
      setMessage("");
      setView("documents");
      setSidebarOpen(false);
      await exportGeneratedDocument(getRequestedDocumentFormat(userText));
      return;
    }
    if (
      generatedDocumentId
      && !createResume
      && !options.retry
      && !options.regenerate
      && editMessageId === null
      && isDocumentModificationRequest(userText)
    ) {
      setMessage("");
      setView("documents");
      setSidebarOpen(false);
      await applyGeneratedDocumentInstruction(userText);
      return;
    }
    if (
      !createResume
      && !options.retry
      && !options.regenerate
      && editMessageId === null
      && isDocumentGenerationRequest(userText)
    ) {
      setMessage("");
      setDocumentQuery(userText);
      setDocumentTemplate("auto");
      setDocumentQuestions([]);
      setDocument(null);
      setView("documents");
      setSidebarOpen(false);
      await generateDocument(userText, "auto");
      return;
    }
    if (
      !createResume
      && !options.retry
      && !options.regenerate
      && editMessageId === null
      && isProjectGenerationRequest(userText)
    ) {
      setMessage("");
      setProjectMode("generate");
      setProjectPrompt(userText);
      setProjectResult(null);
      setView("projects");
      setSidebarOpen(false);
      await submitProjectRequest(null, userText);
      return;
    }
    const editIndex = editMessageId === null ? -1 : messages.findIndex((item) => item.id === editMessageId);
    if (editMessageId !== null && editIndex < 0) {
      setNotice("This message is no longer available to edit. Reopen the conversation and try again.");
      return;
    }
    const previousMessages = messages;
    requestInFlight.current = true;
    const controller = new AbortController();
    streamController.current = controller;
    let streamConversationId = activeId;
    const streamState = { receivedMeta: false };
    setLoading(true);
    setNotice("");
    if (options.retry && messages[messages.length - 1]?.role === "user") {
      setMessages((items) => [...items, { role: "assistant", content: "" }]);
    } else if (options.regenerate || options.retry) {
      setMessages((items) => [...items.slice(0, -1), { role: "assistant", content: "" }]);
    } else if (editMessageId !== null) {
      setMessages([
        ...messages.slice(0, editIndex + 1).map((item, index) => (
          index === editIndex ? { ...item, content: userText } : item
        )),
        { role: "assistant", content: "" },
      ]);
    } else {
      setMessages((items) => [...items, { role: "user", content: userText }, { role: "assistant", content: "" }]);
      setMessage("");
    }
    try {
      if (createResume) {
        const response = await apiFetch(`${API_URL}/documents/resume/create-from-chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: userText, conversation_id: activeId }),
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || "The resume could not be created.");
        streamState.receivedMeta = true;
        streamConversationId = data.conversation_id;
        setActiveId(data.conversation_id);
        setResumeStructure(data.resume);
        setResumeRecommendations({
          suggested_skills: data.suggested_skills || [],
          project_ideas: data.project_ideas || [],
          certification_ideas: data.certification_ideas || [],
          certification_resources: data.certification_resources || [],
        });
        setResumeCreationConversationId(data.conversation_id);
        setResumeCreationComplete(true);
        setResumeEditMode(false);
        setResumeTemplate("professional");
        setEditingMessageId(null);
        setMessage("");
        loadConversations();
        await openConversation(data.conversation_id);
        return;
      }
      const response = await apiFetch(`${API_URL}/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText,
          conversation_id: activeId,
          regenerate: Boolean(options.regenerate),
          retry: Boolean(options.retry),
          edit_message_id: editMessageId,
          document_context: chatDocument?.text,
          document_name: chatDocument?.name,
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || "The assistant could not respond.");
      }
      if (!response.body) throw new Error("Streaming is not supported by this browser.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completed = false;
      function handleEvent(frame) {
        const lines = frame.replace(/\r/g, "").split("\n");
        const eventName = lines.find((line) => line.startsWith("event:"))?.slice(6).trim();
        const payload = lines.filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trim()).join("\n");
        if (!eventName || !payload) return;
        const data = JSON.parse(payload);
        if (eventName === "meta") {
          streamState.receivedMeta = true;
          streamConversationId = data.conversation_id;
          setActiveId(data.conversation_id);
          if (data.user_message_id !== null && data.user_message_id !== undefined) {
            setMessages((items) => {
              const latestUserIndex = items.reduce(
                (latestIndex, item, index) => item.role === "user" ? index : latestIndex,
                -1,
              );
              if (latestUserIndex === -1) return items;
              return items.map((item, index) => (
                index === latestUserIndex ? { ...item, id: data.user_message_id } : item
              ));
            });
          }
        } else if (eventName === "delta") {
          setMessages((items) => items.map((item, index) => (
            index === items.length - 1 && item.role === "assistant"
              ? { ...item, content: item.content + data.text }
              : item
          )));
        } else if (eventName === "error") {
          throw new Error(data.detail || "The assistant could not respond.");
        } else if (eventName === "done") {
          completed = true;
          loadConversations();
          setEditingMessageId(null);
          setMessage("");
          openConversation(data.conversation_id, true);
        }
      }
      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          handleEvent(buffer.slice(0, boundary));
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf("\n\n");
        }
        if (done) break;
      }
      if (buffer.trim()) handleEvent(buffer);
      if (!completed) throw new Error("The connection ended before the response was complete.");
    } catch (error) {
      if (controller.signal.aborted) {
        loadConversations();
        if (editMessageId !== null) {
          setMessages(previousMessages);
          if (streamConversationId) await openConversation(streamConversationId, true);
          setMessage(userText);
          setEditingMessageId(editMessageId);
        } else {
          setMessages((items) => {
            const last = items[items.length - 1];
            return last?.role === "assistant" && !last.content ? items.slice(0, -1) : items;
          });
        }
        if (editMessageId === null && streamConversationId) await openConversation(streamConversationId, true);
        return;
      }
      const errorText = error instanceof TypeError
        ? "Unable to reach the assistant. Check that the backend is running and try again."
        : error.message;
      if (streamState.receivedMeta) loadConversations();
      if (editMessageId !== null) {
        setMessage(userText);
        setEditingMessageId(editMessageId);
      }
      setMessages((items) => {
        const withoutPartial = items[items.length - 1]?.role === "assistant" ? items.slice(0, -1) : items;
        return [...withoutPartial, {
          role: "error",
          content: errorText,
          regenerate: Boolean(options.regenerate),
          retry: Boolean(!editMessageId && (createResume || options.retry || (!options.regenerate && !options.retry && streamState.receivedMeta))),
          resumeCreate: createResume,
          editMessageId,
        }];
      });
    } finally {
      setLoading(false);
      requestInFlight.current = false;
      if (streamController.current === controller) streamController.current = null;
      messageInput.current?.focus();
    }
  }

  function stopGeneration() {
    streamController.current?.abort();
  }

  function beginEditMessage(item) {
    setEditingMessageId(item.id);
    setMessage(item.content);
    window.requestAnimationFrame(() => messageInput.current?.focus());
  }

  function cancelEditMessage() {
    setEditingMessageId(null);
    setMessage("");
  }

  async function renameConversation(id) {
    if (!renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    try {
      const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: renameValue.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not rename this conversation.");
      setConversations((items) => items.map((item) => item.id === id ? { ...item, title: data.title } : item));
    } catch (error) {
      setNotice(error.message);
    }
    setRenamingId(null);
  }

  async function deleteConversation(id) {
    if (!window.confirm("Delete this conversation? This cannot be undone.")) return;
    try {
      const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not delete this conversation.");
      setConversations((items) => items.filter((item) => item.id !== id));
      if (activeId === id) startNewChat();
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function clearConversation() {
    if (activeId) {
      if (!window.confirm("Clear this conversation and remove it from chat history?")) return;
      try {
        const response = await apiFetch(`${API_URL}/conversations/${encodeURIComponent(activeId)}`, { method: "DELETE" });
        if (!response.ok) throw new Error("Could not clear this conversation.");
        setConversations((items) => items.filter((item) => item.id !== activeId));
      } catch (error) {
        setNotice(error.message);
        return;
      }
    }
    startNewChat();
  }

  async function handleFile(file) {
    if (!file) return;
    setNotice("");
    setShowGettingStarted(false);
    localStorage.setItem("luma-resume-onboarding", "dismissed");
    setDocumentBusy(true);
    setGeneratedDocument(null);
    setGeneratedDocumentId(null);
    setGeneratedDocumentDirty(false);
    setResumeCreationComplete(false);
    setResumeRecommendations({ suggested_skills: [], project_ideas: [], certification_ideas: [], certification_resources: [] });
    setResumeEditMode(false);
    setDocument(null);
    setReferenceFile(null);
    setJobDescription("");
    setAchievementDetails({ project: "", action: "", outcome: "" });
    setAchievementBullet("");
    setEditedText("");
    setResumeReview("");
    setTargetRole("");
    setResumeTemplate("original");
    setInstruction("");
    setApplied(false);
    setView("documents");
    setSidebarOpen(false);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await apiFetch(`${API_URL}/documents/extract`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "This document could not be read.");
      setDocument({ file, name: data.filename, text: data.text, format: data.format, note: data.note || "" });
      setDocumentTab("original");
      if (["docx", "pdf", "txt"].includes(data.format)) {
        await analyzeResumeStructure(file, data.filename);
      } else {
        setResumeStructure(null);
        setAtsScore(null);
        setStructuredBusy(false);
      }
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend. Check that it is running and try again." : error.message);
    } finally {
      setDocumentBusy(false);
    }
  }

  async function attachChatFile(file) {
    if (!file) return;
    setChatDocumentBusy(true);
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await apiFetch(`${API_URL}/documents/extract`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "This document could not be read.");
      setChatDocument({ name: data.filename, text: data.text });
      setNotice("");
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend. Check that it is running and try again." : error.message);
    } finally {
      setChatDocumentBusy(false);
    }
  }

  function askDocumentInChat(prompt) {
    if (!document) return;
    setActiveId(null);
    setMessages([]);
    setEditingMessageId(null);
    setChatTemplate("general");
    setChatDocument({ name: document.name, text: document.text });
    setMessage(prompt);
    setView("chat");
    setSidebarOpen(false);
    setNotice("");
    window.requestAnimationFrame(() => messageInput.current?.focus());
  }

  function clearResumeWorkspace() {
    setDocument(null);
    setResumeStructure(null);
    setResumeRecommendations({ suggested_skills: [], project_ideas: [], certification_ideas: [], certification_resources: [] });
    setAtsScore(null);
    setResumeCreationComplete(false);
    setResumeEditMode(false);
    setReferenceFile(null);
    setJobDescription("");
    setAchievementDetails({ project: "", action: "", outcome: "" });
    setAchievementBullet("");
    setEditedText("");
    setResumeReview("");
    setInstruction("");
    setTargetRole("");
    setApplied(false);
    setDocumentTab("original");
    setNotice("Resume and reference files were removed from this workspace.");
  }

  function invalidateEditedResult() {
    setEditedText("");
    setApplied(false);
    setDocumentTab("original");
    setDocument((current) => {
      if (!current) return current;
      const source = { ...current };
      delete source.download;
      delete source.mimeType;
      delete source.outputName;
      return source;
    });
  }

  function selectReferenceResume(file) {
    setReferenceFile(file);
    invalidateEditedResult();
  }

  function dismissGettingStarted() {
    setShowGettingStarted(false);
    localStorage.setItem("luma-resume-onboarding", "dismissed");
  }

  async function analyzeResumeStructure(file, filename) {
    setStructuredBusy(true);
    setResumeStructure(null);
    setAtsScore(null);
    try {
      const form = new FormData();
      form.append("file", file, filename);
      form.append("target_role", targetRole.trim());
      form.append("job_description", jobDescription.trim());
      const response = await apiFetch(`${API_URL}/documents/resume/analyze`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The resume structure could not be analyzed.");
      setResumeStructure(data.resume);
      setAtsScore(data.ats);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend for resume analysis." : error.message);
    } finally {
      setStructuredBusy(false);
    }
  }

  async function exportStructuredResume(format) {
    return downloadStructuredResume(resumeStructure, format);
  }

  async function downloadStructuredResume(resume, format) {
    if (!resume) return;
    try {
      const response = await apiFetch(`${API_URL}/documents/resume/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume, template: resumeTemplate, format }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The resume could not be generated.");
      const bytes = Uint8Array.from(atob(data.download), (char) => char.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: data.mime_type }));
      const link = window.document.createElement("a");
      link.href = url;
      link.download = data.filename;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend for export." : error.message);
    }
  }

  function updateResumeBasics(field, value) {
    setResumeBasics((current) => ({ ...current, [field]: value }));
    setResumeCreationComplete(false);
    setResumeCreationConversationId(null);
    setResumeStructure(null);
    setResumeRecommendations({ suggested_skills: [], project_ideas: [], certification_ideas: [], certification_resources: [] });
  }

  function updateResumePrompt(value) {
    setResumePrompt(value);
    setResumeCreationComplete(false);
    setResumeCreationConversationId(null);
    setResumeStructure(null);
    setResumeRecommendations({ suggested_skills: [], project_ideas: [], certification_ideas: [], certification_resources: [] });
  }

  async function createResumeFromPrompt(event) {
    event.preventDefault();
    if (resumeCreationBusy) return;
    const prompt = resumePrompt.trim();
    if (prompt.length < 10) {
      setNotice("Add a few details so Luma can draft your resume.");
      return;
    }
    setResumeCreationBusy(true);
    setNotice("");
    setResumeCreationComplete(false);
    try {
      const response = await apiFetch(`${API_URL}/documents/resume/create-from-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: prompt }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Your resume could not be created.");
      setResumeStructure(data.resume);
      setResumeRecommendations({
        suggested_skills: data.suggested_skills || [],
        project_ideas: data.project_ideas || [],
        certification_ideas: data.certification_ideas || [],
        certification_resources: data.certification_resources || [],
      });
      setResumeCreationConversationId(data.conversation_id);
      setAtsScore(null);
      setResumeTemplate("professional");
      setResumeEditMode(false);
      setResumeCreationComplete(true);
      setShowGettingStarted(false);
      localStorage.setItem("luma-resume-onboarding", "dismissed");
      loadConversations();
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend. Check that it is running and try again." : error.message);
    } finally {
      setResumeCreationBusy(false);
    }
  }

  async function createResumeFromBasics(event) {
    event.preventDefault();
    if (resumeCreationBusy) return;
    if (!resumeBasics.full_name.trim() || !resumeBasics.target_role.trim() || !resumeBasics.education.trim()) {
      setNotice("Enter your name, target role, and education to create a resume.");
      return;
    }
    setResumeCreationBusy(true);
    setNotice("");
    setResumeCreationComplete(false);
    try {
      const response = await apiFetch(`${API_URL}/documents/resume/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resumeBasics),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Your resume could not be created.");
      setResumeStructure(data.resume);
      setResumeRecommendations({
        suggested_skills: data.suggested_skills || [],
        project_ideas: data.project_ideas || [],
        certification_ideas: data.certification_ideas || [],
        certification_resources: data.certification_resources || [],
      });
      setResumeCreationConversationId(data.conversation_id);
      setAtsScore(null);
      setResumeTemplate("professional");
      setResumeEditMode(false);
      setResumeCreationComplete(true);
      setShowGettingStarted(false);
      localStorage.setItem("luma-resume-onboarding", "dismissed");
      loadConversations();
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend. Check that it is running and try again." : error.message);
    } finally {
      setResumeCreationBusy(false);
    }
  }

  async function analyzeResume() {
    if (!document || resumeBusy || documentBusy) return;
    setResumeBusy(true);
    setNotice("");
    setResumeReview("");
    try {
      await analyzeResumeStructure(document.file, document.name);
      const form = new FormData();
      form.append("file", document.file, document.name);
      form.append("target_role", targetRole.trim());
      const response = await apiFetch(`${API_URL}/documents/analyze-resume`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The resume could not be analyzed.");
      setResumeReview(data.analysis);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend. Check that it is running and try again." : error.message);
    } finally {
      setResumeBusy(false);
    }
  }

  async function createResumeForJob() {
    if (!document || !jobDescription.trim() || workspaceTaskBusy) return;
    setJobMatchBusy(true);
    setDocumentBusy(true);
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", document.file, document.name);
      form.append("instruction", "Create the complete resume tailored to the target job description. Rewrite the experience and summary for relevance and clarity, prioritize supported qualifications, and preserve every factual claim. Do not add employers, dates, skills, metrics, credentials, or outcomes that are absent from the original resume.");
      form.append("job_description", jobDescription.trim());
      form.append("template", resumeTemplate);
      if (referenceFile) form.append("reference_file", referenceFile, referenceFile.name);
      const response = await apiFetch(`${API_URL}/documents/edit`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The tailored resume could not be created.");
      setInstruction("Create the complete resume tailored to the target job description.");
      setEditedText(data.edited_text);
      setDocument((current) => current && ({ ...current, download: data.download, mimeType: data.mime_type, outputName: data.output_filename, note: data.note || current.note }));
      setApplied(false);
      setDocumentTab("edited");
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend. Check that it is running and try again." : error.message);
    } finally {
      setJobMatchBusy(false);
      setDocumentBusy(false);
    }
  }

  async function createAchievementBullet() {
    if (!achievementDetails.project.trim() || !achievementDetails.action.trim() || achievementBusy) return;
    setAchievementBusy(true);
    setNotice("");
    setAchievementBullet("");
    try {
      const form = new FormData();
      form.append("project", achievementDetails.project.trim());
      form.append("action", achievementDetails.action.trim());
      form.append("outcome", achievementDetails.outcome.trim());
      const response = await apiFetch(`${API_URL}/documents/achievement-bullet`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The achievement bullet could not be drafted.");
      setAchievementBullet(data.bullet);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend. Check that it is running and try again." : error.message);
    } finally {
      setAchievementBusy(false);
    }
  }

  function addAchievementToInstructions() {
    if (!achievementBullet) return;
    const note = `Use this achievement draft only as a wording suggestion based on the facts I supplied. Keep only claims supported by those facts; do not add metrics or outcomes: ${achievementBullet}`;
    setInstruction((current) => `${current.trim()}${current.trim() ? "\n\n" : ""}${note}`);
    invalidateEditedResult();
  }

  function selectResumeTemplate(template) {
    setResumeTemplate(template);
    invalidateEditedResult();
  }

  async function editDocument() {
    if (!document || !instruction.trim() || documentBusy) return;
    setDocumentBusy(true);
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", document.file, document.name);
      form.append("instruction", instruction.trim());
      form.append("template", resumeTemplate);
      if (referenceFile) form.append("reference_file", referenceFile, referenceFile.name);
      const response = await apiFetch(`${API_URL}/documents/edit`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The document could not be edited.");
      setEditedText(data.edited_text);
      setDocument((current) => current && ({ ...current, download: data.download, mimeType: data.mime_type, outputName: data.output_filename, note: data.note || current.note }));
      setApplied(false);
      setDocumentTab("edited");
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend. Check that it is running and try again." : error.message);
    } finally {
      setDocumentBusy(false);
    }
  }

  function undoEditedResume() {
    setEditedText("");
    setApplied(false);
    setDocument((current) => {
      if (!current) return current;
      const source = { ...current };
      delete source.download;
      delete source.mimeType;
      delete source.outputName;
      return source;
    });
    setDocumentTab("original");
  }

  function downloadEditedDocument() {
    if (!document?.download || !applied) return;
    const bytes = Uint8Array.from(atob(document.download), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: document.mimeType }));
    const link = window.document.createElement("a");
    link.href = url;
    link.download = document.outputName;
    window.document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyMessage(text, index) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex(null), 1600);
    } catch {
      setNotice("Clipboard access was blocked by your browser.");
    }
  }

  async function copyCode(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setNotice("Clipboard access was blocked by your browser.");
    }
  }

  function downloadMarkdown(text) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
    const link = window.document.createElement("a");
    link.href = url;
    link.download = "luma-document.md";
    window.document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportChatResponse(text, index, format) {
    if (!text?.trim() || exportingMessageIndex !== null) return;
    setExportingMessageIndex(index);
    setNotice("");
    try {
      const response = await apiFetch(`${API_URL}/documents/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: conversations.find((item) => item.id === activeId)?.title || "Luma response",
          text,
          format,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The response could not be exported.");
      const bytes = Uint8Array.from(atob(data.download), (character) => character.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: data.mime_type }));
      const link = window.document.createElement("a");
      link.href = url;
      link.download = data.filename;
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend for export." : error.message);
    } finally {
      setExportingMessageIndex(null);
    }
  }

  async function submitProjectRequest(event, promptOverride = null) {
    event?.preventDefault();
    const prompt = (promptOverride || projectPrompt).trim();
    const mode = promptOverride ? "generate" : projectMode;
    if (
      projectBusy
      || !prompt
      || (mode === "modify" && (!projectFile || !projectConsent))
    ) return;
    setProjectBusy(true);
    setNotice("");
    setProjectResult(null);
    try {
      const request = mode === "generate"
        ? apiFetch(`${API_URL}/projects/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt }),
        })
        : (() => {
          const form = new FormData();
          form.append("project_zip", projectFile);
          form.append("instruction", prompt);
          form.append("consent", "true");
          return apiFetch(`${API_URL}/projects/modify`, { method: "POST", body: form });
        })();
      const response = await request;
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "The project request could not be completed.");
      setProjectResult(data);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the project service. Check the backend connection." : error.message);
    } finally {
      setProjectBusy(false);
    }
  }

  function selectProjectFile(file) {
    if (file && file.size > 15 * 1024 * 1024) {
      setNotice("Project ZIPs must be 15 MB or smaller.");
      setProjectFile(null);
      setProjectConsent(false);
      return;
    }
    setProjectFile(file);
    setProjectConsent(false);
    setProjectResult(null);
  }

  function downloadProjectZip() {
    if (!projectResult?.zip_base64) return;
    const bytes = Uint8Array.from(atob(projectResult.zip_base64), (character) => character.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
    const link = window.document.createElement("a");
    link.href = url;
    link.download = projectResult.filename || "luma-project.zip";
    window.document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function runProjectChecks() {
    if (!projectResult?.zip_base64 || projectTesting) return;
    setProjectTesting(true);
    setNotice("");
    try {
      const bytes = Uint8Array.from(atob(projectResult.zip_base64), (character) => character.charCodeAt(0));
      const form = new FormData();
      form.append("project_zip", new Blob([bytes], { type: "application/zip" }), projectResult.filename || "project.zip");
      const response = await apiFetch(`${API_URL}/projects/test`, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "The isolated checks could not be started.");
      setProjectResult((current) => current ? { ...current, test_result: result } : current);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the isolated test service." : error.message);
    } finally {
      setProjectTesting(false);
    }
  }

  const filteredConversations = conversations.filter((item) => item.title.toLowerCase().includes(search.toLowerCase()));
  const lastAssistantIndex = messages.reduce((last, item, index) => item.role === "assistant" ? index : last, -1);

  return (
    <div className={`app-shell ${sidebarOpen ? "sidebar-open" : ""} ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      {sidebarOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className="sidebar">
        <div className="brand-row">
          <div className="brand-mark"><Icon name="sparkle" size={19} /></div>
          <span className="brand-name">Luma</span>
          <button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}><Icon name="close" /></button>
        </div>

        <button className="new-chat-button" title="New chat" aria-label="New chat" onClick={startNewChat}><Icon name="plus" size={17} /><span>New chat</span></button>
        <button className={`nav-link ${view === "resume" ? "selected" : ""}`} title="Resume builder" onClick={() => { setView("resume"); setSidebarOpen(false); }}>
          <Icon name="edit" size={17} /><span>Resume builder</span>
        </button>
        <button className={`nav-link ${view === "documents" ? "selected" : ""}`} title="Document workspace" onClick={() => { setView("documents"); setSidebarOpen(false); }}>
          <Icon name="file" size={17} /><span>Document workspace</span>
        </button>
        <button className={`nav-link ${view === "projects" ? "selected" : ""}`} title="Project studio" onClick={() => { setView("projects"); setSidebarOpen(false); }}>
          <Icon name="code" size={17} /><span>Project studio</span>
        </button>

        <div className="history-heading"><span>Your conversations</span></div>
        <label className="search-box">
          <Icon name="search" size={16} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
          {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><Icon name="close" size={14} /></button>}
        </label>

        <div className="conversation-list">
          {filteredConversations.map((item) => (
            <div className={`history-item ${activeId === item.id && view === "chat" ? "active" : ""}`} key={item.id}>
              {renamingId === item.id ? (
                <input className="rename-input" autoFocus value={renameValue} onChange={(event) => setRenameValue(event.target.value)} onBlur={() => renameConversation(item.id)} onKeyDown={(event) => { if (event.key === "Enter") renameConversation(item.id); if (event.key === "Escape") setRenamingId(null); }} />
              ) : (
                <>
                  <button className="history-title" onClick={() => openConversation(item.id)} title={item.title}>{item.title}</button>
                  <span className="history-actions">
                    <button className="history-action" aria-label={`Rename ${item.title}`} title="Rename" onClick={() => { setRenameValue(item.title); setRenamingId(item.id); }}><Icon name="edit" size={14} /></button>
                    <button className="history-action" aria-label={`Delete ${item.title}`} title="Delete" onClick={() => deleteConversation(item.id)}><Icon name="trash" size={14} /></button>
                  </span>
                </>
              )}
            </div>
          ))}
          {filteredConversations.length === 0 && <p className="empty-history">{search ? "No matching conversations" : "Your chats will appear here"}</p>}
        </div>

        <div className="sidebar-bottom">
          <button className="theme-toggle" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>
            <Icon name={theme === "light" ? "moon" : "sun"} size={17} />
            <span>{theme === "light" ? "Dark appearance" : "Light appearance"}</span>
          </button>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button desktop-sidebar-toggle" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}><Icon name="menu" /></button>
            <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Icon name="menu" /></button>
            <span className="topbar-title">{view === "resume" ? "Resume builder" : view === "documents" ? generatedDocument?.title || "Document workspace" : view === "projects" ? "Project studio" : conversations.find((item) => item.id === activeId)?.title || "New conversation"}</span>
            {view === "chat" && <span className="model-pill"><span /> Gemini AI</span>}
          </div>
          <div className="topbar-actions">
            {view === "chat" && messages.length > 0 && <button className="topbar-clear" onClick={clearConversation}><Icon name="trash" size={15} /> Clear conversation</button>}
            <button className="topbar-upload" disabled={(view === "documents" && workspaceTaskBusy) || (view === "chat" && chatDocumentBusy)} onClick={() => (view === "chat" ? chatFileInput.current : fileInput.current)?.click()}><Icon name="attach" size={16} /> Upload a document</button>
          </div>
        </header>
        <input ref={fileInput} className="visually-hidden" type="file" aria-label="Select a document to analyze" accept=".docx,.pdf,.pptx,.txt,.csv,.xlsx,.xlsm" onChange={(event) => { handleFile(event.target.files?.[0]); event.target.value = ""; }} />
        <input ref={resumeFileInput} className="visually-hidden" type="file" aria-label="Select a resume for review" accept=".docx,.pdf,.txt" onChange={(event) => { handleFile(event.target.files?.[0]); event.target.value = ""; }} />
        <input ref={chatFileInput} className="visually-hidden" type="file" aria-label="Attach a document to chat" accept=".docx,.pdf,.pptx,.txt,.csv,.xlsx,.xlsm" onChange={(event) => { attachChatFile(event.target.files?.[0]); event.target.value = ""; }} />

        {notice && <div className="notice" role="status"><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}><Icon name="close" size={15} /></button></div>}

        {view === "projects" ? (
          <ProjectStudioContent
            mode={projectMode}
            onModeChange={setProjectMode}
            prompt={projectPrompt}
            onPromptChange={setProjectPrompt}
            projectFile={projectFile}
            onProjectFileChange={selectProjectFile}
            consent={projectConsent}
            onConsentChange={setProjectConsent}
            onSubmit={submitProjectRequest}
            busy={projectBusy}
            result={projectResult}
            onDownload={downloadProjectZip}
            onRunTests={runProjectChecks}
            testing={projectTesting}
          />
        ) : view === "documents" && generatedDocument ? (
          <section className="document-workspace generated-workspace">
            <GeneratedDocumentEditor
              id={generatedDocumentId}
              document={generatedDocument}
              dirty={generatedDocumentDirty}
              saving={documentSaving}
              onChange={setGeneratedDocument}
              onDirty={() => setGeneratedDocumentDirty(true)}
              onSave={saveGeneratedDocument}
              onExport={exportGeneratedDocument}
              onRegenerate={regenerateDocumentSection}
              onBack={returnToDocumentLibrary}
              regeneratingIndex={regeneratingSectionIndex}
              clarifyingQuestions={documentQuestions}
              onClarificationResponse={respondToDocumentClarification}
            />
          </section>
        ) : view === "documents" || view === "resume" ? (
          <section className="document-workspace">
            <div className="document-heading">
              <span className="eyebrow">{view === "resume" ? "AI RESUME BUILDER" : "AI DOCUMENT WORKSPACE"}</span>
              <h1>{view === "resume" ? "Build a resume that feels like you." : "Create, edit, and export documents."}</h1>
              <p>{view === "resume" ? "Describe your goals naturally or use the optional guided form. Review every detail before exporting." : "Generate a document from a natural-language brief, edit its structure and style, or upload an existing file to inspect it."}</p>
            </div>
            {view === "resume" ? (
              <ResumeBuilderContent
                resumePrompt={resumePrompt}
                onPromptChange={updateResumePrompt}
                resumeBasics={resumeBasics}
                onBasicsChange={updateResumeBasics}
                onCreatePrompt={createResumeFromPrompt}
                onCreateBasics={createResumeFromBasics}
                busy={resumeCreationBusy}
                complete={resumeCreationComplete}
                resume={resumeStructure}
                recommendations={resumeRecommendations}
                conversationId={resumeCreationConversationId}
                onOpenConversation={openConversation}
                onUploadResume={() => resumeFileInput.current?.click()}
                template={resumeTemplate}
                onTemplateChange={setResumeTemplate}
                onDownload={(format) => downloadStructuredResume(resumeStructure, format)}
                editMode={resumeEditMode}
                onToggleEdit={() => setResumeEditMode((editing) => !editing)}
                onResumeChange={setResumeStructure}
              />
            ) : !document && !documentBusy ? (
              <>
                <DocumentGenerationPanel
                  query={documentQuery}
                  onQueryChange={(value) => { setDocumentQuery(value); setDocumentQuestions([]); }}
                  template={documentTemplate}
                  onTemplateChange={setDocumentTemplate}
                  onGenerate={(event) => { event.preventDefault(); generateDocument(); }}
                  busy={documentGenerationBusy}
                  questions={documentQuestions}
                  library={generatedDocuments}
                  onOpen={openGeneratedDocument}
                  onDelete={deleteGeneratedDocument}
                  onUpload={() => fileInput.current?.click()}
                />
                {showGettingStarted && <div className="getting-started-card">
                  <div><strong>Have an existing document?</strong><span>Upload one to inspect its text and continue with Luma. Originals remain unchanged.</span></div>
                  <div className="getting-started-actions">
                    <button className="icon-button" aria-label="Dismiss getting started" title="Dismiss" onClick={dismissGettingStarted}><Icon name="close" size={16} /></button>
                  </div>
                </div>}
                <button className="upload-dropzone" onClick={() => fileInput.current?.click()}>
                  <span className="upload-symbol"><Icon name="file" size={24} /></span>
                  <strong>Upload an existing document</strong>
                  <span>DOCX, PDF, PPTX, TXT, CSV, XLSX, or XLSM · Up to 10 MB</span>
                  <span className="dropzone-action">Choose a file <Icon name="arrow" size={14} /></span>
                </button>
                <div className="resume-review-points">
                  <span><Icon name="check" size={15} /> Ask questions about its contents</span>
                  <span><Icon name="check" size={15} /> Summarize and extract key points</span>
                  <span><Icon name="check" size={15} /> Original files remain unchanged</span>
                </div>
              </>
            ) : documentBusy && !document ? (
              <div className="document-loading"><span className="spinner" /> Reading your document…</div>
            ) : document && (
              <div className="document-layout">
                {busyTask && <div className="task-progress" role="status" aria-live="polite">
                  <span className="spinner" /> <span>{currentProgressLabel}…</span>
                  <div className="task-progress-track"><span style={{ width: `${((progressIndex + 1) / PROGRESS_STAGES.length) * 100}%` }} /></div>
                </div>}
                <section className="document-panel preview-panel">
                  <div className="panel-title-row">
                    <div className="file-heading"><span className="file-type-icon"><Icon name="file" size={18} /></span><div><strong title={document.name}>{document.name}</strong><small>{document.format.toUpperCase()} document · original stays unchanged</small></div></div>
                    <div className="file-panel-actions"><button className="icon-button" aria-label="Choose another document" title="Choose another document" disabled={workspaceTaskBusy} onClick={() => fileInput.current?.click()}><Icon name="plus" size={17} /></button><button className="icon-button" aria-label="Remove resume and files" title="Remove resume and files" disabled={workspaceTaskBusy} onClick={() => { if (window.confirm("Remove the resume, reference, and generated results from this workspace?")) clearResumeWorkspace(); }}><Icon name="trash" size={16} /></button></div>
                  </div>
                  <div className="document-tabs"><button className={documentTab === "original" ? "active" : ""} onClick={() => setDocumentTab("original")}>Original</button><button className={documentTab === "edited" ? "active" : ""} disabled={!editedText} onClick={() => setDocumentTab("edited")}>Edited preview</button><button className={documentTab === "compare" ? "active" : ""} disabled={!editedText} onClick={() => setDocumentTab("compare")}>Compare</button></div>
                  {documentTab === "original" ? (structuredBusy ? <div className="document-loading"><span className="spinner" /> Structuring resume…</div> : resumeStructure ? <div className="document-preview structured-resume-preview"><ResumePreview resume={resumeStructure} /></div> : <pre className="document-preview">{document.text}</pre>) : documentTab === "edited" ? <div className="document-preview edited-preview"><MarkdownMessage content={editedText} onCopy={copyCode} /></div> : <div className="comparison-view"><div><strong>Original</strong><ResumePreview resume={resumeStructure} /></div><div><strong>Revised</strong><pre>{editedText}</pre></div></div>}
                  {document.note && <p className="document-note">{document.note}</p>}
                  {editedText && <p className="document-note ai-review-note">AI-generated edits can be inaccurate. Verify every factual claim before applying.</p>}
                </section>
                <section className="document-panel instruction-panel">
                  {["csv", "xlsx", "xlsm", "pptx"].includes(document.format) ? (
                    <div className="data-document-assistant">
                      <span className="eyebrow">{document.format === "pptx" ? "POWERPOINT CONTENT" : "DATA DOCUMENT"}</span>
                      <h2>{document.format === "pptx" ? "Explore the slide text with Luma." : "Explore this file with Luma."}</h2>
                      <p>{document.format === "pptx" ? "Slide text and tables are available for questions. Uploads are not rewritten in place; the original presentation remains unchanged." : "Ask questions about its columns, totals, patterns, or important rows. Luma uses relevant excerpts and will say when the file does not contain enough evidence."}</p>
                      <button className="primary-button" type="button" onClick={() => askDocumentInChat(`Analyze the uploaded ${document.format.toUpperCase()} file. Explain its structure, summarize the most important information, and call out any trends or data-quality concerns supported by the file.`)}>
                        <Icon name="sparkle" size={16} /> Analyze this file
                      </button>
                      <button className="secondary-button" type="button" onClick={() => askDocumentInChat(`Summarize the uploaded ${document.format.toUpperCase()} file and explain what its columns and rows represent. Use only evidence in the uploaded data.`)}>
                        Explain the data
                      </button>
                      <p className="privacy-note">The extracted file stays in this browser session and is not saved with chat history. Reattach it to continue after leaving this session.</p>
                    </div>
                  ) : (
                    <>
                  <span className="eyebrow">RESUME COACH</span>
                  <h2>Start with a thoughtful review.</h2>
                  <p>Get the biggest improvements first: what is working, what to strengthen, and how to tailor your resume to a role.</p>
                  <button className="secondary-button document-chat-button" type="button" onClick={() => askDocumentInChat(`Analyze the uploaded document named "${document.name}". Summarize it and answer my follow-up questions using only its contents.`)}>
                    <Icon name="sparkle" size={15} /> Ask Luma about this document
                  </button>
                  <label className="role-label" htmlFor="target-role">Target role <span>Optional</span></label>
                  <input id="target-role" className="role-input" value={targetRole} onChange={(event) => setTargetRole(event.target.value)} placeholder="e.g. Junior DevOps Engineer" maxLength={200} />
                  <button className="primary-button resume-review-button" disabled={workspaceTaskBusy} onClick={analyzeResume}>
                    {resumeBusy ? <><span className="spinner light" /> Reviewing (up to 30 seconds)…</> : <><Icon name="sparkle" size={17} /> Analyze my resume</>}
                  </button>
                  <div className="review-trust-note">Your review uses only the resume you upload. If Gemini takes over 30 seconds, the request will time out and you can retry.</div>
                  <details className="coach-tool">
                    <summary>Create resume for a job role</summary>
                    <p>Paste the job listing. Luma will create a complete tailored resume from your existing resume facts.</p>
                    <textarea value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} placeholder="Paste the job description here…" rows={5} maxLength={30000} disabled={jobMatchBusy} />
                    <button className="secondary-button" disabled={workspaceTaskBusy || jobDescription.trim().length < 20} onClick={createResumeForJob}>
                      {jobMatchBusy ? <><span className="spinner" /> Creating resume…</> : "Create tailored resume"}
                    </button>
                  </details>
                  <div className="editor-divider"><span>READY TO REWRITE?</span></div>
                  <h2 className="rewrite-heading">Strengthen the resume.</h2>
                  <p>Choose an instruction below or write your own. Add an optional reference resume, then select Edit with Luma to generate your changes.</p>
                  <textarea value={instruction} onChange={(event) => { setInstruction(event.target.value); invalidateEditedResult(); }} placeholder="For example: Rewrite this resume professionally and strengthen the project descriptions." rows={5} disabled={documentBusy} />
                  <div className="instruction-examples"><button disabled={documentBusy} onClick={() => { setInstruction("Improve the resume's clarity, impact, and ATS readability. Rewrite experience bullets with strong action verbs and concise language. Preserve every fact and only use metrics already in the resume; do not invent achievements, tools, or numbers."); invalidateEditedResult(); }}>Strengthen resume</button><button disabled={documentBusy} onClick={() => { setInstruction("Tailor this resume to the target role I provide. Improve ordering and wording using only skills and experience explicitly present in the resume. Do not invent qualifications or metrics."); invalidateEditedResult(); }}>Tailor to a role</button><button disabled={documentBusy} onClick={() => { setInstruction("Improve grammar, clarity, and flow throughout this resume while preserving the original meaning and all factual details."); invalidateEditedResult(); }}>Polish wording</button></div>
                  <details className="coach-tool achievement-builder">
                    <summary>Turn your experience into a bullet</summary>
                    <p>Share real details. Luma will phrase them without adding unprovided results.</p>
                    <label>Project or situation<input className="role-input" value={achievementDetails.project} onChange={(event) => setAchievementDetails((current) => ({ ...current, project: event.target.value }))} placeholder="What were you working on?" maxLength={500} disabled={achievementBusy} /></label>
                    <label>What you did<textarea value={achievementDetails.action} onChange={(event) => setAchievementDetails((current) => ({ ...current, action: event.target.value }))} placeholder="What actions or skills did you contribute?" rows={3} maxLength={1500} disabled={achievementBusy} /></label>
                    <label>Known result (optional)<input className="role-input" value={achievementDetails.outcome} onChange={(event) => setAchievementDetails((current) => ({ ...current, outcome: event.target.value }))} placeholder="Only include a result you can verify" maxLength={1000} disabled={achievementBusy} /></label>
                    <button className="secondary-button" disabled={workspaceTaskBusy || !achievementDetails.project.trim() || !achievementDetails.action.trim()} onClick={createAchievementBullet}>
                      {achievementBusy ? <><span className="spinner" /> Drafting bullet…</> : "Draft a bullet"}
                    </button>
                    {achievementBullet && <div className="achievement-result"><p>{achievementBullet}</p><button className="secondary-button" disabled={workspaceTaskBusy} onClick={addAchievementToInstructions}>Use this bullet in edit instructions</button></div>}
                  </details>
                  {resumeStructure && (
                    <section className="ats-score-dashboard">
                      <div className="tool-heading">
                        <div><span className="eyebrow">ATS COMPATIBILITY</span><h3>Estimated ATS score</h3></div>
                        {atsScore && <strong className="ats-score-total">{atsScore.overall_score}/100</strong>}
                      </div>
                      {atsScore ? (
                        <>
                          <div className="ats-category-grid">
                            {Object.entries(atsScore.categories).map(([name, value]) => (
                              <div key={name}><span>{name.replaceAll("_", " ")}</span><strong>{value.earned}/{value.maximum}</strong></div>
                            ))}
                          </div>
                          {resumeStructure.missing_sections?.length > 0 && <p><strong>Missing sections:</strong> {resumeStructure.missing_sections.join(", ")}</p>}
                          {atsScore.missing_keywords?.length > 0 && <p><strong>Missing keywords:</strong> {atsScore.missing_keywords.join(", ")}</p>}
                          {atsScore.suggestions?.length > 0 && <ul>{atsScore.suggestions.map((item, index) => <li key={index}>{item}</li>)}</ul>}
                          <small>{atsScore.disclaimer}</small>
                        </>
                      ) : <p>Run resume analysis to calculate the estimate.</p>}
                    </section>
                  )}
                  <div className="template-picker">
                    <div className="tool-heading"><div><span className="eyebrow">OPTIONAL EXPORT STYLE</span><h3>Choose a template</h3></div></div>
                    <div className="template-options">{RESUME_TEMPLATES.map((item) => <button className={`template-option ${resumeTemplate === item.id ? "selected" : ""}`} aria-pressed={resumeTemplate === item.id} key={item.id} disabled={documentBusy} onClick={() => selectResumeTemplate(item.id)}><span className={`template-swatch ${item.id}`}><i /><i /><i /></span><strong>{item.title}</strong><small>{item.detail}</small></button>)}</div>
                    {resumeStructure && <div className="structured-export-actions"><button className="primary-button" onClick={() => exportStructuredResume("pdf")}><Icon name="download" size={16} /> Download PDF</button><button className="secondary-button" onClick={() => exportStructuredResume("docx")}><Icon name="download" size={16} /> Download DOCX</button><button className="secondary-button" onClick={() => exportStructuredResume("txt")}><Icon name="download" size={16} /> Download TXT</button></div>}
                    <p>Choose a professional template to preview and export the complete structured resume.</p>
                  </div>
                  <input ref={referenceFileInput} className="visually-hidden" type="file" aria-label="Select a reference resume" accept=".docx,.pdf,.txt" onChange={(event) => { selectReferenceResume(event.target.files?.[0] || null); event.target.value = ""; }} />
                  <div className="reference-resume-control">
                    <button className="secondary-button" type="button" disabled={workspaceTaskBusy} onClick={() => referenceFileInput.current?.click()}>
                      <Icon name="attach" size={15} /> {referenceFile ? "Change reference resume" : "Add a reference resume (optional)"}
                    </button>
                    {referenceFile && <div className="reference-resume-selected"><span title={referenceFile.name}>{referenceFile.name}</span><button className="icon-button" type="button" aria-label="Remove reference resume" title="Remove reference resume" disabled={workspaceTaskBusy} onClick={() => selectReferenceResume(null)}><Icon name="close" size={15} /></button></div>}
                  </div>
                  <p className="reference-resume-note">We’ll use its style and structure as inspiration, not copy its personal details or achievements. DOCX, PDF, or TXT · Up to 10 MB.</p>
                  <p className="privacy-note">Uploaded documents are processed for your requests and aren’t stored in chat history. Use the trash icon by the original to remove workspace files and results.</p>
                  <button className="primary-button edit-document-button" disabled={!instruction.trim() || workspaceTaskBusy} onClick={editDocument}>
                    {documentBusy ? <><span className="spinner light" /> Working on it…</> : <><Icon name="sparkle" size={17} /> Edit with Luma</>}
                  </button>
                  {editedText && <div className="document-result-actions">
                    <button className={`secondary-button ${applied ? "applied" : ""}`} onClick={() => { setApplied(true); setDocumentTab("edited"); }}>{applied ? <><Icon name="check" size={16} /> Changes applied</> : "Apply changes"}</button>
                    <button className="secondary-button" onClick={undoEditedResume}>Undo edits</button>
                    <button className="primary-button" disabled={!applied} onClick={downloadEditedDocument}><Icon name="download" size={16} /> Download {document.format.toUpperCase()}</button>
                  </div>}
                  {resumeReview && <div className="resume-review-report">
                    <div className="review-report-heading"><span className="eyebrow">YOUR RESUME REVIEW</span><button className="icon-button" aria-label="Copy resume review" title="Copy review" onClick={() => copyMessage(resumeReview, -1)}><Icon name={copiedIndex === -1 ? "check" : "copy"} size={16} /></button></div>
                    <MarkdownMessage content={resumeReview} onCopy={copyCode} />
                  </div>}
                  <section className="resume-checklist" aria-labelledby="checklist-heading">
                    <div className="tool-heading"><div><span className="eyebrow">QUICK LOCAL CHECK</span><h3 id="checklist-heading">Resume checklist</h3></div><span>{resumeChecklist.filter((item) => item.done).length}/{resumeChecklist.length} checks</span></div>
                    <ul>{resumeChecklist.map((item) => <li className={item.done ? "checklist-done" : ""} key={item.label}><Icon name={item.done ? "check" : "arrow"} size={14} /><span><strong>{item.label}</strong>{!item.done && <small>{item.tip}</small>}</span></li>)}</ul>
                    <p>These quick checks run in your browser and are general guidance, not a hiring score.</p>
                  </section>
                  <p className="format-disclaimer">{document.format === "pdf" ? "Original PDF page layout is retained when the document structure is preserved." : document.format === "docx" ? "Word paragraph and table structure is retained where possible; complex inline formatting may change." : "Your plain-text formatting is retained."}</p>
                    </>
                  )}
                </section>
              </div>
            )}
          </section>
        ) : (
          <>
            <section className={`chat-scroll ${messages.length ? "has-messages" : ""}`} ref={scrollArea}>
              {messages.length === 0 ? (
                <div className="welcome">
                  <div className="welcome-mark"><Icon name="sparkle" size={22} /></div>
                  <span className="eyebrow">A THOUGHTFUL SPACE TO THINK</span>
                  <h1>Welcome to LUMA.<br /><span>What would you like to create today?</span></h1>
                  <p>Ask a question, create a document, explore an idea, or attach a file to discuss.</p>
                  <div className="suggestion-grid">
                    {SUGGESTIONS.map((item) => <button className="suggestion-card" key={item.title} onClick={() => item.title === "Analyze a document" || item.title === "Summarize a PDF" ? chatFileInput.current?.click() : setMessage(item.prompt)}><span><Icon name={item.icon} size={17} /></span><strong>{item.title}</strong><Icon name="arrow" size={14} /></button>)}
                  </div>
                  <div className="chat-template-section">
                    <div className="chat-template-heading">
                      <span>Choose a starting template</span>
                      <small>Optional</small>
                    </div>
                    <div className="chat-template-options" role="listbox" aria-label="Conversation templates">
                      {CHAT_TEMPLATES.map((template) => (
                        <button
                          type="button"
                          className={`chat-template-option ${chatTemplate === template.id ? "selected" : ""}`}
                          aria-pressed={chatTemplate === template.id}
                          key={template.id}
                          onClick={() => selectChatTemplate(template.id)}
                        >
                          {template.title}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="message-list">
                  {messages.map((item, index) => (
                    <article className={`message-row ${item.role === "user" ? "user-row" : item.role === "error" ? "error-row" : "assistant-row"}`} key={`${index}-${item.role}`}>
                      {item.role === "assistant" && <div className="assistant-avatar"><Icon name="sparkle" size={15} /></div>}
                      <div className="message-content">
                        {item.role === "user" ? (
                          <>
                            <div className="user-bubble">{item.content}</div>
                            {item.id && !loading && <div className="message-actions user-message-actions">
                              <button onClick={() => beginEditMessage(item)}><Icon name="edit" size={14} /> Edit</button>
                              {index === messages.length - 1 && <button onClick={() => sendMessage(item.content, { retry: true, resumeCreate: RESUME_CREATE_INTENT.test(item.content) })}><Icon name="refresh" size={14} /> Retry response</button>}
                            </div>}
                          </>
                        ) : item.role === "error" ? (
                          <div className="inline-error">
                            <span>{item.content}</span>
                            {messages[index - 1]?.role === "user" && <button className="retry-button" onClick={() => sendMessage(messages[index - 1].content, { retry: item.retry, regenerate: item.regenerate, resumeCreate: item.resumeCreate, editMessageId: item.editMessageId })} disabled={loading}><Icon name="refresh" size={14} /> Try again</button>}
                          </div>
                        ) : item.content ? <MarkdownMessage content={item.content} onCopy={copyCode} /> : loading && index === messages.length - 1 ? (
                          <div className="thinking" role="status" aria-live="polite"><span /><span /><span /> <small>Thinking</small></div>
                        ) : null}
                        {item.role === "assistant" && item.resume && <div className="resume-message-actions">
                          <span>Resume draft · review all details before using</span>
                          <button onClick={() => downloadStructuredResume(item.resume, "pdf")}><Icon name="download" size={14} /> PDF</button>
                          <button onClick={() => downloadStructuredResume(item.resume, "docx")}><Icon name="download" size={14} /> DOCX</button>
                          <button onClick={() => downloadStructuredResume(item.resume, "txt")}><Icon name="download" size={14} /> TXT</button>
                        </div>}
                        {item.role === "assistant" && <div className="message-actions">
                          <button onClick={() => copyMessage(item.content, index)}><Icon name={copiedIndex === index ? "check" : "copy"} size={15} />{copiedIndex === index ? "Copied" : "Copy"}</button>
                          {item.content && <button onClick={() => downloadMarkdown(item.content)}><Icon name="download" size={14} /> Download .md</button>}
                          {item.content && (["txt", "pdf", "docx"].map((format) => (
                            <button key={format} onClick={() => exportChatResponse(item.content, index, format)} disabled={exportingMessageIndex !== null}>
                              <Icon name="download" size={14} /> {exportingMessageIndex === index ? "Exporting…" : format.toUpperCase()}
                            </button>
                          )))}
                          {index === lastAssistantIndex && !item.resume && <button onClick={() => sendMessage(messages[index - 1]?.content || "", { regenerate: true })} disabled={loading}><Icon name="refresh" size={15} /> Regenerate</button>}
                        </div>}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
            <div className="composer-wrap">
              <div className="composer">
                {editingMessageId !== null && <div className="editing-message-banner"><span>Editing message</span><button type="button" onClick={cancelEditMessage}>Cancel</button></div>}
                {chatDocumentBusy && <div className="chat-document-status"><span className="spinner" /> Reading your attachment…</div>}
                {chatDocument && <div className="chat-document-status attached"><Icon name="file" size={15} /><span title={chatDocument.name}>{chatDocument.name}</span><small>Available for this session</small><button type="button" aria-label="Remove attached document" title="Remove attached document" onClick={() => setChatDocument(null)}><Icon name="close" size={14} /></button></div>}
                <textarea ref={messageInput} value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} placeholder={chatDocument ? `Ask a question about ${chatDocument.name}…` : "Message Luma…"} aria-label="Message Luma" rows={1} disabled={loading} />
                <div className="composer-footer">
                  <div className="composer-tools">
                    <button className="composer-attach" aria-label="Attach a document" title="Attach a document" onClick={() => chatFileInput.current?.click()} disabled={chatDocumentBusy}><Icon name="attach" size={18} /><span>Attach</span></button>
                    <label className="chat-template-select">
                      <span>Template</span>
                      <select value={chatTemplate} onChange={(event) => selectChatTemplate(event.target.value)} aria-label="Choose conversation template">
                        {CHAT_TEMPLATES.map((template) => <option value={template.id} key={template.id}>{template.title}</option>)}
                      </select>
                    </label>
                    <span className="composer-hint">Shift + Enter for a new line</span>
                  </div>
                  <button className={`send-button ${loading ? "stop-generation" : ""}`} aria-label={loading ? "Stop generating" : "Send message"} title={loading ? "Stop generating" : "Send message"} onClick={loading ? stopGeneration : () => sendMessage()} disabled={!loading && (!message.trim() || chatDocumentBusy)}><Icon name={loading ? "stop" : "send"} size={17} /></button>
                </div>
              </div>
              <p className="disclaimer">Luma can make mistakes. Please verify important information.</p>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function App() {
  const [user, setUser] = useState(null);
  const [workspaceStatus, setWorkspaceStatus] = useState("connecting");
  const [connectionError, setConnectionError] = useState("");
  const [checkAttempt, setCheckAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function connectToWorkspace() {
      try {
        let response = await apiFetch(`${API_URL}/auth/me`);
        if (response.status === 401) {
          response = await apiFetch(`${API_URL}/auth/guest`, { method: "POST" });
        }
        if (!response.ok) {
          const error = await response.json().catch(() => ({}));
          throw new Error(error.detail || "The Luma service is temporarily unavailable.");
        }
        const data = await response.json();
        if (active) {
          setUser(data.user);
          setConnectionError("");
          setWorkspaceStatus("ready");
        }
      } catch (error) {
        if (active) {
          setUser(null);
          setConnectionError(error.message || "Could not connect to the Luma API.");
          setWorkspaceStatus("error");
        }
      }
    }

    connectToWorkspace();
    return () => { active = false; };
  }, [checkAttempt]);

  useEffect(() => {
    function handleUnauthorized() {
      setConnectionError("");
      setWorkspaceStatus("connecting");
      setCheckAttempt((attempt) => attempt + 1);
    }
    window.addEventListener("luma:unauthorized", handleUnauthorized);
    return () => window.removeEventListener("luma:unauthorized", handleUnauthorized);
  }, []);

  if (workspaceStatus === "connecting") {
    return <main className="connection-screen"><p role="status">Connecting to your Luma workspace…</p></main>;
  }
  if (!user) {
    return (
      <main className="connection-screen">
        <section className="connection-message">
          <h1>Luma is unavailable</h1>
          <div className="inline-error" role="alert">
            {connectionError}
            <button type="button" onClick={() => { setWorkspaceStatus("connecting"); setCheckAttempt((attempt) => attempt + 1); }}>
              Retry connection
            </button>
          </div>
        </section>
      </main>
    );
  }
  return (
    <Workspace
      key={user.id}
      user={user}
    />
  );
}

export default App;
