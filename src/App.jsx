import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import "./App.css";

const configuredApiUrl = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const API_URL = /^https?:\/\//i.test(configuredApiUrl)
  ? configuredApiUrl.replace(/\/$/, "")
  : `https://${configuredApiUrl.replace(/\/$/, "")}`;
const SUGGESTIONS = [
  { icon: "sparkle", title: "Explain a complex topic", prompt: "Explain a complex topic in a clear, approachable way." },
  { icon: "edit", title: "Write or improve content", prompt: "Help me write or improve a piece of content." },
  { icon: "edit", title: "Create a resume", prompt: "Create a resume from these details:\nName:\nTarget role:\nEducation:\nSkills I have:\nWork experience or projects I have completed:" },
  { icon: "file", title: "Analyze a document", prompt: "I would like to analyze a document." },
  { icon: "code", title: "Generate Python code", prompt: "Help me write a Python function for " },
  { icon: "book", title: "Summarize a PDF", prompt: "Help me summarize a PDF document." },
];
const RESUME_TEMPLATES = [
  { id: "ats", title: "ATS-Friendly", detail: "Simple, predictable single-column structure." },
  { id: "modern", title: "Modern Professional", detail: "Clean headings with a subtle accent color." },
  { id: "classic", title: "Classic Professional", detail: "Traditional serif typography and warm headings." },
  { id: "minimal", title: "Minimal One-Page", detail: "Compact professional layout." },
];
const CHAT_TEMPLATES = [
  { id: "general", title: "General", prompt: "" },
  { id: "explain", title: "Explain", prompt: "Explain this clearly and step by step: " },
  { id: "write", title: "Write or edit", prompt: "Help me write or improve the following. Preserve the intended meaning and provide a polished version:\n\n" },
  { id: "brainstorm", title: "Brainstorm", prompt: "Help me brainstorm several practical ideas for: " },
  { id: "summarize", title: "Summarize", prompt: "Summarize the following in clear sections, highlighting the key points:\n\n" },
  { id: "code", title: "Code", prompt: "Help me implement this, including a concise explanation and relevant code:\n\n" },
];
const RESUME_CREATE_INTENT = /\b(?:create|make|build|write|generate|draft)\b[\s\S]{0,100}\b(?:resume|résumé|cv)\b|\b(?:resume|résumé|cv)\b[\s\S]{0,100}\b(?:create|make|build|write|generate|draft)\b/i;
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
            const text = String(children?.props?.children ?? "").replace(/\n$/, "");
            return (
              <div className="code-block">
                <button className="code-copy" type="button" aria-label="Copy code" onClick={() => onCopy(text)}>
                  <Icon name="copy" size={14} /> Copy code
                </button>
                <pre>{children}</pre>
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
  const contact = [personal.phone, personal.email, personal.linkedin, personal.github, personal.portfolio].filter(Boolean).join("  |  ");
  return (
    <article className="professional-resume-preview">
      <header className="resume-preview-header">
        <h2>{personal.full_name || "Candidate"}</h2>
        {personal.job_title && <p className="resume-preview-role">{personal.job_title}</p>}
        {contact && <p className="resume-preview-contact">{contact}</p>}
      </header>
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

function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem("luma-theme") || "light");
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
  const [referenceFile, setReferenceFile] = useState(null);
  const [jobDescription, setJobDescription] = useState("");
  const [achievementDetails, setAchievementDetails] = useState({ project: "", action: "", outcome: "" });
  const [achievementBullet, setAchievementBullet] = useState("");
  const [resumeTemplate, setResumeTemplate] = useState("ats");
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
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [resumeStructure, setResumeStructure] = useState(null);
  const [atsScore, setAtsScore] = useState(null);
  const [structuredBusy, setStructuredBusy] = useState(false);
  const [resumeCreationBusy, setResumeCreationBusy] = useState(false);
  const [resumeCreationComplete, setResumeCreationComplete] = useState(false);
  const [resumeCreationConversationId, setResumeCreationConversationId] = useState(null);
  const [resumeBasics, setResumeBasics] = useState({
    full_name: "",
    target_role: "",
    email: "",
    phone: "",
    education: "",
    skills: "",
    experience: "",
    projects: "",
    achievements: "",
    certifications: "",
  });
  const fileInput = useRef(null);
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
    loadConversations();
  }, []);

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
      const response = await fetch(`${API_URL}/conversations`);
      if (!response.ok) throw new Error("Chat history is temporarily unavailable.");
      setConversations(await response.json());
    } catch {
      setNotice("Connect to the backend to load saved conversations.");
    }
  }

  function startNewChat() {
    setActiveId(null);
    setMessages([]);
    setMessage("");
    setEditingMessageId(null);
    setChatTemplate("general");
    setNotice("");
    setView("chat");
    setSidebarOpen(false);
    messageInput.current?.focus();
  }

  async function openConversation(id) {
    try {
      const response = await fetch(`${API_URL}/conversations/${encodeURIComponent(id)}`);
      if (!response.ok) throw new Error("This conversation could not be opened.");
      const data = await response.json();
      setActiveId(id);
      setMessages(data.messages || []);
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
        const response = await fetch(`${API_URL}/documents/resume/create-from-chat`, {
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
        setEditingMessageId(null);
        setMessage("");
        loadConversations();
        await openConversation(data.conversation_id);
        return;
      }
      const response = await fetch(`${API_URL}/chat/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText,
          conversation_id: activeId,
          regenerate: Boolean(options.regenerate),
          retry: Boolean(options.retry),
          edit_message_id: editMessageId,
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
          openConversation(data.conversation_id);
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
          if (streamConversationId) await openConversation(streamConversationId);
          setMessage(userText);
          setEditingMessageId(editMessageId);
        } else {
          setMessages((items) => {
            const last = items[items.length - 1];
            return last?.role === "assistant" && !last.content ? items.slice(0, -1) : items;
          });
        }
        if (editMessageId === null && streamConversationId) await openConversation(streamConversationId);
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
      const response = await fetch(`${API_URL}/conversations/${encodeURIComponent(id)}`, {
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
      const response = await fetch(`${API_URL}/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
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
        const response = await fetch(`${API_URL}/conversations/${encodeURIComponent(activeId)}`, { method: "DELETE" });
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
    setResumeCreationComplete(false);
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
      const response = await fetch(`${API_URL}/documents/extract`, { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "This document could not be read.");
      setDocument({ file, name: data.filename, text: data.text, format: data.format, note: data.note || "" });
      setDocumentTab("original");
      await analyzeResumeStructure(file, data.filename);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend. Check that it is running and try again." : error.message);
    } finally {
      setDocumentBusy(false);
    }
  }

  function clearResumeWorkspace() {
    setDocument(null);
    setResumeStructure(null);
    setAtsScore(null);
    setResumeCreationComplete(false);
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

  async function trySampleResume() {
    const sample = new File(
      [
        "Avery Morgan\nSoftware Engineer\navery.morgan@example.test\n+1 555 010 2020\n\n" +
          "SUMMARY\nSoftware engineer with experience building internal tools.\n\n" +
          "EXPERIENCE\nSoftware Engineer, Sample Studio, 2022-2025\n" +
          "Built Python and React tools used by operations staff.\n" +
          "Worked with product and QA to deliver weekly releases.\n\n" +
          "SKILLS\nPython, React, SQL\n\nEDUCATION\nBSc Computer Science, Example University",
      ],
      "sample-resume.txt",
      { type: "text/plain" },
    );
    dismissGettingStarted();
    await handleFile(sample);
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
      const response = await fetch(`${API_URL}/documents/resume/analyze`, { method: "POST", body: form });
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
      const response = await fetch(`${API_URL}/documents/resume/export`, {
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
      URL.revokeObjectURL(url);
    } catch (error) {
      setNotice(error instanceof TypeError ? "Unable to reach the backend for export." : error.message);
    }
  }

  function updateResumeBasics(field, value) {
    setResumeBasics((current) => ({ ...current, [field]: value }));
    setResumeCreationComplete(false);
    setResumeCreationConversationId(null);
    setResumeStructure(null);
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
      const response = await fetch(`${API_URL}/documents/resume/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resumeBasics),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Your resume could not be created.");
      setResumeStructure(data.resume);
      setResumeCreationConversationId(data.conversation_id);
      setAtsScore(null);
      setResumeTemplate("ats");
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
      const response = await fetch(`${API_URL}/documents/analyze-resume`, { method: "POST", body: form });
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
      const response = await fetch(`${API_URL}/documents/edit`, { method: "POST", body: form });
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
      const response = await fetch(`${API_URL}/documents/achievement-bullet`, { method: "POST", body: form });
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
      const response = await fetch(`${API_URL}/documents/edit`, { method: "POST", body: form });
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

  const filteredConversations = conversations.filter((item) => item.title.toLowerCase().includes(search.toLowerCase()));
  const lastAssistantIndex = messages.reduce((last, item, index) => item.role === "assistant" ? index : last, -1);

  return (
    <div className={`app-shell ${sidebarOpen ? "sidebar-open" : ""}`}>
      {sidebarOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />}
      <aside className="sidebar">
        <div className="brand-row">
          <div className="brand-mark"><Icon name="sparkle" size={19} /></div>
          <span className="brand-name">Luma</span>
          <button className="icon-button mobile-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}><Icon name="close" /></button>
        </div>

        <button className="new-chat-button" onClick={startNewChat}><Icon name="plus" size={17} /> New chat</button>
        <button className={`nav-link ${view === "documents" ? "selected" : ""}`} onClick={() => { setView("documents"); setSidebarOpen(false); }}>
          <Icon name="file" size={17} /> Document workspace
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
          <div className="profile-card"><div className="avatar">L</div><div><strong>Luma Assistant</strong><small>Gemini AI</small></div><span className="profile-status" /></div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Icon name="menu" /></button>
            <span className="topbar-title">{view === "documents" ? "Document workspace" : conversations.find((item) => item.id === activeId)?.title || "New conversation"}</span>
            <span className="model-pill"><span /> Gemini AI</span>
          </div>
          <div className="topbar-actions">
            {view === "chat" && messages.length > 0 && <button className="topbar-clear" onClick={clearConversation}><Icon name="trash" size={15} /> Clear conversation</button>}
            <button className="topbar-upload" disabled={view === "documents" && workspaceTaskBusy} onClick={() => fileInput.current?.click()}><Icon name="attach" size={16} /> Upload a document</button>
          </div>
        </header>
        <input ref={fileInput} className="visually-hidden" type="file" accept=".docx,.pdf,.txt" onChange={(event) => { handleFile(event.target.files?.[0]); event.target.value = ""; }} />

        {notice && <div className="notice" role="status"><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}><Icon name="close" size={15} /></button></div>}

        {view === "documents" ? (
          <section className="document-workspace">
            <div className="document-heading">
              <span className="eyebrow">YOUR RESUME WORKSPACE</span>
              <h1>Create or improve your resume.</h1>
              <p>Upload an existing resume for feedback, or start with basic details. Your draft will use only the facts you provide.</p>
            </div>
            {!document && !documentBusy ? (
              <>
                {showGettingStarted && <div className="getting-started-card">
                  <div><strong>New to Luma?</strong><span>Upload your resume, review the checklist, and choose a coaching tool. Your original stays unchanged.</span></div>
                  <div className="getting-started-actions">
                    <button className="secondary-button" onClick={trySampleResume}>Try a fictional example</button>
                    <button className="icon-button" aria-label="Dismiss getting started" title="Dismiss" onClick={dismissGettingStarted}><Icon name="close" size={16} /></button>
                  </div>
                </div>}
                <button className="upload-dropzone" onClick={() => fileInput.current?.click()}>
                  <span className="upload-symbol"><Icon name="file" size={24} /></span>
                  <strong>Upload your resume for a review</strong>
                  <span>Word, PDF, or TXT · Up to 10 MB</span>
                  <span className="dropzone-action">Choose a resume <Icon name="arrow" size={14} /></span>
                </button>
                <div className="resume-review-points">
                  <span><Icon name="check" size={15} /> Clear, actionable feedback</span>
                  <span><Icon name="check" size={15} /> Stronger bullet examples</span>
                  <span><Icon name="check" size={15} /> Honest ATS keyword guidance</span>
                </div>
                <section className="resume-create-card">
                  <span className="eyebrow">NO EXISTING RESUME? NO PROBLEM.</span>
                  <h2>Create a resume from your details</h2>
                  <p>Share the basics and Luma will organize them into a resume. You can leave optional sections blank; it won’t make up experience or skills.</p>
                  <form className="resume-create-form" onSubmit={createResumeFromBasics}>
                    <div className="resume-create-fields">
                      <label>
                        Full name
                        <input value={resumeBasics.full_name} onChange={(event) => updateResumeBasics("full_name", event.target.value)} placeholder="e.g. Jordan Lee" maxLength={120} required />
                      </label>
                      <label>
                        Target role
                        <input value={resumeBasics.target_role} onChange={(event) => updateResumeBasics("target_role", event.target.value)} placeholder="e.g. Java Developer" maxLength={200} required />
                      </label>
                      <label>
                        Email <span>Optional</span>
                        <input type="email" value={resumeBasics.email} onChange={(event) => updateResumeBasics("email", event.target.value)} placeholder="you@example.com" maxLength={254} />
                      </label>
                      <label>
                        Phone <span>Optional</span>
                        <input value={resumeBasics.phone} onChange={(event) => updateResumeBasics("phone", event.target.value)} placeholder="Your phone number" maxLength={80} />
                      </label>
                      <label className="resume-create-wide">
                        Education
                        <textarea value={resumeBasics.education} onChange={(event) => updateResumeBasics("education", event.target.value)} placeholder="Degree, institution, graduation year, grade or CGPA" rows={3} maxLength={4000} required />
                      </label>
                      <label className="resume-create-wide">
                        Skills <span>Optional</span>
                        <textarea value={resumeBasics.skills} onChange={(event) => updateResumeBasics("skills", event.target.value)} placeholder="List skills you actually have, separated by commas or lines" rows={3} maxLength={4000} />
                      </label>
                      <label className="resume-create-wide">
                        Work experience <span>Optional</span>
                        <textarea value={resumeBasics.experience} onChange={(event) => updateResumeBasics("experience", event.target.value)} placeholder="Role, organization, dates, and what you did. Leave blank if you’re new to the field." rows={3} maxLength={6000} />
                      </label>
                      <label className="resume-create-wide">
                        Projects <span>Optional</span>
                        <textarea value={resumeBasics.projects} onChange={(event) => updateResumeBasics("projects", event.target.value)} placeholder="Project names, tools used, and your contributions." rows={3} maxLength={6000} />
                      </label>
                      <label>
                        Achievements <span>Optional</span>
                        <textarea value={resumeBasics.achievements} onChange={(event) => updateResumeBasics("achievements", event.target.value)} placeholder="Any verified awards or outcomes" rows={3} maxLength={4000} />
                      </label>
                      <label>
                        Certifications <span>Optional</span>
                        <textarea value={resumeBasics.certifications} onChange={(event) => updateResumeBasics("certifications", event.target.value)} placeholder="Certifications you’ve earned" rows={3} maxLength={4000} />
                      </label>
                    </div>
                    <button className="primary-button" type="submit" disabled={resumeCreationBusy}>
                      {resumeCreationBusy ? <><span className="spinner light" /> Creating your resume…</> : <><Icon name="sparkle" size={16} /> Create resume</>}
                    </button>
                    <p className="resume-create-note">Only details you provide are used. Check the draft for accuracy before downloading or sharing.</p>
                  </form>
                </section>
                {resumeCreationComplete && resumeStructure && <section className="resume-created-result" aria-live="polite">
                  <div className="tool-heading"><div><span className="eyebrow">YOUR NEW RESUME</span><h2>Review your draft</h2></div></div>
                  <div className="resume-created-preview"><ResumePreview resume={resumeStructure} /></div>
                  {resumeCreationConversationId && <div className="resume-history-link"><span>Saved to chat history</span><button type="button" onClick={() => openConversation(resumeCreationConversationId)}>Open saved chat</button></div>}
                  {resumeStructure.missing_sections?.length > 0 && <p className="document-note">Not included because details weren’t provided: {resumeStructure.missing_sections.join(", ")}.</p>}
                  <div className="template-picker">
                    <div className="tool-heading"><div><span className="eyebrow">EXPORT STYLE</span><h3>Choose a template</h3></div></div>
                    <div className="template-options">{RESUME_TEMPLATES.map((item) => <button className={`template-option ${resumeTemplate === item.id ? "selected" : ""}`} aria-pressed={resumeTemplate === item.id} key={item.id} onClick={() => setResumeTemplate(item.id)}><span className={`template-swatch ${item.id}`}><i /><i /><i /></span><strong>{item.title}</strong><small>{item.detail}</small></button>)}</div>
                    <div className="structured-export-actions"><button className="primary-button" onClick={() => exportStructuredResume("pdf")}><Icon name="download" size={16} /> Download PDF</button><button className="secondary-button" onClick={() => exportStructuredResume("docx")}><Icon name="download" size={16} /> Download DOCX</button></div>
                  </div>
                </section>}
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
                  <span className="eyebrow">RESUME COACH</span>
                  <h2>Start with a thoughtful review.</h2>
                  <p>Get the biggest improvements first: what is working, what to strengthen, and how to tailor your resume to a role.</p>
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
                    {resumeStructure && <div className="structured-export-actions"><button className="primary-button" onClick={() => exportStructuredResume("pdf")}><Icon name="download" size={16} /> Download PDF</button><button className="secondary-button" onClick={() => exportStructuredResume("docx")}><Icon name="download" size={16} /> Download DOCX</button></div>}
                    <p>Choose a professional template to preview and export the complete structured resume.</p>
                  </div>
                  <input ref={referenceFileInput} className="visually-hidden" type="file" accept=".docx,.pdf,.txt" onChange={(event) => { selectReferenceResume(event.target.files?.[0] || null); event.target.value = ""; }} />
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
                  <h1>Good to see you.<br /><span>What can I help you with?</span></h1>
                  <p>Bring a question, a rough draft, or just a thought you want to explore.</p>
                  <div className="suggestion-grid">
                    {SUGGESTIONS.map((item) => <button className="suggestion-card" key={item.title} onClick={() => item.title === "Analyze a document" || item.title === "Summarize a PDF" ? fileInput.current?.click() : setMessage(item.prompt)}><span><Icon name={item.icon} size={17} /></span><strong>{item.title}</strong><Icon name="arrow" size={14} /></button>)}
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
                        </div>}
                        {item.role === "assistant" && <div className="message-actions">
                          <button onClick={() => copyMessage(item.content, index)}><Icon name={copiedIndex === index ? "check" : "copy"} size={15} />{copiedIndex === index ? "Copied" : "Copy"}</button>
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
                <textarea ref={messageInput} value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(); } }} placeholder="Message Luma…" aria-label="Message Luma" rows={1} disabled={loading} />
                <div className="composer-footer">
                  <div className="composer-tools">
                    <button className="composer-attach" aria-label="Attach a document" title="Attach a document" onClick={() => fileInput.current?.click()}><Icon name="attach" size={18} /><span>Attach</span></button>
                    <label className="chat-template-select">
                      <span>Template</span>
                      <select value={chatTemplate} onChange={(event) => selectChatTemplate(event.target.value)} aria-label="Choose conversation template">
                        {CHAT_TEMPLATES.map((template) => <option value={template.id} key={template.id}>{template.title}</option>)}
                      </select>
                    </label>
                    <span className="composer-hint">Shift + Enter for a new line</span>
                  </div>
                  <button className={`send-button ${loading ? "stop-generation" : ""}`} aria-label={loading ? "Stop generating" : "Send message"} title={loading ? "Stop generating" : "Send message"} onClick={loading ? stopGeneration : () => sendMessage()} disabled={!loading && !message.trim()}><Icon name={loading ? "stop" : "send"} size={17} /></button>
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

export default App;
