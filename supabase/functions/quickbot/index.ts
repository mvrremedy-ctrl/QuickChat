// QuickChat QuickBot — authenticated Gemini proxy.
// Deploy as the Supabase Edge Function named "quickbot".
// Required Supabase secret: GEMINI_API_KEY
import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!supabaseUrl || !anonKey || !geminiKey) {
    return json({ error: "QuickBot is not configured on the server yet." }, 500);
  }

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) {
    return json({ error: "Please sign in to use QuickBot." }, 401);
  }

  // Verify the caller's access token with Supabase Auth before using Gemini.
  let authResponse: Response;
  try {
    authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: authorization },
    });
  } catch (error) {
    console.error("Supabase Auth verification request failed:", error);
    return json({ error: "QuickBot cannot reach Supabase Auth right now. Check the Supabase project URL and network." }, 502);
  }
  if (!authResponse.ok) return json({ error: "Your session is invalid or expired. Please sign in again." }, 401);

  let body: { messages?: Array<{ role?: string; content?: string }> };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Request body must be valid JSON." }, 400);
  }

  const incoming = Array.isArray(body.messages) ? body.messages : [];
  const messages = incoming.slice(-12).flatMap((item) => {
    if (!item || typeof item.content !== "string") return [];
    const text = item.content.trim().slice(0, 3000);
    if (!text) return [];
    return [{ role: item.role === "model" ? "model" : "user", parts: [{ text }] }];
  });
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return json({ error: "Send a message to QuickBot first." }, 400);
  }

  let geminiResponse: Response;
  try {
    geminiResponse = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": geminiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{
            text: "You are QuickBot, the friendly AI assistant inside QuickChat. Be helpful, clear, and concise. Support English and Khmer. Never claim to be a human. Do not ask users to share passwords, API keys, or private credentials.",
          }],
        },
        contents: messages,
        generationConfig: { temperature: 0.7, maxOutputTokens: 700 },
      }),
    },
    );
  } catch (error) {
    console.error("Gemini network request failed:", error);
    return json({ error: "QuickBot cannot reach the Gemini API. Check the function network and GEMINI_API_KEY secret." }, 502);
  }

  const result = await geminiResponse.json().catch(() => ({}));
  if (!geminiResponse.ok) {
    const upstreamMessage = typeof result?.error?.message === "string"
      ? result.error.message
      : "No error details were returned.";
    console.error("Gemini request failed:", geminiResponse.status, upstreamMessage);

    // Return a useful, non-secret diagnostic instead of hiding every provider error.
    if (geminiResponse.status === 401 || geminiResponse.status === 403) {
      return json({ error: "Gemini rejected the API key. Check that GEMINI_API_KEY is valid and enabled for the Gemini API." }, 502);
    }
    if (geminiResponse.status === 429) {
      return json({ error: "Gemini rate limit or quota reached. Check the API quota and billing/limits, then try again later." }, 503);
    }
    if (geminiResponse.status === 400) {
      return json({ error: "Gemini rejected the request. Try a shorter message or start a new QuickBot chat." }, 502);
    }
    return json({ error: `Gemini API error (HTTP ${geminiResponse.status}). Check the Supabase function logs for details.` }, 502);
  }

  const reply = result?.candidates?.[0]?.content?.parts
    ?.map((part: { text?: string }) => part.text ?? "")
    .join("")
    .trim();
  if (!reply) return json({ error: "QuickBot returned an empty reply. Please try again." }, 502);
  return json({ reply });
});
