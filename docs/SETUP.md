# Setting up the live site

Everything here is typed into the provider's own page. Never put a password or key in the code, in GitHub, or in a chat.

## 1. Database (Supabase, free)

1. Sign in at https://supabase.com and make a new project. Pick the region closest to your Render service (Supabase Ireland goes with Render Frankfurt). Save the database password it asks for.
2. Press **Connect**, choose **Session pooler**, and copy the address. It looks like `postgresql://postgres.abc:[YOUR-PASSWORD]@aws-0-region.pooler.supabase.com:5432/postgres`.
3. Put your password in place of `[YOUR-PASSWORD]`. If it has symbols such as `@` or `#`, make a new password of letters and numbers only.

To make the tables now, open **SQL Editor** in Supabase, paste all of [`supabase.sql`](supabase.sql) and press **Run**. If you skip this, the app makes the same tables on its first start. They are closed to Supabase's public web API, so the publishable key can read nothing.

Only people's data is stored: accounts, predictions and points, chat, leagues, alerts and settings. The simulated matches stay in the server's memory. After a restart they begin again, and an over that was still open for calls is cancelled with no points. With `REDIS_URL` set (several servers) the matches are stored too, because the servers share them.

Moving from another database? Put both addresses in `.env.local` as `OLD_DATABASE_URL` and `NEW_DATABASE_URL`, then run `npm run db:copy`. It copies people's data only and does not change the old database. Do this before `DATABASE_URL` points at the new one.

## 2. Google sign-in

1. Open https://console.cloud.google.com and make a project.
2. Go to **Google Auth Platform**. Fill in the app name and your email, and choose **External**.
3. Under **Clients**, press **Create client** and choose **Web application**.
4. Under **Authorized JavaScript origins**, add your site's address with no slash at the end, such as `https://krikbuzz-tawfeeq-sq2t.onrender.com`. For local work also add `http://localhost` and `http://localhost:8080`.
5. Copy the **Client ID**. The client secret is not used.

That is enough: Google lets anyone sign in while the app is in **Testing**, because Krikbuzz asks only for name and email (https://support.google.com/cloud/answer/15549945).

To publish it anyway once the site is live: under **Branding**, set the home page to `https://krikbuzz-tawfeeq-sq2t.onrender.com` and the privacy policy to `https://krikbuzz-tawfeeq-sq2t.onrender.com/privacy`, add `krikbuzz-tawfeeq-sq2t.onrender.com` under **Authorized domains**, save, then press **Publish app** under **Audience**.

## 3. Password reset emails (Brevo, optional)

1. Sign up at https://www.brevo.com.
2. Add your address under **Senders** and enter the code it emails you.
3. Under **SMTP & API**, make an **API key**.

The free plan sends 300 emails a day. With a Gmail sender address Brevo swaps in one of its own, so some emails may land in spam. A domain you own fixes that.

## 4. Render

In your service, open **Environment** and set:

| Key | Value |
|---|---|
| `DATABASE_URL` | the address from step 1 |
| `GOOGLE_CLIENT_ID` | the client ID from step 2 |
| `CONTACT_EMAIL` | an address you are happy to show in public, on the privacy page |
| `ADMIN_EMAIL` | your email |
| `ADMIN_PASSWORD` | a new one, 12 characters or more |
| `JWT_SECRET` | keep the one there, or press **Generate** |
| `BREVO_API_KEY`, `MAIL_FROM` | from step 3, if you did it |
| `CRICKET_API_KEY` | from cricketdata.org, for real matches |

Save and let it deploy. Without your own `ADMIN_PASSWORD` the admin login stays closed.

## 5. GitHub

Nothing to do while the site is at https://krikbuzz-tawfeeq-sq2t.onrender.com. A job opens it every 14 minutes so the free plan does not put it to sleep. If the address changes, add the new one as `SITE_URL` under **Settings, Secrets and variables, Actions, Variables**.

## Check it

- `https://krikbuzz-tawfeeq-sq2t.onrender.com/api/health/details` shows `"db":"pg"`, and `"google":true`.
- Sign in with Google, call an over, then restart the service on Render. Your points should still be there.
