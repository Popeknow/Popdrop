# PopeBrainn

A visual bookmark & second-brain app built with React, TypeScript, Vite, Tailwind CSS and Lucide icons.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Features

- LocalStorage persistence (`popebrainn-v1`)
- Five starter collections with realistic sample content
- Create boards and save links, notes, tasks, images and files
- Real-time global search (`Ctrl/Cmd + K`)
- Quick filters by content type
- Interactive checklist and progress indicators
- Archive, trash and restore boards
- Drag & drop files into a board, plus file picker
- Responsive desktop and mobile layouts

## Data layer

The UI reads and writes through a small `readData` / `useEffect` persistence boundary in `src/App.tsx`. Replace this boundary with a repository/service layer for Supabase or Firebase without changing the board and item UI model. Types are in `src/types.ts`.

## Notes

- Uploaded files are stored as data URLs in LocalStorage. This is suitable for a prototype and small files; for production, upload binary assets to Supabase Storage or Firebase Storage and persist their URLs.
- Sample cover imagery uses remote Unsplash image URLs.
