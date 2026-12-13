# BriefReady

**Turn a rough website idea into a structured project brief and visual
homepage direction.**

BriefReady is an AI-assisted website-planning platform built for users
who have an idea for a website but may not know how to explain its
requirements clearly. It guides users through a short questionnaire,
uses AI to discover project-specific details, prepares a structured
brief, and generates homepage design references to help users
communicate what they want to build.

> **Project:** Hackathon submission\
> **Team:** Code Alchemists

------------------------------------------------------------------------

## 1. The Problem

Many people know what kind of website they want, but struggle to
communicate the details to a developer or design team.

A request such as *"I want an online clothing store"* does not explain
important details such as:

-   Who the target customers are.
-   What products or services the website should support.
-   Which features are required.
-   What visual style and colour direction fit the brand.
-   Which homepage sections should be included.

Collecting these details manually can take time, and users may not know
which questions they need to answer.

## 2. Our Solution

BriefReady turns an initial idea into a more complete project brief
through a guided, AI-assisted workflow.

1.  The user enters the project name and basic website preferences.
2.  The user selects a website category, visual direction, colours, and
    required homepage sections.
3.  Groq-powered AI analyses the initial answers and generates relevant
    follow-up questions.
4.  The user answers simple multiple-choice questions, with an option to
    provide a custom answer when appropriate.
5.  The application combines the answers into structured project
    requirements.
6.  Gemini is used in the homepage-template generation workflow to
    create visual design references based on the collected requirements.
7.  The user can review the generated references and select a preferred
    direction.
8.  The submission is stored so the admin team can review the project
    brief and manage its status.

The goal is to make requirement gathering easier for users and make the
handoff between a client and a development team clearer.

------------------------------------------------------------------------

## 3. User Workflow

### Step 1 --- Project details

The user starts by providing basic information about the website they
want to build.

The questionnaire includes common details such as:

-   Project name.
-   Website category.
-   Preferred visual direction.
-   Colour preferences.
-   Required homepage sections and features.

### Step 2 --- AI-powered discovery questions

Instead of asking every user a long list of identical questions,
BriefReady uses Groq to generate follow-up questions based on the
project context.

For example, an e-commerce project may need questions about customer
groups, product categories, and shopping features. A restaurant website
may need questions about cuisine, reservations, and online ordering.

Questions are intended to be simple and easy to answer. Where
appropriate, users can choose **Other** and enter a custom answer.

### Step 3 --- Structured project requirements

The application combines the user's basic details and follow-up answers
into a structured set of requirements.

This gives the design-generation workflow clearer context than a short,
vague project description.

### Step 4 --- Homepage design generation

The collected requirements are passed into the Gemini-powered
template-generation workflow.

The purpose is to produce homepage design references that reflect the
user's project requirements and visual preferences.

### Step 5 --- Template review and selection

The user reviews the generated homepage references and selects a design
direction.

### Step 6 --- Submission

The completed brief and related submission information are saved for
later review by the admin team.

------------------------------------------------------------------------

## 4. AI Integrations

### Groq --- Dynamic requirement discovery

Groq is used to analyse the user's initial project details and generate
relevant follow-up questions.

**Why it is used:**

-   Helps avoid asking every user the same long questionnaire.
-   Makes follow-up questions relevant to the selected project category
    and answers.
-   Helps collect details that may be missing from the initial brief.
-   Supports a more conversational and user-friendly
    requirement-gathering experience.

**Example:**

For a clothing e-commerce website, Groq may ask about:

-   Primary customer groups.
-   Clothing categories.
-   Shopping experience.
-   Payment preferences.

For another project category, the questions should change to match that
project's needs.

### Google Gemini --- Homepage template generation

Gemini is integrated into the design-generation workflow.

It receives the collected project requirements and helps generate
homepage design references.

**Purpose:**

-   Use the user's requirements as design context.
-   Generate homepage concepts that match the project direction.
-   Help users and developers discuss the intended visual outcome.

Groq and Gemini have different responsibilities: **Groq helps discover
requirements; Gemini helps generate design references.**

------------------------------------------------------------------------

## 5. Admin Workflow

BriefReady includes an admin dashboard for reviewing user submissions.

The admin workflow supports the project-management side of the
application, including:

-   Viewing submitted project briefs.
-   Reviewing the user's answers and requirements.
-   Inspecting generated design images and selected homepage references
    where available.
-   Tracking submission delivery status.
-   Managing Pending and Delivered states.
-   Viewing dashboard statistics and filtering/searching submissions.

The admin dashboard is intended to give the team a central place to
review what users requested and track the status of each submission.

------------------------------------------------------------------------

## 6. Data Storage and Deployment

### Firebase Firestore

Firestore is used as the persistent database for project submissions.

Submission information can include:

-   Project details and category.
-   Visual preferences and selected sections.
-   AI-generated follow-up questions.
-   User answers.
-   Structured project requirements.
-   Generated-template metadata and selections.
-   Submission timestamps.
-   Delivery status.

Using an external database is important because the backend is deployed
on Render's free service, where local filesystem data should not be
treated as permanent storage.

Large generated image files should be stored using suitable file/object
storage. Firestore should hold the related metadata or URLs rather than
large image binaries.

### Deployment

  -----------------------------------------------------------------------
  Component               Platform                Responsibility
  ----------------------- ----------------------- -----------------------
  Frontend                Vercel                  Hosts the user-facing
                                                  web application

  Backend                 Render                  Hosts the FastAPI API
                                                  and server-side
                                                  integrations

  Database                Firebase Firestore      Stores persistent
                                                  submission data
  -----------------------------------------------------------------------

**Deployment URLs**

-   Frontend: https://briefready-teal-xi.vercel.app
-   Backend: https://briefready-1-av7j.onrender.com

------------------------------------------------------------------------

## 7. Technology Stack

  -----------------------------------------------------------------------
  Technology                          Role in BriefReady
  ----------------------------------- -----------------------------------
  React                               Frontend application and
                                      interactive user experience

  HTML, CSS, JavaScript               Web interface structure, styling,
                                      and client-side behaviour

  Python                              Backend implementation

  FastAPI                             Backend API framework

  Groq                                AI-powered dynamic follow-up
                                      questions

  Google Gemini                       AI-assisted homepage template
                                      generation

  Firebase Firestore                  Persistent submission database

  Vercel                              Frontend deployment

  Render                              Backend deployment

  Git & GitHub                        Source-code version control and
                                      collaboration
  -----------------------------------------------------------------------

> The table describes the technologies used in the project architecture.
> Add any additional libraries or services from the actual project
> dependencies before presenting the final technical documentation.

------------------------------------------------------------------------

## 8. System Architecture

``` text
                    USER
                     |
                     v
          BriefReady React Frontend
                  (Vercel)
                     |
                     v
             FastAPI Backend
                 (Render)
                /        \
               /          \
              v            v
        Groq API       Gemini API
       Dynamic Qs.    Design Generation
              \          /
               \        /
                v      v
          Structured Project Brief
                     |
                     v
             Firebase Firestore
                     |
                     v
              Admin Dashboard
          Review & Delivery Tracking
```

**High-level data flow:**

1.  The frontend collects the user's project details.
2.  The backend sends relevant context to Groq for dynamic questions.
3.  The frontend collects the user's answers.
4.  The backend prepares the structured requirements.
5.  The Gemini integration generates homepage design references.
6.  Submission data is stored in Firestore.
7.  The admin dashboard retrieves and displays the saved submission.

------------------------------------------------------------------------

## 9. Team Code Alchemists

  -----------------------------------------------------------------------
  Team member             Role                    Responsibility
  ----------------------- ----------------------- -----------------------
  **VISHNU VARDHAN B**    Frontend Developer      Frontend interface,
                                                  questionnaire
                                                  experience, and
                                                  user-facing workflow

  **KEVIN CRIS F**        Database                Database design and
                                                  data storage

  **KAMALESHWARAN B**     Backend Developer       Backend development and
                                                  API functionality

  **JOHNEZRA P**            Team Lead --- API       Team coordination and
                          Integration             API integration

-----------------------  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 10. Key Features

-   Guided project requirement collection.
-   AI-generated, project-specific follow-up questions using Groq.
-   Multiple-choice answers and custom responses.
-   Structured project requirements.
-   Gemini-powered homepage design references.
-   Template review and selection.
-   Persistent submission storage using Firebase Firestore.
-   Admin dashboard for submission review.
-   Pending and Delivered status management.
-   Frontend and backend deployed separately.

------------------------------------------------------------------------

## 11. Improvements and Future Work

The following items are proposed or being considered as further
improvements. Their implementation status should be confirmed against
the current code before describing them as completed.

-   **Live generation progress:** Show truthful generation stages and
    individual template states.
-   **Progressive template rendering:** Display each completed template
    as soon as it is ready rather than making users wait for every
    template.
-   **Generation performance:** Identify and safely optimise bottlenecks
    without reducing Gemini output quality.
-   **PDF submission receipt:** Allow users to download a PDF containing
    the details and answers saved in their submitted brief.

------------------------------------------------------------------------

## 12. Why BriefReady?

BriefReady focuses on the gap between having a website idea and
communicating that idea clearly enough to begin design and development.

By combining guided questions, AI-assisted requirement discovery,
structured data, and visual homepage references, the platform aims to
make that first step easier for users and more useful for the team
building the website.

**Team Code Alchemists**\
*From an idea to a brief that's ready to build.*
