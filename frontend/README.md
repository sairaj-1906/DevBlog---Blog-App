# DevBlog frontend

React 19 client for DevBlog, built with Vite and Bootstrap. It connects to the Django REST API and includes browsing, search and filters, post details, registration and login, profile editing, author writing tools, comments, likes, and staff dashboards. The light/dark theme choice is stored in the browser.

## Setup (Windows PowerShell)

From this directory:

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`. Start the Django API separately at `http://127.0.0.1:8000`.

By default, the frontend calls `http://127.0.0.1:8000/api`. To point it at a different API, create `.env.local` in this directory:

```text
VITE_API_URL=http://127.0.0.1:8000/api
```

The local `.env.local` file is ignored by Git. Django's development CORS settings allow the Vite origins `http://localhost:5173` and `http://127.0.0.1:5173`.

## Available scripts

```powershell
npm run dev      # Start the Vite development server
npm run build    # Create a production build in dist/
npm run preview  # Preview the production build locally
npm run lint     # Run ESLint
```

See the [root README](../README.md) for full-stack setup, API routes, database configuration, and demo data instructions.
