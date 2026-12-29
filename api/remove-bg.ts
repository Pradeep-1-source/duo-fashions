import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Optional Server-Side Cloud Background Removal (Remove.bg API)
 * Configure REMOVE_BG_API_KEY in Vercel Environment Variables or .env.local.
 * GET returns configuration status; POST segments uploaded artwork server-side.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  const apiKey = process.env.REMOVE_BG_API_KEY?.trim();

  if (req.method === 'GET') {
    return res.status(200).json({ ok: true, configured: Boolean(apiKey) });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!apiKey) {
    return res.status(200).json({ ok: false, configured: false });
  }

  try {
    const { imageDataUrl } = (req.body || {}) as { imageDataUrl?: string };
    if (!imageDataUrl || !imageDataUrl.startsWith('data:image/')) {
      return res.status(400).json({ ok: false, error: 'Valid image data URL required.' });
    }

    const base64 = imageDataUrl.split(',')[1];
    if (!base64) {
      return res.status(400).json({ ok: false, error: 'Malformed base64 payload.' });
    }

    const form = new FormData();
    form.append('image_file_b64', base64);
    form.append('size', 'auto');
    form.append('format', 'png');

    const upstream = await fetch('https://api.remove.bg/v1.0/removebg', {
      method: 'POST',
      headers: {
        'X-Api-Key': apiKey,
      },
      body: form,
    });

    if (!upstream.ok) {
      const errText = await upstream.text();
      return res.status(200).json({
        ok: false,
        configured: true,
        error: `Cloud background service error (${upstream.status}): ${errText.slice(0, 120)}`,
      });
    }

    const arrBuf = await upstream.arrayBuffer();
    const outBase64 = Buffer.from(arrBuf).toString('base64');
    return res.status(200).json({
      ok: true,
      configured: true,
      transparentDataUrl: `data:image/png;base64,${outBase64}`,
    });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Background removal failed',
    });
  }
}
