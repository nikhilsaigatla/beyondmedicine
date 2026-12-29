function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!,
  );
}

export function renderPortalEmail(options: {
  name: string;
  title: string;
  body: string;
  link: string;
  preferences: string;
  unsubscribe: string;
}) {
  const { name, title, body, link, preferences, unsubscribe } = options;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;background:#eef5f4;font-family:Arial,sans-serif;color:#142d33"><table role="presentation" style="width:100%;padding:28px 12px"><tr><td align="center"><table role="presentation" style="width:100%;max-width:600px;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="padding:26px 30px;background:#08252c;color:#c4e6ec;font-size:21px;font-weight:bold">Beyond Medicine</td></tr><tr><td style="padding:30px"><h1 style="font-size:23px;margin:0 0 22px">${escapeHtml(title)}</h1><p>Hi ${escapeHtml(name)},</p><p style="line-height:1.7;white-space:pre-wrap">${escapeHtml(body)}</p><p style="margin:28px 0"><a href="${escapeHtml(link)}" style="display:inline-block;background:#a3d2df;color:#08252c;text-decoration:none;padding:14px 22px;border-radius:8px;font-weight:bold">Open member portal</a></p><p style="font-size:12px;color:#52656b">A member update from Beyond Medicine. Sign in to view private details.</p></td></tr><tr><td style="padding:20px 30px;border-top:1px solid #dce7e6;font-size:12px;color:#52656b"><a href="${escapeHtml(preferences)}" style="color:#315e69">Notification preferences</a> &nbsp;·&nbsp; <a href="${escapeHtml(unsubscribe)}" style="color:#315e69">Unsubscribe from portal emails</a></td></tr></table></td></tr></table></body></html>`;
}
