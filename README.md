# 🎓 Parent Communication Portal

An AI-powered Parent Communication Portal designed to improve communication between parents, teachers, and educational institutions through a centralized platform. The system provides real-time academic updates, intelligent recommendations, and secure role-based access for Parents, Teachers, and Administrators.

---

## 📖 Project Overview

The Parent Communication Portal is a full-stack web application that enables seamless communication between educational institutions and parents. It provides a centralized platform for monitoring student performance, attendance, assignments, examinations, notifications, and fee reminders.
live demo https://parent-communication-frontend-knav.vercel.app/login

The backend incorporates Artificial Intelligence using Retrieval-Augmented Generation (RAG), LangChain, LangGraph, and Ollama to deliver context-aware academic assistance and intelligent recommendations.

---

## ✨ Features

### 👨‍👩‍👧 Parent Portal

- Student Dashboard
- Attendance Tracking
- Marks & Results
- Assignments
- Examination Schedule
- Fee Reminders
- Student Behaviour Reports
- Emergency Notifications
- Parent-Teacher Meeting Booking
- AI Assistant

### 👨‍🏫 Teacher Portal

- Student Attendance Management
- Marks Upload
- Assignment Management
- Examination Management
- Behaviour Reports
- Event Management
- Notifications
- PTM Scheduling

### 👨‍💼 Administrator Portal

- User Management
- Student Management
- Teacher Management
- Parent Management
- Academic Record Management
- Event Management
- Notification Management
- System Configuration
- Dashboard Analytics

---

# 🤖 AI Features

- Retrieval-Augmented Generation (RAG)
- LangChain Integration
- LangGraph Workflow
- Ollama LLM Integration
- Embedding-based Student Information Retrieval
- AI-powered Recommendation Engine
- Intelligent Parent Communication Support

---

# 🛠 Technology Stack

## Frontend

- React.js
- TypeScript
- Vite
- Tailwind CSS
- Shadcn UI
- React Router
- Axios

## Backend

- Node.js
- Express.js
- TypeScript
- PostgreSQL
- Prisma ORM
- Better Auth
- Zod Validation

## AI Technologies

- LangChain
- LangGraph
- Ollama
- RAG Pipeline
- Embedding Models

## Tools

- Git
- GitHub
- VS Code
- Postman
- Biome

---

# 📂 Project Structure

```
Parent Communication Portal
│
├── frontend
│   ├── src
│   ├── public
│   ├── package.json
│   └── ...
│
├── backend
│   ├── src
│   ├── prisma
│   ├── uploads
│   ├── package.json
│   └── ...
│
└── README.md
```

---

# 🔒 Authentication

- Better Auth
- Session Management
- Role-Based Access Control
- Secure API Authentication

---

# ⚙ Backend Architecture

The backend follows a modular feature-based architecture where each module owns its routes, controllers, services, validation, and database operations.

```
Client
   │
   ▼
Express Routes
   │
Middleware
   │
Controllers
   │
Services
   │
Prisma ORM
   │
PostgreSQL Database
```

For AI-powered requests:

```
Frontend
    │
Backend API
    │
LangChain
    │
LangGraph
    │
Embedding Model
    │
Vector Search
    │
Ollama LLM
    │
Response
```

---

# 🚀 Installation

## Clone Repository

```bash
git clone https://github.com/priya12015/shanmukha-priya-parent-communication.git
```

---

## Frontend

```bash
cd frontend

pnpm install

pnpm dev
```

---

## Backend

```bash
cd backend

pnpm install

pnpm prisma generate

pnpm prisma migrate dev

pnpm dev
```

---

# 📸 Screenshots

### Login Page

*(Add Screenshot)*

### Parent Dashboard

*(Add Screenshot)*

### Teacher Dashboard

*(Add Screenshot)*

### Administrator Dashboard

*(Add Screenshot)*

### AI Assistant

*(Add Screenshot)*

---

# 🔮 Future Enhancements

- Mobile Application
- AI-based Student Performance Prediction
- Voice-enabled AI Assistant
- Multi-language Support
- Parent Mobile Notifications
- Learning Analytics Dashboard
- Calendar Integration
- Advanced Reporting

---

# 👥 Team

Developed as part of an internship project.

---

# 📄 License

This project was developed for educational and internship purposes.
