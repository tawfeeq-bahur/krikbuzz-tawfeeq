// What Krikbuzz keeps and who sees it. Google asks for this page before it opens
// "Continue with Google" to everyone. Keep it true: change it with the code.
import { useConfig } from '../hooks/useConfig.js';
import { PageHeader } from '../components/ui.jsx';

export default function Privacy() {
  const { contactEmail } = useConfig();
  const contact = contactEmail ? <>write to <a href={`mailto:${contactEmail}`}>{contactEmail}</a></> : <>write to the support address shown on the Google sign-in screen</>;
  return (
    <div className="page page--narrow">
      <PageHeader title="Privacy policy" />
      <article className="prv">
        <div className="pdx prv__intro">
  <p>Krikbuzz Live is a cricket scores, prediction and fan chat site. You can follow matches without giving us anything. This page covers what we keep when you do more. Last changed 25 December 2026.</p>
        </div>
        <section className="pdx">
          <h2>What we keep</h2>
          <ul>
            <li><b>To play in the simulator:</b> the name you type.</li>
            <li><b>With an email account:</b> your name, your email address and a scrambled form of your password that cannot be read back. We email a 6-digit code once to check the address is yours, and keep only a scrambled copy of it for 10 minutes.</li>
            <li><b>With Google:</b> your name, your email address and the account number Google gives us for you. We never see your Google password, and we cannot open your Gmail, Drive or contacts.</li>
            <li><b>As you use it:</b> your predictions and points, chat messages, leagues, followed teams and alert choices.</li>
            <li><b>If you turn on phone alerts:</b> the address your browser gives us for sending them.</li>
          </ul>
        </section>
        <section className="pdx">
          <h2>What we use it for</h2>
          <p>We use it to sign you in, keep your points, run the leaderboard and chat, and send the alerts you asked for. We use your Google details only to sign you in. We do not sell your data, and we show no ads.</p>
        </section>
        <section className="pdx">
          <h2>What other fans see</h2>
          <p>Your name, points and chat messages are public. Your email address is not.</p>
        </section>
        <section className="pdx">
          <h2>Companies that handle it for us</h2>
          <ul>
            <li>Render runs the site and Supabase holds the database.</li>
            <li>Google runs the “Continue with Google” button, which loads when you open the sign-in box.</li>
            <li>Brevo sends the sign-up code and password reset emails.</li>
            <li>Chat messages and questions to Ask Krik may be checked or answered by an AI service. We send it the text, without your name or email.</li>
            <li>Your browser’s own alert service delivers phone alerts.</li>
          </ul>
        </section>
        <section className="pdx">
          <h2>On your device</h2>
          <p>We use no advertising or tracking cookies. Your browser stores your sign-in, settings and recent scores so the site opens quickly. Signing out removes the sign-in. We use your network address to stop password guessing and spam.</p>
        </section>
        <section className="pdx">
          <h2>Seeing or deleting your data</h2>
          <p>To get a copy of your data or have your account deleted, {contact}. You can also remove Krikbuzz from the connected apps in your Google account at any time.</p>
        </section>
      </article>
    </div>
  );
}
