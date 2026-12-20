interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  json: (data: unknown) => void;
}

export default function handler(_req: unknown, res: VercelResponseLike) {
  const hasAlternative = Boolean(
    process.env.AI_API_KEY || process.env.GROQ_API_KEY || process.env.OPENROUTER_API_KEY,
  );
  res.status(200).json({
    ok: true,
    service: 'ChatOAU',
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
    hasAlternativeAiKey: hasAlternative,
  });
}
