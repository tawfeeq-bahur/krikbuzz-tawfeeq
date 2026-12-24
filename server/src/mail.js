// Sends the password reset email through Brevo's HTTPS API. (Render's free plan blocks the
// SMTP ports, so an ordinary mail server login would not work there.)
export function createMailer({ apiKey, from, fetchImpl = fetch }) {
  return {
    enabled: !!(apiKey && from),
    async send({ to, subject, text }) {
      const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ sender: { name: 'Krikbuzz Live', email: from }, to: [{ email: to }], subject, textContent: text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`mail provider answered HTTP ${res.status}`);
    },
  };
}
