# Supabase Course — Starter Project for Part 3 (Authentication and RLS)

This is the starter project for **Part 3** of the self-directed learning
worksheet ("Authentication and RLS with User-Based Policies"). It matches the
Task Manager app built in the video *Supabase Full Course 2025 | Become a
Supabase Pro in 1.5 Hours* (PedroTech), from around 43:00 to 1:04:00.

**All the code for Part 3 is already written.** You do not need to change any
code. This project includes:

- A sign-up / sign-in screen (`src/components/Auth.tsx`)
- A check for whether a user is signed in, plus a Sign Out button (`src/App.tsx`)
- The task manager with create, read, update, and delete
  (`src/components/TaskManager.tsx`). When you add a task, the signed-in
  user's email is saved with it.

Keep using the same Supabase project and the same `tasks` table from Part 2.

## Setup

Unzip this project to a **new** folder, then open that folder in VS Code
(**File > Open Folder**). Use VS Code's built-in terminal
(**Terminal > New Terminal**) to run the commands below.

1. Install dependencies:
   ```bash
   npm install
   ```
   You may see a message like `2 vulnerabilities (1 moderate, 1 high)`.
   This is normal and can be ignored. **Do not** run `npm audit fix --force`.

2. Copy the `.env` file from your Part 2 project folder into this folder.
   (Or create it again: copy `.env.example` to `.env` and fill in your own
   Project URL and publishable key, as in Part 2.)

3. In the Supabase Table Editor, add a column named `email` (type: text) to
   your `tasks` table. Adding a task will fail without this column.

4. In the Supabase dashboard, go to **Authentication** and open the settings
   for the **Email** sign-in provider. If **Confirm email** is on, you must
   click the link in the confirmation email before you can sign in. For this
   exercise, you may turn it off.

5. Start the dev server:
   ```bash
   npm run dev
   ```
   Open the local address shown in the terminal (usually
   `http://localhost:5173`). You should see a Sign In screen.

## Notes

- If sign-up or sign-in fails, the error message is shown below the form
  (and also in the browser console, F12).
- Row Level Security (RLS) policies are set up in your Supabase project, not
  in this code. Follow the worksheet questions to add them.
- Do not upload your `.env` file anywhere. It is already excluded via
  `.gitignore`.
