// Sends the password reset email through Brevo's HTTPS API. (Render's free plan blocks the
// SMTP ports, so an ordinary mail server login would not work there.)
export function createMailer({ apiKey, from, fetchImpl = fetch }) {
  return {
    enabled: !!(apiKey && from),
    async send({ to, subject, text, html }) {
      const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { name: 'Krikbuzz Live', email: from }, to: [{ email: to }], subject, textContent: text, ...(html ? { htmlContent: html } : {}) }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`mail provider answered HTTP ${res.status}`);
    },
  };
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** The sign-up code email: logo, the code in large type, how long it lasts. Tables and inline
 * styles only, because that is what every mail app draws the same way. */
export function codeEmail({ name, code, siteUrl }) {
  const logo = siteUrl ? `<img src="${esc(siteUrl)}/brand/logo-email.png" width="200" height="60" alt="Krikbuzz" style="display:block;border:0;height:auto;max-width:200px">` : '<b style="font-size:22px;color:#111a2c">Krikbuzz</b>';
  const digits = [...code].map((d) => `<td style="width:44px;height:56px;background:#111a2c;color:#ffffff;font:700 28px/56px Arial,Helvetica,sans-serif;text-align:center;border-radius:8px">${d}</td><td style="width:6px"></td>`).join('');
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#edf0f4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#edf0f4;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:14px;border:1px solid #dfe3ea">
<tr><td style="padding:28px 32px 8px">${logo}</td></tr>
<tr><td style="padding:12px 32px 0;font:700 22px/30px Arial,Helvetica,sans-serif;color:#111a2c">Your sign-up code</td></tr>
<tr><td style="padding:8px 32px 20px;font:15px/23px Arial,Helvetica,sans-serif;color:#46516a">Hi ${esc(name)}, enter this code in Krikbuzz to finish making your account.</td></tr>
<tr><td style="padding:0 32px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>${digits}</tr></table></td></tr>
<tr><td style="padding:20px 32px 28px;font:14px/21px Arial,Helvetica,sans-serif;color:#46516a">It works for 10 minutes. If you didn't make a Krikbuzz account, ignore this email and nothing happens.</td></tr>
<tr><td style="padding:16px 32px;border-top:1px solid #edf0f4;font:12px/18px Arial,Helvetica,sans-serif;color:#7a8499">Krikbuzz Live${siteUrl ? ` &middot; <a href="${esc(siteUrl)}" style="color:#c4410f">${esc(siteUrl.replace(/^https?:\/\//, ''))}</a>` : ''}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `Hi ${name},\n\nYour Krikbuzz sign-up code is ${code}. It works for 10 minutes.\n\nIf you didn't make a Krikbuzz account, ignore this email.`;
  return { subject: `${code} is your Krikbuzz code`, html, text };
}
