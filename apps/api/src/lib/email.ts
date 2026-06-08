import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../env.js';

interface MagicLinkArgs {
  to: string;
  url: string;
  mode: 'login' | 'signup';
}

/**
 * Email sender with three providers:
 *   - `ethereal` (dev default) - auto-generates a free SMTP test account on
 *     first send, prints a preview URL where the rendered email is viewable.
 *     Real SMTP, real send, no real inbox - zero config required.
 *   - `resend`  - production HTTP API. Needs RESEND_API_KEY.
 *   - `console` - logs to stdout. Last-resort fallback.
 */

let etherealTransporter: Transporter | null = null;
let etherealPromise: Promise<Transporter> | null = null;

async function getEthereal(): Promise<Transporter> {
  if (etherealTransporter) return etherealTransporter;
  if (etherealPromise) return etherealPromise;
  etherealPromise = (async () => {
    const account = await nodemailer.createTestAccount();
    console.log('\n[email] Ethereal dev account created (visible only to you):');
    console.log(`[email]   User: ${account.user}`);
    console.log(`[email]   View sent emails at https://ethereal.email/messages`);
    console.log('[email]   (Each magic-link email below will also print a direct preview URL.)\n');
    etherealTransporter = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: account.user, pass: account.pass },
    });
    return etherealTransporter;
  })();
  return etherealPromise;
}

function buildSubject(mode: 'login' | 'signup') {
  return mode === 'signup'
    ? 'Finish creating your TypeReal account'
    : 'Sign in to TypeReal';
}

function buildPreheader(mode: 'login' | 'signup') {
  return mode === 'signup'
    ? 'Your TypeReal account setup link expires in 10 minutes.'
    : 'Your TypeReal sign-in link expires in 10 minutes.';
}

function buildText(url: string, mode: 'login' | 'signup') {
  const action = mode === 'signup'
    ? 'finish creating your TypeReal account'
    : 'sign in to TypeReal';

  return [
    `Use this link to ${action}:`,
    '',
    url,
    '',
    'This link expires in 10 minutes.',
    "If you didn't request this, you can ignore this email.",
  ].join('\n');
}

function buildHtml(url: string, mode: 'login' | 'signup') {
  const escapedUrl = escapeHtml(url);
  const action = mode === 'signup'
    ? 'Finish setup'
    : 'Sign in';
  const title = mode === 'signup'
    ? 'Finish creating your account.'
    : 'Your sign-in link is ready.';
  const sub = mode === 'signup'
    ? 'One click opens TypeReal and creates your session.'
    : 'One click opens TypeReal and signs you in.';
  const preheader = buildPreheader(mode);

  return `
<!doctype html>
<html lang="en">
  <head>
    <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(buildSubject(mode))}</title>
  </head>
  <body style="margin:0;padding:0;background:#0c0c0d;color:#e8e8ea;font-family:Inter,Segoe UI,Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">
      ${escapeHtml(preheader)}
    </div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0c0c0d;margin:0;padding:0;">
      <tr>
        <td align="center" style="padding:36px 18px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;border-collapse:separate;border-spacing:0;">
            <tr>
              <td style="padding:0 0 14px 0;">
                <table role="presentation" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="width:12px;height:12px;background:#e8e8ea;border-radius:3px;box-shadow:inset 0 -1px 0 rgba(0,0,0,0.35);"></td>
                    <td style="padding-left:10px;color:#e8e8ea;font-size:15px;font-weight:600;letter-spacing:-0.01em;">TypeReal</td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td style="background:#131316;border:1px solid #25252c;border-radius:8px;padding:0;box-shadow:inset 0 1px 0 rgba(255,255,255,0.035), inset 0 0 0 1px #25252c;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                  <tr>
                    <td style="padding:28px 28px 8px 28px;">
                      <div style="font-family:'JetBrains Mono','SFMono-Regular',Consolas,monospace;font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#8a8a92;">
                        magic link
                      </div>
                      <h1 style="margin:10px 0 0 0;color:#e8e8ea;font-size:38px;line-height:0.98;font-weight:600;letter-spacing:-0.035em;">
                        ${escapeHtml(title)}
                      </h1>
                      <p style="margin:14px 0 0 0;color:#8a8a92;font-size:15px;line-height:1.6;">
                        ${escapeHtml(sub)} The link is single-use and expires in <strong style="color:#e8e8ea;font-weight:600;">10 minutes</strong>.
                      </p>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:22px 28px 8px 28px;">
                      <a href="${escapedUrl}" style="display:inline-block;background:#d97757;color:#0c0c0d;text-decoration:none;font-size:14px;font-weight:700;line-height:1;border-radius:5px;padding:13px 18px;box-shadow:inset 0 1px 0 rgba(255,255,255,0.16), inset 0 -1px 0 rgba(0,0,0,0.25);">
                        ${escapeHtml(action)} &rarr;
                      </a>
                    </td>
                  </tr>

                  <tr>
                    <td style="padding:16px 28px 26px 28px;">
                      <div style="background:#1a1a1f;border:1px solid #25252c;border-radius:5px;padding:12px 14px;box-shadow:inset 0 1px 2px rgba(0,0,0,0.45), inset 0 -1px 0 rgba(255,255,255,0.02);">
                        <div style="font-family:'JetBrains Mono','SFMono-Regular',Consolas,monospace;font-size:10px;letter-spacing:0.06em;text-transform:uppercase;color:#44444a;margin-bottom:7px;">
                          fallback link
                        </div>
                        <a href="${escapedUrl}" style="font-family:'JetBrains Mono','SFMono-Regular',Consolas,monospace;color:#8a8a92;font-size:12px;line-height:1.5;word-break:break-all;text-decoration:none;">
                          ${escapedUrl}
                        </a>
                      </div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <tr>
              <td style="padding:14px 2px 0 2px;color:#44444a;font-size:12px;line-height:1.55;">
                If you did not request this, you can ignore the email. No password was changed.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
  `;
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function sendMagicLink({ to, url, mode }: MagicLinkArgs) {
  const subject = buildSubject(mode);
  const html = buildHtml(url, mode);
  const text = buildText(url, mode);

  // --- Resend (prod-ready HTTP API) -----------------------------------
  if (env.EMAIL_PROVIDER === 'resend' && env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        // Verified sending domain - can deliver to any recipient now.
        from: 'TypeReal <auth@updates.typereal.coehemang.dev>',
        to,
        subject,
        html,
        text,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Resend send failed (${res.status}): ${text}`);
    }
    console.log(`[email] Resend → ${to}`);
    return;
  }

  // --- Console (last-resort fallback) ---------------------------------
  if (env.EMAIL_PROVIDER === 'console') {
    console.log('\n[email] -----------------------------');
    console.log(`[email] To: ${to}`);
    console.log(`[email] Subject: ${subject}`);
    console.log(`[email] Magic link: ${url}`);
    console.log('[email] (expires in 10 minutes)');
    console.log('[email] -----------------------------\n');
    return;
  }

  // --- Ethereal (dev default - real SMTP, free preview inbox) --------
  try {
    const transporter = await getEthereal();
    const info = await transporter.sendMail({
      from: '"TypeReal" <noreply@typereal.dev>',
      to,
      subject,
      html,
      text,
    });
    const preview = nodemailer.getTestMessageUrl(info);
    console.log(`\n[email] → ${to}`);
    console.log(`[email]   Subject: ${subject}`);
    console.log(`[email]   Preview: ${preview}\n`);
  } catch (err) {
    console.error('[email] Ethereal send failed; falling back to console output', err);
    console.log(`\n[email] → ${to}`);
    console.log(`[email]   Subject: ${subject}`);
    console.log(`[email]   Magic link: ${url}`);
    console.log('[email]   Preview: unavailable (ethereal fallback)\n');
  }
}
