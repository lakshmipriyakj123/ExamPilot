import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
  BookOpen, Bot, CalendarDays, CheckCircle2, FileText, GraduationCap,
  LayoutDashboard, Moon, Sun, Upload, Send, Sparkles, Flame, Target,
  TrendingUp, Menu, Plus, Trash2, FolderOpen
} from "lucide-react";

import "./App.css";

const API = "http://localhost:8000";

const QUICK = [
  "Make a 5-day study to-do list for my exam",
  "Which topics repeat most?",
  "Which Module 3 questions repeat most?",
  "Show past questions from Module 2",
  "What topics are in Module 1 of the syllabus?",
  "Give me viva questions on Module 4",
];

const NAV = [
  ["dashboard", "Dashboard", LayoutDashboard],
  ["assistant", "AI Study Assistant", Bot],
  ["plans", "My Study Plans", CalendarDays],
  ["todos", "To-do Tracker", CheckCircle2],
  ["documents", "My Documents", FolderOpen],
];

const readStore = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};

function App() {
  const [page, setPage] = useState("dashboard");
  const [dark, setDark] = useState(() => readStore("epq-dark", false));

  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState("");

  // Hide unwanted subjects from both dropdowns
  const availableSubjects = subjects.filter(s => {
  const value = String(s).trim().toLowerCase();

  return value !== "self" && !/^best\d*$/.test(value);
  }); 

  const [category, setCategory] = useState("notes");
  const [uploading, setUploading] = useState(false);

  const [documents, setDocuments] = useState(
    () => readStore("epq-documents", [])
  );

  const [plans, setPlans] = useState(
    () => readStore("epq-plans", [])
  );

  const [todos, setTodos] = useState(
    () => readStore("epq-todos", [])
  );

  const [newTodo, setNewTodo] = useState("");
  const [examDate, setExamDate] = useState("");
  const [studyHours, setStudyHours] = useState("3");
  const [mobileNav, setMobileNav] = useState(false);

  const chatEndRef = useRef(null);
  const fileRef = useRef(null);

  // Load available subjects
  useEffect(() => {
    fetch(`${API}/subjects`)
      .then(res => res.json())
      .then(data => setSubjects(data.subjects || []))
      .catch(err => console.error("Subject loading error:", err));
  }, []);

  // Save application data
  useEffect(() => {
    localStorage.setItem("epq-dark", JSON.stringify(dark));
  }, [dark]);

  useEffect(() => {
    localStorage.setItem("epq-documents", JSON.stringify(documents));
  }, [documents]);

  useEffect(() => {
    localStorage.setItem("epq-plans", JSON.stringify(plans));
  }, [plans]);

  useEffect(() => {
    localStorage.setItem("epq-todos", JSON.stringify(todos));
  }, [todos]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  // Progress calculation
  const allTasks = useMemo(() => todos, [todos]);

  const completed = allTasks.filter(task => task.done).length;

  const progress = allTasks.length
    ? Math.round((completed / allTasks.length) * 100)
    : 0;

  // Separate active and completed tasks
  const activeTodos = todos.filter(task => !task.done);
  const completedTodos = todos.filter(task => task.done);

  function navigate(next) {
    setPage(next);
    setMobileNav(false);
  }

  // Add chat message
  function addMessage(msg) {
    const item = {
      id: `${Date.now()}-${Math.random()}`,
      ...msg,
      createdAt: new Date().toISOString(),
    };

    setMessages(old => [...old, item]);

    return item;
  }

  // Detect whether the user is requesting a study plan
  function isStudyPlanRequest(prompt, route) {
    if (route === "study_plan") return true;

    return /\b(create|make|generate|prepare|build|design)\b[\s\S]{0,100}\b(study plan|study schedule|timetable|revision plan|study checklist|study to-do|study roadmap)\b/i.test(prompt);
  }

  // Extract checkbox tasks and their corresponding days
  function extractTasks(markdown) {
    const tasks = [];

    let currentDay = "General Revision";

    const lines = markdown.split("\n");

    lines.forEach(line => {
      const heading = line.match(/^#{1,6}\s*(.*)$/);

      if (heading) {
        const title = heading[1].trim();

        const dayMatch = title.match(/\bDay\s*(\d+)\b/i);

        if (dayMatch) {
          currentDay = `Day ${dayMatch[1]}`;
        } else if (
          /final exam revision|final revision|exam preparation/i.test(title)
        ) {
          currentDay = "Final Revision";
        }
      }

      const match = line.match(
        /^\s*(?:[-*+]|\d+[.)])\s+\[([ xX])\]\s+(.*)$/
      );

      if (match) {
        const label = match[2]
          .replace(/\*\*/g, "")
          .replace(/__/g, "")
          .trim();

        if (label) {
          tasks.push({
            day: currentDay,
            label,
            done: match[1].toLowerCase() === "x",
          });
        }
      }
    });

    // Remove duplicate tasks within the same day
    const uniqueTasks = [];
    const seen = new Set();

    tasks.forEach(task => {
      const key = `${task.day}-${task.label}`.toLowerCase();

      if (!seen.has(key)) {
        seen.add(key);
        uniqueTasks.push(task);
      }
    });

    console.log("Extracted study tasks:", uniqueTasks);

    return uniqueTasks;
  }

  // Send question to backend
  async function askQuestion(value = question) {
    const prompt = value.trim();

    if (!prompt || loading) return;

    addMessage({
      role: "user",
      text: prompt,
    });

    setQuestion("");
    setPage("assistant");
    setLoading(true);

    try {
      const res = await fetch(`${API}/ask`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: prompt,
          subject: subject || null,
        }),
      });

      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }

      const data = await res.json();

      console.log("Backend response:", data);
      console.log("Detected route:", data.route);

      const answer =
        data.answer ||
        "I couldn't find an answer in the uploaded materials.";

      const botMsg = addMessage({
        role: "bot",
        text: answer,
        sources: data.sources || [],
        route: data.route,
        model: data.model,
      });

      // Automatically create a study plan and tracker
      if (isStudyPlanRequest(prompt, data.route)) {
        const studyTasks = extractTasks(answer);

        console.log("Study plan tasks:", studyTasks);

        const plan = {
          id: botMsg.id,
          title: prompt,
          answer,
          tasks: studyTasks,
          createdAt: new Date().toISOString(),
        };

        setPlans(old => [plan, ...old]);

        if (studyTasks.length > 0) {
          const additions = studyTasks.map((task, index) => ({
            id: `${botMsg.id}-${index}`,
            label: task.label,
            day: task.day,
            done: task.done,
            sourcePlan: botMsg.id,
          }));

          setTodos(old => [...old, ...additions]);

          addMessage({
            role: "bot",
            text:
              `✅ **Your study plan has been saved successfully!**\n\n` +
              `I've automatically added **${studyTasks.length} study tasks** ` +
              `to your To-do Tracker.\n\n` +
              `Open **To-do Tracker** to view your daily tasks, tick completed ` +
              `activities and monitor your study progress.`,
          });
        } else {
          addMessage({
            role: "bot",
            text:
              "⚠️ Your study plan was saved, but I couldn't identify any " +
              "checkbox tasks in the response. Please check whether the AI " +
              "generated tasks using the `- [ ] Task` format.",
          });
        }
      }

    } catch (err) {
      console.error("Ask error:", err);

      addMessage({
        role: "bot",
        text:
          `I couldn't reach the backend. Check that FastAPI is running at ${API}. ` +
          `(${err.message})`,
      });

    } finally {
      setLoading(false);
    }
  }

  // PDF upload
  async function handleUpload(e) {
    const file = e.target.files?.[0];

    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      addMessage({
        role: "bot",
        text: "Please choose a PDF file.",
      });

      e.target.value = "";
      return;
    }

    setUploading(true);

    const form = new FormData();

    form.append("file", file);
    form.append("category", category);

    try {
      const res = await fetch(`${API}/upload`, {
        method: "POST",
        body: form,
      });

      if (!res.ok) {
        throw new Error(`Upload failed (${res.status})`);
      }

      const data = await res.json();

      setDocuments(old => [
        {
          name: file.name,
          category,
          uploadedAt: new Date().toISOString(),
        },
        ...old.filter(d => d.name !== file.name),
      ]);

      fetch(`${API}/subjects`)
        .then(r => r.json())
        .then(d => setSubjects(d.subjects || []))
        .catch(() => {});

      addMessage({
        role: "bot",
        text:
          `✅ **${data.message}**\n\n` +
          `Indexed **${data.pieces}** text pieces and ` +
          `**${data.questions}** past questions. ` +
          `You can now ask questions about this PDF.`,
      });

      setPage("assistant");

    } catch (err) {
      addMessage({
        role: "bot",
        text: `PDF upload failed. (${err.message})`,
      });

    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  // Toggle task completion
  function toggleTodo(id) {
    setTodos(old =>
      old.map(task =>
        task.id === id
          ? { ...task, done: !task.done }
          : task
      )
    );
  }

  // Add manual task
  function addManualTodo(e) {
    e.preventDefault();

    if (!newTodo.trim()) return;

    setTodos(old => [
      {
        id: `manual-${Date.now()}`,
        label: newTodo.trim(),
        day: "Personal Task",
        done: false,
        sourcePlan: null,
      },
      ...old,
    ]);

    setNewTodo("");
  }

  // Delete task
  function removeTodo(id) {
    setTodos(old => old.filter(task => task.id !== id));
  }

  const pageTitle =
    NAV.find(n => n[0] === page)?.[1] || "Dashboard";

  return (
    <div className={`app-shell ${dark ? "dark" : ""}`}>

      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      {/* SIDEBAR */}
      <aside className={`sidebar ${mobileNav ? "open" : ""}`}>

        <div className="brand">
          <div className="brand-mark">
            <GraduationCap size={25} />
          </div>

          <div>
            <strong>Exam Prep</strong>
            <span>Q&amp;A STUDY SPACE</span>
          </div>

          <button
            className="mobile-close"
            onClick={() => setMobileNav(false)}
          >
            ×
          </button>
        </div>

        <div className="side-label">WORKSPACE</div>

        <nav>
          {NAV.map(([id, label, Icon]) => (
            <button
              key={id}
              className={`nav-item ${page === id ? "active" : ""}`}
              onClick={() => navigate(id)}
            >
              <Icon size={18} />

              <span>{label}</span>

              {id === "todos" && activeTodos.length > 0 && (
                <em>{activeTodos.length}</em>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">

          <div className="side-tip">
            <Sparkles size={17} />

            <div>
              <b>Little progress adds up.</b>
              <span>Keep showing up for yourself.</span>
            </div>
          </div>

          <button
            className="theme-toggle"
            onClick={() => setDark(v => !v)}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}

            <span>
              {dark ? "Light appearance" : "Dark appearance"}
            </span>
          </button>

          <div className="sidebar-foot">
            Your personal AI study companion
          </div>

        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="main-area">

        <header className="topbar">

          <button
            className="menu-btn"
            onClick={() => setMobileNav(true)}
          >
            <Menu size={20} />
          </button>

          <div>
            <span className="eyebrow">
              YOUR LEARNING WORKSPACE
            </span>

            <h1>{pageTitle}</h1>
          </div>

          <div className="top-actions">

            <div className="subject-picker">
              <BookOpen size={16} />

              <select
                value={subject}
                onChange={e => setSubject(e.target.value)}
              >
                <option value="">All subjects</option>

                {availableSubjects.map(s => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            <button
              className="icon-button"
              title="Toggle theme"
              onClick={() => setDark(v => !v)}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

          </div>
        </header>

        {/* DASHBOARD */}
        {page === "dashboard" && (
          <section className="page-content">

            <div className="welcome-card glass">

              <div className="welcome-copy">

                <span className="pill">
                  <Sparkles size={13} />
                  YOUR STUDY ERA STARTS HERE
                </span>

                <h2>
                  Make today count.
                  <br />
                  <span>One topic at a time.</span>
                </h2>

                <p>
                  Your personal AI study buddy is ready to help you
                  understand, practise and prepare with confidence.
                </p>

                <button
                  className="primary-btn"
                  onClick={() => navigate("assistant")}
                >
                  Start studying <Send size={16} />
                </button>

              </div>

              <div className="welcome-art">
                <div className="orbit orbit-a" />
                <div className="orbit orbit-b" />
                <div className="book-emoji">📚</div>
                <div className="floating-star star-a">✦</div>
                <div className="floating-star star-b">✧</div>
                <div className="floating-note">You've got this!</div>
              </div>

            </div>

            <div className="stat-grid">

              <Stat
                icon={<Flame />}
                label="Study streak"
                value="Let's begin"
                note="Build your daily habit"
              />

              <Stat
                icon={<CheckCircle2 />}
                label="Tasks completed"
                value={`${completed}/${todos.length}`}
                note="Your checklist progress"
              />

              <Stat
                icon={<Target />}
                label="Daily goal"
                value={`${progress}%`}
                note="Based on your tasks"
              />

              <Stat
                icon={<TrendingUp />}
                label="Study progress"
                value={`${progress}%`}
                note="Keep moving forward"
              />

            </div>

            <div className="dashboard-grid">

              <div className="panel glass">

                <div className="section-heading">
                  <div>
                    <span className="eyebrow">YOUR NEXT STEP</span>
                    <h3>Today's focus</h3>
                  </div>

                  <button
                    className="text-btn"
                    onClick={() => navigate("todos")}
                  >
                    View tracker →
                  </button>
                </div>

                {activeTodos.length > 0 ? (
                  activeTodos.slice(0, 4).map(t => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      onToggle={toggleTodo}
                    />
                  ))
                ) : (
                  <Empty
                    icon="🎯"
                    title="Your study list is clear"
                    text="Ask your AI assistant to create a study plan or add a task."
                    action="Create a study plan"
                    onClick={() => navigate("plans")}
                  />
                )}

              </div>

              <div className="panel glass">

                <div className="section-heading">
                  <div>
                    <span className="eyebrow">QUICK ACCESS</span>
                    <h3>What do you need?</h3>
                  </div>
                </div>

                <div className="quick-actions">

                  <button onClick={() => navigate("assistant")}>
                    <span className="quick-icon violet"><Bot /></span>
                    <b>Ask your AI</b>
                    <small>Get answers from your PDFs</small>
                  </button>

                  <button onClick={() => navigate("plans")}>
                    <span className="quick-icon blue"><CalendarDays /></span>
                    <b>Plan my study</b>
                    <small>Build a study schedule</small>
                  </button>

                  <button onClick={() => navigate("documents")}>
                    <span className="quick-icon peach"><Upload /></span>
                    <b>Upload notes</b>
                    <small>Add learning materials</small>
                  </button>

                  <button
                    onClick={() =>
                      askQuestion(
                        "Which topics and questions are repeated most frequently in my uploaded past papers?"
                      )
                    }
                  >
                    <span className="quick-icon green"><TrendingUp /></span>
                    <b>Find repeats</b>
                    <small>Spot recurring exam topics</small>
                  </button>

                </div>

              </div>
            </div>

          </section>
        )}

        {/* AI ASSISTANT */}
        {page === "assistant" && (
          <section className="assistant-page">

            <div className="assistant-intro">

              <div className="assistant-avatar">
                <Bot size={23} />
              </div>

              <div>
                <h2>Your AI Study Assistant</h2>
                <p>
                  Ask anything from your uploaded syllabus, notes and past papers.
                </p>
              </div>

              <span className="online-dot">Ready to help</span>

            </div>

            <div className="chat-window glass">

              {messages.length === 0 ? (

                <div className="chat-empty">

                  <div className="chat-sparkle">
                    <Sparkles size={25} />
                  </div>

                  <h2>What are we learning today?</h2>

                  <p>
                    Ask a question, explore repeated topics or create a study plan.
                  </p>

                  <div className="prompt-grid">
                    {QUICK.map((q, i) => (
                      <button
                        key={q}
                        onClick={() => askQuestion(q)}
                      >
                        <span>
                          {["📅", "🔁", "🎯", "📄", "📚", "🧠"][i]}
                        </span>
                        {q}
                      </button>
                    ))}
                  </div>

                </div>

              ) : (

                <div className="messages">

                  {messages.map(m => (
                    <div
                      key={m.id}
                      className={`message ${m.role}`}
                    >

                      <div className="message-avatar">
                        {m.role === "bot" ? <Bot size={16} /> : "You"}
                      </div>

                      <div className="message-body">

                        {m.role === "bot" ? (
                          <div className="markdown">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {m.text}
                            </ReactMarkdown>
                          </div>
                        ) : (
                          <p>{m.text}</p>
                        )}

                        {m.sources?.length > 0 && (
                          <div className="source-list">
                            <FileText size={14} />

                            {[
                              ...new Set(
                                m.sources.map(s =>
                                  s.page === "-"
                                    ? s.source
                                    : `${s.source} · p.${s.page}`
                                )
                              ),
                            ].join(" • ")}
                          </div>
                        )}

                        {m.route && (
                          <div className="answer-meta">
                            {m.route}
                            {m.model ? ` · ${m.model}` : ""}
                          </div>
                        )}

                      </div>
                    </div>
                  ))}

                  {loading && (
                    <div className="message bot">
                      <div className="message-avatar">
                        <Bot size={16} />
                      </div>

                      <div className="thinking-dots">
                        <i /><i /><i />
                        Thinking through your question…
                      </div>
                    </div>
                  )}

                  <div ref={chatEndRef} />

                </div>
              )}

            </div>

            <form
              className="chat-composer glass"
              onSubmit={e => {
                e.preventDefault();
                askQuestion();
              }}
            >

              <textarea
                value={question}
                onChange={e => setQuestion(e.target.value)}
                onKeyDown={e => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    askQuestion();
                  }
                }}
                placeholder="Ask about a concept, repeated question, or your exam…"
                rows={1}
              />

              <button
                className="send-btn"
                disabled={loading || !question.trim()}
              >
                <Send size={18} />
              </button>

              <div className="composer-hint">
                Answers are grounded in your uploaded documents where relevant · Enter to send
              </div>

            </form>

          </section>
        )}

        {/* STUDY PLANS */}
        {page === "plans" && (
          <section className="page-content">

            <div className="page-hero glass">

              <div>
                <span className="pill">
                  <CalendarDays size={13} />
                  PLAN WITH PURPOSE
                </span>

                <h2>
                  A plan that works
                  <br />
                  <span>with your life.</span>
                </h2>

                <p>
                  Tell your AI buddy when your exam is and how much time
                  you can study. It will build a syllabus-aware plan.
                </p>
              </div>

              <div className="hero-emoji">🗓️</div>

            </div>

            <div className="panel glass plan-generator">

              <div className="section-heading">
                <div>
                  <span className="eyebrow">PERSONALISED PLANNER</span>
                  <h3>Create a study plan</h3>
                </div>

                <span className="soft-badge">AI powered</span>
              </div>

              <div className="planner-fields">

                <label>
                  Subject

                  <select
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                  >
                    <option value="">All subjects</option>

                    {availableSubjects.map(s => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>

                <label>
                  Exam date

                  <input
                    type="date"
                    value={examDate}
                    onChange={e => setExamDate(e.target.value)}
                  />
                </label>

                <label>
                  Study time per day

                  <select
                    value={studyHours}
                    onChange={e => setStudyHours(e.target.value)}
                  >
                    {["1", "2", "3", "4", "5", "6", "8"].map(h => (
                      <option key={h} value={h}>
                        {h} hour{h === "1" ? "" : "s"}
                      </option>
                    ))}
                  </select>
                </label>

              </div>

              <button
                className="primary-btn"
                disabled={loading}
                onClick={() =>
                  askQuestion(
                    `Create a realistic, day-by-day exam study plan for my selected subject${examDate ? ` for my exam on ${examDate}` : ""}. I can study ${studyHours} hours per day. Use my selected subject and uploaded syllabus, notes and past papers. Break each day into specific timetable sessions with estimated durations. Prioritise repeated and important topics. Include revision and practice. Create a separate daily checklist. Every actionable task MUST use the exact Markdown checkbox format - [ ] Task. Organize tasks under headings such as ## Day 1, ## Day 2, and so on.`
                  )
                }
              >
                Generate my study plan <Sparkles size={16} />
              </button>

            </div>

            <div className="section-heading plan-list-heading">

              <div>
                <span className="eyebrow">YOUR SAVED PLANS</span>
                <h3>Study plans</h3>
              </div>

              <span className="count-badge">
                {plans.length} saved
              </span>

            </div>

            {plans.length ? (

              plans.map(p => (
                <div className="saved-plan glass" key={p.id}>

                  <div className="saved-plan-head">

                    <div className="plan-icon">
                      <CalendarDays />
                    </div>

                    <div>
                      <h4>{p.title}</h4>
                      <small>
                        {new Date(p.createdAt).toLocaleDateString()}
                        {" · "}
                        {p.tasks.length} tasks
                      </small>
                    </div>

                    <button
                      className="text-btn"
                      onClick={() => {
                        setMessages(old => [
                          ...old,
                          {
                            id: `${p.id}-opened`,
                            role: "bot",
                            text: p.answer,
                          },
                        ]);

                        navigate("assistant");
                      }}
                    >
                      Open in chat →
                    </button>

                  </div>

                  <div className="plan-preview">
                    {p.tasks.slice(0, 3).map((t, i) => (
                      <span key={i}>
                        • {typeof t === "string"
                          ? t
                          : `${t.day}: ${t.label}`}
                      </span>
                    ))}
                  </div>

                </div>
              ))

            ) : (

              <Empty
                icon="🗓️"
                title="Your first study plan starts here"
                text="Generate a plan above and it will be saved here for you."
              />

            )}

          </section>
        )}

        {/* TO-DO TRACKER */}
        {page === "todos" && (
          <section className="page-content">

            <div className="page-hero compact glass">

              <div>
                <span className="pill">
                  <CheckCircle2 size={13} />
                  SMALL STEPS, BIG WINS
                </span>

                <h2>Your study tracker</h2>

                <p>
                  Keep your tasks in one place. Every tick is progress.
                </p>
              </div>

              <div className="hero-emoji">✅</div>

            </div>

            {/* PROGRESS SUMMARY */}
            <div className="tracker-summary glass">

              <div>
                <span className="eyebrow">OVERALL COMPLETION</span>

                <strong>{progress}%</strong>

                <p>
                  {completed} of {todos.length} tasks completed
                </p>
              </div>

              <div className="big-progress">
                <div style={{ width: `${progress}%` }} />
              </div>

            </div>

            {/* ADD TASK */}
            <form
              className="add-task glass"
              onSubmit={addManualTodo}
            >

              <Plus size={19} />

              <input
                value={newTodo}
                onChange={e => setNewTodo(e.target.value)}
                placeholder="Add a study task…"
              />

              <button
                className="primary-btn"
                disabled={!newTodo.trim()}
              >
                Add task
              </button>

            </form>

            {/* ACTIVE TASK LIST */}
            <div className="panel glass">

              <div className="section-heading">

                <div>
                  <span className="eyebrow">YOUR CHECKLIST</span>
                  <h3>Tasks to focus on</h3>
                </div>

                <span className="count-badge">
                  {activeTodos.length} remaining
                </span>

              </div>

              {activeTodos.length > 0 ? (

                Object.entries(
                  activeTodos.reduce((groups, task) => {
                    const day = task.day || "General Tasks";

                    if (!groups[day]) {
                      groups[day] = [];
                    }

                    groups[day].push(task);

                    return groups;
                  }, {})
                ).map(([day, tasks]) => (

                  <div className="todo-day-group" key={day}>

                    <h4 className="todo-day-heading">
                      {day}
                      <span>{tasks.length} remaining</span>
                    </h4>

                    {tasks.map(task => (

                      <div className="tracker-row" key={task.id}>

                        <label>

                          <input
                            type="checkbox"
                            checked={false}
                            onChange={() => toggleTodo(task.id)}
                          />

                          <span>{task.label}</span>

                        </label>

                        <button
                          className="delete-btn"
                          onClick={() => removeTodo(task.id)}
                          title="Delete task"
                        >
                          <Trash2 size={16} />
                        </button>

                      </div>

                    ))}

                  </div>

                ))

              ) : (

                <Empty
                  icon="🎉"
                  title="All tasks completed!"
                  text="Amazing work! Your active task list is clear. Keep up the momentum."
                  action="Create another study plan"
                  onClick={() => navigate("plans")}
                />

              )}

            </div>

            {/* COMPLETED TASKS */}
            <div className="panel glass completed-section">

              <div className="section-heading">

                <div>
                  <span className="eyebrow">YOUR ACHIEVEMENTS</span>
                  <h3>Completed Tasks</h3>

                  <p className="completed-description">
                    Every completed task is a step forward.
                  </p>
                </div>

                <span className="count-badge">
                  {completedTodos.length} completed
                </span>

              </div>

              {completedTodos.length > 0 ? (

                Object.entries(
                  completedTodos.reduce((groups, task) => {
                    const day = task.day || "General Tasks";

                    if (!groups[day]) {
                      groups[day] = [];
                    }

                    groups[day].push(task);

                    return groups;
                  }, {})
                ).map(([day, tasks]) => (

                  <div className="todo-day-group" key={day}>

                    <h4 className="todo-day-heading">
                      {day}
                      <span>{tasks.length} completed</span>
                    </h4>

                    {tasks.map(task => (

                      <div
                        className="tracker-row is-done completed-task-row"
                        key={task.id}
                      >

                        <label>

                          <input
                            type="checkbox"
                            checked={true}
                            onChange={() => toggleTodo(task.id)}
                          />

                          <span>{task.label}</span>

                        </label>

                        <button
                          className="delete-btn"
                          onClick={() => removeTodo(task.id)}
                          title="Delete task permanently"
                        >
                          <Trash2 size={16} />
                        </button>

                      </div>

                    ))}

                  </div>

                ))

              ) : (

                <Empty
                  icon="🌱"
                  title="No completed tasks yet"
                  text="Your completed tasks will appear here when you tick them off."
                />

              )}

            </div>

          </section>
        )}

        {/* DOCUMENTS */}
        {page === "documents" && (
          <section className="page-content">

            <div className="page-hero compact glass">

              <div>
                <span className="pill">
                  <FolderOpen size={13} />
                  YOUR LEARNING LIBRARY
                </span>

                <h2>
                  All your resources,
                  <br />
                  <span>in one place.</span>
                </h2>

                <p>
                  Upload syllabus, notes and past papers.
                  Your AI assistant can use indexed documents.
                </p>
              </div>

              <div className="hero-emoji">📚</div>

            </div>

            <div className="panel glass upload-panel">

              <div className="section-heading">
                <div>
                  <span className="eyebrow">ADD STUDY MATERIAL</span>
                  <h3>Upload a PDF</h3>
                </div>

                <span className="soft-badge">PDF only</span>
              </div>

              <div className="upload-controls">

                <label>
                  Document type

                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                  >
                    <option value="notes">Notes</option>
                    <option value="syllabus">Syllabus</option>
                    <option value="papers">Past paper</option>
                  </select>
                </label>

                <button
                  className="primary-btn"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                >
                  {uploading
                    ? "Indexing PDF…"
                    : <><Upload size={16} /> Choose PDF</>}
                </button>

                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  hidden
                  onChange={handleUpload}
                />

              </div>

            </div>

            <div className="section-heading plan-list-heading">

              <div>
                <span className="eyebrow">YOUR LIBRARY</span>
                <h3>Uploaded in this session</h3>
              </div>

              <span className="count-badge">
                {documents.length} files
              </span>

            </div>

            <div className="document-grid">

              {documents.length ? (

                documents.map((d, i) => (
                  <div
                    className="document-card glass"
                    key={`${d.name}-${i}`}
                  >

                    <div className="pdf-icon">
                      <FileText />
                    </div>

                    <div>
                      <b>{d.name}</b>
                      <span>
                        {d.category} · {new Date(d.uploadedAt).toLocaleDateString()}
                      </span>
                    </div>

                  </div>
                ))

              ) : (

                <div className="panel glass full-width">
                  <Empty
                    icon="📂"
                    title="Your library is waiting"
                    text="Upload your syllabus, module notes or previous question papers to get started."
                  />
                </div>

              )}

            </div>

            <p className="subtle-note">
              This list is a record of uploads made through this browser.
              The backend remains responsible for indexing and retrieving document content.
            </p>

          </section>
        )}

      </main>
    </div>
  );
}


// REUSABLE COMPONENTS

function Stat({ icon, label, value, note }) {
  return (
    <div className="stat-card glass">
      <div className="stat-icon">{icon}</div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </div>
  );
}

function TaskRow({ task, onToggle }) {
  return (
    <label className="focus-task">

      <input
        type="checkbox"
        checked={!!task.done}
        onChange={() => onToggle(task.id)}
      />

      <span>
        {task.day && (
          <small className="task-day">{task.day}</small>
        )}

        {task.label}
      </span>

    </label>
  );
}

function Empty({ icon, title, text, action, onClick }) {
  return (
    <div className="empty-state">

      <span>{icon}</span>

      <b>{title}</b>

      <p>{text}</p>

      {action && (
        <button
          className="text-btn"
          onClick={onClick}
        >
          {action} →
        </button>
      )}

    </div>
  );
}

export default App;