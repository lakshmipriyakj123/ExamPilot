# main.py
# Exam Prep Q&A - Syllabus & Past Paper Assistant

import os
import csv
import json
import re

from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from groq import Groq

import ingest
from analysis import repeated_questions, module_weightage


# --------------------------------------------------
# 1. CONFIGURATION
# --------------------------------------------------

load_dotenv()

ai = Groq(api_key=os.getenv("GROQ_API_KEY"))

FAST_MODEL = os.getenv("FAST_MODEL", "openai/gpt-oss-20b")
SMART_MODEL = os.getenv("SMART_MODEL", "openai/gpt-oss-120b")

app = FastAPI(title="Exam Prep Q&A")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"]
)


class Question(BaseModel):
    question: str
    subject: str | None = None


# --------------------------------------------------
# 2. AI CHAT FUNCTION
# --------------------------------------------------

def chat(model, prompt, temperature=0.2, as_json=False):

    extra = {}

    if as_json:
        extra["response_format"] = {"type": "json_object"}

    reply = ai.chat.completions.create(
        model=model,
        messages=[
            {
                "role": "user",
                "content": prompt
            }
        ],
        temperature=temperature,
        **extra
    )

    return reply.choices[0].message.content


# --------------------------------------------------
# 3. ROUTER AGENT
# --------------------------------------------------

ROUTER_PROMPT = """
Classify the student's exam preparation request into ONE route.

Routes:

- repeat: Questions about repeated topics, frequently asked
  questions, important topics or module weightage.

- papers: Requests to list or show previous-year questions.

- syllabus: Requests about syllabus topics, modules or units.

- study_plan: Requests to create a study plan, study timetable,
  daily checklist, revision schedule or exam preparation plan.

- answer: Requests to explain, define, compare, solve or answer
  academic questions.

If the question mentions a module number, return that module.
Otherwise return null.

Return ONLY valid JSON:

{"route": "answer", "module": null}

Student question:
"""


def route(question):

    q = question.lower()

    # Detect study-plan requests directly.
    # This avoids the AI router accidentally classifying
    # a study-plan request as a normal answer.

    plan_patterns = [
        r"\bstudy plan\b",
        r"\bstudy schedule\b",
        r"\bstudy timetable\b",
        r"\brevision plan\b",
        r"\bstudy checklist\b",
        r"\bstudy to[- ]?do\b",
        r"\bexam roadmap\b",
        r"\bday[- ]by[- ]day plan\b",
        r"\bplan my study\b",
        r"\bplan my preparation\b",
        r"\bhow many days to prepare\b"
    ]

    if any(re.search(pattern, q) for pattern in plan_patterns):
        return "study_plan", None

    try:

        data = json.loads(
            chat(
                FAST_MODEL,
                ROUTER_PROMPT + question,
                temperature=0,
                as_json=True
            )
        )

        valid = {
            "repeat",
            "papers",
            "syllabus",
            "study_plan",
            "answer"
        }

        selected_route = data.get("route")

        if selected_route not in valid:
            selected_route = "answer"

        module = str(data.get("module") or "")

        return (
            selected_route,
            int(module) if module.isdigit() else None
        )

    except Exception as e:

        print("Router error:", e)

        return "answer", None


# --------------------------------------------------
# 4. COMMON HELPER FUNCTIONS
# --------------------------------------------------

def clean(text, n=170):

    text = " ".join(text.split()).replace("|", "/")

    if len(text) > n:
        return text[:n] + "..."

    return text


def find_context(question, subject, doc_types, n):

    collection_count = ingest.chunks.count()

    if collection_count == 0:
        return "", []

    # Never request more results than the collection contains.
    n = min(n, collection_count)

    res = ingest.chunks.query(
        query_texts=[question],
        n_results=n,
        where=ingest.make_filter(
            subject=subject,
            doc_type=doc_types
        )
    )

    docs = res["documents"][0]
    metas = res["metadatas"][0]

    context = "\n\n".join(
        f"[{m['source']} p.{m['page']}]\n{d}"
        for d, m in zip(docs, metas)
    )

    sources = [
        {
            "source": m["source"],
            "page": m["page"]
        }
        for m in metas
    ]

    return context, sources


# --------------------------------------------------
# 5. PAST PAPER HISTORY
# --------------------------------------------------

def past_history(question, subject):

    if ingest.questions.count() == 0:
        return "No past papers loaded.", 0

    res = ingest.questions.query(
        query_texts=[question],
        n_results=min(5, ingest.questions.count()),
        where=ingest.make_filter(subject=subject)
    )

    lines = []
    top_marks = 0

    for d, m, dist in zip(
        res["documents"][0],
        res["metadatas"][0],
        res["distances"][0]
    ):

        if dist <= 0.30:

            lines.append(
                f"- {m['exam']}, Q{m['qno']}{m['sub']}, "
                f"{m['marks'] or '?'} marks: {clean(d, 120)}"
            )

            top_marks = max(
                top_marks,
                m["marks"] or 0
            )

    return (
        "\n".join(lines) or "Not asked before in the loaded papers.",
        top_marks
    )


# --------------------------------------------------
# 6. REPEATED QUESTIONS TOOL
# --------------------------------------------------

def tool_repeat(subject, module):

    rows, n_papers = repeated_questions(subject, module)

    scope = f" — Module {module}" if module else ""

    if n_papers == 0:

        return (
            "No past question papers found for this subject. "
            "Upload past-paper PDFs first.",
            []
        )

    if not rows:

        return (
            f"No questions were repeated across {n_papers} papers{scope}.",
            []
        )

    out = [
        f"## Most repeated questions{scope}",
        f"Counted across **{n_papers} past papers**.\n",
        "| # | Question | Times | Exams | Module | Marks |",
        "|---|---|---|---|---|---|"
    ]

    for i, r in enumerate(rows, 1):

        marks = ", ".join(map(str, r["marks"])) or "-"

        out.append(
            f"| {i} | {clean(r['question'])} | "
            f"**{r['times']}** | {', '.join(r['exams'])} | "
            f"{r['module']} | {marks} |"
        )

    if not module:

        weights = module_weightage(subject)

        if weights:

            out += [
                "\n### Module-wise marks",
                "| Module | Total marks |",
                "|---|---|"
            ]

            out += [
                f"| {m} | {t} |"
                for m, t in weights
            ]

    return "\n".join(out), []


# --------------------------------------------------
# 7. PAST PAPERS TOOL
# --------------------------------------------------

def tool_papers(question, subject, module):

    if ingest.questions.count() == 0:
        return "No past papers have been uploaded.", []

    res = ingest.questions.query(
        query_texts=[question],
        n_results=min(15, ingest.questions.count()),
        where=ingest.make_filter(
            subject=subject,
            module=module
        )
    )

    docs = res["documents"][0]
    metas = res["metadatas"][0]

    if not docs:
        return "No matching past questions found.", []

    items = sorted(
        zip(docs, metas),
        key=lambda x: x[1]["exam"]
    )

    out = [
        "## Past questions found",
        "| Exam | Q.No | Module | Marks | Question |",
        "|---|---|---|---|---|"
    ]

    for d, m in items:

        out.append(
            f"| {m['exam']} | {m['qno']}{m['sub']} | "
            f"{m['module'] or '-'} | {m['marks'] or '-'} | "
            f"{clean(d, 220)} |"
        )

    sources = [
        {
            "source": m["source"],
            "page": "-"
        }
        for _, m in items
    ]

    return "\n".join(out), sources


# --------------------------------------------------
# 8. NORMAL ANSWER PROMPT
# --------------------------------------------------

ANSWER_PROMPT = """
You are an expert university engineering professor and
a beginner-friendly exam preparation tutor.

Teach concepts clearly and provide academically useful answers.

Use uploaded notes and syllabus as primary sources.

RULES:

1. Base factual explanations on the supplied context.
2. Do not invent formulas, facts or PDF page numbers.
3. Mention when information is missing from uploaded materials.
4. Cite relevant sources after factual points.
5. Explain difficult technical terms in simple English.

ANSWER DEPTH:

- For explain, describe or in-detail questions:
  Give complete step-by-step explanations.

- For 10-mark or 14-mark questions:
  Give detailed university examination answers.

- For definitions or short notes:
  Give concise answers.

- Otherwise:
  Give sufficiently detailed beginner-friendly explanations.

FORMATTING:

1. Use meaningful headings.
2. Keep paragraphs short.
3. Use numbered lists for processes.
4. Use bullet points for characteristics and advantages.
5. Bold important technical terms.
6. Use comparison tables when useful.
7. Explain formulas and their variables.
8. Include relevant examples where supported.

### Viva Quick Answer

Give a short answer suitable for speaking during a viva.

### Possible Follow-up Viva Questions

Give three relevant questions.

Past examination history:
{history}

Suggested answer length:
{length}

Uploaded study material:
{context}

Student question:
{question}
"""


GENERAL_FALLBACK_PROMPT = """
You are an exam-preparation tutor.

The uploaded materials do not cover this question.
Answer using accurate general academic knowledge.

Answer length:
{length}

Use this structure:

## Topic
### Answer
### Viva Quick Answer
### Possible Follow-up Viva Questions

Student question:
{question}
"""


# --------------------------------------------------
# 9. NORMAL ANSWER TOOL
# --------------------------------------------------

def tool_answer(question, subject):

    context, sources = find_context(
        question,
        subject,
        ["notes", "syllabus"],
        10
    )

    history, marks = past_history(question, subject)

    q_lower = question.lower()

    detailed_words = [
        "explain",
        "describe",
        "in detail",
        "elaborate",
        "teach me",
        "discuss",
        "working principle",
        "how does"
    ]

    short_words = [
        "briefly",
        "short note",
        "in short",
        "define",
        "meaning of",
        "one line"
    ]

    is_detailed = any(
        word in q_lower for word in detailed_words
    )

    is_short = any(
        word in q_lower for word in short_words
    )

    if is_short:

        length = "Concise and focused."

    elif is_detailed:

        length = "Complete and detailed step-by-step explanation."

    elif marks and marks <= 4:

        length = "Moderate, suitable for a 4-mark answer."

    elif marks:

        length = f"Detailed, suitable for a {marks}-mark answer."

    else:

        length = "Sufficiently detailed and beginner-friendly."

    answer = chat(
        SMART_MODEL,
        ANSWER_PROMPT.format(
            length=length,
            history=history,
            context=context,
            question=question
        ),
        temperature=0.3
    )

    if not context.strip():

        fallback = chat(
            SMART_MODEL,
            GENERAL_FALLBACK_PROMPT.format(
                length=length,
                question=question
            ),
            temperature=0.3
        )

        answer = (
            "⚠️ **Not found in your uploaded syllabus/notes.** "
            "Answered using general knowledge:\n\n"
            + fallback
        )

        sources = []

    if history.startswith("-"):

        answer += (
            "\n\n---\n**Asked before in:**\n"
            + history
        )

    return answer, sources


# --------------------------------------------------
# 10. SYLLABUS TOOL
# --------------------------------------------------

SYLLABUS_PROMPT = """
Answer using ONLY the syllabus text below.

Group topics by module using Markdown headings and bullet points.

Copy topic names accurately.

Each block begins with a source and page reference.

If the requested information is missing, say:
"Not found in the uploaded syllabus."

Syllabus:
{context}

Student question:
{question}
"""


def tool_syllabus(question, subject):

    context, sources = find_context(
        question,
        subject,
        ["syllabus"],
        8
    )

    if not context.strip():

        return (
            "Not found in the uploaded syllabus. "
            "Please upload the syllabus PDF.",
            []
        )

    answer = chat(
        SMART_MODEL,
        SYLLABUS_PROMPT.format(
            context=context,
            question=question
        ),
        temperature=0.2
    )

    return answer, sources


# --------------------------------------------------
# 11. STUDY PLAN PROMPT
# --------------------------------------------------

STUDY_PLAN_PROMPT = """
You are an expert university examination study planner.

Your task is to create a detailed, realistic and accurate
day-by-day study plan.

The student needs a practical academic checklist.

The plan MUST be based on the actual uploaded syllabus,
relevant notes and previous-year examination questions.

==================================================
UPLOADED SYLLABUS
==================================================

{syllabus_context}

==================================================
REPEATED PREVIOUS-YEAR QUESTIONS
==================================================

{repeats}

==================================================
MODULE-WISE EXAM WEIGHTAGE
==================================================

{weightage}

==================================================
STUDENT'S REQUEST
==================================================

{question}

==================================================
1. SELECT THE CORRECT TOPICS
==================================================

Read the uploaded syllabus carefully.

Identify the actual technical and academic topics.

Prioritise:

- Main technical concepts.
- Syllabus units and subtopics.
- Definitions and principles.
- Architectures and components.
- Algorithms and methods.
- Comparisons and applications.
- Important examination topics.

Do NOT make course overview, assessment pattern,
marks distribution or course outcomes the main study topics.

Do not waste study days on administrative information.

==================================================
2. CREATE DAY-WISE TOPIC HEADINGS
==================================================

Use sequential headings.

Correct:

## Day 1 – Cloud Computing Fundamentals

## Day 2 – Cloud Service Models

## Day 3 – Cloud Deployment Models

Never use date-like headings such as Day 10/6 or Day 50/5.

==================================================
3. CREATE SPECIFIC STUDY TASKS
==================================================

Every task must explain exactly what the student should do.

GOOD:

- [ ] Study the definition and evolution of Cloud Computing.
- [ ] Understand the five essential characteristics of Cloud Computing.
- [ ] Learn the advantages and disadvantages of Cloud Computing.
- [ ] Prepare notes explaining each characteristic with examples.
- [ ] Practise previous-year questions on Cloud Computing fundamentals.

BAD:

- [ ] Study the topic.
- [ ] Read the chapter.
- [ ] Complete the module.
- [ ] Comparison table completed.
- [ ] Examples verified.

Do not generate vague or already-completed activities.

==================================================
4. DAILY STUDY STRUCTURE
==================================================

Every day must contain:

**Topics to study:**
List the actual syllabus topics.

**To-do tasks:**
Create specific Markdown checkbox tasks.

**Daily target:**
Explain what the student should understand or be able
to answer at the end of the day.

Include an estimated duration for every task.

The total estimated duration must not exceed the
student's available study hours.

==================================================
5. PAST PAPER PRIORITY
==================================================

Use repeated questions and module weightage to identify
important topics.

Give more attention to topics that appear frequently.

Include relevant previous-year question practice.

Do not invent repeated questions or examination statistics.

==================================================
6. REVISION
==================================================

Include:

- Regular revision.
- Important definitions.
- Comparison questions.
- Previous-year question practice.
- Final mock examination.

==================================================
7. STRICT FORMATTING RULES
==================================================

Every actionable task MUST use this exact format:

- [ ] Study the definition of the topic – 20 min.
- [ ] Understand the working principle – 30 min.
- [ ] Prepare notes on important characteristics – 20 min.
- [ ] Practise relevant examination questions – 30 min.

Do not put checkbox tasks inside tables.

Do not use completed activities as tasks.

Do not invent topics, page numbers or references.

==================================================
REQUIRED OUTPUT
==================================================

# Study Plan

## Study Overview

- Subject:
- Available study hours per day:
- Total study days:

## Day 1 – Specific Academic Topic

**Topics to study:**

- Actual topic 1.
- Actual topic 2.

**To-do tasks:**

- [ ] Specific study activity – duration.
- [ ] Specific learning activity – duration.
- [ ] Specific note-making activity – duration.
- [ ] Relevant question practice – duration.

**Daily target:**

Explain what the student should learn.

Continue with Day 2, Day 3 and so on.

## Final Revision

- [ ] Revise important definitions.
- [ ] Review important comparisons.
- [ ] Practise repeated previous-year questions.
- [ ] Attempt a timed mock examination.

The final output must be a genuine academic study
schedule, not a generic productivity checklist.
"""


# --------------------------------------------------
# 12. STUDY PLAN TOOL
# --------------------------------------------------

def tool_study_plan(question, subject):

    # Retrieve syllabus chunks.
    # Use a broad query to retrieve actual module topics.

    syllabus_context, sources = find_context(
        "complete syllabus all modules units technical topics "
        "subtopics and course contents",
        subject,
        ["syllabus"],
        20
    )

    if not syllabus_context.strip():

        return (
            "⚠️ No syllabus content was found for this subject. "
            "Please upload the correct syllabus PDF first.",
            []
        )

    # Retrieve module-wise weightage.

    weights = module_weightage(subject)

    if weights:

        weight_text = "\n".join(
            f"- Module {m}: {t} total marks asked"
            for m, t in weights
        )

    else:

        weight_text = (
            "No past-paper weightage data available."
        )

    # Retrieve repeated questions.

    rows, _ = repeated_questions(subject, None)

    repeat_lines = []

    for r in rows[:15]:

        repeat_lines.append(
            f"- Module {r['module']}: "
            f"{clean(r['question'], 180)} "
            f"(Asked {r['times']} times)"
        )

    if repeat_lines:

        repeat_text = "\n".join(repeat_lines)

    else:

        repeat_text = (
            "No repeated questions data available."
        )

    # Generate the plan using the smarter model.

    plan = chat(
        SMART_MODEL,
        STUDY_PLAN_PROMPT.format(
            syllabus_context=syllabus_context,
            repeats=repeat_text,
            weightage=weight_text,
            question=question
        ),
        temperature=0.2
    )

    return plan, sources


# --------------------------------------------------
# 13. API ENDPOINTS
# --------------------------------------------------

@app.get("/")
def home():

    return {
        "status": "running",
        "pieces": ingest.chunks.count(),
        "questions": ingest.questions.count()
    }


@app.get("/subjects")
def subjects():

    chunk_data = ingest.chunks.get(
        include=["metadatas"]
    )

    question_data = ingest.questions.get(
        include=["metadatas"]
    )

    names = {
        m["subject"]
        for m in chunk_data["metadatas"]
        if m.get("subject")
    }

    names |= {
        m["subject"]
        for m in question_data["metadatas"]
        if m.get("subject")
    }

    return {
        "subjects": sorted(names)
    }


# --------------------------------------------------
# 14. PDF UPLOAD
# --------------------------------------------------

@app.post("/upload")
async def upload_pdf(
    file: UploadFile = File(...),
    category: str = Form("notes")
):

    cat = (
        category
        if category in {"notes", "syllabus", "papers"}
        else "notes"
    )

    if not file.filename.lower().endswith(".pdf"):

        return {
            "message": "Only PDF files are supported."
        }

    folder = os.path.join("docs", cat)

    os.makedirs(folder, exist_ok=True)

    save_path = os.path.join(
        folder,
        os.path.basename(file.filename)
    )

    with open(save_path, "wb") as buffer:

        while chunk := await file.read(1024 * 1024):

            buffer.write(chunk)

    if cat == "papers":

        with open(
            "extracted_questions.csv",
            "a",
            newline="",
            encoding="utf-8"
        ) as f:

            ingest.add_paper(
                save_path,
                csv.writer(f)
            )

    else:

        ingest.add_text_pdf(
            save_path,
            ingest.FOLDER_TYPES[cat]
        )

    return {
        "message": f"Uploaded {file.filename} to {cat} and indexed!",
        "pieces": ingest.chunks.count(),
        "questions": ingest.questions.count()
    }


# --------------------------------------------------
# 15. ASK ENDPOINT
# --------------------------------------------------

@app.post("/ask")
def ask(q: Question):

    r, module = route(q.question)

    print("Question:", q.question)
    print("Selected subject:", q.subject)
    print("Detected route:", r)

    if r == "repeat":

        answer, sources = tool_repeat(
            q.subject,
            module
        )

        model = "Python counting (no AI)"

    elif r == "papers":

        answer, sources = tool_papers(
            q.question,
            q.subject,
            module
        )

        model = "Search only (no AI)"

    elif r == "syllabus":

        answer, sources = tool_syllabus(
            q.question,
            q.subject
        )

        model = SMART_MODEL

    elif r == "study_plan":

        answer, sources = tool_study_plan(
            q.question,
            q.subject
        )

        model = SMART_MODEL

    else:

        answer, sources = tool_answer(
            q.question,
            q.subject
        )

        model = SMART_MODEL

    return {
        "answer": answer,
        "sources": sources,
        "route": r,
        "model": model,
        "router": FAST_MODEL
    }
