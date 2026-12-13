# 📚 Exam Prep Q&A – AI-Powered Syllabus & Past Paper Assistant

An AI-powered exam preparation platform that helps students study smarter using university syllabi, lecture notes, and previous question papers.

Exam Prep Q&A combines Retrieval-Augmented Generation (RAG), Large Language Models (LLMs), and intelligent question analysis to provide syllabus-based answers, identify frequently repeated questions, generate personalized study plans, and track exam preparation progress.

The application is designed to make exam preparation more organized, efficient, and accessible.

---

## ✨ Features

### 1. 🤖 AI Study Assistant
- Ask questions based on uploaded syllabus PDFs, notes, and previous question papers.
- Receive structured, exam-oriented answers.
- Get answers grounded in uploaded study materials.
- View relevant source documents and page references.
- Supports different types of academic questions and viva preparation.

### 2. 📊 Repeated Question Analysis
- Identify frequently repeated questions from previous university examination papers.
- Analyze question patterns across different examinations.
- Identify important topics and modules.
- View question frequency and examination references.
- Uses Python-based analysis for accurate question counting rather than relying on AI-generated counts.

### 3. 📖 Syllabus-Based Learning
- Retrieve topics and information from uploaded syllabus documents.
- Explore module-wise syllabus content.
- Get answers based on the available academic resources.

### 4. 📝 AI Study Plan Generator
- Generate personalized study plans using AI.
- Create day-wise study schedules.
- Organize topics into manageable study tasks.
- Consider syllabus content and repeated examination questions while planning.

### 5. ✅ Interactive To-do Tracker
- Automatically convert generated study plans into actionable tasks.
- Add personal study tasks.
- Mark tasks as completed or pending.
- View active and completed tasks separately.
- Monitor overall study progress.

### 6. 📁 Document Management
- Upload academic PDF documents.
- Organize resources by document category.
- Support syllabus, notes, and previous question papers.
- View uploaded documents within the application.

### 7. 🎨 Interactive Dashboard
- View study statistics and preparation progress.
- Access important features through a sidebar.
- Switch between light and dark themes.
- Enjoy a responsive and user-friendly interface.

---

## 🛠️ Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React.js, Vite, JavaScript |
| UI & Styling | CSS, Lucide React |
| Markdown Rendering | React Markdown, Remark GFM |
| Backend | Python, FastAPI |
| AI / LLM | Groq API |
| AI Models | GPT-OSS models through Groq |
| Vector Database | ChromaDB |
| PDF Processing | PyPDF |
| Data Analysis | Python |
| API Communication | REST API |

---

## 📂 Project Structure

```text
exam-prep-qa/
│
├── backend/
│   ├── docs/
│   │   ├── syllabus/
│   │   ├── notes/
│   │   └── papers/
│   │
│   ├── main.py
│   ├── ingest.py
│   ├── analysis.py
│   ├── requirements.txt
│   ├── .env.example
│   └── .gitignore
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── App.css
│   │   └── index.css
│   │
│   ├── package.json
│   └── index.html
│
├── README.md
└── .gitignore
```

*Note: Generated database files, local environment folders, and additional supporting files may also be present.*

---

# 🚀 Getting Started

Follow these instructions to download, configure, and run the application on your local system.

## 1. Prerequisites

Install the following before starting:

- Python 3.10 or later (use a version supported by the project's dependencies).
- Node.js and npm.
- Git.
- A Groq API key.

Check whether Python and Node.js are installed:

```bash
python --version
node --version
npm --version
```

## 2. Clone the Repository

Open a terminal and execute:

```bash
git clone https://github.com/lakshmipriyakj123/ExamPilot.git
```

Navigate into the project:

```bash
cd exam-prep-qa
```

Replace `YOUR_REPOSITORY_URL` with the actual collaborative GitHub repository URL.

## 3. Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

### Create a Virtual Environment

**Windows:**

```bash
python -m venv venv
venv\Scripts\activate
```

**Mac / Linux:**

```bash
python3 -m venv venv
source venv/bin/activate
```

### Install Dependencies

```bash
pip install -r requirements.txt
```

### Configure Environment Variables

Create a file named `.env` inside the backend directory.

Copy the configuration from `.env.example` and add your own Groq API key.

Example:

```env
GROQ_API_KEY=your_groq_api_key
FAST_MODEL=openai/gpt-oss-20b
SMART_MODEL=openai/gpt-oss-120b
```

Replace `your_groq_api_key` with your actual API key.

**Get your API key:** https://console.groq.com/

Important:
- Every team member should configure their own API key.
- Never upload your actual `.env` file to GitHub.
- Keep `.env.example` in the repository as a configuration template.

## 4. Prepare Academic Documents

The application uses academic documents as its knowledge source.

The supported document categories are:

| Category | Description |
|---|---|
| Syllabus | Official university syllabus |
| Notes | Lecture notes and reference materials |
| Papers | Previous university examination question papers |

You can organize documents in the backend as follows:

```text
backend/
└── docs/
    ├── syllabus/
    ├── notes/
    └── papers/
```

For example:

```text
CST401.pdf
CST401_module1.pdf
CST401_2024_MAY.pdf
```

Documents can also be uploaded through the **My Documents** section of the application.

For preloaded PDF collections, use the project's ingestion script to process the documents:

```bash
python ingest.py
```

Run the ingestion process whenever the underlying PDF collection needs to be rebuilt or updated.

**Note:** PDF documents should contain selectable text for reliable extraction. Scanned PDFs may require OCR processing before ingestion.

## 5. Start the Backend Server

From the backend directory, execute:

```bash
python -m uvicorn main:app --reload
```

The backend will run at:

```text
http://localhost:8000
```

To access the FastAPI documentation:

```text
http://localhost:8000/docs
```

The Swagger interface allows you to inspect and test the available API endpoints.

## 6. Frontend Setup

Open a **new terminal** while keeping the backend server running.

Navigate to the frontend directory:

```bash
cd frontend
```

Install the required dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

The frontend will generally be available at:

```text
http://localhost:5173
```

Open this address in your browser to access Exam Prep Q&A.

---

# 🔄 Application Workflow

The application follows a Retrieval-Augmented Generation (RAG) workflow.

1. Students upload their syllabus, notes, and previous examination papers.
2. The backend processes the documents and extracts relevant information.
3. Extracted content is stored and retrieved using ChromaDB.
4. When a student asks a question, the backend identifies the appropriate processing route.
5. Relevant academic information is retrieved from the stored documents.
6. The Groq-powered LLM generates an answer using the retrieved context.
7. The frontend displays the response along with available source references.

### Intelligent Query Routing

A lightweight router determines the appropriate operation based on the user's query.

| Route | Purpose |
|---|---|
| Repeat | Analyze frequently repeated questions |
| Papers | Retrieve matching previous examination questions |
| Syllabus | Retrieve syllabus-related information |
| Answer | Generate academic and viva answers |
| Study Plan | Generate structured study schedules |

The system uses different model configurations for routing and answer generation to balance response quality and efficiency.

### Accurate Question Analysis

Repeated-question analysis uses Python-based processing to group similar questions and calculate their frequency across examinations.

This reduces dependence on LLM-generated counting and makes the analysis more reliable.

---

# 💡 Example Queries

Try the following questions after uploading relevant academic documents:

| Query | Expected Function |
|---|---|
| Which topics repeat most? | Repeated Question Analysis |
| Which Module 3 questions repeat most? | Module-wise Question Analysis |
| Show previous questions on heuristic search. | Past Paper Retrieval |
| What topics are included in Module 2? | Syllabus Retrieval |
| Explain A* search for 7 marks. | AI Study Assistant |
| Give me viva questions on Module 4. | Viva Preparation |
| Create a 5-day study plan for CST401. | Study Plan Generator |

---

# ⚙️ Common Issues and Solutions

| Problem | Possible Solution |
|---|---|
| Backend connection error | Ensure the FastAPI server is running on port 8000. |
| Frontend cannot connect to backend | Check the backend URL configured in the frontend. |
| Subject dropdown is empty | Check whether documents have been processed and the backend is running. |
| Answers show "Not found" | Ensure relevant notes or syllabus documents have been uploaded and processed. |
| No repeated questions found | Check whether sufficient previous examination papers are available. |
| Groq API authentication error | Verify the API key in the backend `.env` file. |
| Model not found error | Check the available model identifiers in Groq documentation. |
| Rate limit error | Wait and retry according to your Groq API usage limits. |
| PDF content is not extracted | Check whether the PDF contains selectable text or requires OCR. |
| Frontend dependency errors | Run `npm install` inside the frontend directory. |

---

# 🔐 Security Notes

- Never commit API keys, passwords, or other sensitive credentials.
- Keep `.env` files excluded from Git.
- Each developer should configure their own local environment variables.
- Do not commit `node_modules`, virtual environments, or generated local database files unless explicitly required.

---

# 👥 Collaboration and Development

This project is maintained collaboratively through GitHub.

To contribute:

1. Clone the shared repository.
2. Create a separate branch for your changes.
3. Implement and test your changes locally.
4. Commit and push your changes.
5. Create a Pull Request for review and merging.

---

# 🎯 Project Objective

Exam Prep Q&A aims to simplify university examination preparation by bringing academic resources, AI-powered learning assistance, repeated-question analysis, personalized study planning, and progress tracking into one integrated platform.

**Study smarter. Prepare better. Perform confidently.** 📚