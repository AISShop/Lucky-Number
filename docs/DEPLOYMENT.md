# AIS Lucky Number

Central AIS Shop lucky-number inventory with location-based accounts.

## Implemented application structure
- Supabase Auth password login using Location code as the username.
- One System Owner account (app metadata role = owner).
- Owner-only Location creation, edit, activation/deactivation, password reset, and deletion.
- Branch users can search inventory across all locations.
- Branch users can insert/update/delete only their own Location's inventory.
- CSV import/export and monthly expiry fields.
- Expired numbers are treated as archived; historical records are retained.

## Deployment target
Supabase project: `lzoovqniexazdipseift` (Singapore / ap-southeast-1)

The Supabase connector currently does not have permission to this project. The migration and Edge Function are committed, but have **not** been applied/deployed, and the app cannot be tested against the live database until the project is connected.

## Required setup (one-time)
1. Apply `supabase/migrations/202612230001_initial_schema.sql`.
2. Apply `supabase/migrations/202612230002_locations_auth_rls.sql`.
3. In Supabase Auth, create the first Owner user with email `owner@lucky.ais-shop.local` and a strong password.
4. Set that user's `raw_app_meta_data` to include `{"role":"owner"}` (use the SQL below, replacing the UUID):
   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"owner"}'::jsonb
   where id = '<OWNER_AUTH_USER_UUID>';
   ```
5. Deploy `supabase/functions/manage-location/index.ts` as Edge Function `manage-location`. Keep JWT verification enabled. Supabase supplies the server-side service role key; never put it in browser code.
6. Set the project URL and publishable key in `src/config.js`. Use only an `sb_publishable_...` key (or legacy anon key); never use a service-role or secret key.
7. Host the repository as a static site (for example GitHub Pages) and test Owner login, create Location, branch login, cross-location search, own-location edit, password change, Location delete, and inventory retention.

## Username convention
- Owner: `owner`
- Branch: Location code, e.g. `PKT001`
- Internal Auth email alias: `<location-code-lowercase>@lucky.ais-shop.local`

Default passwords must be at least 10 characters. Give each Location a unique initial password and ask staff to change it at first login.

## Important deletion behavior
Deleting a Location removes its Auth account and profile, detaches its number records from that Location, and preserves the records as historical inventory with their branch text. It does not physically delete the number records.
