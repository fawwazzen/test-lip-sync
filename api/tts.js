// Vercel serverless function: meneruskan teks ke ElevenLabs tanpa membuka API key ke browser.
// Environment variables yang dibutuhkan (diatur di dashboard Vercel):
//   ELEVENLABS_API_KEY  = API key dari akun ElevenLabs
//   ELEVENLABS_VOICE_ID = ID suara yang dipakai

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Gunakan POST' });
    return;
  }

  const key = process.env.ELEVENLABS_API_KEY?.trim();
  const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim();
  const model = process.env.ELEVENLABS_MODEL_ID?.trim() || 'eleven_flash_v2_5';
  if (!key || !voiceId) {
    res.status(503).json({ error: 'Suara ElevenLabs belum dikonfigurasi.' });
    return;
  }

  const text = req.body && req.body.text;
  if (typeof text !== 'string' || !text.trim() || text.length > 400) {
    res.status(400).json({ error: 'Teks kosong atau lebih dari 400 karakter' });
    return;
  }

  try {
    const r = await fetch('https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voiceId) + '/with-timestamps', {
      method: 'POST',
      redirect: 'error',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text.trim(), model_id: model })
    });
    if (!r.ok) {
      res.status(r.status === 429 ? 429 : 502).json({ error: 'ElevenLabs gagal membuat suara.' });
      return;
    }
    const { audio_base64, alignment, normalized_alignment } = await r.json();
    if (typeof audio_base64 !== 'string' || !audio_base64) {
      return res.status(502).json({ error: 'Audio tidak tersedia.' });
    }
    res.status(200).json({ audio_base64, alignment, normalized_alignment });
  } catch {
    res.status(502).json({ error: 'Server suara belum dapat dihubungi.' });
  }
};
