# PEP Brands Purchase Order Management

A purchase order workspace for preparing orders and moving them through a clear review process. This milestone provides the Next.js application foundation and landing page; PO workflows, authentication, database storage, and PDF handling are planned for later milestones.

## Prerequisites

- Node.js 20.9 or newer
- npm

## Install

```bash
npm install
```

No environment variables or external services are required to run the landing page. `.env.example` lists names reserved for later milestones; they are not read by this version of the application.

## Local development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To create and run a production build locally:

```bash
npm run build
npm start
```

## Deploy to Vercel

1. Push the project to a Git repository you control.
2. In Vercel, create a project and import that repository.
3. Keep the detected Next.js framework and default build settings (`npm run build`).
4. Deploy. No database, authentication, or environment variables are needed for this milestone.

Vercel can also deploy from the command line with the Vercel CLI: run `vercel` to create/link a project, then `vercel --prod` to deploy. Deployment and publishing are intentionally left to the project owner.

## Current scope

This is the application skeleton only. Database, authentication, PO creation and approval, and PDF extraction are not implemented yet.
