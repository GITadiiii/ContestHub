import dotenv from 'dotenv';

dotenv.config();

export async function queryGemini(prompt: string, fallbackContent: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.log('[AI Fallback] Using mock response (GEMINI_API_KEY not configured).');
    return fallbackContent;
  }
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }]
      })
    });
    if (!response.ok) {
      const errorText = await response.text();
      console.warn('Gemini API returned error status, using fallback:', response.status, errorText);
      return fallbackContent;
    }
    const json = await response.json() as any;
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) return text.trim();
    return fallbackContent;
  } catch (err: any) {
    console.error('Gemini API query failed, using fallback:', err.message);
    return fallbackContent;
  }
}
