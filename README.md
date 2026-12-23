# AIS Lucky Number

Web admin starter for managing AIS Shop lucky-number inventory.

## Features
- Branch, number name, phone number, package starting price, contract duration, selling price.
- Monthly inventory batches with effective/expiry dates.
- Automatic expiry by date (records are archived/hidden, not physically deleted).
- CSV import/export and demo template.
- Supabase Row Level Security-ready schema.

## Setup
1. Create a Supabase project in `ap-southeast-1`.
2. Run `supabase/migrations/202612230001_initial_schema.sql` in Supabase SQL Editor.
3. Configure `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `src/config.js`.
4. Serve `index.html` using a static web server.

Never put a service-role key or database password in browser code.

## Demo
Open `index.html`. The app runs in demo mode using browser local storage until Supabase credentials are configured.
