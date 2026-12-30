# SplitZy

**Every Split, Sorted.** Expense sharing for hostel rooms, mess tables, trips and clubs, built for IIT Roorkee students.

**Live app:** https://splitzy-rho-khaki.vercel.app

## Features
- Email sign-up and login
- Groups with email invitations to registered users (accept or decline), admin and member roles, leaving a group
- Expenses split equally, by exact amounts or by percentage, with history and deletion
- Group balances and simplified settle-up suggestions
- Payments recorded as pending until the receiver confirms
- Dashboard with spending charts, responsive on phones

## Tech stack
React, TypeScript, Vite, Tailwind CSS, Recharts, Lucide icons and Supabase (PostgreSQL, Auth, Row Level Security).

## How it works
- **Security:** Row Level Security limits reads to your own groups. Expenses, payments and memberships are written through database functions that check permissions.
- **Atomic saves:** an expense and its shares are saved in one transaction.
- **Rounding:** leftover paise are distributed so shares add up to the total.
- **Balance:** amount paid - your shares + confirmed payments sent - confirmed payments received.
- **Settle-up:** a greedy method matches the largest debtor with the largest creditor. It needs at most n-1 payments, though not always the fewest possible.

## Run locally
1. Create a Supabase project, enable email authentication and run `database/setup.sql` in the SQL Editor.
2. Create `.env.local` with your project's values:

```
VITE_SUPABASE_ANON_KEY=
VITE_SUPABASE_URL=
```

3. Install and start:

```
npm install
npm run dev
```

## Limitations
- Payments are only recorded; no money moves.
- Invitations appear inside the app; no email is sent.
- Expenses cannot be edited, only deleted and added again.
