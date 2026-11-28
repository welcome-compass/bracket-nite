import "server-only";

/** Round and champion emails through Resend. Optional: without RESEND_API_KEY nothing is sent. */
const FROM = process.env.EMAIL_FROM || "Bracket Nite <rounds@bracketnite.com>";
const escape = (value: string) => value.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function notify(to: string[], message: { subject: string; heading: string; body: string; url: string; action: string }) {
  const key = process.env.RESEND_API_KEY;
  const recipients = [...new Set(to)].slice(0, 500);
  if (!key || !recipients.length) return;
  const html = `<div style="background:#e9edf1;padding:28px 12px;font-family:-apple-system,Segoe UI,sans-serif;color:#20324e">
<div style="max-width:480px;margin:auto;background:#fafbf9;border:1px solid #20324e;border-radius:5px;overflow:hidden">
<div style="background:#1d304e;color:#fff;padding:13px 20px;font-size:13px;letter-spacing:.09em;text-transform:uppercase;font-weight:700">Bracket Nite</div>
<div style="padding:26px 20px">
<h1 style="font:700 26px/1.15 Georgia,serif;margin:0 0 12px">${escape(message.heading)}</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 22px;color:#59697e">${escape(message.body)}</p>
<a href="${escape(message.url)}" style="display:inline-block;background:#2859c5;color:#fff;padding:12px 18px;border-radius:5px;font-size:14px;text-decoration:none">${escape(message.action)}</a>
<p style="font-size:12px;line-height:1.6;margin:24px 0 0;color:#59697e">You get these because you host this bracket or asked for round emails. Turn them off on the bracket page.</p>
</div></div></div>`;
  try {
    // One message per person, so nobody sees another player's address.
    for (let i = 0; i < recipients.length; i += 100) {
      const response = await fetch("https://api.resend.com/emails/batch", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(recipients.slice(i, i + 100).map(address => ({ from: FROM, to: [address], subject: message.subject, html }))),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) console.error("Resend", response.status, (await response.text()).slice(0, 300));
    }
  } catch (error) {
    console.error("Resend", error);
  }
}
