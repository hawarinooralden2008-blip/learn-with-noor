// Supabase Edge Function: trial-email
// Paste this in Supabase Dashboard → Edge Functions → New function, name it exactly: trial-email
// Then add two secrets in Edge Functions → Secrets:
//   RESEND_API_KEY = your Resend key
//   RESEND_FROM    = onboarding@resend.dev   (until a domain is verified, then no-reply@yourdomain)
// Deploy, then the gift calls it right after claim_trial_code succeeds.

const RESEND_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("RESEND_FROM") ?? "onboarding@resend.dev";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function out(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return out({ ok: false, error: "method" }, 405);
  if (!RESEND_KEY) return out({ ok: false, error: "no_key" }, 500);

  const { email, name, trial_ends_at } = await req.json().catch(() => ({}));
  if (!email || typeof email !== "string" || !email.includes("@")) {
    return out({ ok: false, error: "no_email" }, 400);
  }

  let when = "";
  try {
    when = new Date(trial_ends_at).toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
  } catch (_e) {
    when = "";
  }

  const who = (name || "").toString().trim();
  const html = `
  <div dir="rtl" style="font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;background:#fff7e8;padding:24px;border-radius:16px;color:#2a1d14">
    <div style="font-size:22px;font-weight:900;margin-bottom:12px">Learn with Noor 🍿</div>
    <p style="font-size:16px;line-height:1.9;margin:0 0 10px">أهلاً ${who ? who : "بيك"}،</p>
    <p style="font-size:16px;line-height:1.9;margin:0 0 10px">
      تجربتك اتفعلت${when ? `، وشغالة لحد <b>${when}</b>` : ""}. كل كلمات الموقع مفتوحة لك الفترة دي.
    </p>
    <p style="font-size:16px;line-height:1.9;margin:0 0 16px">
      ابدأ من هنا: افتح الموقع، دوس على أي كلمة تسمع نطقها، والكلمة اللي عليها اسم فيلم دوس «🎬 شوف المشهد».
    </p>
    <a href="https://hawarinooralden2008-blip.github.io/learn-with-noor/" style="display:inline-block;background:#ff7b00;color:#fff;font-weight:800;text-decoration:none;padding:12px 20px;border-radius:999px">افتح الموقع</a>
    <p style="font-size:13px;color:#6b5544;margin-top:18px">لو مش لاقي كلمة، ابعتلنا من «مش لاقي كلمة؟» جوه صفحتك.</p>
  </div>`;

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: FROM,
      to: [email],
      subject: "تجربتك في Learn with Noor اتفعلت",
      html,
    }),
  });
  const text = await r.text();
  return out({ ok: r.ok, status: r.status, body: text.slice(0, 400) }, r.ok ? 200 : 502);
});
